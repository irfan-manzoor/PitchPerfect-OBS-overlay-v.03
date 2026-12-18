import { idbWrite, safeLocalStorageWrite } from './offlineStorage';

export type ExportCardTheme = 'dark' | 'light';

export interface BrandSettings {
  organizationName: string;
  tournamentSubtitle: string;
  exportTheme: ExportCardTheme;
}

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  organizationName: 'Sahir Associates',
  tournamentSubtitle: 'Official Cricket Scoring & Match Operations',
  exportTheme: 'dark',
};

const BRAND_SETTINGS_KEY = 'overlog_brand_settings_v1';

export function normalizeBrandSettings(
  parsed: Partial<BrandSettings> | null | undefined
): BrandSettings {
  if (!parsed) return { ...DEFAULT_BRAND_SETTINGS };
  return {
    organizationName:
      typeof parsed.organizationName === 'string' && parsed.organizationName.trim()
        ? parsed.organizationName.trim()
        : DEFAULT_BRAND_SETTINGS.organizationName,
    tournamentSubtitle:
      typeof parsed.tournamentSubtitle === 'string'
        ? parsed.tournamentSubtitle
        : DEFAULT_BRAND_SETTINGS.tournamentSubtitle,
    exportTheme: parsed.exportTheme === 'light' ? 'light' : 'dark',
  };
}

export function loadBrandSettings(): BrandSettings {
  try {
    const raw = window.localStorage.getItem(BRAND_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_BRAND_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<BrandSettings>;
    return normalizeBrandSettings(parsed);
  } catch {
    return { ...DEFAULT_BRAND_SETTINGS };
  }
}

export function saveBrandSettings(settings: BrandSettings): void {
  safeLocalStorageWrite(BRAND_SETTINGS_KEY, 'brand_settings', settings);
  void idbWrite('brand_settings', settings);
}
