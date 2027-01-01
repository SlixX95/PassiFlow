; One-time move from PassiFlow Classic (com.gizmolabs.openwhispr) to the one
; maintained PassiFlow app. Classic's updater accepts only an installer with
; Classic's name, app ID and signer. This is that installer, but it contains the
; finished Standard installer instead of a second app.
;
; electron-builder compiles it through nsis.script, see scripts/build-classic-transition.mjs.
; APP_ID and APP_GUID are Classic's. The generated include defines STANDARD_*
; and TRANSITION_SIGNER_SHA256, and the macro KnownTransition: 1 if a version is in
; CLASSIC_TRANSITIONS of windowsIdentity.js, up to this one.
;
; Neither profile is ever changed here. Classic stays installed until Standard has
; imported its profile and the new shortcuts and login item are verified.
;
; A journal in the registry says what an interrupted run owns:
;   prepared   Standard's folder is chosen; Standard is not installed
;   importing  the marker was written; only the importer can tell whether the
;              profile was committed
;   imported   Standard holds the profile
; A marker file, folder or Standard installation without it belongs to somebody else.
;
; From `imported` on, Standard owns the data, even if its installation is damaged:
; nothing is rolled back and nothing is pointed at Classic again. If Classic is used
; after that, only the importer decides. It repeats an import that was never opened and
; refuses one that was.
;
; While the marker exists, Standard refuses a normal start, so it can't open a fresh
; profile before the import. The marker is therefore older than the installation. Only
; the importer removes it, and this script never writes it a second time.
;
; Exit codes: 10 already running. 20-41 this script, before or after the import.
; 50-63 only after it. 53: Classic has data that Standard
; lacks and that can't be imported any more, so the user has to choose.
; 101-199: the importer's own exit code plus 100.
; Running this installer again continues from the journal.
;
; If only Classic's removal failed, Standard runs a copy of this installer once with
; --resume-cleanup at its next start. That run starts no app, shows nothing and never
; reinstalls or imports. `Cleanup` in the journal tells Standard what to do:
;   pending  run the copy, if its signature, CopyVersion and CopySha512 are right
;   stopped  nothing: the one retry began, or the user has to choose between profiles
;   done     Classic is gone. Delete the copy if it still has CopySha512, its folder if
;            it is empty, and the journal last; a running program can't delete itself.
;            State, CopyDir, CopyVersion and CopySha512 are still there. A missing copy
;            or folder was deleted by a run that stopped before the journal.
; Exit codes 10, 22 and 70 of such a run mean that it changed nothing. 10 and 22: again at
; the next start. 70: refused.

!include "common.nsh"

Icon "${MUI_ICON}"
RequestExecutionLevel user
ManifestDPIAware true
AutoCloseWindow true
VIAddVersionKey /LANG=1033 Comments "${APP_ID}"

!define CLASSIC_KEY "Software\${APP_GUID}"
!define CLASSIC_UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}"
!define STANDARD_KEY "Software\${STANDARD_GUID}"
!define STANDARD_UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${STANDARD_GUID}"
; Not below Classic's key, which its uninstaller deletes.
!define JOURNAL_KEY "Software\${APP_GUID}-transition"
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define STARTUP_APPROVED_KEY "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"
!define HKCU_HANDLE 0x80000001
!define /math STRING_BYTES ${NSIS_MAX_STRLEN} * 2

!define CLASSIC_PROFILE "$APPDATA\open-whispr"
!define STANDARD_PROFILE "$APPDATA\PassiFlow"
; Beside the profiles, so that it exists before the app creates its own.
!define MARKER "$APPDATA\PassiFlow-classic-transition.json"
!define MARKER_START `{"schema":1,"from":"${APP_ID}","version":"`
!define MARKER_END `"}`
!define MARKER_TEXT `${MARKER_START}${VERSION}${MARKER_END}`
!define DESKTOP_LINK "$DESKTOP\${SHORTCUT_NAME}.lnk"
!define MENU_LINK "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
; The importer committed the profile but could not delete the marker.
!define IMPORT_UNCONFIRMED 29
; Both profiles have changes of their own.
!define IMPORT_CONFLICT 31
; An import is needed, but there is no Classic to prove whose profile it is.
!define IMPORT_UNPROVEN 23
; Written by Standard before its first normal start; the importer replaces nothing then.
!define OPENED_RECORD "${STANDARD_PROFILE}\classic-import-opened"
!define COPY_DIR "$LOCALAPPDATA\PassiFlow-classic-transition"
!define COPY "${COPY_DIR}\PassiFlow-Classic-Setup.exe"

Var quiet
Var resume
Var state
Var ours
Var rootsChecked
Var committed
Var confirmed
Var classicDir
Var classicReal
Var classicHold
Var standardDir
Var standardReal
Var standardReady
Var failCode

!macro Fail CODE
  Push ${CODE}
  Call Stop
!macroend
!define Fail "!insertmacro Fail"

!macro Call1 FUNCTION OUT A
  Push `${A}`
  Call ${FUNCTION}
  Pop ${OUT}
!macroend
!macro Call2 FUNCTION OUT A B
  Push `${A}`
  Push `${B}`
  Call ${FUNCTION}
  Pop ${OUT}
!macroend
!define CanonicalDir "!insertmacro Call1 CanonicalDir"
!define VolumeRoot "!insertmacro Call1 VolumeRoot"
!define IsInside "!insertmacro Call2 IsInside"
!define CheckSigned "!insertmacro Call2 CheckSigned"
!define CreateNewDir "!insertmacro Call1 CreateNewDir"
!define IsEmptyDir "!insertmacro Call1 IsEmptyDir"
!define CopyOver "!insertmacro Call2 CopyOver"
!define LinkTarget "!insertmacro Call1 LinkTarget"
!define PointsTo "!insertmacro Call2 PointsTo"

!macro PointLink OUT LINK DIR AUMI
  Push `${LINK}`
  Push `${DIR}`
  Push `${AUMI}`
  Call PointLink
  Pop ${OUT}
!macroend
!define PointLink "!insertmacro PointLink"

!macro ReadRunEntry STATUS VALUE NAME
  Push `${NAME}`
  Call ReadRunEntry
  Pop ${STATUS}
  Pop ${VALUE}
!macroend
!define ReadRunEntry "!insertmacro ReadRunEntry"

; On disk before the step that relies on it.
!macro Journal NAME VALUE CODE
  WriteRegStr HKCU "${JOURNAL_KEY}" "${NAME}" "${VALUE}"
  ReadRegStr $9 HKCU "${JOURNAL_KEY}" "${NAME}"
  ${If} $9 != "${VALUE}"
    ${Fail} ${CODE}
  ${EndIf}
  Call FlushRegistry
!macroend
!define Journal "!insertmacro Journal"

Function .onInit
  !insertmacro check64BitAndSetRegView
  SetShellVarContext current

  ; The same lock as Classic's own installers.
  System::Call 'kernel32::CreateMutexW(p 0, i 1, w "${APP_GUID}") p .r1 ?e'
  Pop $0
  ${If} $0 = 183
    SetErrorLevel 10
    Quit
  ${EndIf}

  StrCpy $quiet 0
  ${If} ${Silent}
    StrCpy $quiet 1
  ${EndIf}
  SetSilent silent
  StrCpy $resume 0
  ${StdUtils.TestParameter} $0 "resume-cleanup"
  ${If} $0 == "true"
    StrCpy $resume 1
  ${EndIf}
  StrCpy $ours 0
  StrCpy $rootsChecked 0
  StrCpy $committed 0
  StrCpy $confirmed 0
  StrCpy $classicHold ""
  InitPluginsDir
FunctionEnd

; ---- Windows access. test/scripts/harness/nsisSimulator.js replaces these functions.

