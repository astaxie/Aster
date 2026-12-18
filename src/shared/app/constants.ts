export const DesktopBrand = {
  Name: 'Aster',
  Id: 'aster',
  BundleId: 'app.aster.desktop',
} as const;

export const AppIpcChannel = {
  GetKeyfromAttribution: 'app:getKeyfromAttribution',
  OpenSettings: 'app:openSettings',
  OpenSystemNotificationSettings: 'app:openSystemNotificationSettings',
  /** Renderer takes the files/folders the OS asked Aster to open. */
  ConsumeOpenWithPaths: 'app:consumeOpenWithPaths',
  /** Main → renderer: new Open With paths are queued. */
  OpenWithPathsAvailable: 'app:openWithPathsAvailable',
  GetLinkedPrompt: 'app:getLinkedPrompt',
  LinkedPromptAvailable: 'app:linkedPromptAvailable',
  AcknowledgeLinkedPrompt: 'app:acknowledgeLinkedPrompt',
} as const;

export interface LinkedPrompt {
  id: number;
  text: string;
}

export type AppIpcChannel = (typeof AppIpcChannel)[keyof typeof AppIpcChannel];

export const WindowIpcChannel = {
  /** Renderer asks whether the main window is in full screen (macOS hides the traffic lights then). */
  IsFullscreen: 'window:isFullscreen',
  /** Main → renderer: the main window zoom changed after a shortcut or Ctrl/Cmd + wheel. */
  ZoomChanged: 'window:zoomChanged',
} as const;

export type WindowIpcChannel = (typeof WindowIpcChannel)[keyof typeof WindowIpcChannel];

/** Gestures forwarded directly from the app preload to the native host. */
export const WindowGesture = {
  DragStart: 'window-drag-start',
} as const;

export const WindowHoverEvent = {
  Enter: 'mouse-enter',
  Leave: 'mouse-leave',
} as const;
export type WindowHoverEvent = typeof WindowHoverEvent[keyof typeof WindowHoverEvent];

export interface WindowZoomChangedPayload {
  zoomFactor: number;
}

/** Settings tabs the main process can open through AppIpcChannel.OpenSettings. */
export const OpenSettingsTab = {
  DesktopCompanion: 'desktopCompanion',
} as const;

export type OpenSettingsTab = (typeof OpenSettingsTab)[keyof typeof OpenSettingsTab];

export interface OpenSettingsRequest {
  tab?: OpenSettingsTab;
}
