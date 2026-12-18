import { idbWrite, safeLocalStorageWrite } from './offlineStorage';

export interface AppScoringSettings {
  confirmBalls: boolean;
  showFullNames: boolean;
  showWagonWheels: boolean;
  wagonWheelAllRuns: boolean;
  externalScoreboard: boolean;
}

export const DEFAULT_APP_SETTINGS: AppScoringSettings = {
  confirmBalls: false,
  showFullNames: false,
  showWagonWheels: true,
  wagonWheelAllRuns: false,
  externalScoreboard: false,
};

const APP_SETTINGS_KEY = 'overlog_app_settings_v1';

export function normalizeAppSettings(
  parsed: Partial<AppScoringSettings> | null | undefined
): AppScoringSettings {
  if (!parsed) return { ...DEFAULT_APP_SETTINGS };
  return {
    confirmBalls:
      typeof parsed.confirmBalls === 'boolean'
        ? parsed.confirmBalls
        : DEFAULT_APP_SETTINGS.confirmBalls,
    showFullNames:
      typeof parsed.showFullNames === 'boolean'
        ? parsed.showFullNames
        : DEFAULT_APP_SETTINGS.showFullNames,
    showWagonWheels:
      typeof parsed.showWagonWheels === 'boolean'
        ? parsed.showWagonWheels
        : DEFAULT_APP_SETTINGS.showWagonWheels,
    wagonWheelAllRuns:
      typeof parsed.wagonWheelAllRuns === 'boolean'
        ? parsed.wagonWheelAllRuns
        : DEFAULT_APP_SETTINGS.wagonWheelAllRuns,
    externalScoreboard:
      typeof parsed.externalScoreboard === 'boolean'
        ? parsed.externalScoreboard
        : DEFAULT_APP_SETTINGS.externalScoreboard,
  };
}

export function loadAppSettings(): AppScoringSettings {
  try {
    const raw = localStorage.getItem(APP_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppScoringSettings>;
    return normalizeAppSettings(parsed);
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export function saveAppSettings(settings: AppScoringSettings): void {
  safeLocalStorageWrite(APP_SETTINGS_KEY, 'app_settings', settings);
  void idbWrite('app_settings', settings);
}
