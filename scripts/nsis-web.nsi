Unicode true
RequestExecutionLevel user
ManifestDPIAware true
Name "Aster"
OutFile "${OUTPUT}"
Icon "${__FILEDIR__}\..\build\icons\win\icon.ico"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!ifdef SILENT_ON_DOUBLE_CLICK
  SilentInstall silent
!endif
Section
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=7za.exe "${SEVENZIP}"
  nsExec::ExecToLog `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$$ErrorActionPreference = 'Stop'; Invoke-WebRequest -UseBasicParsing -Uri '${URL}' -OutFile 'payload.7z'; if ((Get-FileHash -Algorithm SHA256 'payload.7z').Hash -ne '${HASH}') {exit 1}"`
  Pop $0
  StrCmp $0 "0" 0 failed
  nsExec::ExecToLog '"$PLUGINSDIR\7za.exe" x -y "$PLUGINSDIR\payload.7z"'
  Pop $0
  StrCmp $0 "0" 0 failed
  ${GetParameters} $1
  ExecWait '"$PLUGINSDIR\${SETUP}" $1' $0
  IfErrors failed
  SetErrorLevel $0
  Goto done
failed:
  SetErrorLevel 1
  Abort
done:
SectionEnd
