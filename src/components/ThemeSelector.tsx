import React, { useState, useEffect } from 'react';
import {
  useTheme,
  THEME_PRESETS,
  isValidHexColor,
  normalizeHexColor,
  hexToRgba,
} from '../context/ThemeContext';
import skullImage from '../assets/images/aravan_skull_core_1790922135848.jpg';
import { Check, SlidersHorizontal, RotateCcw, Link2, Unlink } from 'lucide-react';

interface ChannelPickerProps {
  label: string;
  value: string;
  isCustom: boolean;
  onChange: (hex: string) => void;
  onResetLink: () => void;
}

const ChannelColorPicker: React.FC<ChannelPickerProps> = ({
  label,
  value,
  isCustom,
  onChange,
  onResetLink,
}) => {
  const [hexDraft, setHexDraft] = useState(value);

  useEffect(() => {
    setHexDraft(value);
  }, [value]);

  const handleHexTextChange = (raw: string) => {
    setHexDraft(raw);
    if (isValidHexColor(raw)) {
      onChange(normalizeHexColor(raw));
    }
  };

  return (
    <div className="p-2.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-semibold truncate">
          {label}
        </span>
        {isCustom ? (
          <button
            type="button"
            onClick={onResetLink}
            className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
            title="Re-link to active theme"
          >
            Auto
          </button>
        ) : (
          <span className="text-[9px] font-mono text-zinc-500">Theme</span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="color"
          value={normalizeHexColor(value)}
          onChange={(e) => onChange(normalizeHexColor(e.target.value))}
          aria-label={`${label} color picker`}
          className="w-7 h-7 rounded-lg border border-zinc-700 bg-transparent cursor-pointer shrink-0 p-0"
        />
        <input
          type="text"
          value={hexDraft}
          onChange={(e) => handleHexTextChange(e.target.value)}
          maxLength={7}
          aria-label={`${label} hex`}
          className="w-full bg-zinc-900/80 border border-zinc-800 rounded-lg px-2 py-1 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-zinc-500"
        />
      </div>
    </div>
  );
};

export const ThemeSelector: React.FC = () => {
  const {
    currentTheme,
    prefs,
    syncMode,
    effectiveUiAccent,
    effectiveCosmicAccent,
    effectiveSkullColors,
    setTheme,
    setCustomThemeColor,
    setSyncMode,
    applyTargets,
    toggleApplyTarget,
    setUiAccentOverride,
    setCosmicAccentOverride,
    setSkullPrimaryOverride,
    setSkullEyeOverride,
    setSkullElectricOverride,
    resetVisualSettings,
  } = useTheme();

  const [showSeparateControls, setShowSeparateControls] = useState(false);
  const [customHexInput, setCustomHexInput] = useState(currentTheme.accent);

  useEffect(() => {
    setCustomHexInput(currentTheme.accent);
  }, [currentTheme.accent]);

  const handleCustomHexInput = (val: string) => {
    setCustomHexInput(val);
    if (isValidHexColor(val)) {
      setCustomThemeColor(val);
    }
  };

  const previewList = [
    { id: 'electric-blue', label: 'Electric Blue', hue: 0, border: 'border-cyan-500/40' },
    { id: 'emerald', label: 'Matrix Emerald', hue: 240, border: 'border-emerald-500/40' },
    { id: 'crimson', label: 'Crimson Red', hue: 140, border: 'border-rose-500/40' },
    { id: 'violet', label: 'Neon Violet', hue: 45, border: 'border-violet-500/40' },
    { id: 'amber', label: 'Golden Amber', hue: 180, border: 'border-amber-500/40' },
  ];

  return (
    <div
      className="w-full max-w-5xl mx-auto mt-6 p-4 rounded-2xl bg-zinc-950/80 border backdrop-blur-xl shadow-2xl flex flex-col gap-4 select-none transition-colors duration-300"
      style={{ borderColor: hexToRgba(effectiveUiAccent, 0.28) }}
    >
      <div className="flex flex-col lg:flex-row items-stretch gap-4">
        {/* 1. Theme & Color Scheme Swatches + Custom HEX */}
        <div className="flex-1 p-3.5 rounded-xl bg-zinc-900/50 border border-zinc-800/60 flex flex-col justify-between gap-3">
          <div className="text-[11px] font-mono tracking-wider text-zinc-400 uppercase font-semibold flex items-center justify-between gap-2 flex-wrap">
            <span>CHANGE THEME / COLOR SCHEME</span>
            <span className="text-xs font-sans font-medium" style={{ color: effectiveUiAccent }}>
              {currentTheme.name}
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {THEME_PRESETS.map((t) => {
              const isSelected = t.id === currentTheme.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  title={t.name}
                  aria-label={`Theme ${t.name}`}
                  className="group relative flex flex-col items-center focus:outline-none"
                >
                  <div
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all duration-200 border border-white/20 ${
                      isSelected
                        ? 'scale-110 shadow-[0_0_14px_rgba(255,255,255,0.45)] ring-2 ring-white/80'
                        : 'hover:scale-105 opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: t.accent }}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-zinc-950 stroke-[3]" />}
                  </div>
                </button>
              );
            })}

            {/* Custom HEX Color Picker */}
            <div
              className="flex items-center gap-1.5 ml-1 px-2 py-1 rounded-lg bg-zinc-950/80 border border-zinc-800"
              title="Custom HEX theme color"
            >
              <input
                type="color"
                value={normalizeHexColor(currentTheme.accent)}
                onChange={(e) => setCustomThemeColor(e.target.value)}
                aria-label="Custom theme HEX picker"
                className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
              />
              <input
                type="text"
                value={customHexInput}
                onChange={(e) => handleCustomHexInput(e.target.value)}
                maxLength={7}
                aria-label="Custom theme HEX value"
                placeholder="#00FF66"
                className="w-16 bg-transparent text-[11px] font-mono text-zinc-200 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 2. Apply To Targets + Sync Mode */}
        <div className="w-full lg:w-72 p-3.5 rounded-xl bg-zinc-900/50 border border-zinc-800/60 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono tracking-wider text-zinc-400 uppercase font-semibold">
              APPLY TO & SYNC
            </span>
            <button
              type="button"
              onClick={resetVisualSettings}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-950/80 hover:bg-zinc-800 border border-zinc-800 text-[10px] font-mono text-zinc-300 hover:text-white transition-colors"
              title="Reset theme, colors & skull glow settings to default (preserves memory & voice)"
            >
              <RotateCcw className="w-3 h-3 text-amber-400" />
              <span>Reset Visuals</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {(['background', 'accents', 'glow'] as const).map((target) => {
              const isActive = applyTargets[target];
              const labels = { background: 'Background', accents: 'UI Accents', glow: 'Skull Glow' };
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => toggleApplyTarget(target)}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all duration-200 border ${
                    isActive
                      ? 'bg-zinc-800/90 text-white border-zinc-700 shadow-sm'
                      : 'bg-zinc-950/40 text-zinc-500 border-zinc-800/60 hover:text-zinc-300'
                  }`}
                >
                  <span>{labels[target]}</span>
                  {isActive && (
                    <span className="ml-1 text-[9px]" style={{ color: effectiveUiAccent }}>
                      ●
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSyncMode('auto')}
              className={`flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded-lg text-[10px] font-mono font-semibold border transition-all ${
                syncMode === 'auto'
                  ? 'bg-zinc-800 text-white'
                  : 'bg-zinc-950/40 text-zinc-500 border-zinc-800/60 hover:text-zinc-300'
              }`}
              style={syncMode === 'auto' ? { borderColor: effectiveUiAccent } : undefined}
              title="Skull glow colors automatically sync with selected theme"
            >
              <Link2 className="w-3 h-3" style={syncMode === 'auto' ? { color: effectiveUiAccent } : undefined} />
              <span>AUTO SYNC</span>
            </button>
            <button
              type="button"
              onClick={() => setSyncMode('custom')}
              className={`flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded-lg text-[10px] font-mono font-semibold border transition-all ${
                syncMode === 'custom'
                  ? 'bg-zinc-800 text-white'
                  : 'bg-zinc-950/40 text-zinc-500 border-zinc-800/60 hover:text-zinc-300'
              }`}
              style={syncMode === 'custom' ? { borderColor: effectiveUiAccent } : undefined}
              title="Keep custom skull glow colors independent from theme changes"
            >
              <Unlink className="w-3 h-3" style={syncMode === 'custom' ? { color: effectiveUiAccent } : undefined} />
              <span>CUSTOM</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSeparateControls((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-semibold border transition-all flex items-center gap-1 ${
                showSeparateControls
                  ? 'bg-zinc-800 text-white border-zinc-600'
                  : 'bg-zinc-950/60 text-zinc-400 border-zinc-800 hover:text-white'
              }`}
              title="Configure separate colors for UI, Skull Primary, Eyes, Electric & Cosmic Background"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Channels</span>
            </button>
          </div>
        </div>

        {/* 3. Live Skull Previews */}
        <div className="w-full lg:w-64 p-3.5 rounded-xl bg-zinc-900/50 border border-zinc-800/60 flex flex-col justify-between">
          <div className="text-[11px] font-mono tracking-wider text-zinc-400 uppercase font-semibold mb-3">
            PREVIEWS
          </div>
          <div className="flex items-center justify-between gap-1.5">
            {previewList.map((p) => {
              const isSelected = p.id === currentTheme.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTheme(p.id)}
                  title={`Switch to ${p.label}`}
                  className={`relative w-10 h-10 rounded-lg overflow-hidden border transition-all duration-200 ${
                    isSelected ? 'scale-105 shadow-md ring-1' : `${p.border} opacity-70 hover:opacity-100 hover:scale-105`
                  }`}
                  style={isSelected ? { borderColor: effectiveUiAccent, boxShadow: `0 0 12px ${hexToRgba(effectiveUiAccent, 0.35)}` } : undefined}
                >
                  <img
                    src={skullImage}
                    alt={p.label}
                    className="w-full h-full object-cover"
                    style={{ filter: `hue-rotate(${p.hue}deg)` }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Collapsible Separate Per-Channel Color Controls */}
      {showSeparateControls && (
        <div className="pt-3 border-t border-zinc-800/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 animate-fade-in">
          <ChannelColorPicker
            label="UI Accent"
            value={effectiveUiAccent}
            isCustom={!!prefs.uiAccentOverride}
            onChange={(hex) => setUiAccentOverride(hex)}
            onResetLink={() => setUiAccentOverride(null)}
          />
          <ChannelColorPicker
            label="Skull Primary Glow"
            value={effectiveSkullColors.primary}
            isCustom={syncMode === 'custom' && !!prefs.skullPrimaryOverride}
            onChange={(hex) => setSkullPrimaryOverride(hex)}
            onResetLink={() => setSkullPrimaryOverride(null)}
          />
          <ChannelColorPicker
            label="Skull Eye Glow"
            value={effectiveSkullColors.eye}
            isCustom={syncMode === 'custom' && !!prefs.skullEyeOverride}
            onChange={(hex) => setSkullEyeOverride(hex)}
            onResetLink={() => setSkullEyeOverride(null)}
          />
          <ChannelColorPicker
            label="Skull Electric Glow"
            value={effectiveSkullColors.electric}
            isCustom={syncMode === 'custom' && !!prefs.skullElectricOverride}
            onChange={(hex) => setSkullElectricOverride(hex)}
            onResetLink={() => setSkullElectricOverride(null)}
          />
          <ChannelColorPicker
            label="Cosmic Background"
            value={effectiveCosmicAccent}
            isCustom={!!prefs.cosmicAccentOverride}
            onChange={(hex) => setCosmicAccentOverride(hex)}
            onResetLink={() => setCosmicAccentOverride(null)}
          />
        </div>
      )}
    </div>
  );
};
