const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

// Read before the first startup check, even for a login launch with no settings window.
function channelStore(directory) {
  const file = path.join(directory, "update-channel");
  return {
    read() {
      try {
        return fs.readFileSync(file, "utf8") === "beta" ? "beta" : "stable";
      } catch {
        return "stable";
      }
    },
    write(channel) {
      if (channel !== "stable" && channel !== "beta") throw new Error("Invalid update channel");
      const tmp = `${file}.${randomUUID()}.tmp`;
      const fd = fs.openSync(tmp, "wx", 0o600);
      try {
        try {
          fs.writeFileSync(fd, channel);
          fs.fsyncSync(fd);
        } finally {
          fs.closeSync(fd);
        }
        fs.renameSync(tmp, file);
      } finally {
        fs.rmSync(tmp, { force: true });
      }
    },
  };
}

module.exports = { channelStore };
