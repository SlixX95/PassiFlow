const crypto = require("node:crypto");
// Electron's own fs reads a folder named *.asar as an archive; a profile copy must not.
const fs = process.versions.electron ? require("original-fs") : require("node:fs");
const path = require("node:path");
const semver = require("semver");
const { renameWithRetry } = require("./renameWithRetry");
const {
  OPENED_FILE,
  RECEIPT_FILE,
  hasBeenOpened,
  readReceipt,
  receiptPath,
  recordOpened,
  relocatePath,
} = require("./classicProfileReceipt");

// The one-time move from PassiFlow Classic (%APPDATA%/open-whispr) to the Standard
// profile (%APPDATA%/PassiFlow). resources/nsis/classicTransition.nsh writes the marker
// before it installs Standard, runs `PassiFlow.exe --passiflow-import-classic`, and runs it
// again right before it removes Classic. Only exit code 0 lets it continue.
//
// - Classic's profile is only ever read. A verified copy with its receipt is published by
//   one folder rename, so there is never a partial Standard profile.
// - While the marker exists, a normal start stops before it touches a profile. The marker
//   goes last.
// - Once the receipt is there, a run only compares contents and writes nothing. If Classic
//   was used again and Standard never was, a new copy takes the import's place and the old
//   one is kept beside it. If Standard was used too, nobody but the user can choose.
const IMPORT_FLAG = "--passiflow-import-classic";
const MARKER_FILE = "PassiFlow-classic-transition.json";
const STAGING_DIR = "PassiFlow-classic-import";
const PREVIOUS_DIR = "PassiFlow-classic-import-previous";
const OWNER_FILE = "owner.json";
const CLASSIC_APP_ID = "com.gizmolabs.openwhispr";
// electron-builder's UUIDv5 of CLASSIC_APP_ID, the NSIS key that holds InstallLocation.
const CLASSIC_INSTALL_KEY = "Software\\69b301d3-943a-521b-b7b8-a2661047b2d2";
const DATABASE = "transcriptions.db";
const AUDIT_MARKER = "meeting-audit-session.json";
// Chromium's single-instance lock. Windows deletes it when its process ends.
const LOCK_FILE = "lockfile";
const LOCAL_STATE = "Local State";
// Top-level folders whose contents say nothing about the user's data.
const TRANSIENT_DIRS = new Set([
  "logs",
  "sidecar-pids",
  "Crashpad",
  "Cache",
  "Code Cache",
  "GPUCache",
  "DawnCache",
  "DawnGraphiteCache",
  "DawnWebGPUCache",
  "GrShaderCache",
  "GraphiteDawnCache",
  "ShaderCache",
]);
const LEVELDB_DIRS = new Set(["Local Storage", "Session Storage", "IndexedDB", "shared_proto_db"]);
const LEVELDB_LOGS = new Set(["LOCK", "LOG", "LOG.old"]);
const SPACE_MARGIN = 64 * 1024 * 1024;
const CHUNK = 1024 * 1024;

// Read by the installer: never renumber.
const EXIT = Object.freeze({
  OK: 0,
  UNSUPPORTED: 20,
  MARKER_MISSING: 21,
  MARKER_INVALID: 22,
  CLASSIC_UNPROVEN: 23,
  SOURCE_INVALID: 24,
  CLASSIC_RUNNING: 25,
  DESTINATION_CONFLICT: 26,
  NO_SPACE: 27,
  FAILED: 28,
  MARKER_NOT_REMOVED: 29,
  // A normal start, not an import.
  IMPORT_PENDING: 30,
  // Classic changed after the import, and so did Standard, or it has been used.
  BOTH_CHANGED: 31,
  // The import was changed although Standard never started.
  IMPORT_CHANGED: 32,
});

class ImportError extends Error {
  constructor(exitCode, message) {
    super(message);
    this.exitCode = exitCode;
  }
}
const fail = (exitCode, message) => {
  throw new ImportError(exitCode, message);
};

