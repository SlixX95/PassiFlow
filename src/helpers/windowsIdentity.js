// The last entry is the bridge advertised to Classic clients. Keep older entries for
// recovery only, and append a replacement only after testing interrupted upgrades.
const CLASSIC_TRANSITIONS = Object.freeze(["1.16.0"]);

// Classic identifies the one-time bootstrap, not a second application target.
function windowsIdentity({ passiflowPublic, passiflowLegacyProfile }) {
  const standard = passiflowPublic === true && passiflowLegacyProfile !== true;
  return {
    standard,
    appId: standard ? "io.github.slixx95.passiflow" : "com.gizmolabs.openwhispr",
    manifest: standard ? "latest" : "legacy",
    installer: standard ? "PassiFlow-Setup" : "PassiFlow-Classic-Setup",
  };
}

module.exports = { CLASSIC_TRANSITIONS, windowsIdentity, ...windowsIdentity(require("../../package.json")) };
