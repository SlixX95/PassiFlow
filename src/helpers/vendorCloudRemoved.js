// This build has no OpenWhispr Cloud and no accounts. A saved Cloud selection is
// refused where it would run, so audio or text never moves to a provider the
// user didn't choose. Mirrors services/ai/vendorCloudRemoved.ts.
const VENDOR_CLOUD_REMOVED_CODE = "VENDOR_CLOUD_REMOVED";
const VENDOR_CLOUD_REMOVED_KEY = "common.vendorCloudRemoved";
const MESSAGE = "OpenWhispr Cloud isn't available in this build. Choose another provider.";

function vendorCloudRemovedError(settingsTarget = "speechToText") {
  return Object.assign(new Error(MESSAGE), {
    code: VENDOR_CLOUD_REMOVED_CODE,
    messageKey: VENDOR_CLOUD_REMOVED_KEY,
    settingsTarget,
  });
}

function vendorCloudRemovedFailure(settingsTarget = "speechToText") {
  return {
    success: false,
    error: MESSAGE,
    code: VENDOR_CLOUD_REMOVED_CODE,
    messageKey: VENDOR_CLOUD_REMOVED_KEY,
    settingsTarget,
  };
}

module.exports = {
  VENDOR_CLOUD_REMOVED_CODE,
  VENDOR_CLOUD_REMOVED_KEY,
  vendorCloudRemovedError,
  vendorCloudRemovedFailure,
};
