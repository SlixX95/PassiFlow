const fs = require("node:fs");
const path = require("node:path");

// This build records no product events. Reset app data and an offboarding wipe
// still delete the queue an earlier build left, its temporary files included.
function createFileStore(file, fsImpl = fs) {
  return {
    erase() {
      fsImpl.rmSync(file, { force: true });
      const directory = path.dirname(file);
      const prefix = `${path.basename(file)}.`;
      let entries;
      try {
        entries = fsImpl.readdirSync(directory);
      } catch (error) {
        if (error.code === "ENOENT") return;
        throw error;
      }
      for (const entry of entries) {
        if (entry.startsWith(prefix) && /^\d+\.tmp$/.test(entry.slice(prefix.length))) {
          fsImpl.rmSync(path.join(directory, entry), { force: true });
        }
      }
    },
  };
}

module.exports = { createFileStore };
