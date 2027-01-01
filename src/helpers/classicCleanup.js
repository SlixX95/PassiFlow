const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFile, spawn } = require("node:child_process");
const { promisify } = require("node:util");
const { CLASSIC_TRANSITIONS } = require("./windowsIdentity");
const { verifyPinnedSignature } = require("./pinnedAuthenticode");

const journal = "HKCU\\Software\\69b301d3-943a-521b-b7b8-a2661047b2d2-transition";
const run = promisify(execFile);

async function registry(...args) {
  const reg = path.join(process.env.SystemRoot, "System32", "reg.exe");
  return (await run(reg, [...args, "/reg:64"], { windowsHide: true, timeout: 5000 })).stdout;
}

async function readJournal() {
  const text = await registry("query", journal).catch((error) => {
    if (error.code === 1) return "";
    throw error;
  });
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(Cleanup|CopyDir|CopyVersion|CopySha512|State)\s+REG_SZ\s+(\S+)\s*$/.exec(line);
    if (match) values[match[1]] = match[2];
  }
  return values;
}

function launch(file) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, ["/S", "--resume-cleanup"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.once("error", reject);
    child.once("exit", resolve);
    child.unref();
  });
}

async function plainEntry(file, directory = false) {
  try {
    const stat = await fs.promises.lstat(file);
    if (directory ? stat.isDirectory() : stat.isFile() && stat.nlink === 1) return true;
    throw new Error("Unexpected transition path");
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function digest(file) {
  const hash = crypto.createHash("sha512");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("hex").toUpperCase();
}

async function resumeClassicCleanup({
  local = process.env.LOCALAPPDATA,
  profile,
  read = readJournal,
  verify = verifyPinnedSignature,
  start = launch,
  logger,
  dialog,
  i18n,
  forget = () => registry("delete", journal, "/f"),
}) {
  if (!local || !path.isAbsolute(local) || !path.isAbsolute(profile)) return;
  if (!(await plainEntry(path.join(profile, "classic-import-opened")))) return;
  const folder = path.join(local, "PassiFlow-classic-transition");
  const file = path.join(folder, "PassiFlow-Classic-Setup.exe");
  const entry = await read();
  const { Cleanup, CopyVersion, CopySha512 } = entry;
  if (
    entry.CopyDir !== "1" || !CLASSIC_TRANSITIONS.includes(CopyVersion) ||
    !/^[A-F0-9]{128}$/.test(CopySha512) || !["pending", "done"].includes(Cleanup)
  ) return;

  const matches = (state, phase) => state.State === "imported" && state.Cleanup === phase && state.CopyDir === "1" &&
    state.CopyVersion === CopyVersion && state.CopySha512 === CopySha512;
  const present = async () => (await plainEntry(folder, true)) && plainEntry(file);
  if (Cleanup === "pending") {
    if (entry.State !== "imported" || !(await present())) return;
    const expected = { version: CopyVersion, appId: "com.gizmolabs.openwhispr" };
    if (await verify(file, { expected })) throw new Error("Transition signature mismatch");
    if (!(await present()) || (await digest(file)) !== CopySha512) throw new Error("Transition copy mismatch");
    const latest = await read();
    if (!matches(latest, "pending") || latest.State !== "imported") return;
    // The bootstrap consumes its one retry before acting. A busy bootstrap or
    // running Classic defers the attempt without consuming it.
    const code = await start(file);
    if (code !== 0) {
      logger.warn("Classic cleanup did not finish", { code });
      if (code === 53) {
        void dialog
          .showMessageBox({
            type: "warning",
            title: i18n.t("startup.classicConflict.title"),
            message: i18n.t("startup.classicConflict.message"),
          })
          .catch(() => logger.warn("Could not show the Classic profile conflict"));
      }
      return;
    }
  }
  if (!matches(await read(), "done")) return;
  if (await present()) {
    const owned = (await digest(file)) === CopySha512;
    if (!matches(await read(), "done")) return;
    if (!owned) return forget();
    await fs.promises.unlink(file);
  }
  if (await plainEntry(folder, true)) await fs.promises.rmdir(folder);
  if (matches(await read(), "done")) await forget();
}

module.exports = { resumeClassicCleanup };
