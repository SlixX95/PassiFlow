const { execFile, execFileSync } = require("node:child_process");
const path = require("node:path");

// SHA-256 of the DER certificate that signs PassiFlow releases. It is self-signed and
// nobody has to trust it: a file passes only when this exact certificate signed it.
const SIGNER_SHA256 = "8F4CB562928FA65AA25EE38355B8C9F6EF9D75D36B8A824C34C44F308BD0CB42";
const TIMEOUT_MS = 60 * 1000;

// Windows checks the file's digest and signature. Its one answer can hide a second
// problem behind an untrusted root, so the chain is also built on its own, which lists
// every problem. PowerShell reports the error only as text, in the language of the
// system, so it is compared with the text Windows has for CERT_E_UNTRUSTEDROOT.
// No double quotes: the script is passed as a command-line argument.
const SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$sig = Get-AuthenticodeSignature -LiteralPath $env:PASSIFLOW_UPDATE_FILE
$cert = $sig.SignerCertificate
$version = [Diagnostics.FileVersionInfo]::GetVersionInfo($env:PASSIFLOW_UPDATE_FILE)
$result = [ordered]@{ status = [string]$sig.Status; type = [string]$sig.SignatureType; version = $version.ProductVersion; appId = $version.Comments }
if ($sig.Status -eq 'UnknownError') {
  $untrusted = (New-Object ComponentModel.Win32Exception -ArgumentList (-2146762487)).Message
  if ($sig.StatusMessage -ceq $untrusted) { $result.status = 'UntrustedRoot' }
}
if ($cert) {
  $sha = [Security.Cryptography.SHA256]::Create()
  $hash = { param($c) [BitConverter]::ToString($sha.ComputeHash($c.RawData)).Replace('-', '') }
  $result.signer = & $hash $cert
  $chain = New-Object Security.Cryptography.X509Certificates.X509Chain
  $policy = $chain.ChainPolicy
  $policy.RevocationMode = 'Online'
  $policy.RevocationFlag = 'ExcludeRoot'
  $policy.VerificationFlags = 'NoFlag'
  $policy.UrlRetrievalTimeout = [TimeSpan]::FromSeconds(15)
  [void]$policy.ApplicationPolicy.Add((New-Object Security.Cryptography.Oid '1.3.6.1.5.5.7.3.3'))
  $result.built = $chain.Build($cert)
  $result.chain = @($chain.ChainElements | ForEach-Object { & $hash $_.Certificate })
  $result.problems = @($chain.ChainStatus | ForEach-Object { [string]$_.Status })
}
ConvertTo-Json -Compress -InputObject $result
`;

// Why the signature is refused, or null when it is the pinned signer's.
function pinnedSignatureProblem(result, signer = SIGNER_SHA256) {
  if (!result || typeof result !== "object") return "the signature could not be read";
  if (result.type !== "Authenticode") return "no embedded signature";
  if (result.signer !== signer) return "signed by another certificate";
  if (result.status !== "Valid" && result.status !== "UntrustedRoot") {
    return `Windows rejected the signature (${result.status})`;
  }
  const { chain, problems, built } = result;
  if (!Array.isArray(chain) || chain.length !== 1 || chain[0] !== signer) {
    return "unexpected certificate chain";
  }
  if (!Array.isArray(problems) || problems.some((problem) => problem !== "UntrustedRoot")) {
    return `certificate problem (${[problems].flat().join(", ")})`;
  }
  if (built !== (problems.length === 0)) return "certificate chain not verified";
  return null;
}

function powerShellCommand(script, variables = {}) {
  const executable = path.win32.join(
    process.env.SystemRoot || "C:\\Windows",
    "System32\\WindowsPowerShell\\v1.0\\powershell.exe"
  );
  const env = { ...process.env, ...variables };
  // PowerShell 7's module path, inherited from a parent, breaks Windows PowerShell.
  for (const name of Object.keys(env)) if (/^psmodulepath$/i.test(name)) delete env[name];
  return [
    executable,
    ["-NoProfile", "-NonInteractive", "-InputFormat", "None", "-Command", script],
    { env, timeout: TIMEOUT_MS, windowsHide: true },
  ];
}

// Blocks: only for work that has to finish before the app starts.
function runPowerShellSync(script, variables) {
  const [executable, args, options] = powerShellCommand(script, variables);
  return execFileSync(executable, args, {
    ...options,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function readSignature(file) {
  return new Promise((resolve, reject) => {
    execFile(
      ...powerShellCommand(SCRIPT, { PASSIFLOW_UPDATE_FILE: file }),
      (error, stdout, stderr) => {
        if (error || stderr.trim()) {
          reject(new Error(`exit ${error?.code ?? 0}: ${stderr.trim().slice(0, 500)}`));
          return;
        }
        try {
          resolve(JSON.parse(stdout));
        } catch (parseError) {
          reject(parseError);
        }
      }
    );
  });
}

// electron-updater's verifier contract: null accepts the file, a string refuses it.
// Anything that keeps the check from finishing refuses it too.
async function verifyPinnedSignature(
  file,
  { signer = SIGNER_SHA256, read = readSignature, expected } = {}
) {
  try {
    const result = await read(file);
    const problem = pinnedSignatureProblem(result, signer);
    if (problem) return problem;
    if (expected && (result.version !== expected.version || result.appId !== expected.appId)) {
      return "installer version or application identity does not match the update";
    }
    return null;
  } catch (error) {
    return `the signature could not be checked (${error.message})`;
  }
}

function pinnedSignatureProblemSync(file) {
  return pinnedSignatureProblem(
    JSON.parse(runPowerShellSync(SCRIPT, { PASSIFLOW_UPDATE_FILE: file }))
  );
}

module.exports = {
  SIGNER_SHA256,
  pinnedSignatureProblem,
  pinnedSignatureProblemSync,
  runPowerShellSync,
  verifyPinnedSignature,
};
