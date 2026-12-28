const { vendorCloudRemovedFailure } = require("./vendorCloudRemoved");

// Renderer code that still asks for accounts, managed workspaces or OpenWhispr
// Cloud gets a fixed local answer: nothing here reaches the network or stores
// anything. Delete an entry, and its preload method, once its last caller is gone.
const REFUSED = [
  "get-note-recording-config",
  "get-managed-enterprise-config",
  "enterprise-audio-import-bootstrap",
  "enterprise-audio-status",
  "enterprise-audio-save-credential",
  "enterprise-audio-test",
];

function registerRemovedCloudIpc({ ipcMain, getAuthState }) {
  for (const channel of REFUSED) ipcMain.handle(channel, () => vendorCloudRemovedFailure());
  ipcMain.handle("auth-get-token-state", () => getAuthState());
  ipcMain.handle("auth-set-token", () => ({ ...vendorCloudRemovedFailure(), ...getAuthState() }));
  ipcMain.handle("clear-managed-enterprise-identity", () => {});
  ipcMain.handle("get-pending-enterprise-audio-test", () => null);
}

module.exports = { registerRemovedCloudIpc };
