#!/usr/bin/env node
// Collects the license texts that ship with a build, for one platform:
//   node scripts/generate-distribution-notices.cjs [--platform win32] [--arch x64]
//     [--out build/licenses] [--allow-unresolved]
//   node scripts/generate-distribution-notices.cjs --verify
//
// npm texts come from node_modules, only for packages whose installed version and
// integrity match package-lock.json. The renderer bundles from the same tree, so
// every non-dev package counts as shipped. Texts for native parts and for packages
// that publish none are in resources/licenses, pinned by hash in components.json.
// Nothing is downloaded. Open blockers from components.json fail the run unless
// --allow-unresolved is given; --verify checks only the committed texts and pins.
//
// A public build (package.json passiflowPublic: true) may not bundle FFmpeg, yt-dlp
// or elevate.exe, and --allow-unresolved is refused.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { parseArgs } = require("node:util");

const ROOT = path.resolve(__dirname, "..");
const LICENSES_DIR = path.join("resources", "licenses");
const INVENTORY = "inventory.json";
const GENERATOR = "generate-distribution-notices";

// Dev dependencies whose own code ends up in the renderer bundle.
const RENDERER_BUILD_PACKAGES = ["tailwindcss", "vite", "rolldown"];

const LICENSE_FILE =
  /^(licen[sc]es?|copying|unlicense|ofl)([-_.].*)?$|^[^/]+[-_.]licen[sc]e(\.(txt|md))?$/i;
const NOTICE_FILE = /^(notice|copyright|patents|third[-_ ]?party.*)([-_.].*)?$/i;
const CODE_FILE = /\.(c?js|mjs|ts|json|map|css)$/i;

// Anything else needs an entry in components.json, as a component or a blocker.
const PERMISSIVE = new Set([
  "0BSD",
  "AFL-2.1",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "CC0-1.0",
  "ISC",
  "MIT",
  "MIT-0",
  "OFL-1.1",
  "PSF-2.0",
  "Python-2.0",
  "WTFPL",
]);
// Declared outside SPDX or not at all; each was read in the package itself.
const REVIEWED_LICENSES = {
  "parse-cache-control": "BSD-3-Clause",
  "pause-stream": "MIT OR Apache-2.0",
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const packageName = (key) => key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
const appliesTo = (entry, { platform, isPublic }) =>
  (!entry.platforms || entry.platforms.includes(platform)) && !(entry.privateOnly && isPublic);
const isPublicBuild = (root) => readJson(path.join(root, "package.json")).passiflowPublic === true;

function normalizeText(text) {
  return `${text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/^\n+|\n+$/g, "")}\n`;
}

function verifyCommitted(root) {
  const dir = path.join(root, LICENSES_DIR);
  const manifest = readJson(path.join(dir, "components.json"));
  const isPublic = isPublicBuild(root);
  const errors = [];
  const listed = new Set(["components.json"]);
  const texts = [...manifest.components.flatMap((component) => component.texts), ...manifest.npm];
  for (const { file, sha256: expected } of texts) {
    listed.add(file);
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) errors.push(`${file}: missing`);
    // Hashed with LF, so a Windows checkout with autocrlf verifies too.
    else if (sha256(fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n")) !== expected) {
      errors.push(`${file}: does not match its hash in components.json`);
    }
  }
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.relative(dir, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/");
    if (!listed.has(file)) errors.push(`${file}: not listed in components.json`);
  }
  for (const component of manifest.components) {
    if (!component.texts.length && !component.note) errors.push(`${component.id}: no text or note`);
    if (component.privateOnly && isPublic) continue;
    for (const { file, contains } of component.pins ?? []) {
      const full = path.join(root, file);
      if (!fs.existsSync(full) || !fs.readFileSync(full, "utf8").includes(contains)) {
        errors.push(
          `${component.id}: ${file} no longer contains ${contains}; review this component's texts`
        );
      }
    }
  }
  return { manifest, errors };
}

// npm's os/cpu lists: "!x" excludes, plain names are the only ones allowed.
function allows(list, value) {
  if (!list) return true;
  const values = [list].flat();
  if (values.includes(`!${value}`)) return false;
  const only = values.filter((name) => !name.startsWith("!"));
  return only.length === 0 || only.includes(value);
}

function licenseOf(name, installed) {
  if (Object.hasOwn(REVIEWED_LICENSES, name)) return REVIEWED_LICENSES[name];
  const license = installed.license ?? installed.licenses;
  if (typeof license === "string") return license;
  return license?.type ?? "";
}

function isPermissive(expression) {
  const names = expression.replace(/[()]/g, " ").split(/\s+(?:OR|AND)\s+/);
  return names.every((name) => PERMISSIVE.has(name.trim()));
}

function readLicenseFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && /^licen[sc]es$/i.test(entry.name)) {
      for (const name of fs.readdirSync(path.join(dir, entry.name))) {
        files.push({ name: `${entry.name}/${name}`, isLicense: true });
      }
    } else if (entry.isFile() && !CODE_FILE.test(entry.name)) {
      const isLicense = LICENSE_FILE.test(entry.name);
      if (isLicense || NOTICE_FILE.test(entry.name)) files.push({ name: entry.name, isLicense });
    }
  }
  return files
    .filter(({ name }) => fs.statSync(path.join(dir, name)).isFile())
    .sort((a, b) => byName(a.name, b.name))
    .map((file) => ({
      ...file,
      text: normalizeText(fs.readFileSync(path.join(dir, file.name), "utf8")),
    }));
}

