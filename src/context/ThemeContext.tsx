import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';

export interface ThemePreset {
  id: string;
  name: string;
  accent: string;
  secondary: string;
  glow: string;
  hueRotate: number;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'cyber-green', name: 'Cyber Green (#00FF66)', accent: '#00FF66', secondary: '#00E5FF', glow: 'rgba(0, 255, 102, 0.45)', hueRotate: 120 },
  { id: 'electric-blue', name: 'Electric Blue', accent: '#00BFFF', secondary: '#7A2CFF', glow: 'rgba(0, 191, 255, 0.4)', hueRotate: 0 },
  { id: 'cyan', name: 'Cyber Cyan', accent: '#00E5FF', secondary: '#38BDF8', glow: 'rgba(0, 229, 255, 0.4)', hueRotate: -25 },
  { id: 'violet', name: 'Neon Violet', accent: '#7A2CFF', secondary: '#C026FF', glow: 'rgba(122, 44, 255, 0.4)', hueRotate: 45 },
  { id: 'magenta', name: 'Plasma Magenta', accent: '#C026FF', secondary: '#E052FF', glow: 'rgba(192, 38, 255, 0.4)', hueRotate: 80 },
  { id: 'pink', name: 'Neon Pink', accent: '#EC4899', secondary: '#F472B6', glow: 'rgba(236, 72, 153, 0.4)', hueRotate: 105 },
  { id: 'crimson', name: 'Crimson Red', accent: '#EF4444', secondary: '#F97316', glow: 'rgba(239, 68, 68, 0.4)', hueRotate: 140 },
  { id: 'orange', name: 'Solar Orange', accent: '#F97316', secondary: '#F59E0B', glow: 'rgba(249, 115, 22, 0.4)', hueRotate: 165 },
  { id: 'amber', name: 'Golden Amber', accent: '#F59E0B', secondary: '#EAB308', glow: 'rgba(245, 158, 11, 0.4)', hueRotate: 180 },
  { id: 'yellow', name: 'Volt Yellow', accent: '#FACC15', secondary: '#FDE047', glow: 'rgba(250, 204, 21, 0.4)', hueRotate: 195 },
  { id: 'emerald', name: 'Matrix Emerald', accent: '#10B981', secondary: '#059669', glow: 'rgba(16, 185, 129, 0.4)', hueRotate: 240 },
  { id: 'teal', name: 'Deep Teal', accent: '#14B8A6', secondary: '#06B6D4', glow: 'rgba(20, 184, 166, 0.4)', hueRotate: 220 },
  { id: 'ice-blue', name: 'Ice Blue', accent: '#38BDF8', secondary: '#818CF8', glow: 'rgba(56, 189, 248, 0.4)', hueRotate: -15 },
  { id: 'white', name: 'Arctic White', accent: '#F1F5F9', secondary: '#94A3B8', glow: 'rgba(241, 245, 249, 0.4)', hueRotate: 0 },
];

export const COLOR_SWATCHES: { id: string; label: string; hex: string }[] = [
  { id: 'cyan', label: 'Cyan', hex: '#00E5FF' },
  { id: 'electric-blue', label: 'Blue', hex: '#00BFFF' },
  { id: 'violet', label: 'Purple', hex: '#7A2CFF' },
  { id: 'pink', label: 'Pink', hex: '#EC4899' },
  { id: 'crimson', label: 'Red', hex: '#EF4444' },
  { id: 'orange', label: 'Orange', hex: '#F97316' },
  { id: 'yellow', label: 'Yellow', hex: '#FACC15' },
  { id: 'cyber-green', label: 'Green', hex: '#00FF66' },
  { id: 'teal', label: 'Teal', hex: '#14B8A6' },
  { id: 'white', label: 'White', hex: '#F1F5F9' },
];

export interface ApplyTargets {
  background: boolean;
  accents: boolean;
  glow: boolean;
}

export type SkullSyncMode = 'auto' | 'custom';

