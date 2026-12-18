import type { BrowserAnnotationGuestEnvelope } from '../cowork/browserAnnotations';

export const BrowserViewAction = {
  Layout: 'layout',
  Navigate: 'navigate',
  Zoom: 'zoom',
  Back: 'back',
  Forward: 'forward',
  Stop: 'stop',
  Reload: 'reload',
  Close: 'close',
  Annotate: 'annotate',
} as const;

export type BrowserViewAction = typeof BrowserViewAction[keyof typeof BrowserViewAction];

export type BrowserViewCommand =
  | { action: typeof BrowserViewAction.Layout; visible: boolean; bounds: { x: number; y: number; width: number; height: number } }
  | { action: typeof BrowserViewAction.Navigate; url: string; referrer?: string }
  | { action: typeof BrowserViewAction.Zoom; factor: number }
  | { action: typeof BrowserViewAction.Annotate; command: BrowserAnnotationGuestEnvelope }
  | { action: typeof BrowserViewAction.Back | typeof BrowserViewAction.Forward | typeof BrowserViewAction.Stop
      | typeof BrowserViewAction.Reload | typeof BrowserViewAction.Close };

export interface BrowserViewEvent {
  id: number;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error?: string;
  annotation?: BrowserAnnotationGuestEnvelope;
}

export interface BrowserViewCapture {
  dataUrl: string;
  width: number;
  height: number;
}
