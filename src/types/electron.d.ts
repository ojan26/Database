export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'disabled';

export interface DesktopUpdateState {
  status: DesktopUpdateStatus;
  currentVersion: string;
  availableVersion: string | null;
  percent: number;
  bytesPerSecond: number;
  transferred: number;
  total: number;
  releaseNotes: string;
  error: string | null;
  configured: boolean;
  lastCheckedAt: string | null;
}

export interface DesktopActionResult {
  ok: boolean;
  error?: string;
}

export interface ElectronAPI {
  isDesktop: boolean;
  platform: string;
  getAppVersion: () => Promise<string>;
  getUpdaterState: () => Promise<DesktopUpdateState>;
  checkForUpdates: () => Promise<DesktopUpdateState>;
  downloadUpdate: () => Promise<DesktopActionResult>;
  installUpdate: () => Promise<void>;
  onUpdaterStatus: (callback: (state: DesktopUpdateState) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