const profilePaths = (appData) => ({
  marker: path.join(appData, MARKER_FILE),
  classic: path.join(appData, "open-whispr"),
  standard: path.join(appData, "PassiFlow"),
  staging: path.join(appData, STAGING_DIR),
});

const lstat = (target) => fs.lstatSync(target, { throwIfNoEntry: false });

// Anything in the marker's place counts, and so does one that can't be looked up.
function isImportPending(appData) {
  try {
    return lstat(profilePaths(appData).marker) !== undefined;
  } catch {
    return true;
  }
}

const markerText = (version) => JSON.stringify({ schema: 1, from: CLASSIC_APP_ID, version });

// The requested version, or null without a marker.
function readMarker(file, accepts) {
  const stat = lstat(file);
  if (!stat) return null;
  let marker = null;
  if (stat.isFile() && stat.size <= 1024) {
    try {
      marker = JSON.parse(fs.readFileSync(file, "latin1"));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  if (
    !marker ||
    Object.keys(marker).sort().join() !== "from,schema,version" ||
    marker.schema !== 1 ||
    marker.from !== CLASSIC_APP_ID ||
    !accepts(marker.version)
  ) {
    fail(EXIT.MARKER_INVALID, "the import request is not one this version accepts");
  }
  return marker.version;
}

// Every file and folder below `root`, in a stable order.
function listProfile(root) {
  const directories = [];
  const files = [];
  const walk = (relative) => {
    for (const name of fs.readdirSync(path.join(root, relative)).sort()) {
      const entry = path.join(relative, name);
      if (entry === LOCK_FILE) continue;
      const stat = fs.lstatSync(path.join(root, entry));
      if (stat.isDirectory()) {
        directories.push(entry);
        walk(entry);
      } else if (stat.isFile()) {
        files.push({ entry, size: stat.size, mtimeMs: stat.mtimeMs });
      } else {
        // A link may lead out of the profile, and the copy would share its target.
        fail(EXIT.SOURCE_INVALID, "a profile contains a link or special file");
      }
    }
  };
  walk("");
  return { directories, files };
}

function withFile(file, flags, action) {
  const fd = fs.openSync(file, flags, 0o600);
  try {
    return action(fd);
  } finally {
    fs.closeSync(fd);
  }
}

const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

function digestFile(file, onChunk) {
  return withFile(file, "r", (fd) => {
    const buffer = Buffer.allocUnsafeSlow(CHUNK);
    const hash = crypto.createHash("sha256");
    for (let read; (read = fs.readSync(fd, buffer, 0, CHUNK, null)) > 0;) {
      const chunk = buffer.subarray(0, read);
      hash.update(chunk);
      onChunk?.(chunk);
    }
    buffer.fill(0);
    return hash.digest("hex");
  });
}

function copyFile(from, to, mtimeMs) {
  return withFile(to, "wx", (target) => {
    const digest = digestFile(from, (chunk) => {
      for (let offset = 0; offset < chunk.length;) {
        offset += fs.writeSync(target, chunk, offset);
      }
    });
    // Retention of recordings and captures goes by modification time.
    fs.futimesSync(target, mtimeMs / 1000, mtimeMs / 1000);
    fs.fsyncSync(target);
    return digest;
  });
}

function isUserData(entry) {
  const [top, ...rest] = entry.split(path.sep);
  if (rest.length === 0) return ![RECEIPT_FILE, OPENED_FILE].includes(top) && !/-shm$/.test(top);
  if (TRANSIENT_DIRS.has(top)) return false;
  return !(LEVELDB_DIRS.has(top) && LEVELDB_LOGS.has(rest.at(-1)));
}

// Chromium rewrites this file all the time; only the key of its encrypted stores matters.
function localStateDigest(file) {
  const text = fs.readFileSync(file, "utf8");
  try {
    return sha256(JSON.stringify(JSON.parse(text).os_crypt ?? null));
  } catch {
    return sha256(text);
  }
}

// Of the contents, never of sizes or times alone. A write-ahead log counts as it is.
function fingerprint(root, digests = new Map()) {
  const entries = listProfile(root)
    .files.filter(({ entry }) => isUserData(entry))
    .map(({ entry }) => {
      const file = path.join(root, entry);
      if (entry === LOCAL_STATE) return [entry, localStateDigest(file)];
      return [entry, digests.get(entry) ?? digestFile(file)];
    });
  return sha256(JSON.stringify(entries));
}

function writeDurably(file, text) {
  const pending = `${file}.tmp`;
  withFile(pending, "w", (fd) => {
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
  });
  renameWithRetry(pending, file);
}

// Only a folder this import made is ever removed.
function clearStaging(staging) {
  const stat = lstat(staging);
  if (!stat) return;
  const names = stat.isDirectory() ? fs.readdirSync(staging) : null;
  const ours =
    names &&
    (names.every((name) => name === `${OWNER_FILE}.tmp`) ||
      (names.includes(OWNER_FILE) &&
        fs.readFileSync(path.join(staging, OWNER_FILE), "utf8") === STAGING_DIR));
  if (!ours) fail(EXIT.DESTINATION_CONFLICT, "the staging folder belongs to something else");
  fs.rmSync(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

// Saved captures must lie in the active profile, and the note mirror's ledger is kept by
// absolute folder. Opening the copy also merges its write-ahead log.
function relocateDatabase(file, moved, Database) {
  const db = new Database(file, { fileMustExist: true });
  try {
    const problems = db.prepare("PRAGMA quick_check").all();
    if (problems.length !== 1 || Object.values(problems[0])[0] !== "ok") {
      fail(EXIT.FAILED, "the copied database is damaged");
    }
    db.exec("BEGIN IMMEDIATE");
    for (const [table, column] of [
      ["captures", "image_path"],
      ["captures", "raw_image_path"],
      ["note_mirror_files", "base_path"],
    ]) {
      const columns = db.prepare(`PRAGMA table_info(${table})`).all();
      if (!columns.some(({ name }) => name === column)) continue;
      const update = db.prepare(`UPDATE OR IGNORE ${table} SET ${column} = ? WHERE ${column} = ?`);
      for (const { value } of db
        .prepare(`SELECT DISTINCT ${column} AS value FROM ${table} WHERE ${column} IS NOT NULL`)
        .all()) {
        const target = relocatePath(value, moved);
        if (target !== value) update.run(target, value);
      }
    }
    db.exec("COMMIT");
    const [checkpoint] = db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").all();
    if (checkpoint?.busy) fail(EXIT.FAILED, "the copied database is in use");
  } finally {
    db.close();
  }
  withFile(file, "r+", (fd) => fs.fsyncSync(fd));
}

// A recording cut off by a crash is closed in the audit folder its marker names.
function relocateAuditMarker(file, moved) {
  if (!lstat(file)) return;
  let open;
  try {
    open = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return; // Damaged markers are discarded by meetingAuditLog.js.
  }
  const dir = relocatePath(open?.dir, moved);
  if (open && dir !== open.dir) writeDurably(file, JSON.stringify({ ...open, dir }));
}

// What a run has to do. Changes nothing, so that it can judge a finished import while
// Standard is in use and after Classic is gone.
function assess({ marker, classic, standard }, accepts) {
  const requested = readMarker(marker, accepts);
  const existing = lstat(standard);
  const empty = !existing || (existing.isDirectory() && fs.readdirSync(standard).length === 0);
  if (empty) {
    if (!requested) fail(EXIT.MARKER_MISSING, "no import was requested");
    return { action: "import", version: requested };
  }
  const receipt = existing.isDirectory() ? readReceipt(standard) : null;
  const trusted =
    receipt &&
    accepts(receipt.version) &&
    (!requested || requested === receipt.version) &&
    path.relative(receipt.moved[0][0], classic) === "" &&
    path.relative(receipt.moved[0][1], standard) === "" &&
    lstat(path.join(standard, DATABASE))?.isFile();
  if (!trusted) {
    if (!requested) fail(EXIT.MARKER_MISSING, "no import was requested, and none is recorded");
    fail(EXIT.DESTINATION_CONFLICT, "a Standard profile already exists");
  }
  if (!lstat(classic)?.isDirectory()) fail(EXIT.SOURCE_INVALID, "there is no Classic profile");

  const sourceChanged = fingerprint(classic) !== receipt.source;
  const opened = hasBeenOpened(standard);
  const importChanged = !opened && fingerprint(standard) !== receipt.destination;
  if (sourceChanged && (opened || importChanged)) {
    fail(EXIT.BOTH_CHANGED, "both profiles were used after the import");
  }
  if (importChanged) fail(EXIT.IMPORT_CHANGED, "the imported profile was changed");
  return { action: sourceChanged ? "refresh" : "none", version: receipt.version, receipt };
}

// Copies Classic's profile to the staging folder and returns the copy, receipt included.
function stageCopy({ classic, standard, staging, appData, version, Database, onStep }) {
  clearStaging(staging);
  const { directories, files } = listProfile(classic);
  // The database's log is merged into it, so it may need its size twice.
  const needed = files.reduce(
    (sum, { entry, size }) => sum + size * (entry.startsWith(DATABASE) ? 2 : 1),
    SPACE_MARGIN
  );
  const space = fs.statfsSync(appData);
  if (space.bavail * space.bsize < needed) {
    fail(EXIT.NO_SPACE, "not enough free space for a copy of the profile");
  }

  const copy = path.join(staging, "profile");
  fs.mkdirSync(staging, { mode: 0o700 });
  writeDurably(path.join(staging, OWNER_FILE), STAGING_DIR);
  fs.mkdirSync(copy, { mode: 0o700 });
  onStep("staged");
  for (const entry of directories) fs.mkdirSync(path.join(copy, entry), { mode: 0o700 });
  const digests = new Map();
  for (const { entry, mtimeMs } of files) {
    digests.set(entry, copyFile(path.join(classic, entry), path.join(copy, entry), mtimeMs));
    onStep("file");
  }
  for (const [entry, digest] of digests) {
    if (digestFile(path.join(copy, entry)) !== digest) {
      fail(EXIT.FAILED, "a copied file does not match its original");
    }
  }
  const source = fingerprint(copy, digests);

  const moved = [
    [classic, standard],
    [fs.realpathSync.native(classic), path.join(fs.realpathSync.native(appData), "PassiFlow")],
  ];
  relocateDatabase(path.join(copy, DATABASE), moved, Database);
  relocateAuditMarker(path.join(copy, AUDIT_MARKER), moved);
  for (const entry of digests.keys()) {
    if (entry.startsWith(DATABASE) || entry === AUDIT_MARKER) digests.delete(entry);
  }
  const destination = fingerprint(copy, digests);
  writeDurably(
    receiptPath(copy),
    JSON.stringify({ schema: 1, version, source, destination, moved })
  );
  if (fingerprint(classic) !== source) {
    fail(EXIT.FAILED, "the Classic profile changed during the import");
  }
  onStep("verified");
  return copy;
}

function unusedPreviousDir(appData) {
  for (let number = 1; ; number += 1) {
    const candidate = path.join(appData, `${PREVIOUS_DIR}-${number}`);
    if (!lstat(candidate)) return candidate;
  }
}

// Replaces an import that was never used. The marker blocks normal starts first. If this
// stops between the renames, the marker and the missing profile make the next run import
// Classic from the start.
function replaceImport({ marker, standard, appData, copy, version, receipt, onStep }) {
  const blocked = !lstat(marker);
  if (blocked) writeDurably(marker, markerText(version));
  onStep("blocked");
  const previous = unusedPreviousDir(appData);
  try {
    // A start that came before the marker has recorded itself by now.
    if (hasBeenOpened(standard) || fingerprint(standard) !== receipt.destination) {
      fail(EXIT.BOTH_CHANGED, "Standard was used during the import");
    }
    renameWithRetry(standard, previous);
    onStep("retired");
    renameWithRetry(copy, standard);
  } catch (error) {
    if (!lstat(standard)) renameWithRetry(previous, standard);
    if (blocked) fs.unlinkSync(marker);
    throw error;
  }
}

function importClassicProfile({
  appData,
  version: running,
  transitions = require("./windowsIdentity").CLASSIC_TRANSITIONS,
  proveClassic,
  classicRunning,
  lockClassic,
  Database = require("better-sqlite3"),
  onStep = () => {},
}) {
  const paths = { appData, ...profilePaths(appData) };
  const { marker, classic, standard, staging } = paths;
  const accepts = (version) => transitions.includes(version) && semver.lte(version, running);

  if (classicRunning(classic)) fail(EXIT.CLASSIC_RUNNING, "Classic is running");
  let plan = assess(paths, accepts);
  if (plan.action !== "none") {
    const unproven = proveClassic();
    if (unproven) fail(EXIT.CLASSIC_UNPROVEN, unproven);
    if (!lstat(classic)?.isDirectory() || !lstat(path.join(classic, DATABASE))?.isFile()) {
      fail(EXIT.SOURCE_INVALID, "there is no Classic profile");
    }
    if (!lockClassic(classic)) fail(EXIT.CLASSIC_RUNNING, "Classic is running");
    plan = assess(paths, accepts);
  }
  if (plan.action !== "none") {
    const { version, receipt } = plan;
    const copy = stageCopy({ ...paths, version, Database, onStep });
    if (plan.action === "refresh") {
      replaceImport({ ...paths, copy, version, receipt, onStep });
    } else {
      // Electron may have created an empty folder here; rmdir refuses anything else.
      if (lstat(standard)) fs.rmdirSync(standard);
      renameWithRetry(copy, standard);
    }
    onStep("published");
  }

  if (!lstat(marker)) return;
  try {
    clearStaging(staging);
  } catch {
    // What is left of it is harmless: the profile is already in place.
  }
  try {
    fs.unlinkSync(marker);
  } catch (error) {
    if (error.code !== "ENOENT") fail(EXIT.MARKER_NOT_REMOVED, "the import request remains");
  }
}

// Chromium keeps its lock file open and may let others read it, but not write it. Opening
// it for writing changes nothing and, unlike asking for the lock, doesn't alert Classic.
function isProfileInUse(profile) {
  try {
    fs.closeSync(fs.openSync(path.join(profile, LOCK_FILE), "r+"));
    return false;
  } catch (error) {
    return error.code !== "ENOENT";
  }
}

// PowerShell rather than reg.exe, whose output loses characters outside the console's
// code page. Classic's 32-bit installer writes the 64-bit view, but both are read, since a
// machine-wide key in either may belong to upstream. No double quotes: see
// pinnedAuthenticode.js.
const REGISTRY_SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$found = @(foreach ($hive in 'CurrentUser', 'LocalMachine') { foreach ($view in 'Registry64', 'Registry32') {
  $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, $view)
  $key = $base.OpenSubKey('${CLASSIC_INSTALL_KEY}')
  if ($key) { [string]$key.GetValue('InstallLocation') }
} })
$json = ConvertTo-Json -Compress -InputObject $found
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
`;

function readInstallLocations() {
  const { runPowerShellSync } = require("./pinnedAuthenticode");
  return JSON.parse(Buffer.from(runPowerShellSync(REGISTRY_SCRIPT), "base64").toString("utf8"));
}

// Upstream OpenWhispr has the same app ID, registry key and profile folder, so only our
// signature on the registered program shows that the profile is PassiFlow's. Returns why
// that isn't proven, or null. Every registered folder that exists has to pass.
function classicInstallProblem({
  locations = readInstallLocations,
  signatureProblem = require("./pinnedAuthenticode").pinnedSignatureProblemSync,
} = {}) {
  const folders = new Set();
  for (const location of locations()) {
    if (location && path.isAbsolute(location) && lstat(location)) folders.add(location);
  }
  if (folders.size === 0) return "no registered Classic installation";
  for (const folder of folders) {
    const executable = path.join(folder, "PassiFlow.exe");
    if (!lstat(executable)?.isFile()) return "the registered installation is not PassiFlow";
    const problem = signatureProblem(executable);
    if (problem) return `the registered PassiFlow is not proven: ${problem}`;
  }
  return null;
}

function runImport({ app, standard, channel, platform, version, ...overrides }) {
  try {
    if (
      platform !== "win32" ||
      !standard ||
      channel !== "production" ||
      app.commandLine.getSwitchValue("user-data-dir")
    ) {
      fail(EXIT.UNSUPPORTED, "only an installed Standard release can import");
    }
    importClassicProfile({
      appData: app.getPath("appData"),
      version,
      proveClassic: classicInstallProblem,
      classicRunning: isProfileInUse,
      // The lock Classic itself takes, so neither can start while the other works.
      lockClassic: (classic) => {
        app.setPath("userData", classic);
        return app.requestSingleInstanceLock();
      },
      ...overrides,
    });
    return EXIT.OK;
  } catch (error) {
    const known = error instanceof ImportError;
    // Paths stay out: they name the user.
    console.error(`[ClassicImport] ${known ? error.message : (error?.code ?? error?.name)}`);
    if (known) return error.exitCode;
    return error?.code === "ENOSPC" ? EXIT.NO_SPACE : EXIT.FAILED;
  }
}

function showPendingNotice(dialog) {
  const { i18nMain, normalizeUiLanguage } = require("./i18nMain");
  const lng = normalizeUiLanguage(Intl.DateTimeFormat().resolvedOptions().locale);
  dialog.showErrorBox(
    i18nMain.t("startup.classicImportPending.title", { lng }),
    i18nMain.t("startup.classicImportPending.message", { lng })
  );
}

// Runs before anything opens or creates a profile. Returns the code this process has to
// exit with, or null when the app may start.
function classicImportExitCode({
  app,
  dialog,
  channel,
  argv = process.argv,
  platform = process.platform,
  standard = require("./windowsIdentity").standard,
  version = require("../../package.json").version,
  ...overrides
}) {
  if (argv.includes(IMPORT_FLAG)) {
    return runImport({ app, standard, channel, platform, version, ...overrides });
  }
  if (platform !== "win32" || !standard || channel !== "production") return null;
  const appData = app.getPath("appData");
  const profile = profilePaths(appData).standard;
  const override = app.commandLine.getSwitchValue("user-data-dir");
  if (override && path.relative(path.resolve(override), profile) !== "") return null;

  // The marker is checked again after the record: an import that replaces an unused copy
  // writes the marker first and then looks for the record, so one of the two gives way.
  let mayStart = false;
  try {
    if (!isImportPending(appData)) {
      recordOpened(profile);
      mayStart = !isImportPending(appData);
    }
  } catch {
    // Unrecorded, the next import could take this profile for an unused copy.
  }
  if (mayStart) return null;
  if (!argv.includes("--hidden")) showPendingNotice(dialog);
  return EXIT.IMPORT_PENDING;
}

module.exports = {
  CLASSIC_APP_ID,
  CLASSIC_INSTALL_KEY,
  EXIT,
  IMPORT_FLAG,
  MARKER_FILE,
  PREVIOUS_DIR,
  STAGING_DIR,
  classicImportExitCode,
  classicInstallProblem,
  importClassicProfile,
  isProfileInUse,
};
