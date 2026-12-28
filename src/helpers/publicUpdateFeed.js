const { requestUrl, refusedRequestError } = require("./updateFeedCommon");

const UPDATE_FEED_URL = "https://github.com/SlixX95/PassiFlow/releases/latest/download";
const RELEASES_API = "https://api.github.com/repos/SlixX95/PassiFlow/releases?per_page=30";
const RELEASE_FILE =
  /^\/SlixX95\/PassiFlow\/releases\/(?:latest\/download|download\/[\w.+-]+)\/[\w.+-]+$/;
// Where GitHub redirects a release download to, under a signed, short-lived URL.
const ASSET_ORIGIN = "https://release-assets.githubusercontent.com";

// The asset host serves every GitHub repository, so only a redirect may lead there,
// never an address the manifest names.
function assertUpdateRequestAllowed(options, { redirected = false } = {}) {
  const url = requestUrl(options);
  if (url.username || url.password) throw refusedRequestError(url);
  if (!redirected && url.href === RELEASES_API) return;
  if (url.origin === "https://github.com" && RELEASE_FILE.test(url.pathname)) return;
  if (redirected && url.origin === ASSET_ORIGIN) return;
  throw refusedRequestError(url);
}

module.exports = { UPDATE_FEED_URL, RELEASES_API, assertUpdateRequestAllowed };
