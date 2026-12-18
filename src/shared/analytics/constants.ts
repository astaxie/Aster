export const LogReporterEndpoint = {
  // Aster has no analytics destination, regardless of saved preferences or account.
  Active: null as string | null,
} as const;

export const LogReporterProduct = {
  Aster: 'aster',
} as const;

export const LogReporterCategory = {
  Actions: 'actions',
} as const;

export const LogReporterActionPrefix = {
  Aster: 'aster_',
} as const;

export const LogReporterAction = {
  ExpertJourney: 'aster_expert_journey',
  TaskLifecycle: 'aster_task_lifecycle',
  CapabilityUse: 'aster_capability_use',
  MediaLifecycle: 'aster_media_lifecycle',
  ArtifactDelivery: 'aster_artifact_delivery',
  AgentCreateAction: 'aster_agent_create_action',
  AgentSettingsAction: 'aster_agent_settings_action',
  AgentEngineMaintenanceAction: 'aster_agent_engine_maintenance_action',
  AgentEngineSettingChanged: 'aster_agent_engine_setting_changed',
  AboutAction: 'aster_about_action',
  AccountMenuAction: 'aster_account_menu_action',
  AppStarted: 'aster_app_started',
  ProcessMemorySnapshot: 'aster_process_memory_snapshot',
  AppUninstalled: 'aster_app_uninstalled',
  AppearanceSettingChanged: 'aster_appearance_setting_changed',
  ArtifactPreviewAction: 'aster_artifact_preview_action',
  ActivityClaimClick: 'aster_activity_claim_click',
  ActivityClaimFail: 'aster_activity_claim_fail',
  ActivityClaimSuccess: 'aster_activity_claim_success',
  ActivityEntryClick: 'aster_activity_entry_click',
  ActivityLoginRedirect: 'aster_activity_login_redirect',
  ActivityLoginSuccess: 'aster_activity_login_success',
  ActivityPopupClose: 'aster_activity_popup_close',
  ActivityPopupExposure: 'aster_activity_popup_exposure',
  AuthLifecycle: 'aster_auth_lifecycle',
  BrowserSettingChanged: 'aster_browser_setting_changed',
  CustomModelConnectionTested: 'aster_custom_model_connection_tested',
  CustomModelSettingsSaved: 'aster_custom_model_settings_saved',
  ConversationBlockAction: 'aster_conversation_block_action',
  ConversationMessageAction: 'aster_conversation_message_action',
  ConversationNavigationAction: 'aster_conversation_navigation_action',
  DailyCheckInAction: 'aster_daily_check_in_action',
  DesktopCompanionAction: 'aster_desktop_companion_action',
  DesktopCompanionSettingChanged: 'aster_desktop_companion_setting_changed',
  DesktopCompanionTask: 'aster_desktop_companion_task',
  DesktopCompanionTool: 'aster_desktop_companion_tool',
  DesktopCompanionHint: 'aster_desktop_companion_hint',
  DesktopCompanionFileDrop: 'aster_desktop_companion_file_drop',
  DreamingSettingChanged: 'aster_dreaming_setting_changed',
  DshAction: 'aster_dsh_action',
  DshRuntimeLifecycle: 'aster_dsh_runtime_lifecycle',
  DshModelRequest: 'aster_dsh_model_request',
  EmailSkillConnectionTested: 'aster_email_skill_connection_tested',
  EmailSkillSettingsSaved: 'aster_email_skill_settings_saved',
  ExpertKitAction: 'aster_expert_kit_action',
  ExpertKitSelected: 'aster_expert_kit_selected',
  ExperimentalSettingChanged: 'aster_experimental_setting_changed',
  GeneralSettingChanged: 'aster_general_setting_changed',
  ImConnectionTested: 'aster_im_connection_tested',
  ImGatewayToggled: 'aster_im_gateway_toggled',
  ImInstanceChanged: 'aster_im_instance_changed',
  ImPromptSubmit: 'aster_im_prompt_submit',
  ImSettingsSaved: 'aster_im_settings_saved',
  LibraryAction: 'aster_library_action',
  LowCreditSidebarOfferExposure: 'aster_low_credit_sidebar_offer_exposure',
  LowCreditSidebarRechargeClick: 'aster_low_credit_sidebar_recharge_click',
  LowCreditSidebarSubscriptionClick: 'aster_low_credit_sidebar_subscription_click',
  LowCreditSidebarCloseClick: 'aster_low_credit_sidebar_close_click',
  LowCreditTaskOfferExposure: 'aster_low_credit_task_offer_exposure',
  LowCreditTaskPurchaseClick: 'aster_low_credit_task_purchase_click',
  MemoryEntryChanged: 'aster_memory_entry_changed',
  MemorySettingChanged: 'aster_memory_setting_changed',
  McpEnabled: 'aster_mcp_enabled',
  McpAction: 'aster_mcp_action',
  ModelSelected: 'aster_model_selected',
  OnboardingAction: 'aster_onboarding_action',
  PlanModeEnabled: 'aster_plan_mode_enabled',
  PluginAction: 'aster_plugin_action',
  PluginSettingsSaved: 'aster_plugin_settings_saved',
  PublishingDialogAction: 'aster_publishing_dialog_action',
  PublishingDialogExposure: 'aster_publishing_dialog_exposure',
  PublishingEntryAction: 'aster_publishing_entry_action',
  PublishingOperationResult: 'aster_publishing_operation_result',
  PublishingRecoveryCtaAction: 'aster_publishing_recovery_cta_action',
  PublishingRecoveryCtaExposure: 'aster_publishing_recovery_cta_exposure',
  PublishingRecoveryResult: 'aster_publishing_recovery_result',
  PublishingSubscriptionObserved: 'aster_publishing_subscription_observed',
  PublishShareResult: 'aster_publish_share_result',
  PublishCopyShareLink: 'aster_publish_copy_share_link',
  PublishDeploymentResult: 'aster_publish_deployment_result',
  PublishCopyDeployLink: 'aster_publish_copy_deploy_link',
  DeploymentEditorExposure: 'aster_deployment_editor_exposure',
  DeploymentEditorAction: 'aster_deployment_editor_action',
  DeploymentStatusExposure: 'aster_deployment_status_exposure',
  DeploymentStatusAction: 'aster_deployment_status_action',
  PromptControlAction: 'aster_prompt_control_action',
  PromptSubmit: 'aster_prompt_submit',
  PromptTemplateAction: 'aster_prompt_template_action',
  ShortcutSettingChanged: 'aster_shortcut_setting_changed',
  SidebarAction: 'aster_sidebar_action',
  SkillAction: 'aster_skill_action',
  SkillEnabled: 'aster_skill_enabled',
  ScheduledTaskAction: 'aster_scheduled_task_action',
  TaskSearchAction: 'aster_task_search_action',
  UsageAnalyticsEnabled: 'aster_usage_analytics_enabled',
} as const;

