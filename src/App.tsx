/**
 * ARAVAN — Master Futuristic AI Command Center
 * 
 * Central Holographic Skull Core, Real-time Gemini Live Voice, Persistent Memory,
 * Dual-Mode Voice + Text, Dynamic Theme Presets & Modular Tools.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLiveSession } from './hooks/useLiveSession';
import { ThemeProvider, useTheme, hexToRgba } from './context/ThemeContext';
import { Sidebar } from './components/Sidebar';
import { HolographicSkull } from './components/HolographicSkull';
import { CentralVoiceControls } from './components/CentralVoiceControls';
import { SuggestionChips } from './components/SuggestionChips';
import { ThemeSelector } from './components/ThemeSelector';
import { ConversationPanel } from './components/ConversationPanel';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { MemoryModal } from './components/MemoryModal';
import { ToolsModal } from './components/ToolsModal';
import { AboutModal } from './components/AboutModal';
import { SkullIcon } from './components/SkullIcon';
import { SkullControlsProvider } from './context/SkullControlsContext';
import { SkullControlModal } from './components/SkullControlModal';
import { CosmicBackground } from './components/CosmicBackground';
import { ScreenSharePreview } from './components/ScreenSharePreview';
import { ScreenVisionManager } from './services/ScreenVisionManager';
import { ActionHudToast } from './components/ActionHudToast';
import { DevDebugPanel } from './components/DevDebugPanel';
import { ScreenShareState } from './types';
import {
  Activity,
  Settings as SettingsIcon,
  Maximize2,
  Minimize2,
  AlertCircle,
  RefreshCw,
  Zap,
  Brain,
  Palette,
  Eye,
  ShieldCheck,
  X,
  ExternalLink,
} from 'lucide-react';

function ARAVANCore() {
  const { setTheme, effectiveUiAccent, effectiveUiSecondary, effectiveCosmicAccent } = useTheme();

  const {
    voiceState,
    interactionMode,
    micVolume,
    speakerVolume,
    errorMessage,
    lastAudioError,
    activeTool,
    messages,
    stats,
    lastLiveEvent,
    activeAssistantMessageId,
    audioContextState,
    isMicActive,
    isMicMuted,
    isPlaying,
    audioQueueSize,
    glowLevel,
    stopListeningWhileSpeaking,
    followUpSuggestions,
    timeDiagnostics,
    glowDiagnostics,
    authStatus,
    connect,
    unlockAudio,
    disconnect,
    toggleConnection,
    toggleMicMute,
    interrupt,
    sendTextMessage,
    setInteractionMode,
    clearMessages,
    setGlowLevel,
    toggleStopListeningWhileSpeaking,
  } = useLiveSession({ onThemeChange: setTheme });

  // Navigation and Modal states
  const [currentTab, setCurrentTab] = useState('home');
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showSkullControls, setShowSkullControls] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Screen Sharing Vision State & Explicit Consent Gate (OFF by default)
  const [screenShareState, setScreenShareState] = useState<ScreenShareState>('SCREEN_OFF');
  const [screenVisionError, setScreenVisionError] = useState<string | null>(null);
  const [showVisionConsent, setShowVisionConsent] = useState(false);
  const [visionConsentChecked, setVisionConsentChecked] = useState(false);

  // Sync state with single authoritative ScreenVisionManager singleton
  useEffect(() => {
    const manager = ScreenVisionManager.getInstance();
    const unsubState = manager.subscribeState((st) => {
      setScreenShareState(st);
      if (st === 'SCREEN_OFF') {
        setVisionConsentChecked(false);
      }
    });
    const unsubErr = manager.subscribeError((err) => {
      setScreenVisionError(err);
    });
    return () => {
      unsubState();
      unsubErr();
    };
  }, []);

  // Connect Gemini Live session cleanly without requesting mic before user gesture
  useEffect(() => {
    connect({ enableMic: false }).catch(() => {});
  }, [connect]);

  // Resume Web AudioContext smoothly on first user interaction
  useEffect(() => {
    const handleUnlock = () => {
      unlockAudio().catch(() => {});
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [unlockAudio]);

  // Stop screen sharing cleanly (stops all tracks, resets consent & preview)
  const stopScreenVision = useCallback(() => {
    setVisionConsentChecked(false);
    setShowVisionConsent(false);
    ScreenVisionManager.getInstance().stopScreenShare();
  }, []);

  // Header button click handler: opens Consent Gate when OFF, stops capture when ACTIVE
  const handleToggleScreenShare = useCallback(() => {
    if (screenShareState === 'SCREEN_ACTIVE') {
      stopScreenVision();
    } else {
      setScreenVisionError(null);
      ScreenVisionManager.getInstance().setLastError(null);
      setVisionConsentChecked(false);
      setShowVisionConsent(true);
    }
  }, [screenShareState, stopScreenVision]);

  // Consent Start button handler: invokes getDisplayMedia synchronously in click handler (zero preceding awaits!)
  const handleConfirmStartScreenVision = useCallback(() => {
    if (!visionConsentChecked) return;
    // Call startScreenShare() synchronously BEFORE closing modal so browser user-gesture token is preserved
    const startPromise = ScreenVisionManager.getInstance().startScreenShare();
    setShowVisionConsent(false);
    startPromise.catch(() => {});
  }, [visionConsentChecked]);

  // Keyboard shortcut: Spacebar to toggle voice, Escape to interrupt
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      const isInputActive =
        activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA');

      if (e.code === 'Space' && !isInputActive) {
        e.preventDefault();
        toggleConnection();
      } else if (e.code === 'Escape' && voiceState === 'speaking') {
        e.preventDefault();
        interrupt();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleConnection, interrupt, voiceState]);

  // Tab navigation handler
  const handleSelectTab = (tab: string) => {
    setCurrentTab(tab);
    if (tab === 'memory') {
      setShowMemory(true);
    } else if (tab === 'tools') {
      setShowTools(true);
    } else if (tab === 'settings') {
      setShowDiagnostics(true);
    } else if (tab === 'about') {
      setShowAbout(true);
    } else if (tab === 'skull' || tab === 'controls') {
      setShowSkullControls(true);
    } else if (tab === 'theme') {
      // Scroll to theme bar
      const el = document.getElementById('theme-selector-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Safe external website opening
  const handleOpenUrl = (url: string) => {
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.warn('[ARAVAN] Could not open URL:', err);
    }
  };

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full text-zinc-100 flex flex-col justify-between overflow-x-hidden relative font-sans transition-colors duration-500"
      style={{
        backgroundColor: '#05030d',
        backgroundImage: `radial-gradient(circle at 50% 0%, ${hexToRgba(effectiveCosmicAccent, 0.08)}, transparent 55%)`,
      }}
    >
      {/* 1. Living Futuristic Cosmic Background */}
      <CosmicBackground
        voiceState={voiceState}
        speakerVolume={speakerVolume}
        micVolume={micVolume}
        screenState={screenShareState}
      />

      {/* Cybernetic Grid Matrix Background */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(to right, ${hexToRgba(effectiveUiAccent, 0.04)} 1px, transparent 1px), linear-gradient(to bottom, ${hexToRgba(effectiveUiAccent, 0.04)} 1px, transparent 1px)`,
          backgroundSize: '3.5rem 3.5rem',
        }}
      />

      {/* Top Application Header Bar */}
      <header
        className="relative z-20 w-full px-4 lg:px-8 py-3.5 flex items-center justify-between border-b bg-[#060412]/80 backdrop-blur-xl select-none transition-colors duration-300"
        style={{ borderColor: hexToRgba(effectiveUiAccent, 0.25) }}
      >
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl p-1 flex items-center justify-center shadow-lg transition-all duration-300"
            style={{
              background: `linear-gradient(135deg, ${hexToRgba(effectiveUiAccent, 0.2)}, ${hexToRgba(effectiveUiSecondary, 0.3)})`,
              border: `1px solid ${hexToRgba(effectiveUiAccent, 0.45)}`,
              boxShadow: `0 6px 18px ${hexToRgba(effectiveUiAccent, 0.2)}`,
            }}
          >
            <SkullIcon className="w-5 h-5" style={{ color: effectiveUiAccent }} glow />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base tracking-wider text-white uppercase">ARAVAN</span>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                style={{
                  backgroundColor: hexToRgba(effectiveUiSecondary, 0.16),
                  border: `1px solid ${hexToRgba(effectiveUiSecondary, 0.45)}`,
                  color: effectiveUiSecondary,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full animate-pulse"
                  style={{ backgroundColor: effectiveUiAccent }}
                />
                LIVE
              </span>

              {/* SCREEN VISION Persistent Indicator */}
              {screenShareState === 'SCREEN_ACTIVE' ? (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
                  style={{
                    backgroundColor: hexToRgba(effectiveUiAccent, 0.16),
                    border: `1px solid ${hexToRgba(effectiveUiAccent, 0.6)}`,
                    color: effectiveUiAccent,
                    boxShadow: `0 0 12px ${hexToRgba(effectiveUiAccent, 0.32)}`,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-ping"
                    style={{ backgroundColor: effectiveUiAccent }}
                  />
                  ● SCREEN VISION ACTIVE
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-zinc-900/60 border border-zinc-800 text-zinc-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
                  SCREEN VISION OFF
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400 font-medium hidden sm:block">
              Kese ho boss? 👋 <span className="text-zinc-500">— Your intelligent AI companion.</span>
            </p>
          </div>
        </div>

        {/* Right Header Action Icons */}
        <div className="flex items-center gap-2">
          {/* Consent-Gated Screen Vision Toggle Button */}
          <button
            type="button"
            onClick={handleToggleScreenShare}
            className={`group relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-semibold transition-all backdrop-blur-md border shadow-sm ${
              screenShareState === 'SCREEN_ACTIVE'
                ? 'text-white'
                : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
            }`}
            style={
              screenShareState === 'SCREEN_ACTIVE'
                ? {
                    background: `linear-gradient(90deg, ${hexToRgba(effectiveUiAccent, 0.24)}, ${hexToRgba(effectiveUiSecondary, 0.24)})`,
                    borderColor: effectiveUiAccent,
                    boxShadow: `0 0 18px ${hexToRgba(effectiveUiAccent, 0.35)}`,
                  }
                : undefined
            }
            title={
              screenShareState === 'SCREEN_ACTIVE'
                ? 'Screen Vision: ACTIVE — Click to stop sharing screen'
                : 'Screen Vision: OFF — Click to review consent & start sharing'
            }
          >
            <div className="relative flex items-center justify-center">
              <Eye
                className="w-4 h-4 transition-transform group-hover:scale-110"
                style={{ color: screenShareState === 'SCREEN_ACTIVE' ? effectiveUiAccent : '#a1a1aa' }}
              />
              {screenShareState === 'SCREEN_ACTIVE' && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full animate-ping"
                  style={{ backgroundColor: effectiveUiAccent }}
                />
              )}
            </div>
            <span className="font-mono tracking-wider">
              {screenShareState === 'SCREEN_ACTIVE' ? 'STOP SCREEN VISION' : 'SCREEN VISION'}
            </span>
          </button>

          {/* Dedicated Futuristic Skull Control Console */}
          <button
            onClick={() => setShowSkullControls(true)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-semibold transition-all border hover:text-white shadow-sm"
            style={{
              backgroundColor: hexToRgba(effectiveUiSecondary, 0.14),
              borderColor: hexToRgba(effectiveUiSecondary, 0.45),
              color: effectiveUiSecondary,
            }}
            title="Open Holographic Skull Control Console (Glow, Bloom, Colors & Speeds)"
          >
            <Zap className="w-3.5 h-3.5" style={{ color: effectiveUiSecondary }} />
            <span className="hidden lg:inline">SKULL CONTROL</span>
          </button>

          {/* Dedicated Memory Vault Button */}
          <button
            onClick={() => setShowMemory(true)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-semibold transition-all border bg-amber-950/40 border-amber-500/40 text-amber-300 hover:bg-amber-900/40 hover:text-white shadow-sm"
            title="Open ARAVAN's Persistent Memory Bank"
          >
            <Brain className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">MEMORY VAULT</span>
          </button>

          {/* Dedicated Theme Customizer Quick Link */}
          <button
            onClick={() => {
              const el = document.getElementById('theme-selector-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-semibold transition-all border bg-zinc-900/70 text-zinc-300 hover:text-white shadow-sm"
            style={{ borderColor: hexToRgba(effectiveUiAccent, 0.4) }}
            title="Change Skull Colors & Theme Presets"
          >
            <Palette className="w-3.5 h-3.5" style={{ color: effectiveUiAccent }} />
            <span className="hidden md:inline">THEME</span>
          </button>

          {/* Quick Audio Enable & Mic Listening Status */}
          <button
            onClick={toggleConnection}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-semibold transition-all border shadow-sm ${
              voiceState === 'listening'
                ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300 shadow-emerald-950/40 ring-1 ring-emerald-500/40'
                : voiceState === 'speaking'
                ? 'text-white animate-pulse'
                : 'hover:text-white'
            }`}
            style={
              voiceState === 'speaking'
                ? {
                    backgroundColor: hexToRgba(effectiveUiSecondary, 0.25),
                    borderColor: effectiveUiSecondary,
                  }
                : voiceState !== 'listening'
                ? {
                    backgroundColor: hexToRgba(effectiveUiAccent, 0.12),
                    borderColor: hexToRgba(effectiveUiAccent, 0.45),
                    color: effectiveUiAccent,
                  }
                : undefined
            }
            title={voiceState === 'listening' ? "Audio Listening is Active — ARAVAN can hear you" : "Click to Enable Audio & Speech Listening"}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                voiceState === 'listening'
                  ? 'bg-emerald-400 animate-ping'
                  : 'animate-pulse'
              }`}
              style={
                voiceState !== 'listening'
                  ? { backgroundColor: voiceState === 'speaking' ? effectiveUiSecondary : effectiveUiAccent }
                  : undefined
              }
            />
            <span>
              {voiceState === 'listening'
                ? 'AUDIO LISTENING'
                : voiceState === 'speaking'
                ? 'VOCALIZING'
                : 'AUDIO ENABLE'}
            </span>
          </button>

          {/* Audio Visualizer Indicator */}
          <button
            onClick={toggleConnection}
            className={`p-2 rounded-xl border transition-all ${
              voiceState === 'listening' || voiceState === 'speaking'
                ? 'shadow-md'
                : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
            style={
              voiceState === 'listening' || voiceState === 'speaking'
                ? {
                    backgroundColor: hexToRgba(effectiveUiAccent, 0.16),
                    borderColor: hexToRgba(effectiveUiAccent, 0.5),
                    color: effectiveUiAccent,
                  }
                : undefined
            }
            title="Toggle Live Audio Session"
          >
            <Activity className="w-4 h-4" />
          </button>

          {/* Settings / Diagnostics */}
          <button
            onClick={() => setShowDiagnostics(true)}
            className="p-2 rounded-xl bg-zinc-900/60 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
            title="System Diagnostics & Architecture"
          >
            <SettingsIcon className="w-4 h-4" />
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-zinc-900/60 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 transition-all hidden sm:flex"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Open Top-Level Tab (if running in iframe) */}
          {typeof window !== 'undefined' && window.self !== window.top && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-zinc-900/60 border border-zinc-800 hover:border-zinc-600 transition-all hidden md:flex"
              style={{ color: effectiveUiAccent }}
              title="Open ARAVAN in a new top-level tab"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      </header>

      {/* Main 3-Column AI Command Center */}
      <div className="relative z-10 flex-1 w-full max-w-[1720px] mx-auto flex flex-col lg:flex-row items-stretch overflow-hidden">
        {/* LEFT COLUMN: Sidebar Navigation */}
        <div className="hidden lg:block">
          <Sidebar
            currentTab={currentTab}
            onSelectTab={handleSelectTab}
            voiceState={voiceState}
            micVolume={micVolume}
            speakerVolume={speakerVolume}
            onQuickAction={handleOpenUrl}
          />
        </div>

        {/* CENTER STAGE: Holographic Skull AI Core & Controls */}
        <main className="flex-1 flex flex-col justify-between p-3 sm:p-5 lg:p-6 overflow-y-auto">
          {/* Global Voice Pipeline Error Notice (if any) */}
          {errorMessage && (
            <div
              id="aravan-error-banner"
              className="mb-4 w-full max-w-xl mx-auto p-3.5 rounded-xl bg-rose-950/80 border border-rose-600/60 text-rose-200 flex items-center justify-between gap-3 shadow-xl backdrop-blur-md animate-fade-in"
            >
              <div className="flex items-center gap-2 text-xs">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                onClick={() => connect({ enableMic: true })}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 bg-rose-800 hover:bg-rose-700 text-white rounded-lg text-xs font-medium transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                Reconnect
              </button>
            </div>
          )}

          {/* Active Tool Execution Indicator */}
          {activeTool && (
            <div
              id="aravan-tool-toast"
              className="mb-3 mx-auto px-4 py-1.5 rounded-full bg-cyan-950/80 border border-cyan-500/60 text-cyan-200 flex items-center gap-2 text-xs font-mono shadow-xl backdrop-blur-md animate-pulse"
            >
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                Executing <strong>{activeTool.name}</strong>
                {activeTool.args?.url ? ` (${String(activeTool.args.url)})` : ''}...
              </span>
              {activeTool.name === 'openWebsite' && activeTool.args?.url && (
                <a
                  href={String(activeTool.args.url).startsWith('http') ? String(activeTool.args.url) : `https://${activeTool.args.url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-2 px-2.5 py-0.5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-black font-extrabold text-[10px] tracking-wider uppercase transition-colors"
                >
                  LAUNCH ↗
                </a>
              )}
            </div>
          )}

          {/* 1. Large Holographic Skull Core */}
          <div className="my-auto">
            <HolographicSkull
              voiceState={voiceState}
              micVolume={micVolume}
              speakerVolume={speakerVolume}
              glowLevel={glowLevel}
              onGlowLevelChange={setGlowLevel}
              stopListeningWhileSpeaking={stopListeningWhileSpeaking}
              onToggleStopListeningWhileSpeaking={toggleStopListeningWhileSpeaking}
              onClick={toggleConnection}
            />

            {/* 2. Central Voice Controls & Live Waveform */}
            <div className="mt-3">
              <CentralVoiceControls
                voiceState={voiceState}
                micVolume={micVolume}
                speakerVolume={speakerVolume}
                glowLevel={glowLevel}
                onGlowLevelChange={setGlowLevel}
                stopListeningWhileSpeaking={stopListeningWhileSpeaking}
                onToggleStopListeningWhileSpeaking={toggleStopListeningWhileSpeaking}
                onToggleConnection={toggleConnection}
                onInterrupt={interrupt}
                isMicActive={isMicActive}
                isMicMuted={isMicMuted}
                onToggleMicMute={toggleMicMute}
                onSetStandby={() => {
                  if (voiceState !== 'disconnected') {
                    disconnect();
                  }
                }}
              />
            </div>
          </div>

          {/* 3. Suggestion Chips Bar */}
          <div className="mt-4">
            <SuggestionChips
              dynamicSuggestions={followUpSuggestions}
              onSelectSuggestion={(text) => sendTextMessage(text)}
            />
          </div>

          {/* 4. Theme & Color Scheme Control Bar */}
          <div id="theme-selector-section" className="mt-2">
            <ThemeSelector />
          </div>

          {/* 5. Center Bottom Tagline Footer */}
          <div className="mt-6 pt-4 border-t border-zinc-900/80 text-center text-xs text-zinc-500 flex flex-col sm:flex-row items-center justify-center gap-2 select-none">
            <span>ARAVAN can open websites, search, answer questions, remember things and much more.</span>
            <button
              onClick={() => setShowAbout(true)}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono hover:text-white transition-colors"
              style={{
                backgroundColor: hexToRgba(effectiveUiSecondary, 0.16),
                border: `1px solid ${hexToRgba(effectiveUiSecondary, 0.45)}`,
                color: effectiveUiSecondary,
              }}
            >
              <span>⚡ BUILT BY JAYOM PANCHAL</span>
            </button>
          </div>
        </main>

        {/* RIGHT COLUMN: Conversation Panel & Capability Matrix */}
        <aside
          className="w-full lg:w-[380px] xl:w-[420px] shrink-0 p-3 sm:p-5 border-t lg:border-t-0 lg:border-l bg-[#070514]/70 backdrop-blur-xl flex flex-col justify-between transition-colors duration-300"
          style={{ borderColor: hexToRgba(effectiveUiAccent, 0.22) }}
        >
          <ConversationPanel
            messages={messages}
            voiceState={voiceState}
            onClear={clearMessages}
            onSendMessage={(text) => sendTextMessage(text)}
            onToggleMic={() => {
              if (voiceState === 'disconnected') {
                connect();
              } else {
                toggleMicMute();
              }
            }}
            isMicActive={isMicActive && !isMicMuted}
          />
        </aside>
      </div>

      {/* Modals & Dialogs */}
      <DiagnosticsModal
        isOpen={showDiagnostics}
        onClose={() => setShowDiagnostics(false)}
        voiceState={voiceState}
        stats={stats}
        lastLiveEvent={lastLiveEvent}
        activeAssistantMessageId={activeAssistantMessageId}
        audioContextState={audioContextState}
        isMicActive={isMicActive}
        isPlaying={isPlaying}
        audioQueueSize={audioQueueSize}
        lastAudioError={lastAudioError}
        timeDiagnostics={timeDiagnostics}
        glowDiagnostics={glowDiagnostics}
        authStatus={authStatus}
        onTestConnection={() => connect({ enableMic: false })}
      />

      <MemoryModal
        isOpen={showMemory}
        onClose={() => setShowMemory(false)}
        onSendMessage={(text) => sendTextMessage(text)}
      />

      <ToolsModal
        isOpen={showTools}
        onClose={() => setShowTools(false)}
        onOpenWebsite={handleOpenUrl}
      />

      <AboutModal
        isOpen={showAbout}
        onClose={() => setShowAbout(false)}
      />

      {/* Screen Share Live Floating Preview */}
      <ScreenSharePreview onStopSharing={stopScreenVision} />

      {/* Explicit Consent Gate Modal before calling getDisplayMedia */}
      {showVisionConsent && (
        <div
          id="screen-vision-consent-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="screen-vision-consent-title"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-zinc-950/95 border p-5 shadow-2xl space-y-4 text-zinc-100"
            style={{
              borderColor: hexToRgba(effectiveUiAccent, 0.45),
              boxShadow: `0 0 40px ${hexToRgba(effectiveUiAccent, 0.2)}`,
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center border"
                  style={{
                    backgroundColor: hexToRgba(effectiveUiAccent, 0.16),
                    borderColor: hexToRgba(effectiveUiAccent, 0.45),
                    color: effectiveUiAccent,
                  }}
                >
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="screen-vision-consent-title" className="text-sm font-mono font-bold uppercase tracking-wider text-white">
                    Screen Vision Consent
                  </h3>
                  <p className="text-[11px] font-mono text-zinc-400">Explicit permission required</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowVisionConsent(false);
                  setVisionConsentChecked(false);
                }}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
                aria-label="Close consent dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 text-xs text-zinc-300 leading-relaxed">
              Screen frames captured while Screen Vision is active are sent to the connected{' '}
              <strong className="text-white">Gemini AI service</strong> for visual analysis. Nothing is captured or
              transmitted until you consent below and approve the browser screen picker.
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-900/40 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition-colors select-none">
              <input
                id="screen-vision-consent-checkbox"
                type="checkbox"
                checked={visionConsentChecked}
                onChange={(e) => setVisionConsentChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded cursor-pointer"
                style={{ accentColor: effectiveUiAccent }}
              />
              <span className="text-xs text-zinc-200 font-medium">
                I agree to share my screen with ARAVAN
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowVisionConsent(false);
                  setVisionConsentChecked(false);
                }}
                className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-mono text-zinc-300 transition-colors"
              >
                Cancel
              </button>
              <button
                id="start-screen-vision-btn"
                type="button"
                disabled={!visionConsentChecked}
                onClick={handleConfirmStartScreenVision}
                className="px-4 py-2 rounded-xl text-xs font-mono font-bold text-zinc-950 transition-all disabled:opacity-40 disabled:pointer-events-none hover:brightness-110 flex items-center gap-1.5"
                style={{
                  background: `linear-gradient(90deg, ${effectiveUiAccent}, ${effectiveUiSecondary})`,
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Start Screen Vision</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Holographic Skull Control Console (Section 65-70, 82-83) */}
      <SkullControlModal
        isOpen={showSkullControls}
        onClose={() => setShowSkullControls(false)}
      />

      {/* Global Interactive Action HUD Toast (Reliable Website Launch) */}
      <ActionHudToast />

      {/* Section 10: Visible Screen Vision Error Alert Notice */}
      {screenVisionError && (
        <div
          id="screen-vision-error-banner"
          className="fixed top-16 right-4 z-50 p-3.5 rounded-2xl bg-rose-950/95 border border-rose-500/80 text-rose-200 text-xs font-mono shadow-2xl backdrop-blur-xl max-w-sm animate-fade-in flex flex-col gap-2 ring-1 ring-rose-500/50"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-rose-300 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>SCREEN VISION ERROR</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setScreenVisionError(null);
                ScreenVisionManager.getInstance().setLastError(null);
              }}
              className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10"
              title="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-rose-200 leading-relaxed font-sans">{screenVisionError}</p>
          {typeof window !== 'undefined' && window.self !== window.top && (
            <div className="pt-1.5 border-t border-rose-900/60 flex items-center justify-between gap-2">
              <span className="text-[10px] text-zinc-400">Running in iframe?</span>
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-[10px] uppercase shadow-md transition-colors"
              >
                <span>Open Top-Level ↗</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Development Diagnostic Telemetry Panel */}
      <DevDebugPanel
        voiceState={voiceState}
        isMicActive={isMicActive}
        audioContextState={audioContextState}
        activeAssistantMessageId={activeAssistantMessageId}
        lastLiveEvent={lastLiveEvent}
        lastError={errorMessage}
        lastAudioError={lastAudioError}
        audioQueueSize={audioQueueSize}
        isPlaying={isPlaying}
        packetsReceived={stats.packetsReceived}
        timeDiagnostics={timeDiagnostics}
        glowDiagnostics={glowDiagnostics}
        authStatus={authStatus}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SkullControlsProvider>
        <ARAVANCore />
      </SkullControlsProvider>
    </ThemeProvider>
  );
}