function collectPackages({ root, manifest, platform, arch }) {
  const lock = readJson(path.join(root, "package-lock.json")).packages;
  const hiddenLock = path.join(root, "node_modules", ".package-lock.json");
  if (!fs.existsSync(hiddenLock)) throw new Error("node_modules is missing. Run npm ci first.");
  const installedLock = readJson(hiddenLock).packages;
  const overrides = new Map(
    manifest.npm.flatMap((entry) => entry.packages.map((name) => [name, entry]))
  );
  const covered = new Set(manifest.blockers.flatMap((blocker) => blocker.when.npm ?? []));
  const packages = [];
  const errors = [];

  for (const [key, locked] of Object.entries(lock)) {
    if (!key || locked.link) continue;
    const name = packageName(key);
    if (locked.dev && !RENDERER_BUILD_PACKAGES.includes(name)) continue;
    if (!allows(locked.os, platform) || !allows(locked.cpu, arch)) continue;
    const id = `${name}@${locked.version}`;
    const dir = path.join(root, key);
    if (!fs.existsSync(path.join(dir, "package.json"))) {
      // npm skips the musl or glibc variant that doesn't fit; nothing else may be absent.
      if (!(locked.optional && locked.libc)) errors.push(`${id}: not installed at ${key}`);
      continue;
    }
    const installed = readJson(path.join(dir, "package.json"));
    if (installed.name !== name || installed.version !== locked.version) {
      errors.push(`${key}: found ${installed.name}@${installed.version}, the lock has ${id}`);
      continue;
    }
    if (!locked.integrity || installedLock[key]?.integrity !== locked.integrity) {
      errors.push(`${id}: installed integrity does not match package-lock.json`);
      continue;
    }
    const license = licenseOf(name, installed);
    if (!isPermissive(license) && !covered.has(name)) {
      errors.push(`${id}: license "${license}" needs a review`);
    }
    const files = readLicenseFiles(dir);
    if (!files.some((file) => file.isLicense)) {
      const override = overrides.get(name);
      if (override?.license === license) {
        const text = fs.readFileSync(path.join(root, LICENSES_DIR, override.file), "utf8");
        files.push({ name: override.file, text: normalizeText(text) });
      } else if (!covered.has(name)) {
        errors.push(`${id}: no license text in the package or in ${LICENSES_DIR}`);
      }
    }
    packages.push({ name, version: locked.version, license, url: locked.resolved, files });
  }
  packages.sort((a, b) => byName(a.name, b.name) || byName(a.version, b.version));
  const unique = packages.filter(
    (pkg, i) => pkg.name !== packages[i - 1]?.name || pkg.version !== packages[i - 1].version
  );
  return { packages: unique, errors };
}