export const PublishingRecoveryAnalyticsInteractionType = {
  RecoveryCta: 'recovery_cta',
} as const;

export type PublishingRecoveryAnalyticsInteractionType =
  typeof PublishingRecoveryAnalyticsInteractionType[
    keyof typeof PublishingRecoveryAnalyticsInteractionType
  ];

export const PublishingRecoveryAnalyticsSurface = {
  TaskFileShareDialog: 'task_file_share_dialog',
  TaskSiteDeploymentDialog: 'task_site_deployment_dialog',
  LibraryCloudList: 'library_cloud_list',
  LibraryFileDetail: 'library_file_detail',
  LibrarySiteDetail: 'library_site_detail',
} as const;

export type PublishingRecoveryAnalyticsSurface =
  typeof PublishingRecoveryAnalyticsSurface[keyof typeof PublishingRecoveryAnalyticsSurface];

export const PublishingRecoveryAnalyticsOutcome = {
  Restored: 'restored',
  RedeployReady: 'redeploy_ready',
  RetryExhausted: 'retry_exhausted',
  ResourceUnavailable: 'resource_unavailable',
} as const;

export type PublishingRecoveryAnalyticsOutcome =
  typeof PublishingRecoveryAnalyticsOutcome[keyof typeof PublishingRecoveryAnalyticsOutcome];

export type LogEventAction = `${typeof LogReporterActionPrefix.Aster}${string}`;

export const LogReporterEntry = {
  PromptToolsMenu: 'prompt_tools_menu',
} as const;

export const LogReporterSource = {
  OpenClawChannel: 'openclaw_channel',
  DshChannel: 'dsh_channel',
  SettingsExperimental: 'settings_experimental',
} as const;

export const PromptAnalyticsSurface = {
  Home: 'home',
  Conversation: 'conversation',
  DesktopCompanion: 'desktop_companion',
} as const;

export type PromptAnalyticsSurface =
  typeof PromptAnalyticsSurface[keyof typeof PromptAnalyticsSurface];

export const PromptAnalyticsConversationState = {
  NewTask: 'new_task',
  ContinueSession: 'continue_session',
} as const;

export type PromptAnalyticsConversationState =
  typeof PromptAnalyticsConversationState[keyof typeof PromptAnalyticsConversationState];

export const LogReporterStoreKey = {
  AppConfig: 'app_config',
  AuthUser: 'auth_user',
  InstallationUuid: 'installation_uuid',
} as const;
