const { ORIGIN, FEED_URL, ALLOWED_PATHS, LOGIN_PATH } = require("./privateFeedConfig");
const {
  updateFeedError,
  requestUrl,
  refusedRequestError,
  normalizeFeedToken,
} = require("./updateFeedCommon");

// Keeps the access token and the update itself on the release routes: a manifest may
// name absolute URLs, and a private repository redirects to a login page.
function assertUpdateRequestAllowed(options) {
  const url = requestUrl(options);
  if (url.origin === ORIGIN) {
    if (ALLOWED_PATHS.some((prefix) => url.pathname.startsWith(prefix))) return;
    if (url.pathname === LOGIN_PATH) {
      throw updateFeedError(
        "UPDATE_FEED_AUTH_REJECTED",
        "The update server did not accept this device's access token."
      );
    }
  }
  throw refusedRequestError(url);
}

function updateFeedHeaders(token) {
  const value = normalizeFeedToken(token);
  if (!value) {
    throw updateFeedError(
      "UPDATE_FEED_AUTH_REQUIRED",
      "No access token for the private update server is set up on this device."
    );
  }
  return { Authorization: `token ${value}` };
}

module.exports = {
  UPDATE_FEED_URL: FEED_URL,
  assertUpdateRequestAllowed,
  updateFeedHeaders,
};
