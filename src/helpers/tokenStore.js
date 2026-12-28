const { app } = require("electron");
const fs = require("fs");
const path = require("path");
const debugLogger = require("./debugLogger");

// This build has no accounts, so there is never a bearer token. The generation
// stays: writes and windows still name the scope they were made under. A token
// an earlier build stored is never read; Reset app data deletes it.
let generation = 0;
let erasingDevice = false;

const get = () => null;
const getState = () => ({ token: null, generation });

// Device erase closes SQLite and requires a relaunch, so it runs once.
function beginDeviceErase(expectedGeneration) {
  if (erasingDevice || generation !== expectedGeneration) return false;
  erasingDevice = true;
  return true;
}

function clear() {
  let success = true;
  try {
    fs.rmSync(path.join(app.getPath("userData"), "auth-token.bin"), { force: true });
  } catch (error) {
    success = false;
    debugLogger.error("Could not delete the stored sign-in token", { error: error?.message });
  }
  generation += 1;
  return { success, ...getState() };
}

module.exports = { get, getState, beginDeviceErase, clear };