export interface VisualPreferencesState {
  themeId: string;
  customThemeHex: string;
  syncMode: SkullSyncMode;
  applyTargets: ApplyTargets;
  uiAccentOverride: string | null;
  cosmicAccentOverride: string | null;
  skullPrimaryOverride: string | null;
  skullEyeOverride: string | null;
  skullElectricOverride: string | null;
}

export const VISUAL_PREFS_STORAGE_KEY = 'aravan_visual_preferences_v2';
export const DEFAULT_THEME_ID = 'cyber-green';

export const DEFAULT_VISUAL_PREFS: VisualPreferencesState = {
  themeId: DEFAULT_THEME_ID,
  customThemeHex: '#00FF66',
  syncMode: 'auto',
  applyTargets: { background: true, accents: true, glow: true },
  uiAccentOverride: null,
  cosmicAccentOverride: null,
  skullPrimaryOverride: null,
  skullEyeOverride: null,
  skullElectricOverride: null,
};

export function normalizeHexColor(value: unknown, fallback = '#00FF66'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function isValidHexColor(value: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHexColor(hex, '#00FF66').slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
}

/**
 * Generates a complementary deeper/secondary hex shade for custom colors
 * so skulls and nebulas retain natural contrast and 3D depth.
 */
export function deriveSecondaryHex(primaryHex: string): string {
  const { r, g, b } = hexToRgb(primaryHex);
  const shiftR = Math.round(Math.min(255, r * 0.45 + 65));
  const shiftG = Math.round(Math.min(255, g * 0.65 + 40));
  const shiftB = Math.round(Math.min(255, b * 0.75 + 75));
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(shiftR)}${toHex(shiftG)}${toHex(shiftB)}`.toUpperCase();
}

export function sanitizeVisualPreferences(raw: unknown): VisualPreferencesState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_VISUAL_PREFS, applyTargets: { ...DEFAULT_VISUAL_PREFS.applyTargets } };
  }
  const obj = raw as Record<string, unknown>;
  const rawTargets =
    obj.applyTargets && typeof obj.applyTargets === 'object' && !Array.isArray(obj.applyTargets)
      ? (obj.applyTargets as Record<string, unknown>)
      : {};

  const themeIdCandidate = typeof obj.themeId === 'string' ? obj.themeId : DEFAULT_THEME_ID;
  const knownPreset = THEME_PRESETS.some((p) => p.id === themeIdCandidate);
  const themeId = knownPreset || themeIdCandidate === 'custom' ? themeIdCandidate : DEFAULT_THEME_ID;

  const sanitizeOptionalHex = (val: unknown): string | null =>
    typeof val === 'string' && isValidHexColor(val) ? normalizeHexColor(val) : null;

  return {
    themeId,
    customThemeHex: normalizeHexColor(obj.customThemeHex, DEFAULT_VISUAL_PREFS.customThemeHex),
    syncMode: obj.syncMode === 'custom' ? 'custom' : 'auto',
    applyTargets: {
      background: typeof rawTargets.background === 'boolean' ? rawTargets.background : true,
      accents: typeof rawTargets.accents === 'boolean' ? rawTargets.accents : true,
      glow: typeof rawTargets.glow === 'boolean' ? rawTargets.glow : true,
    },
    uiAccentOverride: sanitizeOptionalHex(obj.uiAccentOverride),
    cosmicAccentOverride: sanitizeOptionalHex(obj.cosmicAccentOverride),
    skullPrimaryOverride: sanitizeOptionalHex(obj.skullPrimaryOverride),
    skullEyeOverride: sanitizeOptionalHex(obj.skullEyeOverride),
    skullElectricOverride: sanitizeOptionalHex(obj.skullElectricOverride),
  };
}

function loadInitialVisualPreferences(): VisualPreferencesState {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VISUAL_PREFS, applyTargets: { ...DEFAULT_VISUAL_PREFS.applyTargets } };
  }
  try {
    const savedV2 = localStorage.getItem(VISUAL_PREFS_STORAGE_KEY);
    if (savedV2) {
      return sanitizeVisualPreferences(JSON.parse(savedV2));
    }
    // Migrate legacy theme keys without breaking saved preferences
    const legacyTheme = localStorage.getItem('aravan_theme');
    const legacyTargets = localStorage.getItem('aravan_theme_targets');
    return sanitizeVisualPreferences({
      themeId: legacyTheme || DEFAULT_THEME_ID,
      applyTargets: legacyTargets ? JSON.parse(legacyTargets) : DEFAULT_VISUAL_PREFS.applyTargets,
    });
  } catch {
    return { ...DEFAULT_VISUAL_PREFS, applyTargets: { ...DEFAULT_VISUAL_PREFS.applyTargets } };
  }
}

export interface EffectiveSkullColors {
  primary: string;
  eye: string;
  electric: string;
}

interface ThemeContextType {
  currentTheme: ThemePreset;
  prefs: VisualPreferencesState;
  syncMode: SkullSyncMode;
  applyTargets: ApplyTargets;
  effectiveUiAccent: string;
  effectiveUiSecondary: string;
  effectiveCosmicAccent: string;
  effectiveCosmicSecondary: string;
  effectiveSkullColors: EffectiveSkullColors;
  setTheme: (idOrHex: string) => void;
  setCustomThemeColor: (hex: string) => void;
  setSyncMode: (mode: SkullSyncMode) => void;
  toggleApplyTarget: (target: keyof ApplyTargets) => void;
  setUiAccentOverride: (hex: string | null) => void;
  setCosmicAccentOverride: (hex: string | null) => void;
  setSkullPrimaryOverride: (hex: string | null) => void;
  setSkullEyeOverride: (hex: string | null) => void;
  setSkullElectricOverride: (hex: string | null) => void;
  resetVisualSettings: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<VisualPreferencesState>(loadInitialVisualPreferences);

  // Persist visual preferences cleanly
  useEffect(() => {
    try {
      localStorage.setItem(VISUAL_PREFS_STORAGE_KEY, JSON.stringify(prefs));
      localStorage.setItem('aravan_theme', prefs.themeId);
      localStorage.setItem('aravan_theme_targets', JSON.stringify(prefs.applyTargets));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  const currentTheme: ThemePreset = useMemo(() => {
    if (prefs.themeId === 'custom') {
      const hex = normalizeHexColor(prefs.customThemeHex, '#00FF66');
      return {
        id: 'custom',
        name: `Custom (${hex})`,
        accent: hex,
        secondary: deriveSecondaryHex(hex),
        glow: hexToRgba(hex, 0.42),
        hueRotate: 0,
      };
    }
    return THEME_PRESETS.find((t) => t.id === prefs.themeId) || THEME_PRESETS[0];
  }, [prefs.themeId, prefs.customThemeHex]);

  const effectiveUiAccent = useMemo(() => {
    if (!prefs.applyTargets.accents) return '#00E5FF';
    return prefs.uiAccentOverride || currentTheme.accent;
  }, [prefs.applyTargets.accents, prefs.uiAccentOverride, currentTheme.accent]);

  const effectiveUiSecondary = useMemo(() => {
    if (!prefs.applyTargets.accents) return '#7A2CFF';
    return prefs.cosmicAccentOverride || currentTheme.secondary;
  }, [prefs.applyTargets.accents, prefs.cosmicAccentOverride, currentTheme.secondary]);

  const effectiveCosmicAccent = useMemo(() => {
    if (!prefs.applyTargets.background) return '#7A2CFF';
    return prefs.cosmicAccentOverride || currentTheme.accent;
  }, [prefs.applyTargets.background, prefs.cosmicAccentOverride, currentTheme.accent]);

  const effectiveCosmicSecondary = useMemo(() => {
    if (!prefs.applyTargets.background) return '#00BFFF';
    return prefs.cosmicAccentOverride
      ? deriveSecondaryHex(prefs.cosmicAccentOverride)
      : currentTheme.secondary;
  }, [prefs.applyTargets.background, prefs.cosmicAccentOverride, currentTheme.secondary]);

  const effectiveSkullColors: EffectiveSkullColors = useMemo(() => {
    if (prefs.syncMode === 'custom') {
      return {
        primary: prefs.skullPrimaryOverride || currentTheme.accent,
        eye: prefs.skullEyeOverride || prefs.skullPrimaryOverride || currentTheme.accent,
        electric: prefs.skullElectricOverride || currentTheme.secondary,
      };
    }
    // AUTO SYNC: follow selected theme when glow target is active; otherwise keep cyber baseline
    if (!prefs.applyTargets.glow) {
      return {
        primary: '#00FF66',
        eye: '#00FF66',
        electric: '#00E5FF',
      };
    }
    return {
      primary: currentTheme.accent,
      eye: currentTheme.accent,
      electric: currentTheme.secondary,
    };
  }, [
    prefs.syncMode,
    prefs.applyTargets.glow,
    prefs.skullPrimaryOverride,
    prefs.skullEyeOverride,
    prefs.skullElectricOverride,
    currentTheme.accent,
    currentTheme.secondary,
  ]);

  const setTheme = useCallback((idOrHex: string) => {
    const trimmed = String(idOrHex || '').trim();
    if (isValidHexColor(trimmed)) {
      const normalized = normalizeHexColor(trimmed);
      setPrefs((prev) => ({
        ...prev,
        themeId: 'custom',
        customThemeHex: normalized,
        ...(prev.syncMode === 'auto'
          ? {
              skullPrimaryOverride: null,
              skullEyeOverride: null,
              skullElectricOverride: null,
            }
          : {}),
      }));
      return;
    }

    const matched = THEME_PRESETS.find((t) => t.id === trimmed);
    const nextId = matched ? matched.id : DEFAULT_THEME_ID;
    setPrefs((prev) => ({
      ...prev,
      themeId: nextId,
      ...(prev.syncMode === 'auto'
        ? {
            skullPrimaryOverride: null,
            skullEyeOverride: null,
            skullElectricOverride: null,
          }
        : {}),
    }));
  }, []);

  const setCustomThemeColor = useCallback((hex: string) => {
    if (!isValidHexColor(hex)) return;
    const normalized = normalizeHexColor(hex);
    setPrefs((prev) => ({
      ...prev,
      themeId: 'custom',
      customThemeHex: normalized,
      ...(prev.syncMode === 'auto'
        ? {
            skullPrimaryOverride: null,
            skullEyeOverride: null,
            skullElectricOverride: null,
          }
        : {}),
    }));
  }, []);

  const setSyncMode = useCallback(
    (mode: SkullSyncMode) => {
      setPrefs((prev) => {
        if (mode === 'auto') {
          return {
            ...prev,
            syncMode: 'auto',
            skullPrimaryOverride: null,
            skullEyeOverride: null,
            skullElectricOverride: null,
          };
        }
        // Entering custom mode: seed from current theme if overrides were unset
        return {
          ...prev,
          syncMode: 'custom',
          skullPrimaryOverride: prev.skullPrimaryOverride || currentTheme.accent,
          skullEyeOverride: prev.skullEyeOverride || currentTheme.accent,
          skullElectricOverride: prev.skullElectricOverride || currentTheme.secondary,
        };
      });
    },
    [currentTheme.accent, currentTheme.secondary]
  );

  const toggleApplyTarget = useCallback((target: keyof ApplyTargets) => {
    setPrefs((prev) => ({
      ...prev,
      applyTargets: {
        ...prev.applyTargets,
        [target]: !prev.applyTargets[target],
      },
    }));
  }, []);

  const setUiAccentOverride = useCallback((hex: string | null) => {
    setPrefs((prev) => ({
      ...prev,
      uiAccentOverride: hex && isValidHexColor(hex) ? normalizeHexColor(hex) : null,
    }));
  }, []);

  const setCosmicAccentOverride = useCallback((hex: string | null) => {
    setPrefs((prev) => ({
      ...prev,
      cosmicAccentOverride: hex && isValidHexColor(hex) ? normalizeHexColor(hex) : null,
    }));
  }, []);

  const setSkullPrimaryOverride = useCallback((hex: string | null) => {
    setPrefs((prev) => ({
      ...prev,
      syncMode: hex ? 'custom' : prev.syncMode,
      skullPrimaryOverride: hex && isValidHexColor(hex) ? normalizeHexColor(hex) : null,
    }));
  }, []);

  const setSkullEyeOverride = useCallback((hex: string | null) => {
    setPrefs((prev) => ({
      ...prev,
      syncMode: hex ? 'custom' : prev.syncMode,
      skullEyeOverride: hex && isValidHexColor(hex) ? normalizeHexColor(hex) : null,
    }));
  }, []);

  const setSkullElectricOverride = useCallback((hex: string | null) => {
    setPrefs((prev) => ({
      ...prev,
      syncMode: hex ? 'custom' : prev.syncMode,
      skullElectricOverride: hex && isValidHexColor(hex) ? normalizeHexColor(hex) : null,
    }));
  }, []);

  const resetVisualSettings = useCallback(() => {
    const cleanDefaults: VisualPreferencesState = {
      ...DEFAULT_VISUAL_PREFS,
      applyTargets: { ...DEFAULT_VISUAL_PREFS.applyTargets },
    };
    setPrefs(cleanDefaults);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('aravan:reset_visuals'));
    }
  }, []);

  // Synchronize live CSS variables onto :root so the entire app reacts immediately without reload
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.style.setProperty('--aravan-accent', effectiveUiAccent);
    root.style.setProperty('--aravan-secondary', effectiveUiSecondary);
    root.style.setProperty('--aravan-glow', hexToRgba(effectiveUiAccent, 0.42));
    root.style.setProperty('--aravan-glow-soft', hexToRgba(effectiveUiAccent, 0.16));
    root.style.setProperty('--aravan-border', hexToRgba(effectiveUiAccent, 0.38));
    root.style.setProperty('--aravan-bg-tint', hexToRgba(effectiveCosmicAccent, 0.10));
    root.style.setProperty('--aravan-cosmic-primary', effectiveCosmicAccent);
    root.style.setProperty('--aravan-cosmic-secondary', effectiveCosmicSecondary);
    root.style.setProperty('--aravan-skull-primary', effectiveSkullColors.primary);
    root.style.setProperty('--aravan-skull-eye', effectiveSkullColors.eye);
    root.style.setProperty('--aravan-skull-electric', effectiveSkullColors.electric);
    root.style.setProperty('--aravan-hue-rotate', `${currentTheme.hueRotate}deg`);
  }, [
    effectiveUiAccent,
    effectiveUiSecondary,
    effectiveCosmicAccent,
    effectiveCosmicSecondary,
    effectiveSkullColors,
    currentTheme.hueRotate,
  ]);

  const value = useMemo(
    () => ({
      currentTheme,
      prefs,
      syncMode: prefs.syncMode,
      applyTargets: prefs.applyTargets,
      effectiveUiAccent,
      effectiveUiSecondary,
      effectiveCosmicAccent,
      effectiveCosmicSecondary,
      effectiveSkullColors,
      setTheme,
      setCustomThemeColor,
      setSyncMode,
      toggleApplyTarget,
      setUiAccentOverride,
      setCosmicAccentOverride,
      setSkullPrimaryOverride,
      setSkullEyeOverride,
      setSkullElectricOverride,
      resetVisualSettings,
    }),
    [
      currentTheme,
      prefs,
      effectiveUiAccent,
      effectiveUiSecondary,
      effectiveCosmicAccent,
      effectiveCosmicSecondary,
      effectiveSkullColors,
      setTheme,
      setCustomThemeColor,
      setSyncMode,
      toggleApplyTarget,
      setUiAccentOverride,
      setCosmicAccentOverride,
      setSkullPrimaryOverride,
      setSkullEyeOverride,
      setSkullElectricOverride,
      resetVisualSettings,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
