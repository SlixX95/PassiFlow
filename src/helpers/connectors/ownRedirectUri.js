const VENDOR_HOST = "openwhispr.com";

// Slack and Linear only redirect to a registered HTTPS address, so the
// loopback server needs a relay in front of it that forwards the browser by
// the port in state (v1.<port>.<nonce>). This app ships none: whoever
// registers the OAuth app names their own. Anything unusable is null, and the
// connector then reports that it isn't configured. The original vendor's
// hosts are refused, since a sign-in code must never pass through them.
function ownRedirectUri(value) {
  if (typeof value !== "string" || !value) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/\.+$/, "");
  return host === VENDOR_HOST || host.endsWith(`.${VENDOR_HOST}`) ? null : value;
}

module.exports = { ownRedirectUri };
