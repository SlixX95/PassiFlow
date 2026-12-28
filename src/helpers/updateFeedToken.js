const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const debugLogger = require("./debugLogger");
const { isFromWindow } = require("./ipcSender");
const { isPublicBuild, normalizeFeedToken } = require("./updateFeedCommon");

// In secure-keys, which Reset app data and an offboarding wipe delete whole.
function defaultTokenFile() {
  const { app } = require("electron");
  return path.join(app.getPath("userData"), "secure-keys", "update-feed-token.enc");
}

// The access token for the private update feed. It is stored only when the OS can
// encrypt it, and leaves this module only through get(), for the updater in main.
// A public build has no private feed: it neither reads nor stores a token.
class UpdateFeedTokenStore {
  constructor({
    file = defaultTokenFile(),
    safeStorage = require("electron").safeStorage,
    platform = process.platform,
  } = {}) {
    this.file = file;
    this.safeStorage = safeStorage;
    this.platform = platform;
  }

  // Without a keyring Chromium on Linux "encrypts" with a key anyone can read.
  _canEncrypt() {
    if (isPublicBuild) return false;
    try {
      if (!this.safeStorage.isEncryptionAvailable()) return false;
      if (this.platform !== "linux") return true;
      return !["basic_text", "unknown"].includes(this.safeStorage.getSelectedStorageBackend());
    } catch {
      return false;
    }
  }

  get() {
    if (!this._canEncrypt()) return null;
    try {
      return normalizeFeedToken(this.safeStorage.decryptString(fs.readFileSync(this.file)));
    } catch {
      return null;
    }
  }

  getStatus() {
    if (isPublicBuild) return { available: false, state: "missing" };
    const stored = fs.existsSync(this.file);
    return {
      available: this._canEncrypt(),
      state: !stored ? "missing" : this.get() ? "stored" : "unreadable",
    };
  }

  save(value) {
    const token = normalizeFeedToken(value);
    if (!token) return { success: false, code: "INVALID_TOKEN" };
    if (!this._canEncrypt()) return { success: false, code: "ENCRYPTION_UNAVAILABLE" };
    const pending = `${this.file}.${randomUUID()}.tmp`;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(pending, this.safeStorage.encryptString(token), { mode: 0o600, flag: "wx" });
      fs.renameSync(pending, this.file);
      return { success: true };
    } catch (error) {
      debugLogger.error("Could not store the update access token", { code: error.code }, "updater");
      return { success: false, code: "WRITE_FAILED" };
    } finally {
      fs.rmSync(pending, { force: true });
    }
  }

  clear() {
    try {
      fs.rmSync(this.file, { force: true });
      return { success: true };
    } catch (error) {
      debugLogger.error(
        "Could not remove the update access token",
        { code: error.code },
        "updater"
      );
      return { success: false, code: "WRITE_FAILED" };
    }
  }
}

// Answers the control panel only, and never with the token.
function registerUpdateFeedTokenIpc({ ipcMain, store, getControlPanel }) {
  const handle = (channel, action) =>
    ipcMain.handle(channel, (event, value) => {
      if (!isFromWindow(event, getControlPanel())) throw new Error("Not allowed");
      const result = action(value);
      return { ...result, status: store.getStatus() };
    });
  handle("update-feed-token-status", () => ({ success: true }));
  handle("update-feed-token-save", (token) => store.save(token));
  handle("update-feed-token-clear", () => store.clear());
}

module.exports = { UpdateFeedTokenStore, registerUpdateFeedTokenIpc };