; The real path of an existing file or folder with a trailing backslash, links and
; short names resolved. Empty if it can't be read.
Function CanonicalDir
  Exch $0
  Push $1
  Push $2
  Push $3
  StrCpy $3 ""
  System::Call 'kernel32::CreateFileW(w r0, i 0, i 7, p 0, i 3, i 0x02000000, p 0) p .r1'
  ${If} $1 <> -1
    System::Call 'kernel32::GetFinalPathNameByHandleW(p r1, w .r3, i ${NSIS_MAX_STRLEN}, i 0) i .r2'
    System::Call 'kernel32::CloseHandle(p r1)'
    ${If} $2 = 0
    ${OrIf} $2 >= ${NSIS_MAX_STRLEN}
      StrCpy $3 ""
    ${Else}
      StrCpy $2 $3 1 -1
      ${If} $2 != "\"
        StrCpy $3 "$3\"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  StrCpy $0 $3
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; 1 if the pinned certificate signed the file, its contents are intact and, when
; given, its Comments name this app ID. Keep in step with pinnedAuthenticode.js.
Function CheckSigned
  Exch $0
  Exch
  Exch $1
  System::Call 'kernel32::SetEnvironmentVariableW(w "PF_CHECK_FILE", w r1)'
  System::Call 'kernel32::SetEnvironmentVariableW(w "PF_CHECK_APP", w r0)'
  System::Call 'kernel32::SetEnvironmentVariableW(w "PF_CHECK_SIGNER", w "${TRANSITION_SIGNER_SHA256}")'
  ; PowerShell 7's module path, inherited from a parent, breaks Windows PowerShell.
  System::Call 'kernel32::SetEnvironmentVariableW(w "PSModulePath", p 0)'
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -InputFormat None -Command "try { $$f=$$env:PF_CHECK_FILE; $$s=Get-AuthenticodeSignature -LiteralPath $$f; $$h=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($$s.SignerCertificate.RawData)).Replace('-',''); $$u=(New-Object ComponentModel.Win32Exception -ArgumentList (-2146762487)).Message; $$ok=($$s.Status -eq 'Valid') -or ($$s.Status -eq 'UnknownError' -and $$s.StatusMessage -ceq $$u); $$c=[Diagnostics.FileVersionInfo]::GetVersionInfo($$f).Comments; if ($$ok -and $$h -ceq $$env:PF_CHECK_SIGNER -and (-not $$env:PF_CHECK_APP -or $$c -ceq $$env:PF_CHECK_APP)) { exit 0 } } catch {}; exit 1"`
  Pop $0
  ${If} $0 == "0"
    StrCpy $0 1
  ${Else}
    StrCpy $0 0
  ${EndIf}
  Pop $1
  Exch $0
FunctionEnd

; Windows refuses write access to a running executable. Opening it changes nothing.
; Leaves 1 on the stack once Classic has exited, 0 after a minute.
Function WaitForClassicExit
  Push $0
  Push $1
  StrCpy $1 0
  ${Do}
    ClearErrors
    FileOpen $0 "$classicDir\${APP_EXECUTABLE_FILENAME}" a
    ${IfNot} ${Errors}
      FileClose $0
      StrCpy $1 1
      ${Break}
    ${EndIf}
    IntOp $1 $1 - 1
    Sleep 500
  ${LoopUntil} $1 <= -120
  ${If} $1 <> 1
    StrCpy $1 0
  ${EndIf}
  StrCpy $0 $1
  Pop $1
  Exch $0
FunctionEnd

; Opens Classic's program for writing, which Windows refuses while it runs, and shares
; it only for deletion. Until ReleaseClassic or the end of this process nobody can start
; it, but its uninstaller can still move it within the volume. Changes nothing. Leaves 1
; once it is held, 0 after ten seconds.
Function HoldClassic
  Push $0
  Push $1
  Push $2
  StrCpy $0 "$classicDir\${APP_EXECUTABLE_FILENAME}"
  StrCpy $2 0
  ${Do}
    System::Call 'kernel32::CreateFileW(w r0, i 0xC0000000, i 4, p 0, i 3, i 0, p 0) p .r1'
    ${If} $1 <> -1
      StrCpy $classicHold $1
      StrCpy $2 1
      ${Break}
    ${EndIf}
    IntOp $2 $2 - 1
    Sleep 500
  ${LoopUntil} $2 <= -20
  ${If} $2 <> 1
    StrCpy $2 0
  ${EndIf}
  StrCpy $0 $2
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

Function ReleaseClassic
  ${If} $classicHold != ""
    System::Call 'kernel32::CloseHandle(p $classicHold)'
    StrCpy $classicHold ""
  ${EndIf}
FunctionEnd

; The root of the volume that holds an existing folder. Empty if it can't be read.
Function VolumeRoot
  Exch $0
  Push $1
  Push $2
  ${CanonicalDir} $0 "$0"
  StrCpy $1 ""
  ${If} $0 != ""
    System::Call 'kernel32::GetVolumePathNameW(w r0, w .r1, i ${NSIS_MAX_STRLEN}) i .r2'
    ${If} $2 = 0
      StrCpy $1 ""
    ${EndIf}
  ${EndIf}
  StrCpy $0 $1
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; Leaves 1 if Classic's uninstaller can tell the two apps apart. It closes apps by path
; only with PowerShell and Get-CimInstance, and otherwise every PassiFlow.exe. The same
; two tests as IS_POWERSHELL_AVAILABLE in electron-builder's
; allowOnlyOneInstallerInstance.nsh, in the environment that the uninstaller inherits.
Function UninstallerKnowsPaths
  Push $0
  System::Call 'kernel32::SetEnvironmentVariableW(w "PSModulePath", p 0)'
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -C "if (Get-Command Get-CimInstance -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"`
  Pop $0
  ${If} $0 == "0"
    nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -C "if ((Get-ExecutionPolicy -Scope Process) -eq 'Restricted') { exit 1 } else { exit 0 }"`
    Pop $0
  ${EndIf}
  ${If} $0 == "0"
    StrCpy $0 1
  ${Else}
    StrCpy $0 0
  ${EndIf}
  Exch $0
FunctionEnd

; 1 only if this call created the folder.
Function CreateNewDir
  Exch $0
  System::Call 'kernel32::CreateDirectoryW(w r0, p 0) i .r0'
  Exch $0
FunctionEnd

Function IsEmptyDir
  Exch $0
  Push $1
  Push $2
  ClearErrors
  FindFirst $1 $2 "$0\*.*"
  ${If} ${Errors}
    StrCpy $0 0
  ${Else}
    StrCpy $0 1
    ${Do}
      ${If} $2 == ""
        ${Break}
      ${EndIf}
      ${If} $2 != "."
      ${AndIf} $2 != ".."
        StrCpy $0 0
        ${Break}
      ${EndIf}
      FindNext $1 $2
    ${Loop}
    FindClose $1
  ${EndIf}
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; Source, destination. 1 if the whole file was copied.
Function CopyOver
  Exch $0
  Exch
  Exch $1
  System::Call 'kernel32::CopyFileW(w r1, w r0, i 0) i .r0'
  ${If} $0 <> 0
    StrCpy $0 1
  ${EndIf}
  Pop $1
  Exch $0
FunctionEnd

; The path a shortcut starts, or empty. IShellLinkW and IPersistFile.
Function LinkTarget
  Exch $0
  Push $1
  Push $2
  Push $3
  Push $4
  StrCpy $4 ""
  System::Call 'ole32::CoCreateInstance(g "{00021401-0000-0000-C000-000000000046}", p 0, i 1, g "{000214F9-0000-0000-C000-000000000046}", *p .r1) i .r3'
  ${If} $3 = 0
    System::Call '$1->0(g "{0000010B-0000-0000-C000-000000000046}", *p .r2) i .r3'
    ${If} $3 = 0
      System::Call '$2->5(w r0, i 0) i .r3'
      ${If} $3 = 0
        System::Call '$1->3(w .r4, i ${NSIS_MAX_STRLEN}, p 0, i 0) i .r3'
        ${If} $3 <> 0
          StrCpy $4 ""
        ${EndIf}
      ${EndIf}
      System::Call '$2->2()'
    ${EndIf}
    System::Call '$1->2()'
  ${EndIf}
  StrCpy $0 $4
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; File, app folder, app ID.
Function NewLink
  Exch $2
  Exch
  Exch $1
  Exch 2
  Exch $0
  ; A shortcut starts its app in the current output folder.
  SetOutPath "$1"
  CreateShortCut "$0" "$1\${APP_EXECUTABLE_FILENAME}" "" "$1\${APP_EXECUTABLE_FILENAME}" 0 "" "" "${APP_DESCRIPTION}"
  WinShell::SetLnkAUMI "$0" "$2"
  SetOutPath "$PLUGINSDIR"
  Pop $0
  Pop $2
  Pop $1
FunctionEnd

; The marker's text. Empty if there is none, "?" if it can't be read as one line.
Function ReadMarker
  Push $0
  Push $1
  Push $2
  Push $3
  ${IfNot} ${FileExists} "${MARKER}"
    StrCpy $0 ""
  ${Else}
    StrCpy $0 "?"
    ClearErrors
    FileOpen $1 "${MARKER}" r
    ${IfNot} ${Errors}
      FileRead $1 $2
      FileSeek $1 0 END $3
      FileClose $1
      StrLen $1 $2
      ${If} $1 > 0
      ${AndIf} $3 = $1
        StrCpy $0 $2
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; Complete or not at all, and never over an existing file. Leaves 1 or 0.
Function CreateMarker
  Push $0
  Push $1
  Push $2
  ClearErrors
  GetTempFileName $0 "$APPDATA"
  FileOpen $1 $0 w
  FileWrite $1 '${MARKER_TEXT}'
  System::Call 'kernel32::FlushFileBuffers(p r1)'
  FileClose $1
  ${If} ${Errors}
    StrCpy $2 0
  ${Else}
    StrCpy $1 "${MARKER}"
    ; Write-through, without permission to replace.
    System::Call 'kernel32::MoveFileExW(w r0, w r1, i 8) i .r2'
    ${If} $2 <> 0
      StrCpy $2 1
    ${EndIf}
  ${EndIf}
  Delete $0
  StrCpy $0 $2
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

Function FlushRegistry
  System::Call 'advapi32::RegFlushKey(p ${HKCU_HANDLE})'
FunctionEnd

; Leaves a status on the stack, and the value below it: 0 read, 2 missing, others
; are errors. Unlike ReadRegStr it reports a value that is too long or not text.
Function ReadRunEntry
  Exch $0
  Push $1
  Push $2
  Push $3
  Push $4
  System::Call 'advapi32::RegGetValueW(p ${HKCU_HANDLE}, w "${RUN_KEY}", w r0, i 0x10000002, *i .r3, w .r1, *i ${STRING_BYTES} r4) i .r2'
  ${If} $2 <> 0
    StrCpy $1 ""
  ${EndIf}
  StrCpy $0 $1
  StrCpy $1 $2
  Pop $4
  Pop $3
  Pop $2
  Exch $1
  Exch
  Exch $0
  Exch
FunctionEnd

; Task Manager records in a binary value that the user turned a login item off.
; Leaves 1 if Standard's value is now the same as Classic's, or both are missing.
Function CopyApproval
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  System::Alloc 64
  Pop $1
  System::Alloc 64
  Pop $2
  StrCpy $0 0
  System::Call 'advapi32::RegGetValueW(p ${HKCU_HANDLE}, w "${STARTUP_APPROVED_KEY}", w "${APP_ID}", i 0xffff, *i .r3, p r1, *i 64 r4) i .r5'
  ${If} $5 = 0
    System::Call 'advapi32::RegSetKeyValueW(p ${HKCU_HANDLE}, w "${STARTUP_APPROVED_KEY}", w "${STANDARD_APP_ID}", i r3, p r1, i r4) i .r5'
    ${If} $5 = 0
      System::Call 'advapi32::RegGetValueW(p ${HKCU_HANDLE}, w "${STARTUP_APPROVED_KEY}", w "${STANDARD_APP_ID}", i 0xffff, *i .r6, p r2, *i 64 r5) i .r0'
      ${If} $0 = 0
      ${AndIf} $5 = $4
      ${AndIf} $6 = $3
        System::Call 'ntdll::RtlCompareMemory(p r1, p r2, p r4) p .r5'
        ${If} $5 = $4
          StrCpy $0 1
        ${EndIf}
      ${Else}
        StrCpy $0 0
      ${EndIf}
    ${EndIf}
  ${ElseIf} $5 = 2
    DeleteRegValue HKCU "${STARTUP_APPROVED_KEY}" "${STANDARD_APP_ID}"
    System::Call 'advapi32::RegGetValueW(p ${HKCU_HANDLE}, w "${STARTUP_APPROVED_KEY}", w "${STANDARD_APP_ID}", i 0xffff, p 0, p 0, p 0) i .r5'
    ${If} $5 = 2
      StrCpy $0 1
    ${EndIf}
  ${EndIf}
  System::Free $1
  System::Free $2
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; ---- Decisions

; "none", "ours" or "other". Ours names this or an earlier reviewed transition.
Function MarkerState
  Push $0
  Push $1
  Push $2
  Call ReadMarker
  Pop $0
  ${If} $0 == ""
    StrCpy $0 "none"
  ${Else}
    StrLen $1 '${MARKER_START}'
    StrCpy $1 $0 "" $1
    StrLen $2 '${MARKER_END}'
    StrCpy $1 $1 -$2
    ${If} $0 S== '${MARKER_START}$1${MARKER_END}'
      !insertmacro KnownTransition $2 $1
    ${Else}
      StrCpy $2 0
    ${EndIf}
    StrCpy $0 "other"
    ${If} $2 = 1
      StrCpy $0 "ours"
    ${EndIf}
  ${EndIf}
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; 1 if the first canonical folder is the second or lies in it.
Function IsInside
  Exch $0
  Exch
  Exch $1
  Push $2
  StrLen $2 $0
  StrCpy $1 $1 $2
  ${If} $1 == $0
    StrCpy $2 1
  ${Else}
    StrCpy $2 0
  ${EndIf}
  StrCpy $0 $2
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; 1 if the shortcut starts the app in this folder.
Function PointsTo
  Exch $0
  Exch
  Exch $1
  Push $2
  StrCpy $0 "$0\${APP_EXECUTABLE_FILENAME}"
  ${LinkTarget} $1 "$1"
  StrCpy $2 0
  ${If} $1 != ""
    ${If} $1 == $0
      StrCpy $2 1
    ${Else}
      ${CanonicalDir} $1 "$1"
      ${CanonicalDir} $0 "$0"
      ${If} $1 != ""
      ${AndIf} $1 == $0
        StrCpy $2 1
      ${EndIf}
    ${EndIf}
  ${EndIf}
  StrCpy $0 $2
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; Link, app folder, app ID. 1 once the link starts that app. Otherwise the previous
; link is still there.
Function PointLink
  Exch $2
  Exch
  Exch $1
  Exch 2
  Exch $0
  Push $3
  Delete "$PLUGINSDIR\new.lnk"
  Delete "$PLUGINSDIR\previous.lnk"
  Push "$PLUGINSDIR\new.lnk"
  Push $1
  Push $2
  Call NewLink
  ${PointsTo} $3 "$PLUGINSDIR\new.lnk" "$1"
  ${If} $3 = 1
  ${AndIf} ${FileExists} "$0"
    ${CopyOver} $3 "$0" "$PLUGINSDIR\previous.lnk"
  ${EndIf}
  ${If} $3 = 1
    ${CopyOver} $3 "$PLUGINSDIR\new.lnk" "$0"
    ${If} $3 = 1
      ${PointsTo} $3 "$0" "$1"
    ${EndIf}
    ${If} $3 <> 1
    ${AndIf} ${FileExists} "$PLUGINSDIR\previous.lnk"
      ${CopyOver} $2 "$PLUGINSDIR\previous.lnk" "$0"
    ${EndIf}
  ${EndIf}
  StrCpy $1 $3
  Pop $3
  ; Below: saved $0, $2, $1.
  StrCpy $0 $1
  Exch
  Pop $2
  Exch
  Pop $1
  Exch $0
FunctionEnd

; 1 if Standard is registered at $standardDir with files from the pinned signer.
Function ValidateStandard
  Push $0
  Push $1
  StrCpy $1 0
  ReadRegStr $0 HKCU "${STANDARD_KEY}" "InstallLocation"
  ${If} $standardDir != ""
  ${AndIf} $0 == $standardDir
    ReadRegStr $0 HKCU "${STANDARD_UNINSTALL_KEY}" "UninstallString"
    ${If} $0 == '"$standardDir\${UNINSTALL_FILENAME}" /currentuser'
      ${CheckSigned} $0 "$standardDir\${APP_EXECUTABLE_FILENAME}" ""
      ${If} $0 = 1
        ${CheckSigned} $1 "$standardDir\${UNINSTALL_FILENAME}" "${STANDARD_APP_ID}"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  StrCpy $0 $1
  Pop $1
  Exch $0
FunctionEnd

; Through Explorer, so the app doesn't inherit this process's environment. Classic
; puts the contents of its .env file there.
!macro StartDetached FILE ARGS
  ${StdUtils.ExecShellAsUser} $0 "${FILE}" "open" "${ARGS}"
!macroend

; Restart only if the updater asked for it, or the user opened this file.
!macro IfRestartWanted
  ${If} ${isForceRun}
  ${OrIf} $quiet = 0
!macroend

; Standard's installer always takes the Start menu link that Classic also uses.
; Leaves 1 once it no longer starts Standard.
Function RestoreMenuLink
  Push $0
  StrCpy $0 0
  ${If} ${FileExists} "${MENU_LINK}"
    ${PointsTo} $0 "${MENU_LINK}" "$standardDir"
  ${EndIf}
  ${If} $0 = 0
  ${AndIf} ${FileExists} "${MENU_LINK}"
    StrCpy $0 1
  ${Else}
    ReadRegStr $0 HKCU "${JOURNAL_KEY}" "HadMenuLink"
    ${If} $0 == "1"
      ${If} ${FileExists} "$PLUGINSDIR\menu.lnk"
        ${CopyOver} $0 "$PLUGINSDIR\menu.lnk" "${MENU_LINK}"
      ${Else}
        ${PointLink} $0 "${MENU_LINK}" "$classicDir" "${APP_ID}"
      ${EndIf}
    ${Else}
      Delete "${MENU_LINK}"
      ${If} ${FileExists} "${MENU_LINK}"
        StrCpy $0 0
      ${Else}
        StrCpy $0 1
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Exch $0
FunctionEnd

; Standard's installer first runs the uninstaller of a registered version, which deletes
; the desktop shortcut whichever app it starts. Recorded before, put back after.
Function SaveDesktopLink
  ${IfNot} ${FileExists} "${DESKTOP_LINK}"
    Return
  ${EndIf}
  ${CopyOver} $0 "${DESKTOP_LINK}" "$PLUGINSDIR\desktop.lnk"
  ${If} $0 <> 1
    ${Fail} 31
  ${EndIf}
  ; For a run that stops in between. A shortcut to something else has only the copy.
  ${PointsTo} $0 "${DESKTOP_LINK}" "$classicDir"
  ${If} $0 = 1
    ${Journal} "DesktopLink" "$classicDir" 31
  ${Else}
    ${PointsTo} $0 "${DESKTOP_LINK}" "$standardDir"
    ${If} $0 = 1
      ${Journal} "DesktopLink" "$standardDir" 31
    ${EndIf}
  ${EndIf}
FunctionEnd

Function RestoreDesktopLink
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "DesktopLink"
  ${IfNot} ${FileExists} "${DESKTOP_LINK}"
    ${If} ${FileExists} "$PLUGINSDIR\desktop.lnk"
      ${CopyOver} $1 "$PLUGINSDIR\desktop.lnk" "${DESKTOP_LINK}"
    ${ElseIf} $0 == ""
      Return
    ${ElseIf} $0 == $classicDir
      ${PointLink} $1 "${DESKTOP_LINK}" "$classicDir" "${APP_ID}"
    ${Else}
      ${PointLink} $1 "${DESKTOP_LINK}" "$standardDir" "${STANDARD_APP_ID}"
    ${EndIf}
  ${EndIf}
  ; Otherwise a shortcut that the user deletes later would come back.
  ${If} ${FileExists} "${DESKTOP_LINK}"
    DeleteRegValue HKCU "${JOURNAL_KEY}" "DesktopLink"
  ${EndIf}
FunctionEnd

Function Stop
  ; Not $R9: the generated flag tests, such as isForceRun, overwrite it.
  Pop $failCode
  ; 22 would promise that the retry hasn't begun.
  ${If} $resume = 1
  ${AndIf} $failCode = 22
    StrCpy $failCode 60
  ${EndIf}
  ${If} $committed = 1
    Call StopAfterImport
  ${Else}
    Call RollBack
  ${EndIf}
  SetErrorLevel $failCode
  Quit
FunctionEnd

; Nothing is undone. Opening an app here could turn an import that can still be
; repeated into two profiles with changes, so Standard starts only once it is known to
; have the latest data and everything starts it. Classic never does.
Function StopAfterImport
  Call RestoreDesktopLink
  ${If} $resume = 1
    Return
  ${EndIf}
  !insertmacro IfRestartWanted
    ${If} $confirmed = 1
      !insertmacro StartDetached "$standardDir\${APP_EXECUTABLE_FILENAME}" "--updated"
      MessageBox MB_OK|MB_ICONEXCLAMATION "Your data is now in the new PassiFlow, but the previous version could not be fully removed (code $failCode).$\r$\n$\r$\nPlease use only the new version."
    ${ElseIf} $failCode = 53
      MessageBox MB_OK|MB_ICONEXCLAMATION "The previous PassiFlow has data that the new one does not have (code 53).$\r$\n$\r$\nThe data of both versions was kept. Please ask for help before you continue."
    ${Else}
      MessageBox MB_OK|MB_ICONEXCLAMATION "PassiFlow could not finish this update (code $failCode).$\r$\n$\r$\nNo data was deleted. Please run this update again before you use PassiFlow."
    ${EndIf}
  ${EndIf}
FunctionEnd

Function RollBack
  ${If} $ours = 1
    Call RestoreDesktopLink
    ${If} ${FileExists} "${STANDARD_PROFILE}"
      ; It may hold a committed import. Everything a retry needs stays.
      Call RestoreMenuLink
      Pop $0
    ${Else}
      Call RemoveStandard
      Call RestoreMenuLink
      Pop $0
      ReadRegStr $2 HKCU "${STANDARD_KEY}" "InstallLocation"
      ; Whatever is left of Standard must stay blocked by the marker.
      ${If} $0 = 1
      ${AndIf} $2 == ""
      ${AndIfNot} ${FileExists} "$standardDir"
        Call ForgetTransition
      ${EndIf}
    ${EndIf}
    ${If} $0 <> 1
      StrCpy $failCode 35
    ${EndIf}
  ${EndIf}

  !insertmacro IfRestartWanted
    ; 20 and 21: no usable Classic. 22: it is still running.
    ${If} $failCode > 22
      !insertmacro StartDetached "$classicDir\${APP_EXECUTABLE_FILENAME}" ""
    ${EndIf}
    MessageBox MB_OK|MB_ICONEXCLAMATION "PassiFlow could not finish this update (code $failCode).$\r$\n$\r$\nYour data has not been changed. You can keep using your current version."
  ${EndIf}
FunctionEnd

; In this order, so that a missing marker is never taken for a consumed one.
Function ForgetTransition
  WriteRegStr HKCU "${JOURNAL_KEY}" "State" "prepared"
  ReadRegStr $1 HKCU "${JOURNAL_KEY}" "State"
  ${If} $1 != "prepared"
    Return
  ${EndIf}
  Call FlushRegistry
  Call MarkerState
  Pop $1
  ${If} $1 == "ours"
    Delete "${MARKER}"
    Call MarkerState
    Pop $1
  ${EndIf}
  ${If} $1 == "none"
    DeleteRegKey HKCU "${JOURNAL_KEY}"
  ${EndIf}
FunctionEnd

; Its uninstaller deletes the whole folder, so only one that this transition created.
; Never deletes recursively itself: what a broken
; installation leaves behind stays for the retry.
Function RemoveStandard
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "DirCreated"
  Call ValidateStandard
  Pop $1
  ${If} $rootsChecked = 1
  ${AndIf} $0 == "1"
  ${AndIf} $1 = 1
    ; Checked and run from the same copy; the folder it lies in is being deleted.
    ${CopyOver} $0 "$standardDir\${UNINSTALL_FILENAME}" "$PLUGINSDIR\standard-uninstaller.exe"
    ${CheckSigned} $1 "$PLUGINSDIR\standard-uninstaller.exe" "${STANDARD_APP_ID}"
    ${If} $0 = 1
    ${AndIf} $1 = 1
      ExecWait '"$PLUGINSDIR\standard-uninstaller.exe" /S /KEEP_APP_DATA /currentuser --updated --keep-shortcuts _?=$standardDir'
    ${EndIf}
  ${EndIf}
  RMDir "$standardDir"
FunctionEnd

Function CheckClassic
  ReadRegStr $2 HKCU "${CLASSIC_KEY}" "InstallLocation"
  ${If} $2 == ""
    ${Fail} 20
  ${EndIf}
  StrCpy $3 $classicDir
  StrCpy $classicDir $2

  ; Upstream OpenWhispr registers under the same key. Only PassiFlow may be moved.
  ReadRegStr $0 HKCU "${CLASSIC_KEY}" "ShortcutName"
  ReadRegStr $1 HKCU "${CLASSIC_UNINSTALL_KEY}" "UninstallString"
  ${If} $0 != "${SHORTCUT_NAME}"
  ${OrIf} $1 != '"$classicDir\${UNINSTALL_FILENAME}" /currentuser'
  ${OrIfNot} ${FileExists} "$classicDir\${APP_EXECUTABLE_FILENAME}"
    ${Fail} 21
  ${EndIf}
  ${CheckSigned} $0 "$classicDir\${APP_EXECUTABLE_FILENAME}" ""
  ${CheckSigned} $1 "$classicDir\${UNINSTALL_FILENAME}" "${APP_ID}"
  ${If} $0 <> 1
  ${OrIf} $1 <> 1
    ${Fail} 21
  ${EndIf}

  Call WaitForClassicExit
  Pop $0
  ${If} $0 <> 1
    ${Fail} 22
  ${EndIf}

  ; Do not start a migration if retiring Classic would require dropping the hold.
  Call CheckRemovalVolume
  ${If} $state != ""
    ${If} $3 != $classicDir
    ${OrIf} $standardDir == ""
      ${Fail} 27
    ${EndIf}
    ${If} $state != "prepared"
    ${AndIf} $state != "importing"
    ${AndIf} $state != "imported"
      ${Fail} 27
    ${EndIf}
  ${EndIf}
FunctionEnd

; Only reads. CheckClassic compares it with the registered Classic.
Function ReadJournal
  ReadRegStr $state HKCU "${JOURNAL_KEY}" "State"
  ReadRegStr $classicDir HKCU "${JOURNAL_KEY}" "ClassicDir"
  ReadRegStr $standardDir HKCU "${JOURNAL_KEY}" "StandardDir"
  ${If} $state == "importing"
  ${AndIf} ${FileExists} "${STANDARD_PROFILE}\*.*"
    Call MarkerState
    Pop $0
    ${If} $0 == "none"
      ; Stopped between the import and its entry here: only the importer deletes the
      ; marker, after it has committed the profile.
      StrCpy $state "imported"
    ${EndIf}
  ${EndIf}
  ${If} $state == "imported"
    StrCpy $committed 1
  ${EndIf}
FunctionEnd

; Refuses a Standard, profile or marker that this transition did not make. Two
; separate profiles exist then, and only the user can say which one to keep.
Function CheckStandard
  StrCpy $standardReady 0
  Call MarkerState
  Pop $0
  ${If} $0 == "other"
    ${Fail} 27
  ${EndIf}
  ${If} $state == ""
  ${AndIf} $0 != "none"
    ${Fail} 27
  ${EndIf}
  ${If} ${FileExists} "${STANDARD_PROFILE}"
    ${If} $state == ""
    ${OrIf} $state == "prepared"
      ${Fail} 25
    ${EndIf}
  ${EndIf}

  ; Somebody removed an imported profile. Importing again could bring back old data.
  ; With the marker, the importer stopped while replacing it and can continue.
  ${IfNot} ${FileExists} "${STANDARD_PROFILE}"
  ${AndIf} $0 == "none"
    ${If} $state == "importing"
    ${OrIf} $state == "imported"
      ${Fail} 27
    ${EndIf}
  ${EndIf}

  ReadRegStr $0 HKCU "${STANDARD_KEY}" "InstallLocation"
  ReadRegStr $1 HKCU "${STANDARD_UNINSTALL_KEY}" "UninstallString"
  ReadRegStr $4 HKCU "${STANDARD_UNINSTALL_KEY}" "DisplayVersion"
  ${If} $0 == ""
  ${AndIf} $1 == ""
    ; The imported profile may have been opened by a newer version since, unless an
    ; interrupted repair removed the entry.
    ${If} $state == "imported"
      ReadRegStr $4 HKCU "${JOURNAL_KEY}" "Repairing"
      !insertmacro KnownTransition $0 $4
      ${If} $0 <> 1
        ${Fail} 28
      ${EndIf}
    ${EndIf}
    Return
  ${EndIf}
  ${If} $state == ""
  ${OrIf} $state == "prepared"
  ${OrIf} $0 != $standardDir
    ${Fail} 25
  ${EndIf}
  ${If} $1 != ""
  ${AndIf} $1 != '"$standardDir\${UNINSTALL_FILENAME}" /currentuser'
    ${Fail} 28
  ${EndIf}

  ; With an uninstaller entry, Standard's installer runs what is there first.
  StrCpy $2 1
  ${If} $1 == ""
  ${OrIf} $4 == ""
    StrCpy $2 0
  ${EndIf}
  ${If} ${FileExists} "$standardDir\${APP_EXECUTABLE_FILENAME}"
    ${CheckSigned} $0 "$standardDir\${APP_EXECUTABLE_FILENAME}" ""
    ${If} $0 <> 1
      ${Fail} 28
    ${EndIf}
  ${Else}
    StrCpy $2 0
  ${EndIf}
  ${If} ${FileExists} "$standardDir\${UNINSTALL_FILENAME}"
    ${CheckSigned} $0 "$standardDir\${UNINSTALL_FILENAME}" "${STANDARD_APP_ID}"
    ${If} $0 <> 1
      ${Fail} 28
    ${EndIf}
  ${Else}
    StrCpy $2 0
  ${EndIf}

  ; A complete one may have updated itself after the import.
  ${If} $2 = 1
    ${If} $state == "imported"
    ${OrIf} $4 == "${VERSION}"
      StrCpy $standardReady 1
      Return
    ${EndIf}
  ${EndIf}
  ${If} $4 == ""
    ReadRegStr $4 HKCU "${JOURNAL_KEY}" "Repairing"
  ${EndIf}
  ; The rest gets this version's files, which must never be a downgrade. Before the
  ; import the marker kept every version from being opened, so a missing one is fine.
  !insertmacro KnownTransition $0 $4
  ${If} $0 = 1
    Return
  ${EndIf}
  ${If} $4 != ""
  ${OrIf} $state == "imported"
    ${Fail} 28
  ${EndIf}
FunctionEnd

Function Prepare
  ${If} $state == ""
    ; A Classic installed by 1.14 or 1.15 usually owns the default folder. The other
    ; name must not start with it: Classic's uninstaller closes apps by path prefix.
    StrCpy $standardDir "$LOCALAPPDATA\Programs\passiflow"
    ${If} ${FileExists} "$standardDir"
      StrCpy $standardDir "$LOCALAPPDATA\Programs\${STANDARD_APP_ID}"
    ${EndIf}
    ${If} ${FileExists} "$standardDir"
      ${Fail} 26
    ${EndIf}
    StrCpy $0 0
    ${If} ${FileExists} "${MENU_LINK}"
      StrCpy $0 1
    ${EndIf}
    DeleteRegKey HKCU "${JOURNAL_KEY}"
    ${Journal} "ClassicDir" "$classicDir" 31
    ${Journal} "StandardDir" "$standardDir" 31
    ${Journal} "HadMenuLink" "$0" 31
    ; Last: without it the journal doesn't count.
    ${Journal} "State" "prepared" 31
    StrCpy $state "prepared"
  ${EndIf}

  ${If} $standardReady = 0
    ${If} ${FileExists} "$standardDir"
      ReadRegStr $0 HKCU "${JOURNAL_KEY}" "DirCreated"
      ${If} $0 != "1"
        ${IsEmptyDir} $0 "$standardDir"
      ${EndIf}
    ${Else}
      CreateDirectory "$LOCALAPPDATA\Programs"
      ${CreateNewDir} $0 "$standardDir"
    ${EndIf}
    ${If} $0 <> 1
      ${Fail} 26
    ${EndIf}
    ${Journal} "DirCreated" "1" 31
  ${EndIf}
  StrCpy $ours 1
  Call CheckRoots

  ; Standard isn't installed in this state, so nothing can have consumed a marker.
  ${If} $state == "prepared"
    Call MarkerState
    Pop $0
    ${If} $0 == "none"
      Call CreateMarker
      Pop $0
      ${If} $0 <> 1
        ${Fail} 31
      ${EndIf}
    ${EndIf}
    ${Journal} "State" "importing" 31
    StrCpy $state "importing"
  ${EndIf}
FunctionEnd

!macro RequireSeparate A B
  ${IsInside} $2 "${A}" "${B}"
  ${IsInside} $3 "${B}" "${A}"
  ${If} $2 = 1
  ${OrIf} $3 = 1
    ${Fail} 24
  ${EndIf}
!macroend

; Uninstalling either app deletes its whole folder, and the import writes to a whole
; profile. None of the four may be, contain or lie in another.
Function CheckRoots
  StrCpy $rootsChecked 0
  ${CanonicalDir} $classicReal "$classicDir"
  ${CanonicalDir} $standardReal "$standardDir"
  ${CanonicalDir} $0 "${CLASSIC_PROFILE}"
  ${If} ${FileExists} "${STANDARD_PROFILE}"
    ${CanonicalDir} $1 "${STANDARD_PROFILE}"
  ${Else}
    ${CanonicalDir} $1 "$APPDATA"
    ${If} $1 != ""
      StrCpy $1 "$1PassiFlow\"
    ${EndIf}
  ${EndIf}
  ${If} $classicReal == ""
  ${OrIf} $standardReal == ""
  ${OrIf} $0 == ""
  ${OrIf} $1 == ""
    ${Fail} 23
  ${EndIf}
  !insertmacro RequireSeparate "$classicReal" "$standardReal"
  !insertmacro RequireSeparate "$classicReal" "$0"
  !insertmacro RequireSeparate "$classicReal" "$1"
  !insertmacro RequireSeparate "$standardReal" "$0"
  !insertmacro RequireSeparate "$standardReal" "$1"
  !insertmacro RequireSeparate "$0" "$1"
  StrCpy $rootsChecked 1
FunctionEnd

Function InstallStandard
  SetOutPath "$PLUGINSDIR"
  SetCompress off
  File "/oname=$PLUGINSDIR\standard-setup.exe" "${STANDARD_SETUP}"
  SetCompress auto
  ${StdUtils.HashFile} $0 "SHA2-512" "$PLUGINSDIR\standard-setup.exe"
  ${If} $0 != "${STANDARD_SHA512}"
    ${Fail} 30
  ${EndIf}

  ${If} ${FileExists} "${MENU_LINK}"
    ; After an interrupted run it can be Standard's already.
    ${PointsTo} $0 "${MENU_LINK}" "$standardDir"
    ${If} $0 = 0
      ${CopyOver} $0 "${MENU_LINK}" "$PLUGINSDIR\menu.lnk"
      ${If} $0 <> 1
        ${Fail} 31
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Call SaveDesktopLink

  ; Without --force-run a silent installation doesn't start the app. /D= is last
  ; and unquoted, as NSIS requires.
  ClearErrors
  ExecWait '"$PLUGINSDIR\standard-setup.exe" /S --no-desktop-shortcut /D=$standardDir' $0
  ${If} ${Errors}
    StrCpy $0 -1
  ${EndIf}
  ${If} $committed = 1
  ${AndIf} ${FileExists} "$PLUGINSDIR\menu.lnk"
    ; A repair. The link moves only after the importer has looked at Classic's profile.
    ${CopyOver} $1 "$PLUGINSDIR\menu.lnk" "${MENU_LINK}"
    ${If} $1 <> 1
      ${Fail} 51
    ${EndIf}
  ${EndIf}
  ${If} $0 <> 0
    ${Fail} 32
  ${EndIf}
  Call ValidateStandard
  Pop $0
  ReadRegStr $1 HKCU "${STANDARD_UNINSTALL_KEY}" "DisplayVersion"
  ${If} $0 <> 1
  ${OrIf} $1 != "${VERSION}"
    ${Fail} 33
  ${EndIf}
FunctionEnd

; The imported profile stays as it is; only missing files come back.
Function RepairStandard
  ${If} $resume = 1
    ${Fail} 28
  ${EndIf}
  CreateDirectory "$standardDir"
  Call CheckRoots
  ; Standard's installer removes the registered version before it enters the new one.
  ${Journal} "Repairing" "${VERSION}" 31
  Call InstallStandard
FunctionEnd

; Also the only judge of whether Classic's profile changed since an earlier import.
; Leaves 0 once Standard holds the current profile, otherwise an exit code.
Function RunImporter
  Push $0
  Push $1
  System::Call 'kernel32::SetEnvironmentVariableW(w "ELECTRON_RUN_AS_NODE", p 0)'
  StrCpy $1 0
  ${Do}
    IntOp $1 $1 + 1
    ; No time limit: stopping a copy of the user's data halfway is worse than waiting.
    ClearErrors
    ExecWait '"$standardDir\${APP_EXECUTABLE_FILENAME}" --passiflow-import-classic' $0
    ${If} ${Errors}
      StrCpy $0 -1
    ${EndIf}
    ${If} $0 <> ${IMPORT_UNCONFIRMED}
      ${Break}
    ${EndIf}
    Sleep 1000
  ${LoopUntil} $1 >= 3
  ${If} $0 > 0
  ${AndIf} $0 < 100
    IntOp $0 $0 + 100
  ${ElseIf} $0 <> 0
    StrCpy $0 40 ; It didn't start or crashed.
  ; The importer deletes the marker once it has verified the copy.
  ${ElseIf} ${FileExists} "${MARKER}"
  ${OrIfNot} ${FileExists} "${STANDARD_PROFILE}\*.*"
    StrCpy $0 41
  ${EndIf}
  Pop $1
  Exch $0
FunctionEnd

Function ImportProfile
  Call RunImporter
  Pop $0
  ${If} $0 <> 0
    ${Fail} $0
  ${EndIf}
  StrCpy $committed 1
  ${Journal} "State" "imported" 50
FunctionEnd

; From here on some links can start one app and some the other.
Function MoveLinks
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "Moving"
  ${If} $0 != "done"
    ${Journal} "Moving" "1" 51
    Call MoveShortcuts
    ; From now on the user may delete them, and a retry must not undo that.
    ${Journal} "Moving" "done" 51
  ${EndIf}
  Call MoveAutoStart
FunctionEnd

; A desktop shortcut that the user removed or changed stays that way.
Function MoveShortcuts
  ${PointLink} $0 "${MENU_LINK}" "$standardDir" "${STANDARD_APP_ID}"
  ${If} $0 <> 1
    ${Fail} 51
  ${EndIf}
  ${If} ${FileExists} "${DESKTOP_LINK}"
    ${PointsTo} $0 "${DESKTOP_LINK}" "$classicDir"
    ${If} $0 = 1
      ${PointLink} $0 "${DESKTOP_LINK}" "$standardDir" "${STANDARD_APP_ID}"
      ${If} $0 <> 1
        ${Fail} 51
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

; The old entries go only after the new ones were read back.
Function MoveAutoStart
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "AutoStartMoved"
  ${If} $0 != "1"
    ${ReadRunEntry} $0 $1 "${APP_ID}"
    ${If} $0 = 2
      Return
    ${EndIf}
    ${If} $0 <> 0
      ${Fail} 52
    ${EndIf}

    ; Keeps whatever follows the path.
    StrCpy $2 '"$classicDir\${APP_EXECUTABLE_FILENAME}"'
    StrLen $3 $2
    StrCpy $4 $1 $3
    ${If} $4 != $2
      StrCpy $2 "$classicDir\${APP_EXECUTABLE_FILENAME}"
      StrLen $3 $2
      StrCpy $4 $1 $3
      StrCpy $5 $1 1 $3
      ${If} $4 != $2
        Return ; It starts something else.
      ${EndIf}
      ${If} $5 != ""
      ${AndIf} $5 != " "
        Return
      ${EndIf}
    ${EndIf}
    StrCpy $5 $1 "" $3
    StrCpy $4 '"$standardDir\${APP_EXECUTABLE_FILENAME}"$5'
    ; NSIS cuts off long text without an error.
    StrLen $0 $5
    StrCpy $2 $4 "" -$0
    ${If} $0 > 0
    ${AndIf} $2 S!= $5
      ${Fail} 52
    ${EndIf}

    ; First, so that an item the user turned off is never briefly on.
    Call CopyApproval
    Pop $0
    ${If} $0 <> 1
      ${Fail} 52
    ${EndIf}
    WriteRegStr HKCU "${RUN_KEY}" "${STANDARD_APP_ID}" "$4"
    ${ReadRunEntry} $0 $1 "${STANDARD_APP_ID}"
    ${If} $0 <> 0
    ${OrIf} $1 S!= $4
      ${Fail} 52
    ${EndIf}
    ; From now on the user may change the new one, and a retry must not undo that.
    ${Journal} "AutoStartMoved" "1" 52
  ${EndIf}

  DeleteRegValue HKCU "${RUN_KEY}" "${APP_ID}"
  ${ReadRunEntry} $0 $1 "${APP_ID}"
  ${If} $0 <> 2
    ${Fail} 52
  ${EndIf}
  DeleteRegValue HKCU "${STARTUP_APPROVED_KEY}" "${APP_ID}"
FunctionEnd

Function RemoveClassic
  ; First, because it takes time in which Classic could be used.
  Call PrepareClassicUninstaller
  ; Its uninstaller closes a running app by force.
  Call WaitForClassicExit
  Pop $0
  ${If} $0 <> 1
    ${Fail} 60
  ${EndIf}
  ; This one can still repeat an import, which reads the signature of Classic's program.
  Call CheckDrift
  Call HoldClassic
  Pop $0
  ${If} $0 <> 1
    ${Fail} 60
  ${EndIf}
  ; Nobody can start Classic any more, so this result stays true.
  Call CheckDrift
  Call RunClassicUninstaller
FunctionEnd

; Classic can have been used since the import. Newer data must not be left behind.
Function CheckDrift
  Call RunImporter
  Pop $0
  ${If} $0 = 0
    Return
  ${EndIf}
  IntOp $1 ${IMPORT_CONFLICT} + 100
  IntOp $2 ${IMPORT_UNPROVEN} + 100
  ; The importer asks for that proof only if Classic's profile changed.
  ${If} $0 = $2
  ${AndIfNot} ${FileExists} "$classicDir\${APP_EXECUTABLE_FILENAME}"
    StrCpy $0 $1
  ${EndIf}
  ${If} $0 <> $1
    ${Fail} $0
  ${EndIf}
  ; Only the user can choose now.
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "Cleanup"
  ${If} $0 == "pending"
    ${Journal} "Cleanup" "stopped" 50
  ${EndIf}
  ; Both profiles stay, but the links must not be divided between them.
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "Moving"
  ${If} $0 != ""
    Call MoveLinks
  ${EndIf}
  ${Fail} 53
FunctionEnd

Function PrepareClassicUninstaller
  ; The normal and interrupted paths can also encounter a running Standard.
  Call UninstallerKnowsPaths
  Pop $0
  ${If} $0 <> 1
    ${Fail} 60
  ${EndIf}
  ${CopyOver} $0 "$classicDir\${UNINSTALL_FILENAME}" "$PLUGINSDIR\classic-uninstaller.exe"
  ${CheckSigned} $1 "$PLUGINSDIR\classic-uninstaller.exe" "${APP_ID}"
  ${If} $0 <> 1
  ${OrIf} $1 <> 1
    ${Fail} 61
  ${EndIf}
FunctionEnd

Function CheckRemovalVolume
  ; The uninstaller can move the held executable, but cannot copy it across volumes.
  ${VolumeRoot} $0 "$classicDir"
  ${VolumeRoot} $1 "$PLUGINSDIR"
  ${If} $0 == ""
  ${OrIf} $0 != $1
    ${Fail} 64
  ${EndIf}
FunctionEnd

; Runs what PrepareClassicUninstaller checked.
Function RunClassicUninstaller
  ${If} ${FileExists} "$classicDir\${APP_EXECUTABLE_FILENAME}"
    Call CheckRemovalVolume
    ${If} $classicHold == ""
      ${Fail} 60
    ${EndIf}
  ${EndIf}
  ${Journal} "Removing" "1" 61
  ; The shortcuts are Standard's by now.
  ClearErrors
  ExecWait '"$PLUGINSDIR\classic-uninstaller.exe" /S /KEEP_APP_DATA /currentuser --updated --keep-shortcuts _?=$classicDir' $7
  ${If} ${Errors}
    StrCpy $7 -1
  ${EndIf}
  Call ReleaseClassic
  ; Whether or not it succeeded, Classic may have been started and closed meanwhile.
  Call CheckDrift
  StrCpy $confirmed 1
  ${If} $7 <> 0
    ${Fail} 62
  ${EndIf}
  ReadRegStr $0 HKCU "${CLASSIC_KEY}" "InstallLocation"
  ReadRegStr $1 HKCU "${CLASSIC_UNINSTALL_KEY}" "UninstallString"
  ${If} $0 != ""
  ${OrIf} $1 != ""
  ${OrIf} ${FileExists} "$classicDir\${APP_EXECUTABLE_FILENAME}"
    ${Fail} 62
  ${EndIf}
FunctionEnd

; Classic's uninstaller closes every app whose path starts like its own folder. Leaves 1
; if that includes Standard or the copy, which both run during a retry.
Function RetryWouldBeClosed
  Push $0
  Push $1
  Push $2
  StrLen $0 $classicDir
  StrCpy $1 $standardDir $0
  StrCpy $2 "${COPY}" $0
  StrCpy $0 0
  ${If} $1 == $classicDir
  ${OrIf} $2 == $classicDir
    StrCpy $0 1
  ${EndIf}
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; Keeps this installer for one automatic retry. Without it the update still goes on.
Function StageCopy
  ; Not while the copy may be changing.
  DeleteRegValue HKCU "${JOURNAL_KEY}" "Cleanup"
  Call RetryWouldBeClosed
  Pop $0
  ${If} $0 = 1
    Return
  ${EndIf}
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "CopyDir"
  ${If} $0 != "1"
    ${If} ${FileExists} "${COPY_DIR}"
      ${IsEmptyDir} $0 "${COPY_DIR}"
    ${Else}
      ${CreateNewDir} $0 "${COPY_DIR}"
    ${EndIf}
    ${If} $0 <> 1
      Return ; Somebody else's.
    ${EndIf}
    ${Journal} "CopyDir" "1" 50
  ${EndIf}
  CreateDirectory "${COPY_DIR}"

  ${StdUtils.HashFile} $1 "SHA2-512" "$EXEPATH"
  ${StdUtils.HashFile} $2 "SHA2-512" "${COPY}"
  ; They are the same if this run was started from the copy.
  ${If} $1 != $2
    ${CopyOver} $0 "$EXEPATH" "${COPY}"
    ${StdUtils.HashFile} $2 "SHA2-512" "${COPY}"
  ${EndIf}
  StrLen $0 $1
  ${If} $1 != $2
  ${OrIf} $0 <> 128
    Delete "${COPY}"
    Return
  ${EndIf}
  ${Journal} "CopyVersion" "${VERSION}" 50
  ${Journal} "CopySha512" "$1" 50
  ; Last: without it the copy is never run.
  ${Journal} "Cleanup" "pending" 50
FunctionEnd

; Standard is running meanwhile. Everything before the last line changes nothing.
Function BeginResume
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "Cleanup"
  ReadRegStr $1 HKCU "${JOURNAL_KEY}" "CopyVersion"
  ${CanonicalDir} $2 "$EXEPATH"
  ${CanonicalDir} $3 "${COPY}"
  ${StdUtils.HashFile} $4 "SHA2-512" "$EXEPATH"
  ReadRegStr $5 HKCU "${JOURNAL_KEY}" "CopySha512"
  Call RetryWouldBeClosed
  Pop $6
  Call UninstallerKnowsPaths
  Pop $7
  ${If} $state != "imported"
  ${OrIf} $0 != "pending"
  ${OrIf} $1 != "${VERSION}"
  ${OrIf} $2 == ""
  ${OrIf} $2 != $3
  ${OrIf} $4 != $5
  ${OrIf} $6 = 1
  ${OrIf} $7 <> 1
  ${OrIfNot} ${FileExists} "${OPENED_RECORD}"
    SetErrorLevel 70
    Quit
  ${EndIf}
  ${If} ${FileExists} "$classicDir\${APP_EXECUTABLE_FILENAME}"
    Call WaitForClassicExit
    Pop $0
    ${If} $0 <> 1
      SetErrorLevel 22
      Quit
    ${EndIf}
  ${EndIf}
  ${Journal} "Cleanup" "stopped" 50
FunctionEnd

; The journal goes last, once nothing is left to recover.
Function ForgetCopy
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "State"
  ReadRegStr $1 HKCU "${JOURNAL_KEY}" "ClassicDir"
  ReadRegStr $2 HKCU "${JOURNAL_KEY}" "StandardDir"
  ; `done` lets Standard delete things, so the journal must still be this run's.
  ${If} $0 != "imported"
  ${OrIf} $1 != $classicDir
  ${OrIf} $2 != $standardDir
    ${Fail} 63
  ${EndIf}
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "Cleanup"
  ${If} $resume = 1
    ${If} $0 != "stopped"
      ${Fail} 63
    ${EndIf}
  ${ElseIf} $0 != ""
  ${AndIf} $0 != "pending"
  ${AndIf} $0 != "stopped"
  ${AndIf} $0 != "done"
    ${Fail} 63
  ${EndIf}

  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "CopyDir"
  ${If} $0 == "1"
    ${If} ${FileExists} "${COPY}"
      ReadRegStr $0 HKCU "${JOURNAL_KEY}" "CopyVersion"
      ReadRegStr $1 HKCU "${JOURNAL_KEY}" "CopySha512"
      ${StdUtils.HashFile} $2 "SHA2-512" "${COPY}"
      ${If} $0 != ""
      ${AndIf} $1 != ""
      ${AndIf} $1 == $2
        ${Journal} "Cleanup" "done" 50
        Delete "${COPY}"
        ${If} ${FileExists} "${COPY}"
          Return ; This run was started from it. Standard deletes both.
        ${EndIf}
      ${EndIf}
    ${EndIf}
    RMDir "${COPY_DIR}"
  ${EndIf}
  DeleteRegKey HKCU "${JOURNAL_KEY}"
FunctionEnd

!macro Finish
  Call ForgetCopy
  ${If} $resume = 1
    SetErrorLevel 0
    Quit
  ${EndIf}
  !insertmacro IfRestartWanted
    !insertmacro StartDetached "${MENU_LINK}" "--updated"
  ${EndIf}
  SetErrorLevel 0
!macroend

; Classic's removal is the last step. Cut short after its app was deleted, everything
; else was done before, except the check whether Classic was used until then.
Function FinishInterruptedRemoval
  ReadRegStr $0 HKCU "${JOURNAL_KEY}" "Removing"
  ReadRegStr $1 HKCU "${CLASSIC_KEY}" "InstallLocation"
  ${If} $state != "imported"
  ${OrIf} $0 != "1"
  ${OrIf} $classicDir == ""
  ${OrIf} $standardDir == ""
  ${OrIf} ${FileExists} "$classicDir\${APP_EXECUTABLE_FILENAME}"
    Return
  ${EndIf}
  ${If} $1 != ""
  ${AndIf} $1 != $classicDir
    Return
  ${EndIf}

  Call CheckStandard
  ${If} $standardReady = 0
    ; CheckRoots needs the folder, which an interrupted removal may have deleted.
    CreateDirectory "$classicDir"
    Call RepairStandard
  ${EndIf}
  Call RestoreDesktopLink
  Call CheckDrift
  ${If} ${FileExists} "$classicDir\${UNINSTALL_FILENAME}"
    Call CheckRoots
    Call PrepareClassicUninstaller
    Call RunClassicUninstaller
  ${Else}
    ; Without its uninstaller, whatever else is in the folder stays.
    RMDir "$classicDir"
    DeleteRegKey HKCU "${CLASSIC_UNINSTALL_KEY}"
    DeleteRegKey HKCU "${CLASSIC_KEY}"
  ${EndIf}
  !insertmacro Finish
  Quit
FunctionEnd

Section
  Call ReadJournal
  ${If} $resume = 1
    Call BeginResume
  ${EndIf}
  Call FinishInterruptedRemoval
  Call CheckClassic
  Call CheckStandard

  ${If} $state == "imported"
    ${If} $standardReady = 0
      Call RepairStandard
    ${EndIf}
    DeleteRegValue HKCU "${JOURNAL_KEY}" "Repairing"
    ${Journal} "State" "imported" 50
    Call RestoreDesktopLink
    Call CheckRoots
    ; Before the links move, and again before Classic goes.
    Call CheckDrift
  ${Else}
    Call Prepare
    ${If} $standardReady = 0
      Call InstallStandard
    ${EndIf}
    ; Until the import succeeds, the shortcuts must still start Classic.
    Call RestoreDesktopLink
    Call RestoreMenuLink
    Pop $0
    ${If} $0 <> 1
      ${Fail} 35
    ${EndIf}
    Call ImportProfile
  ${EndIf}

  Call CheckRoots
  ${If} $resume = 0
    Call StageCopy
  ${EndIf}
  Call MoveLinks
  Call RemoveClassic
  !insertmacro Finish
SectionEnd

; For example a full disk while unpacking.
Function .onInstFailed
  ${Fail} 34
FunctionEnd
