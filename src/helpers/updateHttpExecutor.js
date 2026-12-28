const { ElectronHttpExecutor } = require("electron-updater/out/electronHttpExecutor");
const { CancellationError } = require("builder-util-runtime");

// electron-updater adds a persistent device ID (x-user-staging-id) to its requests.
const ANONYMOUS_HEADERS = new Set(["accept", "cache-control", "user-agent"]);

class UpdateHttpExecutor extends ElectronHttpExecutor {
  requests = new Map();
  redirects = new WeakSet();
  suspended = false;

  // assertAllowed throws for a request, first or redirected, that must not go out.
  // anonymous sends nothing that identifies the device or the user.
  constructor(proxyLoginCallback, { assertAllowed = null, anonymous = false } = {}) {
    super(proxyLoginCallback);
    this.assertAllowed = assertAllowed;
    this.anonymous = anonymous;
  }

  createRequest(options, callback) {
    this.assertAllowed?.(options, { redirected: this.redirects.has(options) });
    if (this.anonymous && options.headers) {
      options.headers = Object.fromEntries(
        Object.entries(options.headers).filter(([name]) =>
          ANONYMOUS_HEADERS.has(name.toLowerCase())
        )
      );
    }
    const request = super.createRequest(options, (response) => {
      for (const event of ["end", "close", "error", "aborted"]) {
        response.once(event, () => this.requests.delete(request));
      }
      callback(response);
      if (response.readableFlowing === null) response.resume();
    });
    this.requests.set(request, null);
    // Electron can emit request "close" before the response even arrives.
    for (const event of ["error", "abort"]) {
      request.once(event, () => this.requests.delete(request));
    }
    if (this.suspended) request.abort();
    return request;
  }

  addRedirectHandlers(request, options, reject, redirectCount, handler) {
    request.once("redirect", () => this.requests.delete(request));
    super.addRedirectHandlers(request, options, reject, redirectCount, (redirected) => {
      // createRequest would throw inside the event handler, where nothing catches it.
      try {
        this.assertAllowed?.(redirected, { redirected: true });
        this.redirects.add(redirected);
      } catch (error) {
        reject(error);
        return;
      }
      handler(redirected);
    });
  }

  addErrorAndTimeoutHandlers(request, reject, timeout) {
    super.addErrorAndTimeoutHandlers(request, reject, timeout);
    if (this.suspended) {
      this.requests.delete(request);
      reject(new CancellationError());
    } else {
      this.requests.set(request, reject);
    }
  }

  resumeRequests() {
    this.suspended = false;
  }

  abortRequests() {
    this.suspended = true;
    for (const [request, reject] of this.requests) {
      try {
        request.abort();
      } catch (error) {
        console.error("Failed to abort update request:", error);
      }
      reject?.(new CancellationError());
    }
    this.requests.clear();
  }
}

module.exports = UpdateHttpExecutor;
