const semver = require("semver");
const { Provider, parseUpdateInfo } = require("electron-updater/out/providers/Provider");
const { UPDATE_FEED_URL, RELEASES_API } = require("./publicUpdateFeed");
const { updateFeedError } = require("./updateFeedCommon");
const identity = require("./windowsIdentity");

const STABLE = /^\d+\.\d+\.\d+$/;
const BETA = /^\d+\.\d+\.\d+-beta\.\d+$/;
const versionedFeed = (version) =>
  `https://github.com/SlixX95/PassiFlow/releases/download/v${version}`;

function invalidRelease() {
  return updateFeedError("UPDATE_FEED_INVALID", "Invalid PassiFlow release metadata.");
}

// A beta user also receives a newer stable release, including the final release
// of the version they tested. Never treat a draft, RC or nightly as a beta.
function newerBeta(releases, stable) {
  if (!Array.isArray(releases)) throw invalidRelease();
  let highest = stable;
  for (const release of releases) {
    if (release?.draft !== false || release.prerelease !== true) continue;
    const tag = release.tag_name;
    if (typeof tag !== "string" || !tag.startsWith("v")) continue;
    const version = tag.slice(1);
    if (BETA.test(version) && semver.valid(version) && semver.gt(version, highest))
      highest = version;
  }
  return highest === stable ? null : highest;
}

function validateManifest(info, expectedVersion = null, build = identity) {
  const version = info?.version;
  if (
    typeof version !== "string" ||
    !semver.valid(version) ||
    (expectedVersion ? version !== expectedVersion || !BETA.test(version) : !STABLE.test(version))
  ) {
    throw invalidRelease();
  }
  const name = `${build.installer}-${version}.exe`;
  const file = info.files?.[0];
  if (
    !Array.isArray(info.files) ||
    info.files.length !== 1 ||
    file?.url !== name ||
    !Number.isSafeInteger(file.size) ||
    file.size <= 0 ||
    info.path !== name ||
    typeof file.sha512 !== "string" ||
    !/^[A-Za-z0-9+/]{86}==$/.test(file.sha512) ||
    file.sha512 !== info.sha512
  )
    throw invalidRelease();
  // Rebuild only the fields needed by NSIS. In particular no web installer,
  // alternate URLs, staging percentage or installer flags come from the feed.
  return {
    version,
    files: [{ url: name, sha512: file.sha512, size: file.size }],
    path: name,
    sha512: file.sha512,
    releaseDate: typeof info.releaseDate === "string" ? info.releaseDate : undefined,
    releaseNotes:
      typeof info.releaseNotes === "string" ? info.releaseNotes.slice(0, 32000) : undefined,
  };
}

class GitHubReleaseProvider extends Provider {
  constructor(options, updater, runtime) {
    super(runtime);
    // The updater may use its own copy of semver; compare strings across versions.
    this.currentVersion = updater?.currentVersion?.version;
    this.includeBeta = options.channel === "beta";
  }

  async manifest(beta = null) {
    const filename = `${identity.manifest}.yml`;
    const url = new URL(`${beta ? versionedFeed(beta) : UPDATE_FEED_URL}/${filename}`);
    const raw = await this.httpRequest(url, { "Cache-Control": "no-cache" }).catch((error) => {
      if (error?.statusCode === 404)
        throw updateFeedError("UPDATE_FEED_NOT_FOUND", "Release manifest not found.");
      throw error;
    });
    if (typeof raw !== "string" || raw.length > 65536) throw invalidRelease();
    try {
      return validateManifest(parseUpdateInfo(raw, filename, url), beta);
    } catch {
      throw invalidRelease();
    }
  }

  async getLatestVersion() {
    const stable = await this.manifest();
    if (!this.includeBeta) return stable;
    try {
      const raw = await this.httpRequest(new URL(RELEASES_API), {
        Accept: "application/vnd.github+json",
      });
      let releases;
      try {
        releases = JSON.parse(raw);
      } catch {
        throw invalidRelease();
      }
      const beta = newerBeta(releases, stable.version);
      return beta ? await this.manifest(beta) : stable;
    } catch (error) {
      // A GitHub API rate limit should not strand a user on an old build. Never
      // turn a failed beta check into a misleading "up to date" result.
      if (
        ([403, 429].includes(error?.statusCode) || error?.code === "UPDATE_FEED_NOT_FOUND") &&
        this.currentVersion &&
        semver.gt(stable.version, this.currentVersion)
      )
        return stable;
      throw error;
    }
  }

  resolveFiles(info) {
    const file = info.files[0];
    return [{ url: new URL(`${versionedFeed(info.version)}/${file.url}`), info: file }];
  }
}

module.exports = { GitHubReleaseProvider, newerBeta, validateManifest };
