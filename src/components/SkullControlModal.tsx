/**
 * SkullControlModal.tsx - Futuristic Glass Holographic Skull Control Console
 *
 * - Real-time sliders: Master Glow, Eye Glow, Electric Glow, Purple Energy, Cyan Energy,
 *   Fog, Particles, Bloom, Talking Glow.
 * - Quick Presets: CALM, DEFAULT, CYBER, POWER, ULTRA, NIGHT.
 * - Synchronization Mode: AUTO SYNC (Skull Follows Theme) vs CUSTOM (Independent Skull Glow).
 * - Separate Color Channels + Custom HEX + Spectral Color Mix Balance.
 * - Animation Speeds: Energy Speed, Lightning Speed, Fog Speed, Particle Speed,
 *   Talking Reactivity, Cursor Follow Strength.
 * - RESET button restores visual appearance only without resetting memory or voice.
 */

import React, { useState } from 'react';
import { useSkullControls } from '../context/SkullControlsContext';
import {
  useTheme,
  THEME_PRESETS,
  normalizeHexColor,
  isValidHexColor,
  hexToRgba,
} from '../context/ThemeContext';
import { GlowPresetName } from '../types';
import {
  Sparkles,
  Zap,
  RotateCcw,
  X,
  Gauge,
  Palette,
  Link2,
  Unlink,
} from 'lucide-react';

interface SkullControlModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SkullControlModal: React.FC<SkullControlModalProps> = ({ isOpen, onClose }) => {
  const { controls, updateControl, updateColorMix, applyPreset } = useSkullControls();
  const {
    currentTheme,
    prefs,
    syncMode,
    effectiveUiAccent,
    effectiveUiSecondary,
    effectiveCosmicAccent,
    effectiveSkullColors,
    setTheme,
    setCustomThemeColor,
    setSyncMode,
    setUiAccentOverride,
    setCosmicAccentOverride,
    setSkullPrimaryOverride,
    setSkullEyeOverride,
    setSkullElectricOverride,
    resetVisualSettings,
  } = useTheme();
  const [activeTab, setActiveTab] = useState<'glow' | 'colors' | 'dynamics'>('glow');

  if (!isOpen) return null;

