const path = require("node:path");

// A product rename must not separate the Chromium profile (including Local State
// and encrypted storage) from its database. Explicit user-data-dir overrides are
// used by isolated installer tests; keep every store inside the same override.
function configureWindowsProfile(app, publicBuild) {
  const override = app.commandLine.getSwitchValue("user-data-dir");
  const profile = override
    ? path.resolve(override)
    : path.join(app.getPath("appData"), publicBuild ? "PassiFlow" : "open-whispr");
  app.setPath("userData", profile);
  app.setPath("sessionData", profile);
}

module.exports = { configureWindowsProfile };
