!macro customHeader
  ManifestDPIAware true
  ; Bind the installer identity to the signed version resource, not its download name.
  VIAddVersionKey /LANG=1033 Comments "${APP_ID}"
!macroend

; The bundled sherpa-onnx server (local Parakeet transcription) only serves
; this app over 127.0.0.1, but the upstream binary has no loopback-only bind
; option, so its wildcard listener triggers a Windows Firewall prompt. A
; scoped inbound BLOCK rule suppresses the prompt and closes the port to the
; network; loopback is never filtered, so transcription is unaffected.
; netsh needs elevation — per-user installs skip this silently.
!if "${APP_ID}" == "io.github.slixx95.passiflow"
  !define SHERPA_FIREWALL_RULE "PassiFlow Local Transcription Server (sherpa-onnx)"
!else
  !define SHERPA_FIREWALL_RULE "OpenWhispr Local Transcription Server (sherpa-onnx)"
!endif

; Electron writes the launch-at-login entry itself, so nothing in the generated
; uninstaller knows to remove it, and Windows keeps listing a startup item that
; points at a deleted executable. The Run value is named after the
; AppUserModelId main.js sets, which appends the release channel for non-
; production builds (keep in sync with windowsIdentity.js and VALID_CHANNELS
; in main.js). Disabling an item leaves a second value behind under StartupApproved,
; so both have to go.
!define OW_RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define OW_STARTUP_APPROVED_KEY "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"

; Chromium's sandboxed processes (renderer, GPU, network service) read the
; app's files with an AppContainer token, which needs ALL RESTRICTED APPLICATION
; PACKAGES (S-1-15-2-2) to have read access. Program Files grants it; a per-user
; install under %LOCALAPPDATA%\Programs inherits that folder's ACL, which often
; doesn't, and AppContainer SIDs other apps leave there break the sandbox's
; token. The sandboxed processes then die before the first window loads, and
; startup fails with ERR_FAILED (-2) (#2555). Electron asks installers to add
; this grant (electron/electron#49143). An update deletes and recreates
; $INSTDIR, so it runs on updates too, never behind isUpdated. The SID form
; works on every Windows language, and (OI)(CI) makes everything already
; extracted inherit it. Keep in sync with RESTRICTED_APP_PACKAGES_GRANT in
; src/helpers/windowsSandboxStartup.js.
!define OW_RESTRICTED_APP_PACKAGES_GRANT "*S-1-15-2-2:(OI)(CI)(RX)"

!macro DeleteAutoStartEntry NAME
  DeleteRegValue HKCU "${OW_RUN_KEY}" "${NAME}"
  DeleteRegValue HKCU "${OW_STARTUP_APPROVED_KEY}" "${NAME}"
!macroend

!macro customInit
  !if "${APP_ID}" == "com.gizmolabs.openwhispr"
    Var /GLOBAL previousInstallDir
    ReadRegStr $previousInstallDir HKCU "${INSTALL_REGISTRY_KEY}" "InstallLocation"
  !endif
!macroend

!macro customInstall
  ; Match the original installer path, even if the new folder changed. Do not
  ; touch StartupApproved: Task Manager may have disabled this exact entry.
  !if "${APP_ID}" == "com.gizmolabs.openwhispr"
    ReadRegStr $0 HKCU "${OW_RUN_KEY}" "${APP_ID}"
    ${If} $previousInstallDir != ""
    ${AndIf} $0 == '"$previousInstallDir\OpenWhispr.exe" --hidden'
    ${AndIf} $installMode == "CurrentUser"
      WriteRegStr HKCU "${OW_RUN_KEY}" "${APP_ID}" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hidden'
    ${EndIf}
  !endif
  nsExec::ExecToLog '"$SYSDIR\icacls.exe" "$INSTDIR" /grant "${OW_RESTRICTED_APP_PACKAGES_GRANT}" /Q'
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${SHERPA_FIREWALL_RULE}"'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="${SHERPA_FIREWALL_RULE}" dir=in action=block program="$INSTDIR\resources\bin\sherpa-onnx-ws-win32-x64.exe" enable=yes profile=any'
!macroend

!macro customUnInstall
  ; Guarded by isUpdated so an in-place update does not silently turn launch at
  ; login off for a user who had enabled it.
  ${ifNot} ${isUpdated}
    !insertmacro DeleteAutoStartEntry "${APP_ID}"
    !insertmacro DeleteAutoStartEntry "${APP_ID}.staging"
    !insertmacro DeleteAutoStartEntry "${APP_ID}.development"
    nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${SHERPA_FIREWALL_RULE}"'
    ; Model caches can be shared across installations. Only in-app management
    ; may remove them, never an uninstall or a channel transition.
  ${endIf}
!macroend
