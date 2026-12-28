function updateFeedError(code, message) {
  return Object.assign(new Error(message), { code });
}

function requestUrl({ protocol = "https:", hostname, port, path = "/" }) {
  return new URL(path, `${protocol}//${hostname}${port ? `:${port}` : ""}`);
}

function refusedRequestError(url) {
  return updateFeedError(
    "UPDATE_FEED_URL_REFUSED",
    `Refused an update request outside the release feed: ${url.origin}${url.pathname}`
  );
}

// An error thrown across IPC loses its code.
function updateFeedFailure(error) {
  let code = error?.code;
  if (code === "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND") code = "UPDATE_FEED_NOT_FOUND";
  if (typeof code !== "string" || !/^UPDATE_(FEED|SIGNATURE)_/.test(code)) return null;
  return { success: false, code, message: error.message };
}

// NsisUpdater installs without any signature check when app-update.yml names no
// publisher, which is what an unsigned Windows build ships.
async function assertWindowsPublisherConfigured(autoUpdater) {
  const config = await autoUpdater.configOnDisk?.value;
  const publishers = [config?.publisherName].flat();
  const named = publishers.every((name) => typeof name === "string" && name.trim());
  if (publishers.length > 0 && named) return;
  throw updateFeedError(
    "UPDATE_SIGNATURE_UNCONFIGURED",
    "This build names no trusted publisher, so updates can't be verified."
  );
}

module.exports = {
  updateFeedError,
  requestUrl,
  refusedRequestError,
  updateFeedFailure,
  assertWindowsPublisherConfigured,
};
