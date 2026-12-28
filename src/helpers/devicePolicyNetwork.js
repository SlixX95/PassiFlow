function isLoopback(url) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname.toLowerCase());
}

function devicePolicyNetworkAllowed(snapshot, target) {
  let url;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol) || isLoopback(url)) return true;
  if (!snapshot.deviceReady || snapshot.code === "DEVICE_POLICY_INVALID" || snapshot.localOnly)
    return false;
  // A device policy that can't be met (it requires a sign-in) keeps the app off the network.
  return !(snapshot.status === "error" && snapshot.deviceManaged);
}

function installManagedNetworkGuard({ app, session, isAllowed }) {
  const assetSession = require("./downloadUtils").getAssetDownloadSession();
  const updateSession = session.fromPartition("electron-updater", { cache: false });
  const sessions = new Set();
  const guard = (target) => {
    if (target === assetSession || target === updateSession) return;
    sessions.add(target);
    const filter = { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] };
    target.webRequest.onBeforeRequest(filter, (details, callback) =>
      callback({ cancel: !isAllowed(details.url) })
    );
    target.webRequest.onHeadersReceived(filter, (details, callback) =>
      callback({ cancel: !isAllowed(details.url) })
    );
  };
  guard(session.defaultSession);
  app.on("session-created", guard);
  return () => {
    app.removeListener("session-created", guard);
    for (const target of sessions) {
      target.webRequest.onBeforeRequest(null);
      target.webRequest.onHeadersReceived(null);
    }
  };
}

module.exports = { devicePolicyNetworkAllowed, installManagedNetworkGuard };