  const presets: { id: GlowPresetName; label: string; desc: string }[] = [
    { id: 'default', label: 'DEFAULT', desc: 'Reference cinematic balance' },
    { id: 'calm', label: 'CALM', desc: 'Low glow, calm particles' },
    { id: 'cyber', label: 'CYBER', desc: 'Cyan-heavy electric aura' },
    { id: 'power', label: 'POWER', desc: 'High purple/cyan energy' },
    { id: 'ultra', label: 'ULTRA', desc: 'Maximum visual intensity' },
    { id: 'night', label: 'NIGHT', desc: 'Subtle stealth lumination' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md animate-fade-in font-sans">
      <div
        className="relative w-full max-w-2xl bg-zinc-950/90 border rounded-3xl backdrop-blur-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{
          borderColor: hexToRgba(effectiveUiAccent, 0.42),
          boxShadow: `0 0 50px ${hexToRgba(effectiveUiSecondary, 0.25)}`,
        }}
      >
        {/* Futuristic Top Header Bar */}
        <div
          className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between"
          style={{
            background: `linear-gradient(90deg, ${hexToRgba(effectiveUiSecondary, 0.22)}, rgba(9,9,11,0.92), ${hexToRgba(effectiveUiAccent, 0.16)})`,
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shadow-lg"
              style={{
                backgroundColor: hexToRgba(effectiveUiAccent, 0.18),
                border: `1px solid ${hexToRgba(effectiveUiAccent, 0.45)}`,
                color: effectiveUiAccent,
              }}
            >
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold tracking-wider text-white uppercase">
                  SKULL CONTROL
                </h2>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                  style={{
                    backgroundColor: hexToRgba(effectiveUiAccent, 0.16),
                    border: `1px solid ${hexToRgba(effectiveUiAccent, 0.45)}`,
                    color: effectiveUiAccent,
                  }}
                >
                  REAL-TIME
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 font-mono">
                Cinematic luminescence, energy physics & independent glow console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={resetVisualSettings}
              className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-700/60 text-zinc-300 hover:text-white text-xs font-mono transition-all"
              title="Reset visual preferences to default (preserves conversation memory, API keys & voice)"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>RESET</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Glow Presets Quick Selector Bar */}
        <div className="px-6 py-3 bg-zinc-950/60 border-b border-zinc-900 flex items-center gap-2 overflow-x-auto scrollbar-thin">
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest shrink-0 font-semibold">
            PRESETS:
          </span>
          {presets.map((p) => {
            const isActive = controls.preset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => applyPreset(p.id)}
                className={`px-3 py-1 rounded-xl text-xs font-mono font-bold tracking-wide transition-all shrink-0 ${
                  isActive
                    ? 'text-white shadow-md'
                    : 'bg-zinc-900/60 hover:bg-zinc-850 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
                style={
                  isActive
                    ? {
                        background: `linear-gradient(90deg, ${hexToRgba(effectiveUiAccent, 0.25)}, ${hexToRgba(effectiveUiSecondary, 0.25)})`,
                        border: `1px solid ${hexToRgba(effectiveUiAccent, 0.6)}`,
                      }
                    : undefined
                }
                title={p.desc}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Console Section Navigation Tabs */}
        <div className="px-6 pt-3 flex items-center gap-3 border-b border-zinc-900 text-xs font-mono">
          <button
            onClick={() => setActiveTab('glow')}
            className={`pb-2.5 font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'glow'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>LUMINESCENCE & BLOOM</span>
          </button>

          <button
            onClick={() => setActiveTab('colors')}
            className={`pb-2.5 font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'colors'
                ? 'border-violet-400 text-violet-300'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>COLOR & SYNC CHANNELS</span>
          </button>

          <button
            onClick={() => setActiveTab('dynamics')}
            className={`pb-2.5 font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'dynamics'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>SPEEDS & DYNAMICS</span>
          </button>
        </div>

        {/* Sliders & Channels Container */}
        <div className="p-6 overflow-y-auto space-y-5 scrollbar-thin">
          {/* TAB 1: LUMINESCENCE & BLOOM */}
          {activeTab === 'glow' && (
            <div className="space-y-4">
              <SliderRow
                label="MASTER GLOW"
                value={controls.masterGlow}
                onChange={(v) => updateControl('masterGlow', v)}
                accentColor="cyan"
                description="Global neon emissive intensity across all cranium and brain elements"
              />

              <SliderRow
                label="EYE GLOW"
                value={controls.eyeGlow}
                onChange={(v) => updateControl('eyeGlow', v)}
                accentColor="cyan"
                description="Bilateral cyber vortex eye PointLight illumination & pupil brightness"
              />

              <SliderRow
                label="ELECTRIC GLOW"
                value={controls.electricGlow}
                onChange={(v) => updateControl('electricGlow', v)}
                accentColor="violet"
                description="Cranial suture fissure lightning and fine wireframe contour intensity"
              />

              <SliderRow
                label="PURPLE ENERGY"
                value={controls.purpleEnergy}
                onChange={(v) => updateControl('purpleEnergy', v)}
                accentColor="violet"
                description="Secondary deep-violet quantum brain energy core radiation"
              />

              <SliderRow
                label="CYAN ENERGY"
                value={controls.cyanEnergy}
                onChange={(v) => updateControl('cyanEnergy', v)}
                accentColor="cyan"
                description="Electric cyan rim highlights and frontal vortex glow"
              />

              <SliderRow
                label="BLOOM POST-PROCESSING"
                value={controls.bloom}
                onChange={(v) => updateControl('bloom', v)}
                accentColor="violet"
                description="Optical neon lens diffusion and cinematic atmospheric glare"
              />

              <SliderRow
                label="TALKING GLOW BOOST"
                value={controls.talkingGlow}
                onChange={(v) => updateControl('talkingGlow', v)}
                accentColor="emerald"
                description="Luminance surge multiplier during active speech vocalization"
              />

              <SliderRow
                label="PARTICLE DENSITY"
                value={controls.particles}
                onChange={(v) => updateControl('particles', v)}
                accentColor="cyan"
                description="Floating 3D holographic quantum dust and neural spark opacity"
              />

              <SliderRow
                label="FOG DENSITY"
                value={controls.fog}
                onChange={(v) => updateControl('fog', v)}
                accentColor="violet"
                description="Atmospheric depth fog around holographic emitter perimeter"
              />
            </div>
          )}

          {/* TAB 2: COLOR & SYNC CHANNELS */}
          {activeTab === 'colors' && (
            <div className="space-y-5">
              {/* Synchronization Mode Selector */}
              <div className="p-3.5 rounded-2xl bg-zinc-900/50 border border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="text-xs font-mono font-bold text-zinc-200 uppercase">
                      SKULL SYNC MODE
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono">
                      {syncMode === 'auto'
                        ? 'AUTO SYNC: Skull glow follows selected theme automatically'
                        : 'CUSTOM: Skull glow stays independent across theme switches'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSyncMode('auto')}
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border flex items-center gap-1.5 transition-all ${
                        syncMode === 'auto'
                          ? 'bg-zinc-800 text-white'
                          : 'bg-zinc-950/60 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                      }`}
                      style={syncMode === 'auto' ? { borderColor: effectiveUiAccent } : undefined}
                    >
                      <Link2 className="w-3.5 h-3.5" style={syncMode === 'auto' ? { color: effectiveUiAccent } : undefined} />
                      <span>AUTO SYNC</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSyncMode('custom')}
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border flex items-center gap-1.5 transition-all ${
                        syncMode === 'custom'
                          ? 'bg-zinc-800 text-white'
                          : 'bg-zinc-950/60 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                      }`}
                      style={syncMode === 'custom' ? { borderColor: effectiveUiAccent } : undefined}
                    >
                      <Unlink className="w-3.5 h-3.5" style={syncMode === 'custom' ? { color: effectiveUiAccent } : undefined} />
                      <span>CUSTOM</span>
                    </button>
                  </div>
                </div>

                {/* Overall Theme Quick Swatches */}
                <div className="flex items-center flex-wrap gap-2 pt-2 border-t border-zinc-800/70">
                  {THEME_PRESETS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTheme(t.id)}
                      title={t.name}
                      className={`w-6 h-6 rounded-full border border-white/25 transition-transform ${
                        t.id === currentTheme.id ? 'scale-115 ring-2 ring-white' : 'opacity-80 hover:opacity-100 hover:scale-105'
                      }`}
                      style={{ backgroundColor: t.accent }}
                    />
                  ))}
                  <input
                    type="color"
                    value={normalizeHexColor(currentTheme.accent)}
                    onChange={(e) => setCustomThemeColor(e.target.value)}
                    title="Custom Theme HEX"
                    className="w-6 h-6 rounded cursor-pointer border border-zinc-700 bg-transparent p-0"
                  />
                </div>
              </div>

              {/* Separate Per-Layer Color Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ModalColorRow
                  label="UI Accent Color"
                  value={effectiveUiAccent}
                  isOverridden={!!prefs.uiAccentOverride}
                  onChange={setUiAccentOverride}
                  onClear={() => setUiAccentOverride(null)}
                />
                <ModalColorRow
                  label="Cosmic Background Accent"
                  value={effectiveCosmicAccent}
                  isOverridden={!!prefs.cosmicAccentOverride}
                  onChange={setCosmicAccentOverride}
                  onClear={() => setCosmicAccentOverride(null)}
                />
                <ModalColorRow
                  label="Skull Primary Glow"
                  value={effectiveSkullColors.primary}
                  isOverridden={syncMode === 'custom' && !!prefs.skullPrimaryOverride}
                  onChange={setSkullPrimaryOverride}
                  onClear={() => setSkullPrimaryOverride(null)}
                />
                <ModalColorRow
                  label="Skull Eye Glow"
                  value={effectiveSkullColors.eye}
                  isOverridden={syncMode === 'custom' && !!prefs.skullEyeOverride}
                  onChange={setSkullEyeOverride}
                  onClear={() => setSkullEyeOverride(null)}
                />
                <ModalColorRow
                  label="Skull Electric / Energy Glow"
                  value={effectiveSkullColors.electric}
                  isOverridden={syncMode === 'custom' && !!prefs.skullElectricOverride}
                  onChange={setSkullElectricOverride}
                  onClear={() => setSkullElectricOverride(null)}
                />
              </div>

              <div className="pt-2 border-t border-zinc-800/80 space-y-4">
                <p className="text-xs text-zinc-400 font-mono">
                  Fine-tune spectral mix balance while preserving dark glass cranium shading and depth.
                </p>

                <SliderRow
                  label="CYAN RATIO"
                  value={controls.colorMix.cyan}
                  onChange={(v) => updateColorMix('cyan', v)}
                  accentColor="cyan"
                  description="Cool electric cyan shift across wireframes when pushed above 80%"
                />

                <SliderRow
                  label="PURPLE RATIO"
                  value={controls.colorMix.purple}
                  onChange={(v) => updateColorMix('purple', v)}
                  accentColor="violet"
                  description="Deep violet harmonic shift in neural hemispheres above 75%"
                />

                <SliderRow
                  label="BLUE SPECTRUM"
                  value={controls.colorMix.blue}
                  onChange={(v) => updateColorMix('blue', v)}
                  accentColor="cyan"
                  description="Cool blue undertone on translucent dark cranium glass"
                />

                <SliderRow
                  label="MAGENTA ACCENT"
                  value={controls.colorMix.magenta}
                  onChange={(v) => updateColorMix('magenta', v)}
                  accentColor="pink"
                  description="Nasal bone bridge accent (#FF2A6D) and chromatic fringe"
                />
              </div>
            </div>
          )}

          {/* TAB 3: SPEEDS & DYNAMICS */}
          {activeTab === 'dynamics' && (
            <div className="space-y-4">
              <SliderRow
                label="ENERGY SPEED"
                value={controls.energySpeed}
                onChange={(v) => updateControl('energySpeed', v)}
                accentColor="cyan"
                description="Forehead vortex swirl & brain pulse cycle rate"
              />

              <SliderRow
                label="LIGHTNING SPEED"
                value={controls.lightningSpeed}
                onChange={(v) => updateControl('lightningSpeed', v)}
                accentColor="violet"
                description="Cranial fissure lightning and floor ring spin frequency"
              />

              <SliderRow
                label="PARTICLE DRIFT SPEED"
                value={controls.particleSpeed}
                onChange={(v) => updateControl('particleSpeed', v)}
                accentColor="cyan"
                description="Ascending vertical float velocity of quantum data sparks"
              />

              <SliderRow
                label="FOG VELOCITY"
                value={controls.fogSpeed}
                onChange={(v) => updateControl('fogSpeed', v)}
                accentColor="violet"
                description="Breathing rhythm of atmospheric ambient haze"
              />

              <SliderRow
                label="TALKING REACTIVITY"
                value={controls.talkingReactivity}
                onChange={(v) => updateControl('talkingReactivity', v)}
                accentColor="emerald"
                description="Mandible TMJ jaw articulation responsiveness to audio waveforms"
              />

              <SliderRow
                label="CURSOR FOLLOW STRENGTH"
                value={controls.cursorFollowStrength}
                onChange={(v) => updateControl('cursorFollowStrength', v)}
                accentColor="cyan"
                description="Skull yaw & pitch damping sensitivity toward mouse pointer"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-zinc-950/80 border-t border-zinc-900 flex items-center justify-between text-xs font-mono">
          <span className="text-zinc-500">All adjustments apply in real-time without reload</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-zinc-950 font-bold transition-all shadow-md hover:brightness-110"
            style={{
              background: `linear-gradient(90deg, ${effectiveUiAccent}, ${effectiveUiSecondary})`,
            }}
          >
            CONFIRM SETTINGS
          </button>
        </div>
      </div>
    </div>
  );
};

interface ModalColorRowProps {
  label: string;
  value: string;
  isOverridden: boolean;
  onChange: (hex: string) => void;
  onClear: () => void;
}

const ModalColorRow: React.FC<ModalColorRowProps> = ({
  label,
  value,
  isOverridden,
  onChange,
  onClear,
}) => {
  const [textVal, setTextVal] = useState(value);
  React.useEffect(() => {
    setTextVal(value);
  }, [value]);

  return (
    <div className="p-3 rounded-xl bg-zinc-900/50 border border-zinc-800 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <input
          type="color"
          value={normalizeHexColor(value)}
          onChange={(e) => onChange(normalizeHexColor(e.target.value))}
          className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border border-zinc-700 p-0 shrink-0"
        />
        <div className="min-w-0">
          <div className="text-[11px] font-mono font-bold text-zinc-200 truncate">{label}</div>
          <input
            type="text"
            value={textVal}
            onChange={(e) => {
              setTextVal(e.target.value);
              if (isValidHexColor(e.target.value)) {
                onChange(normalizeHexColor(e.target.value));
              }
            }}
            maxLength={7}
            className="w-20 bg-transparent text-[10px] font-mono text-zinc-400 focus:text-white focus:outline-none"
          />
        </div>
      </div>
      {isOverridden && (
        <button
          type="button"
          onClick={onClear}
          className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-mono text-zinc-300 shrink-0"
        >
          Link
        </button>
      )}
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  accentColor?: 'cyan' | 'violet' | 'emerald' | 'pink';
  description?: string;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  onChange,
  accentColor = 'cyan',
  description,
}) => {
  const colorClasses = {
    cyan: 'accent-cyan-400 text-cyan-300',
    violet: 'accent-violet-500 text-violet-300',
    emerald: 'accent-emerald-400 text-emerald-300',
    pink: 'accent-pink-400 text-pink-300',
  }[accentColor];

  return (
    <div className="p-3 rounded-2xl bg-zinc-900/40 border border-zinc-800 hover:border-zinc-700 transition-colors space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-mono font-bold tracking-wide text-zinc-200 uppercase">
          {label}
        </label>
        <span className={`text-xs font-mono font-extrabold ${colorClasses}`}>
          {value}%
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer ${colorClasses}`}
      />

      {description && (
        <p className="text-[10px] text-zinc-500 font-mono leading-tight">{description}</p>
      )}
    </div>
  );
};
