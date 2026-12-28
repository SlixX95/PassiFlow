const fs = require("node:fs/promises");
const { verifyEnvelope, MAX_ENVELOPE_BYTES } = require("../models/registryEnvelope.cjs");
const { validateManifest, acceptCatalog } = require("../models/registrySchema.cjs");

// A profile upgraded from upstream may reference a model added between releases.
// Keep that selection pending rather than overwriting it. Never install cache data.
async function hasNewerCatalog(file, trustedKeys, version) {
  let handle;
  try {
    handle = await fs.open(file, "r");
    const buffer = Buffer.alloc(MAX_ENVELOPE_BYTES + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > MAX_ENVELOPE_BYTES) return true;
    const manifest = validateManifest(verifyEnvelope(buffer.subarray(0, bytesRead), trustedKeys));
    return manifest.manifestVersion > version;
  } catch (error) {
    return error.code !== "ENOENT";
  } finally {
    await handle?.close();
  }
}

function createRegistryLoader({
  cachePath,
  bundledSnapshot,
  trustedKeys,
  appVersion,
  applySnapshot,
}) {
  const snapshot = {
    data: acceptCatalog(bundledSnapshot.data, bundledSnapshot.data, appVersion),
    manifestVersion: bundledSnapshot.manifestVersion,
  };
  let stopped = false;
  let started = false;
  async function start() {
    if (started || stopped) return;
    started = true;
    const pending =
      (await hasNewerCatalog(cachePath, trustedKeys, snapshot.manifestVersion)) ||
      (await hasNewerCatalog(`${cachePath}.backup`, trustedKeys, snapshot.manifestVersion));
    if (!stopped) applySnapshot({ ...snapshot, pending });
  }
  return {
    start,
    stop() {
      stopped = true;
    },
    getSnapshot: () => structuredClone(snapshot),
  };
}

module.exports = { createRegistryLoader };
