// Both signed installers ship the same public source. An in-place upgrade must
// keep its original profile, keyring, login item, tray and NSIS identity together.
function windowsIdentity({ passiflowPublic, passiflowLegacyProfile }) {
  const standard = passiflowPublic === true && passiflowLegacyProfile !== true;
  return {
    standard,
    appId: standard ? "io.github.slixx95.passiflow" : "com.gizmolabs.openwhispr",
    manifest: standard ? "latest" : "legacy",
    installer: standard ? "PassiFlow-Setup" : "PassiFlow-Classic-Setup",
  };
}

module.exports = { windowsIdentity, ...windowsIdentity(require("../../package.json")) };
