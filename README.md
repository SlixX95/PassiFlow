# PassiFlow

PassiFlow is a desktop dictation app: press a hotkey, speak, and the text is typed where your cursor is. It transcribes on your computer, or through a speech provider with your own API key.

[Download PassiFlow for Windows x64](https://github.com/SlixX95/PassiFlow/releases/latest) and run the `PassiFlow-Setup-…exe` installer. Choose a local model or configure your own provider. An external provider receives the audio or text you send to it and may charge for use. You do not need a PassiFlow account or a GitHub token.

## First use

Select your microphone, transcription provider and hotkey in Settings. Text cleanup is optional. OpenAI Fast mode is a separate, opt-in setting for each supported model and task and can cost more. Recordings, notes and settings are stored locally. The first operation that needs an audio conversion or a video URL import downloads the required media tool (FFmpeg or yt-dlp) from its upstream GitHub release and checks the pinned digest. Local model downloads also require internet access.

## Updates and trust

In **Settings → System → Updates**, choose **Stable** (default) or **Beta** to try prereleases. Beta also gets newer stable releases. Switching back never downgrades your installation. Automatic downloads are independent of this choice. You can read the changes in the app before you install an update.

Use the regular `PassiFlow-Setup` for new installations. `PassiFlow-Classic-Setup` is only for in-place upgrades of earlier installations using the original OpenWhispr profile. It shares the OpenWhispr installer identity. Do not mix installers or use Classic to change channels.

Official installers use a self-signed code-signing certificate. Windows may show an unknown-publisher warning. Compare the SHA-256 of your download with the release notes before opening it. Do not install a root certificate or turn off Windows protections. The app checks for GitHub releases and verifies update packages against the pinned signing certificate; automatic downloads can be changed under **Settings → System**. Updates send requests to GitHub and its release asset servers.

## Windows Sandbox Startup Error

If Windows cannot load the interface after installation, try the built-in permission repair if offered or reinstall from Releases. Keep the sandbox enabled. For managed devices ask your administrator whether the app is allowed. If reporting an issue, include the app version and error code, not transcripts, keys or your full logs.

## Build on Windows

You need:

- Windows 10 or 11 (x64)
- [Node.js 24](https://nodejs.org)
- Git
- Visual Studio Build Tools with the "Desktop development with C++" workload

```powershell
git clone https://github.com/SlixX95/PassiFlow.git
cd PassiFlow
npm ci
npm run build:win
```

The installer is written to `dist`. The build downloads third-party runtimes such as whisper.cpp, llama.cpp and sherpa-onnx, so it needs an internet connection.

A build you make yourself is not signed, so Windows SmartScreen may warn when you run it.

To run the app from source, use `npm run dev`.

## License

PassiFlow is a modified version of [OpenWhispr](https://github.com/OpenWhispr/openwhispr) and is released under the [MIT License](LICENSE). It is not affiliated with or endorsed by the OpenWhispr team.

Bundled third-party material keeps its own license. See [third-party notices](THIRD_PARTY_NOTICES.md) and the installer’s `resources/licenses` folder. Downloadable models have separate license terms, including use restrictions for Supertonic 3.

- Noto Sans: [SIL Open Font License 1.1](src/assets/fonts/NotoSans-OFL.txt)
- Lucide icons: [license](src/components/icons/LICENSE-lucide.txt)
- Supertonic 3: [license](src/assets/licenses/supertonic-3-LICENSE.txt)
- MediaRemote Adapter: [license](resources/mediaremote-adapter/LICENSE)
- Product names and logos belong to their owners.
