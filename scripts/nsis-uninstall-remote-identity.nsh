!define ASTER_REMOTE_CLEANUP_SCRIPT "${__FILEDIR__}\support\remote-identity\after-profile-removal.ps1"

!macro AsterCleanRemovedProfileIdentity
  ${IfNot} ${isUpdated}
  ${AndIf} $isDeleteAppData == "1"
    !insertmacro ResolveTrustedPowerShell
    ${If} $asterTrustedPowerShellPath != ""
      InitPluginsDir
      File "/oname=$PLUGINSDIR\aster-clean-identity.ps1" "${ASTER_REMOTE_CLEANUP_SCRIPT}"
      SetShellVarContext current
      Push '"$asterTrustedPowerShellPath" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\aster-clean-identity.ps1" -AppData "$APPDATA"'
      !insertmacro AsterExecHiddenExitCode
      Pop $0
      ${If} $installMode == "all"
        SetShellVarContext all
      ${EndIf}
      DetailPrint "Remote identity cleanup exit: $0"
    ${EndIf}
  ${EndIf}
!macroend
