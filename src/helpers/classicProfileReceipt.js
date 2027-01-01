const fs = require("node:fs");
const path = require("node:path");

// Left in a profile that classicProfileImport.js copied from PassiFlow Classic. The
// copied secrets are still encrypted with Classic's keyring entry, and settings held by
// Chromium can still name folders in the Classic profile.
const RECEIPT_FILE = "classic-import.json";
// Written before a normal start first touches such a profile. Until then the import is
// only a copy and may be replaced by a newer one.
const OPENED_FILE = "classic-import-opened";

const receiptPath = (profile) => path.join(profile, RECEIPT_FILE);
const isImportedProfile = (profile) => fs.existsSync(receiptPath(profile));

const hasBeenOpened = (profile) => fs.existsSync(path.join(profile, OPENED_FILE));

function recordOpened(profile) {
  if (!isImportedProfile(profile) || hasBeenOpened(profile)) return;
  fs.writeFileSync(path.join(profile, OPENED_FILE), "", { flush: true });
}

// null unless every field is there and has the right form.
function readReceipt(profile) {
  let receipt;
  try {
    receipt = JSON.parse(fs.readFileSync(receiptPath(profile), "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError || error.code === "ENOENT") return null;
    throw error;
  }
  const isHash = (value) => /^[0-9a-f]{64}$/.test(value);
  const isMove = (pair) =>
    Array.isArray(pair) && pair.length === 2 && pair.every((p) => path.isAbsolute(String(p)));
  return receipt?.schema === 1 &&
    typeof receipt.version === "string" &&
    isHash(receipt.source) &&
    isHash(receipt.destination) &&
    Array.isArray(receipt.moved) &&
    receipt.moved.length > 0 &&
    receipt.moved.every(isMove)
    ? receipt
    : null;
}

// `moved` is [[from, to], …]. Anything outside those folders is returned unchanged.
function relocatePath(value, moved, platform = process.platform) {
  if (typeof value !== "string") return value;
  const paths = platform === "win32" ? path.win32 : path;
  const fold = (text) => (platform === "win32" ? text.toLowerCase() : text);
  const normalized = paths.normalize(value);
  for (const [from, to] of moved) {
    if (fold(normalized) === fold(from)) return to;
    if (fold(normalized).startsWith(fold(from) + paths.sep)) {
      return to + normalized.slice(from.length);
    }
  }
  return value;
}

function relocateImportedPath(profile, value) {
  return value && isImportedProfile(profile)
    ? relocatePath(value, readReceipt(profile)?.moved ?? [])
    : value;
}

module.exports = {
  OPENED_FILE,
  RECEIPT_FILE,
  hasBeenOpened,
  isImportedProfile,
  readReceipt,
  recordOpened,
  receiptPath,
  relocateImportedPath,
  relocatePath,
};
