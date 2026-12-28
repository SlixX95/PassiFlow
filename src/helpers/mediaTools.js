const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const zlib = require("node:zlib");
const debugLogger = require("./debugLogger");
const { createAbortError } = require("./abortError");
const { renameWithRetry } = require("./renameWithRetry");

const gunzip = promisify(zlib.gunzip);

const MEDIA_TOOLS_DIR = "media-tools";
const CONNECT_TIMEOUT_MS = 30_000;
const STALL_TIMEOUT_MS = 30_000;
const TOTAL_TIMEOUT_MS = 15 * 60_000;
const RETRY_DELAYS_MS = [1_000, 3_000];
const MAX_REDIRECTS = 3;
const ASSET_HOSTS = new Set([
  "release-assets.githubusercontent.com",
  "objects.githubusercontent.com",
]);

// The public Windows build can't redistribute these GPL executables, so each user
// fetches the upstream files. A new version needs new sizes and hashes here.
const MEDIA_TOOLS = {
  "win32-x64": {
    ffmpeg: {
      version: "b6.1.1",
      fileName: "ffmpeg.exe",
      url: "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-win32-x64.gz",
      gzip: {
        size: 29581307,
        sha256: "8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77",
      },
      size: 82797568,
      sha256: "04e1307997530f9cf2fe35cba2ca7e8875ca91da02f89d6c7243df819c94ad00",
    },
    "yt-dlp": {
      version: "2026.07.04",
      fileName: "yt-dlp.exe",
      url: "https://github.com/yt-dlp/yt-dlp/releases/download/2026.07.04/yt-dlp.exe",
      size: 18226085,
      sha256: "52fe3c26dcf71fbdc85b528589020bb0b8e383155cfa81b64dd447bbe35e24b8",
    },
  },
};

function toolError(message, { retryable = false } = {}) {
  return Object.assign(new Error(message), { code: "MEDIA_TOOL_UNAVAILABLE", retryable });
}

function isAllowedDownloadUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  if (ASSET_HOSTS.has(url.hostname)) return true;
  return (
    url.hostname === "github.com" &&
    /^\/[\w.-]+\/[\w.-]+\/releases\/download\/[\w.-]+\/[\w.-]+$/.test(url.pathname)
  );
}

function assertBytes(bytes, { size, sha256 }, name) {
  if (bytes.length !== size || crypto.createHash("sha256").update(bytes).digest("hex") !== sha256) {
    throw toolError(`${name} failed its integrity check`);
  }
}

function openElectronRequest(url) {
  const { net } = require("electron");
  const { getAssetDownloadSession } = require("./downloadUtils");
  const request = net.request({
    url,
    method: "GET",
    redirect: "manual",
    session: getAssetDownloadSession(),
    credentials: "omit",
    useSessionCookies: false,
  });
  // Chromium's defaults would add the app version and the user's languages.
  request.setHeader("User-Agent", "PassiFlow");
  request.setHeader("Accept-Language", "en");
  request.setHeader("Accept-Encoding", "identity");
  return request;
}

function downloadBytes(url, size, { signal, openRequest, connectTimeoutMs, stallTimeoutMs }) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    if (!isAllowedDownloadUrl(url)) return reject(toolError("Download address not allowed"));

    const request = openRequest(url);
    const chunks = [];
    let received = 0;
    let redirects = 0;
    let settled = false;
    let timer;

    const settle = (error, bytes) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      if (!error) return resolve(bytes);
      reject(error);
      try {
        request.abort();
      } catch {}
    };
    const onAbort = () => settle(signal.reason);
    const armTimer = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => settle(toolError("Download stalled", { retryable: true })), ms);
    };

    signal.addEventListener("abort", onAbort, { once: true });
    // Stays attached after settling: abort() can still emit an error.
    request.on("error", (error) =>
      settle(toolError(error.message, { retryable: !/ERR_(CERT|SSL)/.test(error.message) }))
    );
    request.on("redirect", (_status, _method, target) => {
      if (settled) return;
      if (++redirects > MAX_REDIRECTS || !isAllowedDownloadUrl(target)) {
        settle(toolError("Download redirect not allowed"));
        return;
      }
      request.followRedirect();
    });
    request.on("response", (response) => {
      response.on("error", (error) => settle(toolError(error.message, { retryable: true })));
      response.on("aborted", () => settle(toolError("Download interrupted", { retryable: true })));
      if (settled) return;
      const { statusCode } = response;
      if (statusCode !== 200) {
        settle(
          toolError(`Download failed with HTTP ${statusCode}`, {
            retryable: statusCode === 408 || statusCode === 429 || statusCode >= 500,
          })
        );
        return;
      }
      armTimer(stallTimeoutMs);
      response.on("data", (chunk) => {
        if (settled) return;
        received += chunk.length;
        if (received > size) {
          settle(toolError("Download is larger than expected"));
          return;
        }
        chunks.push(chunk);
        armTimer(stallTimeoutMs);
      });
      response.on("end", () => {
        if (received === size) settle(null, Buffer.concat(chunks, size));
        else settle(toolError("Download is incomplete", { retryable: true }));
      });
    });
    armTimer(connectTimeoutMs);
    request.end();
  });
}

