// Builds the one-time installer that moves PassiFlow Classic to Standard, around one
// finished Standard installer. Run directly, it makes an unsigned candidate for review,
// which no installed app accepts. windows-release.mjs prepares the signed release.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const require = createRequire(import.meta.url);
const { CLASSIC_TRANSITIONS, windowsIdentity } = require("../src/helpers/windowsIdentity");
const { SIGNER_SHA256 } = require("../src/helpers/pinnedAuthenticode");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const USAGE =
  "Usage: node scripts/build-classic-transition.mjs --standard <installer> --output <new file>";
const LAST_CLASSIC = "1.15.0";
// electron-builder derives each installer's registry key from the app ID with this.
const BUILDER_NAMESPACE = "50e065bc-3134-11e6-9bab-38c9862bdaf3";

export const standard = windowsIdentity({ passiflowPublic: true });
export const classic = windowsIdentity({ passiflowPublic: true, passiflowLegacyProfile: true });

// Contains no app of its own: the script installs the Standard installer named in `include`.
export function transitionConfig(standardConfig, include) {
  const { productName, win, nsis, publish, extraMetadata } = standardConfig;
  return {
    appId: classic.appId,
    productName,
    extraMetadata: { ...extraMetadata, name: "open-whispr" },
    directories: { output: "dist-legacy" },
    win,
    nsis: {
      ...nsis,
      artifactName: classic.installer + "-${version}.${ext}",
      script: "resources/nsis/classicTransition.nsh",
      include,
    },
    publish: publish && { ...publish, channel: classic.manifest },
  };
}

// Classic's stable channel refuses a prerelease, and its beta channel falls back to stable.
export function assertTransitionVersion(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version) || !require("semver").gt(version, LAST_CLASSIC))
    throw new Error(`The transition must be a stable release after ${LAST_CLASSIC}`);
  if (version !== CLASSIC_TRANSITIONS.at(-1)) {
    throw new Error("This release is not the reviewed Classic transition version");
  }
}

export async function hashInstaller(file) {
  const hash = createHash("sha512");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest();
}

function nsisDefine(name, value) {
  if (/["`\r\n]/.test(value)) throw new Error(`Unsupported character in ${name}`);
  return `!define ${name} "${value.replaceAll("$", "$$$$")}"\n`;
}

// Recovery accepts what an interrupted earlier transition left, but nothing newer.
function knownTransitions(version) {
  const known = CLASSIC_TRANSITIONS.slice(0, CLASSIC_TRANSITIONS.indexOf(version) + 1);
  const check = (each) => `  \${If} \${VALUE} == "${each}"\n    StrCpy \${OUT} 1\n  \${EndIf}\n`;
  return `!macro KnownTransition OUT VALUE\n  StrCpy \${OUT} 0\n${known.map(check).join("")}!macroend\n`;
}

// Writes the build inputs to a new directory. The caller has checked `setup`.
export function writeTransition({ config, setup, sha512, version, out }) {
  const { UUID } = require("builder-util-runtime");
  const target = path.resolve(out);
  fs.mkdirSync(target); // Fails if it exists, so no earlier input is reused.
  const include = path.join(target, "payload.nsh");
  const defines = {
    STANDARD_SETUP: setup,
    STANDARD_SHA512: sha512.toString("hex").toUpperCase(),
    STANDARD_APP_ID: standard.appId,
    STANDARD_GUID: UUID.v5(standard.appId, UUID.parse(BUILDER_NAMESPACE)),
    TRANSITION_SIGNER_SHA256: SIGNER_SHA256,
  };
  // NSIS reads a file without a byte order mark in the system's code page.
  fs.writeFileSync(
    include,
    "\uFEFF" +
      Object.entries(defines)
        .map(([key, value]) => nsisDefine(key, value))
        .join("") +
      knownTransitions(version)
  );
  // electron-builder insists on an app folder to archive. The script never embeds it.
  const prepackaged = path.join(target, "package");
  fs.mkdirSync(prepackaged);
  fs.writeFileSync(path.join(prepackaged, "transition.txt"), `${path.basename(setup)}\n`);
  const file = path.join(target, "electron-builder.json");
  fs.writeFileSync(file, `${JSON.stringify(transitionConfig(config, include), null, 2)}\n`);
  return { config: file, prepackaged, include };
}

// The unsigned, feedless variant. Takes only the configuration of the public source.
export function candidateConfig(builder, pkg) {
  if (
    pkg.passiflowPublic !== true ||
    builder.appId !== standard.appId ||
    builder.win?.forceCodeSigning !== false ||
    "signtoolOptions" in builder.win ||
    "azureSignOptions" in builder.win
  )
    throw new Error("Build the unsigned candidate from the public source export");
  return { ...builder, win: { ...builder.win, signExecutable: false }, publish: null };
}

// Without anything electron-builder could sign with.
export function unsignedEnvironment(env) {
  const kept = Object.entries(env).filter(([name]) => !/^(WIN_)?CSC_|^AZURE_/i.test(name));
  return { ...Object.fromEntries(kept), CSC_IDENTITY_AUTO_DISCOVERY: "false" };
}

function runBuilder({ config, prepackaged }) {
  const cli = path.join(path.dirname(require.resolve("electron-builder/package.json")), "cli.js");
  const options = ["--config", config, "--prepackaged", prepackaged];
  execFileSync(
    process.execPath,
    [cli, ...options, "--win", "--x64", "--publish", "never"],
    // electron-builder downloads makensis itself and checks it against a fixed SHA-256.
    { cwd: ROOT, env: unsignedEnvironment(process.env), stdio: "inherit" }
  );
}

export async function buildCandidate({
  standard: setupFile,
  output,
  pkg = require("../package.json"),
  builder = require("../electron-builder.json"),
  run = runBuilder,
}) {
  const { version } = pkg;
  const unsigned = candidateConfig(builder, pkg);
  assertTransitionVersion(version);
  const setup = path.resolve(setupFile);
  const target = path.resolve(output);
  const name = `${classic.installer}-${version}.exe`;
  if (path.basename(setup) !== `${standard.installer}-${version}.exe`)
    throw new Error(`Expected the Standard installer of version ${version}`);
  if (path.basename(target) !== name) throw new Error(`The output must be named ${name}`);
  if (fs.existsSync(target)) throw new Error(`Already exists: ${target}`);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "classic-transition-"));
  try {
    const sha512 = await hashInstaller(setup);
    const input = writeTransition({
      config: unsigned,
      setup,
      sha512,
      version,
      out: path.join(work, "input"),
    });
    const config = JSON.parse(fs.readFileSync(input.config, "utf8"));
    config.directories.output = path.join(work, "dist");
    fs.writeFileSync(input.config, JSON.stringify(config));
    await run(input);
    fs.copyFileSync(path.join(work, "dist", name), target, fs.constants.COPYFILE_EXCL);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({
      options: { standard: { type: "string" }, output: { type: "string" } },
    });
    if (!values.standard || !values.output) throw new Error(USAGE);
    await buildCandidate(values);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
