# Third-party notices

PassiFlow is a modified version of [OpenWhispr](https://github.com/OpenWhispr/openwhispr), Copyright (c) 2024 OpenWhispr Team, under the [MIT License](LICENSE). It is not affiliated with or endorsed by the OpenWhispr team. The parts below keep their own licenses; the MIT License does not replace them.

## Where the license texts are

- Installed app: the `licenses` folder in its resources directory. `npm-packages.txt` covers the npm packages, `components.txt` and `components/` cover native programs, models and data.
- Source: [`resources/licenses`](resources/licenses). [`components.json`](resources/licenses/components.json) names the exact version, source and SHA-256 of every text.
- Electron and Chromium: `LICENSES.chromium.html`, beside the Windows executable or in `licenses`.

`node scripts/generate-distribution-notices.cjs` writes the folder for a build. It stops on a package that differs from the lock file, a missing text or an open point listed below.

## Programs under the GPL

Public PassiFlow installers contain neither program. The app uses copies downloaded from their publishers. Installers of the private channel include both.

PassiFlow starts them as separate programs and does not link to them. You may run, study, change and share them under the [GNU General Public License, version 3](resources/licenses/ffmpeg-GPL-3.0.txt) or later. They come without any warranty. Nothing in PassiFlow's terms limits those rights, and you may modify and build the tools yourself. The public app only runs downloads matching its published checksums.

### FFmpeg

|                   | Windows x64                                                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Build             | `6.1.1-essentials_build-www.gyan.dev`, from [ffmpeg-static b6.1.1](https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1), unmodified |
| SHA-256           | `04e1307997530f9cf2fe35cba2ca7e8875ca91da02f89d6c7243df819c94ad00`                                                                              |
| FFmpeg source     | [commit `e38092ef9395`](https://github.com/FFmpeg/FFmpeg/tree/e38092ef9395d7049f871ef4d5411eb410e283e0)                                         |
| Libraries, config | [`ffmpeg-build-configuration.txt`](resources/licenses/ffmpeg-build-configuration.txt)                                                           |

### yt-dlp

|                | Windows x64                                                                                                                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build          | [2026.07.04](https://github.com/yt-dlp/yt-dlp/releases/tag/2026.07.04), unmodified                                                                                                                                                      |
| SHA-256        | `52fe3c26dcf71fbdc85b528589020bb0b8e383155cfa81b64dd447bbe35e24b8`                                                                                                                                                                      |
| yt-dlp source  | [`yt-dlp.tar.gz`](https://github.com/yt-dlp/yt-dlp/releases/download/2026.07.04/yt-dlp.tar.gz), SHA-256 `31c32457d1a573a341bb0929386c624fe47339a5338829e6e9c9454bdfa7397a`                                                              |
| Build scripts  | [`bundle`](https://github.com/yt-dlp/yt-dlp/tree/fdec00e0bf530dc6c3cc7b1dd780e95d9ae460e9/bundle), with every Python package and its hash in `bundle/requirements`                                                                      |
| Mutagen (GPL)  | [`mutagen-1.48.1.tar.gz`](https://files.pythonhosted.org/packages/df/70/1675da133ea92227da41bf5b24e1c66be597ff736a1533ade41da986852f/mutagen-1.48.1.tar.gz), SHA-256 `8f95637ab9f6f305cec6bd1294e197debe207998e3e068596563c74f86b0a173` |
| Python         | [3.10.11](https://www.python.org/downloads/release/python-31011/)                                                                                                                                                                       |
| Other licenses | [`yt-dlp-THIRD_PARTY_LICENSES.txt`](resources/licenses/yt-dlp-THIRD_PARTY_LICENSES.txt) and [OpenSSL 1.1.1](resources/licenses/yt-dlp-openssl-1.1.1-LICENSE.txt)                                                                        |

yt-dlp itself is released into the public domain under the Unlicense. The standalone executable is under GPL-3.0-or-later as a whole because it contains GPL code.

### Getting the source

Use the links above, which name the exact versions. If one stops working, ask in the [PassiFlow repository](https://github.com/SlixX95/PassiFlow/issues).

Whoever passes on an installer that includes these programs must keep the complete corresponding source available for as long as the installer is offered. Links alone don't yet cover every library in the FFmpeg build; see [Open points](#open-points).

## Native programs and libraries

| Component                           | Version           | License                         |
| ----------------------------------- | ----------------- | ------------------------------- |
| Electron, with Chromium and Node.js | 43.8.3            | MIT, BSD, LGPL and others       |
| whisper.cpp (OpenWhispr fork)       | 0.0.12            | MIT                             |
| llama.cpp, with its web interface   | b12110            | MIT and others                  |
| BoringSSL                           | 0.20261020.0      | Apache-2.0, ISC, OpenSSL        |
| LLVM OpenMP                         | with llama.cpp    | Apache-2.0 with LLVM exception  |
| sherpa-onnx, without text-to-speech | 1.13.8            | Apache-2.0                      |
| Eigen                               | 5.0.1             | MPL-2.0 and others              |
| ONNX Runtime                        | 1.27.0 and 1.28.2 | MIT                             |
| DirectML                            | 1.15.4            | Microsoft terms                 |
| DirectX Shader Compiler             | 1.8.2502          | NCSA, MIT; Microsoft for `dxil` |
| Qdrant, with its Rust crates        | 1.20.1            | Apache-2.0 and others           |
| WebRTC audio processing             | `08f235e`         | BSD-3-Clause and others         |
| Abseil                              | `9ac7062`         | Apache-2.0                      |
| FluidAudio (macOS, modified)        | 0.18.5            | Apache-2.0                      |
| MediaRemote Adapter (macOS)         | 0.7.6             | BSD-3-Clause                    |
| Visual C++ runtime                  | with whisper.cpp  | Microsoft redistributable terms |
| NSIS installer runtime              | 3.0.4.1           | zlib and others                 |

`components.json` has the full list with links to the source. Electron includes FFmpeg as a separate library under the LGPL-2.1 or later; its source is in [Chromium's FFmpeg repository](https://chromium.googlesource.com/chromium/third_party/ffmpeg). The source of components under the MPL-2.0 is at [Eigen 5.0.1](https://gitlab.com/libeigen/eigen/-/archive/5.0.1/eigen-5.0.1.tar.gz) and, for Rust crates, at the addresses in [`qdrant-crates-NOTICES.txt`](resources/licenses/qdrant-crates-NOTICES.txt).

## Models, fonts, icons and data

| Component                                  | License                                                |
| ------------------------------------------ | ------------------------------------------------------ |
| all-MiniLM-L6-v2, 3D-Speaker CAM++         | Apache-2.0                                             |
| pyannote segmentation 3.0, Silero VAD      | MIT                                                    |
| Noto Sans, Inter, Caveat                   | SIL Open Font License 1.1                              |
| Lucide icons, some derived from Feather    | [ISC and MIT](src/components/icons/LICENSE-lucide.txt) |
| Emojibase data, Unicode CLDR               | MIT, Unicode License 3.0                               |
| Smart Turn feature extraction from Pipecat | BSD-2-Clause                                           |

Speech and language models, voices and GPU packages that the app downloads on request come from their publishers under their own terms and are not part of the installer. Supertonic 3 voices have [use restrictions](src/assets/licenses/supertonic-3-LICENSE.txt).

Product names and logos identify the services PassiFlow works with. They belong to their owners and are not covered by the licenses above.

## Open points

The generator refuses a release folder while one of the first three applies. `--allow-unresolved` overrides that for private builds only and records the open points in `inventory.json`.

1. **FFmpeg, private installers:** the static build links about 40 libraries. Its publisher names their versions but does not offer their complete source, and their separate notices are missing.
2. **yt-dlp for Windows, private installers:** the GPL executable contains OpenSSL 1.1.1, whose license is generally held incompatible with the GPL without an exception.
3. **`elevate.exe`:** electron-builder adds it without a license text unless `nsis.packElevateHelper` is `false`. Public builds must turn it off.
4. **`@napi-rs/keyring`:** upstream publishes no lock file for the Rust crates in its native module, so their notices can't be listed exactly.
5. **Incomplete upstream notices:** a few packages declare a license but publish no text. `components.json` marks where a standard text was used, and `qdrant-crates-NOTICES.txt` names each crate even if its text could not be found.
6. **FFmpeg on macOS and Linux:** those builds have not been reviewed, so the generator refuses to include them.
