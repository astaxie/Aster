export const AsterMail = {
  RegistryId: 'aster-mail',
  ClientId: 'fa384257dd9b8c3612',
  Endpoint: 'https://open.mail.163.com/api/mail/mcp',
} as const;

// Wire names are advertised by the external mail MCP server.
export const AsterMailTool = {
  GetProfile: 'netease_mail_get_profile',
  ListFolders: 'netease_mail_list_folders',
  ListMessages: 'netease_mail_list_messages',
  SearchMessages: 'netease_mail_search_messages',
  GetMessage: 'netease_mail_get_message',
  ListAttachments: 'netease_mail_list_attachments',
  DownloadAttachment: 'netease_mail_download_attachment',
  ListDrafts: 'netease_mail_list_drafts',
  CreateDraft: 'netease_mail_create_draft',
  UpdateDraft: 'netease_mail_update_draft',
  UpdateMessageReadState: 'netease_mail_update_message_read_state',
  UpdateMessageFlagState: 'netease_mail_update_message_flag_state',
  SendMessage: 'netease_mail_send_message',
  ReplyMessage: 'netease_mail_reply_message',
  ForwardMessage: 'netease_mail_forward_message',
  TrashMessage: 'netease_mail_trash_message',
} as const;
export type AsterMailTool = typeof AsterMailTool[keyof typeof AsterMailTool];

export const MailRefreshError = {
  Unauthorized: 'ASTER_MAIL_AUTH_EXPIRED',
  RateLimited: 'ASTER_MAIL_RATE_LIMITED',
  Failed: 'ASTER_MAIL_REFRESH_FAILED',
} as const;

export const AsterMailError = {
  InvalidArgument: 40001,
  AttachmentSizeMismatch: 40002,
  AttachmentHashMismatch: 40003,
  ConfirmationChanged: 40004,
  ConfirmationExpired: 40005,
  AttachmentInvalid: 40006,
  CursorInvalid: 40007,
  CursorExpired: 40008,
  Unauthorized: 40101,
  InsufficientScope: 40301,
  MessageNotFound: 40401,
  PartNotFound: 40402,
  IdempotencyConflict: 40901,
  OperationInProgress: 40902,
  IdempotencyRecordExpired: 40903,
  OutcomeUnknown: 40904,
  AttachmentTooLarge: 41301,
  AttachmentSizeUnknown: 41302,
  MtaRejected: 42201,
  ConfirmationRequired: 42801,
  RateLimited: 42901,
} as const;
export type AsterMailError = typeof AsterMailError[keyof typeof AsterMailError];

export const AsterMailFailure = {
  NotReady: 'not_ready',
  Unavailable: 'unavailable',
  InvalidRequest: 'invalid_request',
  Failed: 'failed',
  PortBusy: 'port_busy',
  TimedOut: 'timed_out',
  Denied: 'denied',
  StorageFailed: 'storage_failed',
  SyncFailed: 'sync_failed',
} as const;
export type AsterMailFailure = typeof AsterMailFailure[keyof typeof AsterMailFailure];

export const AsterMailBodyFormat = { Plain: 'PLAIN', Html: 'HTML', Markdown: 'MARKDOWN' } as const;
export const AsterMailForwardMode = { Quote: 'quote', Attach: 'attach' } as const;
export type AsterMailForwardMode = typeof AsterMailForwardMode[keyof typeof AsterMailForwardMode];
export type AsterMailBodyFormat = typeof AsterMailBodyFormat[keyof typeof AsterMailBodyFormat];

export const AsterMailView = { Message: 'message', List: 'list', Notice: 'notice' } as const;
export const AsterMailMessageMode = { Read: 'read', Draft: 'draft', Confirmation: 'confirmation', Result: 'result' } as const;
export type AsterMailMessageMode = typeof AsterMailMessageMode[keyof typeof AsterMailMessageMode];
export const AsterMailAction = { Confirm: 'confirm', Cancel: 'cancel' } as const;
export type AsterMailAction = typeof AsterMailAction[keyof typeof AsterMailAction];
export const AsterMailOutcome = { Connected: 'connected', Disconnected: 'disconnected', Submitted: 'submitted', Cancelled: 'cancelled' } as const;
export type AsterMailOutcome = typeof AsterMailOutcome[keyof typeof AsterMailOutcome];
export const AsterMailOperationStatus = {
  InProgress: 'in_progress',
  Submitted: 'submitted', Sent: 'sent', Trashed: 'trashed', Cancelled: 'cancelled', Expired: 'expired', Unknown: 'unknown', Failed: 'failed',
} as const;
export type AsterMailOperationStatus = typeof AsterMailOperationStatus[keyof typeof AsterMailOperationStatus];

export const AsterMailLimits = {
  AttachmentBytes: 1_048_576,
  AttachmentCount: 3,
  TotalAttachmentBytes: 3_145_728,
  Recipients: 20,
  SubjectCharacters: 998,
  PageSize: 50,
} as const;

export const AsterMailIpc = {
  Availability: 'mcp:asterMail:availability',
  Authorize: 'mcp:asterMail:authorize',
  CancelAuthorization: 'mcp:asterMail:cancelAuthorization',
  Disconnect: 'mcp:asterMail:disconnect',
  ResolveConfirmation: 'mcp:asterMail:resolveConfirmation',
} as const;

export const AsterMailScope = {
  Profile: 'profile:read', Read: 'mail:read', Compose: 'mail:compose', Send: 'mail:send', Delete: 'mail:delete',
} as const;
export type AsterMailScope = typeof AsterMailScope[keyof typeof AsterMailScope];
export const AsterMailDefaultScopes = [
  AsterMailScope.Profile, AsterMailScope.Read, AsterMailScope.Compose, AsterMailScope.Send,
] as const;

export const AsterMailAuth = {
  Provider: AsterMail.RegistryId,
  CredentialType: 'oauth',
  Scope: AsterMailScope.Read,
  RedirectUri: 'http://localhost:8989/oauth/callback',
  AuthorizeUrl: 'https://mail.163.com/fgw/mailsrv-oauth2-fapi/oauth2/v2/authorize',
  TokenUrl: 'https://mail.163.com/fgw/mailsrv-oauth2-fapi/oauth2/token',
  // Allow time for manual sign-in and MFA. Write confirmations still expire in five minutes.
  TimeoutMs: 900_000,
} as const;

export const AsterMailReadTools = [
  AsterMailTool.ListFolders, AsterMailTool.ListMessages, AsterMailTool.SearchMessages,
  AsterMailTool.GetMessage, AsterMailTool.ListAttachments, AsterMailTool.DownloadAttachment,
  AsterMailTool.ListDrafts,
] as const;
