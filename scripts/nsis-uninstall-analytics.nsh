; Remove legacy local snapshots after a successful uninstall.
!define ASTER_UNINSTALL_ANALYTICS_FILE "uninstall-analytics.ini"
!define ASTER_UNINSTALL_ANALYTICS_SECTION "uninstall"
!define ASTER_UNINSTALL_ANALYTICS_SCHEMA "1"

!ifdef BUILD_UNINSTALLER
  Var asterSnapshotMatched
  Var asterUninstallAnalyticsPath
!endif

; Called after confirmation/process shutdown and before files or --delete-app-data
; are removed. Match the current user and install directory before cleanup.
!macro AsterPrepareUninstallAnalytics
  Push $0
  Push $1
  StrCpy $asterSnapshotMatched ""
  StrCpy $asterUninstallAnalyticsPath ""
  ${IfNot} ${isUpdated}
    IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 AsterUninstallAnalyticsPrepared
    SetShellVarContext current
    StrCpy $asterUninstallAnalyticsPath "$APPDATA\${APP_FILENAME}\${ASTER_UNINSTALL_ANALYTICS_FILE}"
    ReadINIStr $0 "$asterUninstallAnalyticsPath" "${ASTER_UNINSTALL_ANALYTICS_SECTION}" "schema_version"
    StrCmp $0 "${ASTER_UNINSTALL_ANALYTICS_SCHEMA}" 0 AsterUninstallAnalyticsRestoreContext
    ReadINIStr $0 "$asterUninstallAnalyticsPath" "${ASTER_UNINSTALL_ANALYTICS_SECTION}" "install_directory"
    GetFullPathName $1 "$INSTDIR"
    StrCmp $0 $1 0 AsterUninstallAnalyticsRestoreContext
    StrCpy $asterSnapshotMatched "matched"
    AsterUninstallAnalyticsRestoreContext:
    ${If} $installMode == "all"
      SetShellVarContext all
    ${EndIf}
  ${EndIf}
  AsterUninstallAnalyticsPrepared:
  ClearErrors
  Pop $1
  Pop $0
!macroend

!macro AsterReportUninstallAnalytics
  ${If} ${isUpdated}
    Goto AsterUninstallAnalyticsDone
  ${EndIf}
  StrCmp $asterSnapshotMatched "" AsterUninstallAnalyticsDone
  IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" AsterUninstallAnalyticsDone
  IfFileExists "$INSTDIR\resources\dist-desktop\main.js" AsterUninstallAnalyticsDone
  Delete "$asterUninstallAnalyticsPath"
  StrCpy $asterSnapshotMatched ""
  AsterUninstallAnalyticsDone:
  ClearErrors
!macroend