const statKey = (stat) =>
  [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].map(String).join(":");

function createMediaTools({
  tools,
  getUserDataPath,
  openRequest = openElectronRequest,
  retryDelaysMs = RETRY_DELAYS_MS,
  connectTimeoutMs = CONNECT_TIMEOUT_MS,
  stallTimeoutMs = STALL_TIMEOUT_MS,
  totalTimeoutMs = TOTAL_TIMEOUT_MS,
}) {
  const flights = new Map();

  const locate = (name) => {
    const tool = tools[name];
    if (!tool) throw toolError(`${name} is not available for this computer`);
    const root = path.join(getUserDataPath(), MEDIA_TOOLS_DIR);
    const directory = path.join(root, `${name}-${tool.version}`);
    return { tool, root, directory, file: path.join(directory, tool.fileName) };
  };

  // lstat, so a link or junction planted at any level of the cache is never followed.
  const isRealDirectory = async (directory) =>
    (await fs.promises.lstat(directory).catch(() => null))?.isDirectory() === true;

  async function isVerified({ tool, root, directory, file }, signal) {
    if (!(await isRealDirectory(root)) || !(await isRealDirectory(directory))) return false;
    const stat = await fs.promises.lstat(file, { bigint: true }).catch(() => null);
    if (!stat?.isFile() || stat.size !== BigInt(tool.size)) return false;
    const key = statKey(stat);
    // A same-size edit can retain every timestamp on Windows. Verify the bytes
    // for every use, even when the file metadata hasn't changed.
    const hash = crypto.createHash("sha256");
    for await (const chunk of fs.createReadStream(file, { signal, highWaterMark: 1 << 20 })) {
      hash.update(chunk);
    }
    if (hash.digest("hex") !== tool.sha256) return false;
    const after = await fs.promises.lstat(file, { bigint: true });
    if (!after.isFile() || statKey(after) !== key) return false;
    return true;
  }

  async function fetchTool(name, tool, signal) {
    const download = tool.gzip ?? tool;
    for (let attempt = 0; ; attempt++) {
      try {
        const bytes = await downloadBytes(tool.url, download.size, {
          signal,
          openRequest,
          connectTimeoutMs,
          stallTimeoutMs,
        });
        assertBytes(bytes, download, name);
        if (!tool.gzip) return bytes;
        const unpacked = await gunzip(bytes, { maxOutputLength: tool.size });
        assertBytes(unpacked, tool, name);
        return unpacked;
      } catch (error) {
        if (signal.aborted || !error.retryable || attempt >= retryDelaysMs.length) throw error;
        debugLogger.warn("Media tool download failed, retrying", { name, error: error.message });
        await new Promise((resolve) => {
          const done = () => {
            clearTimeout(timer);
            signal.removeEventListener("abort", done);
            resolve();
          };
          const timer = setTimeout(done, retryDelaysMs[attempt]);
          signal.addEventListener("abort", done, { once: true });
        });
      }
    }
  }

  async function install(name, location, bytes, signal) {
    const { root, directory, file, tool } = location;
    if (!(await isRealDirectory(root))) {
      await fs.promises.rm(root, { force: true, recursive: true });
      await fs.promises.mkdir(root, { mode: 0o700 });
    }
    // A fresh folder also drops partial files and anything planted beside the executable.
    await fs.promises.rm(directory, { force: true, recursive: true, maxRetries: 3 });
    await fs.promises.mkdir(directory, { mode: 0o700 });
    try {
      const partial = `${file}.${crypto.randomUUID()}.partial`;
      await fs.promises.writeFile(partial, bytes, { flag: "wx", mode: 0o700, flush: true });
      signal.throwIfAborted();
      renameWithRetry(partial, file);
      if (!(await isVerified(location, signal))) {
        throw toolError(`${name} failed its integrity check`);
      }
    } catch (error) {
      await fs.promises
        .rm(directory, { force: true, recursive: true, maxRetries: 3 })
        .catch(() => {});
      throw error;
    }

    for (const entry of await fs.promises.readdir(root).catch(() => [])) {
      if (entry.startsWith(`${name}-`) && entry !== `${name}-${tool.version}`) {
        await fs.promises
          .rm(path.join(root, entry), { force: true, recursive: true })
          .catch(() => {});
      }
    }
  }

  async function prepare(name, signal) {
    const location = locate(name);
    if (await isVerified(location, signal)) return location.file;
    debugLogger.info("Downloading media tool", { name, version: location.tool.version });
    await install(name, location, await fetchTool(name, location.tool, signal), signal);
    debugLogger.info("Media tool ready", { name });
    return location.file;
  }

  function startFlight(name) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(toolError("Download timed out")),
      totalTimeoutMs
    );
    const flight = { controller, waiting: 0 };
    flight.promise = prepare(name, controller.signal)
      .catch((error) => {
        const cause = controller.signal.aborted ? controller.signal.reason : error;
        if (cause.name === "AbortError") throw cause;
        debugLogger.error("Media tool unavailable", { name, error: cause.message });
        throw toolError(`Could not prepare ${name}: ${cause.message}`);
      })
      .finally(() => {
        clearTimeout(timer);
        flights.delete(name);
      });
    flights.set(name, flight);
    return flight;
  }

  // Callers share one download; it stops only when the last of them cancels.
  async function ensure(name, { signal } = {}) {
    if (signal?.aborted) throw createAbortError();
    // A download everyone cancelled is still cleaning up its folder.
    while (flights.get(name)?.controller.signal.aborted) {
      await flights.get(name).promise.catch(() => {});
    }
    if (signal?.aborted) throw createAbortError();
    const flight = flights.get(name) ?? startFlight(name);
    flight.waiting++;
    let onAbort;
    try {
      if (!signal) return await flight.promise;
      const cancelled = new Promise((_resolve, reject) => {
        onAbort = () => reject(createAbortError());
        signal.addEventListener("abort", onAbort, { once: true });
      });
      return await Promise.race([flight.promise, cancelled]);
    } finally {
      if (onAbort) signal.removeEventListener("abort", onAbort);
      if (--flight.waiting === 0 && flights.get(name) === flight) {
        flight.promise.catch(() => {});
        flight.controller.abort(createAbortError());
      }
    }
  }

  // For status displays only: nothing may run this path without ensure().
  function installedPath(name) {
    const { file } = locate(name);
    return fs.existsSync(file) ? file : null;
  }

  return { ensure, installedPath };
}

const platformTools = () => MEDIA_TOOLS[`${process.platform}-${process.arch}`];

function downloadsMediaTools() {
  return require("../../package.json").passiflowPublic === true && Boolean(platformTools());
}

let shared = null;
function getShared() {
  shared ??= createMediaTools({
    tools: platformTools(),
    getUserDataPath: () => fs.realpathSync(require("electron").app.getPath("userData")),
  });
  return shared;
}

module.exports = {
  MEDIA_TOOLS,
  createMediaTools,
  downloadsMediaTools,
  ensureMediaTool: (name, options) => getShared().ensure(name, options),
  installedMediaToolPath: (name) => getShared().installedPath(name),
  isAllowedDownloadUrl,
};
