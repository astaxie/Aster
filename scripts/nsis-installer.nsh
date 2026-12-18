Unicode true
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
Name "Aster"
OutFile "${OUTPUT}"
Icon "${__FILEDIR__}\..\build\icons\win\icon.ico"
InstallDir "$LOCALAPPDATA\Programs\Aster"
InstallDirRegKey HKCU "Software\Aster" "InstallLocation"
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!define APP_FILENAME "Aster"
!define APP_EXECUTABLE_FILENAME "Aster.exe"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aster"
!define BUILD_UNINSTALLER
!define isUpdated `$updating == "1"`
!include "${__FILEDIR__}\nsis-uninstall-analytics.nsh"
!include "${__FILEDIR__}\nsis-uninstall-remote-identity.nsh"
Var isDeleteAppData
Var updating
Var installMode
Var asterTrustedPowerShellPath
Var stage
Var backup
!ifdef SILENT_ON_DOUBLE_CLICK
  SilentInstall silent
!endif
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Aster.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"

!macro ResolveTrustedPowerShell
  StrCpy $asterTrustedPowerShellPath "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe"
!macroend

!macro AsterExecHiddenExitCode
  Pop $0
  nsExec::Exec '$0'
!macroend

!macro customUnInstall
  !insertmacro AsterCleanRemovedProfileIdentity
  !insertmacro AsterReportUninstallAnalytics
!macroend

Section "Aster"
  SetShellVarContext current
  CreateDirectory "$INSTDIR"
  GetTempFileName $stage "$INSTDIR"
  IfErrors failed
  Delete "$stage"
  CreateDirectory "$stage"
  SetOutPath "$stage"
  File /r "${PAYLOAD}\*"
  IfErrors failed
  IfFileExists "$stage\Aster.exe" 0 failed
  IfFileExists "$stage\resources\dist-desktop\main.js" 0 failed
  IfFileExists "$stage\resources\node.exe" 0 failed
  IfFileExists "$stage\resources\dsh-runtime\lib\bin.js" 0 failed
  WriteUninstaller "$stage\Uninstall Aster.exe"
  IfErrors failed
  SetOutPath "$INSTDIR"
  GetTempFileName $backup "$INSTDIR"
  IfErrors failed
  Delete "$backup"
  CreateDirectory "$backup"
  IfErrors failed
  IfFileExists "$INSTDIR\Aster.exe" update
  ; Never replace an unrelated resources directory.
  IfFileExists "$INSTDIR\resources\*.*" failed
  Goto publish
update:
  ; Only a registered Aster installation is eligible for replacement.
  ReadRegStr $0 HKCU "Software\Aster" InstallLocation
  StrCmp $0 "$INSTDIR" 0 failed
  IfFileExists "$INSTDIR\resources\dist-desktop\main.js" 0 failed
  Rename "$INSTDIR\Aster.exe" "$backup\Aster.exe"
  IfErrors failed
  Rename "$INSTDIR\resources" "$backup\resources"
  IfErrors restoreExe
  IfFileExists "$INSTDIR\Uninstall Aster.exe" 0 publish
  Rename "$INSTDIR\Uninstall Aster.exe" "$backup\Uninstall Aster.exe"
  IfErrors restoreResources
publish:
  Rename "$stage\resources" "$INSTDIR\resources"
  IfErrors rollback
  Rename "$stage\Aster.exe" "$INSTDIR\Aster.exe"
  IfErrors rollbackResources
  Rename "$stage\Uninstall Aster.exe" "$INSTDIR\Uninstall Aster.exe"
  IfErrors rollbackExe
  RMDir "$stage"
  RMDir /r "$backup"
  WriteRegStr HKCU "Software\Aster" InstallLocation "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" DisplayName "Aster"
  WriteRegStr HKCU "${UNINSTALL_KEY}" DisplayVersion "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" DisplayIcon "$INSTDIR\Aster.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" InstallLocation "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" UninstallString '"$INSTDIR\Uninstall Aster.exe"'
  WriteRegStr HKCU "Software\Classes\aster" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\aster\shell\open\command" "" '"$INSTDIR\Aster.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\Aster.exe\shell\open\command" "" '"$INSTDIR\Aster.exe" "%1"'
  CreateShortCut "$SMPROGRAMS\Aster.lnk" "$INSTDIR\Aster.exe"
  CreateShortCut "$DESKTOP\Aster.lnk" "$INSTDIR\Aster.exe"
  Goto done
rollbackExe:
  Delete "$INSTDIR\Aster.exe"
rollbackResources:
  RMDir /r "$INSTDIR\resources"
rollback:
  Rename "$backup\Uninstall Aster.exe" "$INSTDIR\Uninstall Aster.exe"
restoreResources:
  Rename "$backup\resources" "$INSTDIR\resources"
restoreExe:
  Rename "$backup\Aster.exe" "$INSTDIR\Aster.exe"
failed:
  SetOutPath "$TEMP"
  RMDir /r "$stage"
  SetErrorLevel 1
  Abort
done:
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  StrCpy $installMode "current"
  ReadRegStr $0 HKCU "Software\Aster" InstallLocation
  StrCmp $0 "$INSTDIR" 0 unFailed
  ${GetParameters} $0
  ${GetOptions} $0 "--updated" $1
  IfErrors +2
    StrCpy $updating "1"
  ${GetOptions} $0 "--delete-app-data" $1
  IfErrors +2
    StrCpy $isDeleteAppData "1"
  !insertmacro AsterPrepareUninstallAnalytics
  ClearErrors
  Delete "$INSTDIR\Aster.exe"
  IfErrors unFailed
  RMDir /r "$INSTDIR\resources"
  IfErrors unFailed
  Delete "$INSTDIR\Uninstall Aster.exe"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\Aster.lnk"
  Delete "$SMPROGRAMS\Aster.lnk"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "Software\Aster"
  DeleteRegKey HKCU "Software\Classes\aster"
  DeleteRegKey HKCU "Software\Classes\Applications\Aster.exe"
  ${IfNot} ${isUpdated}
  ${AndIf} $isDeleteAppData == "1"
    RMDir /r "$APPDATA\${APP_FILENAME}"
  ${EndIf}
  !insertmacro customUnInstall
  Goto unDone
unFailed:
  SetErrorLevel 1
  Abort
unDone:
SectionEnd
