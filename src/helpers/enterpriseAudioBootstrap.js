const fs = require("node:fs/promises");
const path = require("node:path");

const BOOTSTRAP_NAME = "enterprise-audio-bootstrap.json";

// Earlier builds could leave a claimed credential file behind; Reset app data
// and an offboarding wipe remove it.
async function removeClaimedBootstraps(directory) {
  const names = await fs.readdir(directory).catch(() => []);
  await Promise.all(
    names
      .filter((name) => name.startsWith(`${BOOTSTRAP_NAME}.`) && name.endsWith(".importing"))
      .map((name) => fs.rm(path.join(directory, name), { force: true }))
  );
}

module.exports = { removeClaimedBootstraps };