function strings(value) {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

// What electron-builder would add beyond the npm packages. Any doubt is a problem.
function publicBuildProblems(root) {
  const problems = [];
  const bundled = /(^|[/@])(ffmpeg|ffprobe|yt-dlp)/i;
  const lock = readJson(path.join(root, "package-lock.json")).packages;
  for (const [key, { dev }] of Object.entries(lock)) {
    if (key && !dev && bundled.test(packageName(key))) problems.push(`${key} is a dependency`);
  }
  const bin = path.join(root, "resources", "bin");
  if (fs.existsSync(bin)) {
    for (const file of fs.readdirSync(bin, { recursive: true })) {
      if (bundled.test(file.replaceAll("\\", "/"))) problems.push(`resources/bin/${file} exists`);
    }
  }
  const builder = readJson(path.join(root, "electron-builder.json"));
  if (builder.extends) problems.push("electron-builder.json extends another file");
  for (const field of ["files", "extraFiles", "extraResources", "asarUnpack", "win"]) {
    for (const entry of strings(builder[field])) {
      // Exclusions may name them.
      if (!entry.startsWith("!") && bundled.test(entry))
        problems.push(`${field} packages ${entry}`);
    }
  }
  if (packsElevateHelper(root)) problems.push("nsis.packElevateHelper is not false");
  return problems.map((problem) => `Not allowed in a public build: ${problem}`);
}

// electron-builder ignores packElevateHelper: false for per-machine installers.
function packsElevateHelper(root) {
  const { nsis } = readJson(path.join(root, "electron-builder.json"));
  return nsis?.packElevateHelper !== false || nsis.perMachine === true;
}

function openBlockers({ root, manifest, packages, build }) {
  return manifest.blockers.filter((blocker) => {
    if (!appliesTo(blocker, build)) return false;
    const { npm, elevateHelper, file, contains } = blocker.when;
    if (npm) return packages.some((pkg) => npm.includes(pkg.name));
    if (elevateHelper) return packsElevateHelper(root);
    const full = path.join(root, file);
    return fs.existsSync(full) && fs.readFileSync(full, "utf8").includes(contains);
  });
}

// components.json documents one exact FFmpeg build, so the installed one must be it.
function checkFfmpeg({ root, manifest, platform, arch, packages }) {
  if (!packages.some((pkg) => pkg.name === "ffmpeg-static")) return [];
  const target = `${platform}-${arch}`;
  const expected = manifest.ffmpegBinaries[target];
  if (!expected) return [`ffmpeg: no reviewed build for ${target}`];
  const name = platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const binary = path.join(root, "node_modules", "ffmpeg-static", name);
  if (!fs.existsSync(binary)) return [`ffmpeg: ${name} is not installed`];
  return sha256(fs.readFileSync(binary)) === expected ? [] : [`ffmpeg: ${name} is another build`];
}

function renderPackages(packages, platform, arch) {
  const lines = [
    `npm packages in PassiFlow for ${platform}-${arch}, including those bundled into its interface.`,
    "",
    ...packages.map((pkg) => `  ${pkg.name} ${pkg.version} | ${pkg.license} | ${pkg.url}`),
  ];
  const texts = new Map();
  for (const pkg of packages) {
    for (const { name, text } of pkg.files) {
      if (!texts.has(text)) texts.set(text, []);
      texts.get(text).push(`${pkg.name} ${pkg.version} (${name})`);
    }
  }
  const rule = "=".repeat(78);
  for (const [text, users] of texts) lines.push("", rule, ...users, rule, "", text.trimEnd());
  return `${lines.join("\n")}\n`;
}

function renderComponents(components) {
  const lines = ["Native components, models and data in PassiFlow.", ""];
  for (const component of components) {
    lines.push(`${component.name} ${component.version}`, `  License: ${component.license}`);
    lines.push(`  Source: ${component.source}`, `  Used in: ${component.usedIn}`);
    if (component.note) lines.push(`  Note: ${component.note}`);
    for (const { file } of component.texts) lines.push(`  Text: components/${file}`);
    lines.push("");
  }
  return lines.join("\n");
}

function assertReplaceable(out, root) {
  const relative = path.relative(out, root);
  if (!relative || (!relative.startsWith("..") && !path.isAbsolute(relative))) {
    throw new Error(`Refusing to write over ${out}`);
  }
  if (!fs.existsSync(out) || fs.readdirSync(out).length === 0) return;
  const inventory = path.join(out, INVENTORY);
  if (!fs.existsSync(inventory) || readJson(inventory).generator !== GENERATOR) {
    throw new Error(`${out} was not written by this script; remove it or choose another --out`);
  }
}

function generate({
  root = ROOT,
  platform = process.platform,
  arch = process.arch,
  out = path.join(root, "build", "licenses"),
  allowUnresolved = false,
} = {}) {
  out = path.resolve(out);
  assertReplaceable(out, root);
  const isPublic = isPublicBuild(root);
  const build = { platform, isPublic };
  if (isPublic) {
    if (allowUnresolved) throw new Error("--allow-unresolved is not available for a public build");
    const refused = publicBuildProblems(root);
    if (refused.length) throw new Error(refused.join("\n"));
  }
  const { manifest, errors } = verifyCommitted(root);
  if (errors.length) throw new Error(errors.join("\n"));

  const collected = collectPackages({ root, manifest, platform, arch });
  const { packages } = collected;
  const problems = [
    ...collected.errors,
    ...checkFfmpeg({ root, manifest, platform, arch, packages }),
  ];
  if (problems.length) throw new Error(problems.join("\n"));
  const blockers = openBlockers({ root, manifest, packages, build });
  if (blockers.length && !allowUnresolved) {
    throw new Error(
      blockers
        .map(
          ({ id, reason, resolution }) => `Open license blocker ${id}: ${reason}\n  ${resolution}`
        )
        .join("\n")
    );
  }

  const components = manifest.components.filter((component) => appliesTo(component, build));
  const temporary = `${out}.tmp-${process.pid}`;
  const write = (file, data) => {
    const full = path.join(temporary, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, data);
  };
  try {
    write("LICENSE.txt", fs.readFileSync(path.join(root, "LICENSE")));
    write("THIRD_PARTY_NOTICES.md", fs.readFileSync(path.join(root, "THIRD_PARTY_NOTICES.md")));
    write("npm-packages.txt", renderPackages(packages, platform, arch));
    write("components.txt", renderComponents(components));
    for (const { file } of components.flatMap((component) => component.texts)) {
      write(`components/${file}`, fs.readFileSync(path.join(root, LICENSES_DIR, file)));
    }
    const chromium = path.join(root, "node_modules", "electron", "dist", "LICENSES.chromium.html");
    const hasChromium = fs.existsSync(chromium);
    // electron-builder ships this file beside the executable, except on macOS.
    if (hasChromium) write("LICENSES.chromium.html", fs.readFileSync(chromium));
    else if (platform === "darwin") throw new Error("Electron's LICENSES.chromium.html is missing");
    const inventory = {
      generator: GENERATOR,
      public: isPublic,
      platform,
      arch,
      chromiumNotices: hasChromium ? "included" : "beside the executable",
      unresolved: blockers.map(({ id }) => id),
      packages: packages.map(({ name, version, license }) => ({ name, version, license })),
      components: components.map(({ id, version, license }) => ({ id, version, license })),
    };
    write(INVENTORY, `${JSON.stringify(inventory, null, 2)}\n`);
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.renameSync(temporary, out);
    return { out, inventory, blockers };
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      platform: { type: "string" },
      arch: { type: "string" },
      out: { type: "string" },
      "allow-unresolved": { type: "boolean" },
      verify: { type: "boolean" },
    },
  });
  if (values.verify) {
    const { manifest, errors } = verifyCommitted(ROOT);
    if (errors.length) throw new Error(errors.join("\n"));
    console.log(`Verified the license texts of ${manifest.components.length} components`);
    return;
  }
  const { out, inventory, blockers } = generate({
    platform: values.platform,
    arch: values.arch,
    out: values.out,
    allowUnresolved: values["allow-unresolved"],
  });
  console.log(
    `Wrote notices for ${inventory.packages.length} packages and ${inventory.components.length} components to ${out}`
  );
  for (const { id, reason } of blockers) console.warn(`UNRESOLVED ${id}: ${reason}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { generate, verifyCommitted };
