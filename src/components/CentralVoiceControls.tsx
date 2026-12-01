/**
 * CentralVoiceControls.tsx - Interactive Cyberpunk Voice & State Controller
 * 
 * Interactive States:
 * - Standby mode: Puts ARAVAN into calm idle observation
 * - Active talking mode: Tests real-time skull jaw lip-sync & speech articulation
 * - Mute / Wake voice: Toggles voice listening & session state
 * - Echo-Shield / Stop Mic on Speech: Prevents AI from listening to its own voice
 * - Glow Control toggle: Direct quick command for skull neon luminosity
 */

import React, { useState } from 'react';
import { VoiceState, GlowLevel } from '../types';
import {
  Mic,
  MicOff,
  Square,
  Play,
  Radio,
  Volume2,
  Moon,
  MessageSquareQuote,
  Shield,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useTheme, hexToRgba } from '../context/ThemeContext';
import { AudioReactiveCore } from '../audio/AudioReactiveCore';

interface CentralVoiceControlsProps {
  voiceState: VoiceState;
  micVolume: number;
  speakerVolume: number;
  glowLevel?: GlowLevel;
  onGlowLevelChange?: (level: GlowLevel) => void;
  stopListeningWhileSpeaking?: boolean;
  onToggleStopListeningWhileSpeaking?: () => void;
  onToggleConnection: () => void;
  onInterrupt: () => void;
  onActiveTalkingToggle?: () => void;
  onSetStandby?: () => void;
  isMicActive?: boolean;
  isMicMuted?: boolean;
  onToggleMicMute?: () => void;
}

export const CentralVoiceControls: React.FC<CentralVoiceControlsProps> = ({
  voiceState,
  micVolume,
  speakerVolume,
  stopListeningWhileSpeaking = true,
  onToggleStopListeningWhileSpeaking,
  onToggleConnection,
  onInterrupt,
  onActiveTalkingToggle,
  isMicMuted = false,
  onToggleMicMute,
}) => {
  const { effectiveUiAccent, effectiveUiSecondary } = useTheme();
  const [isTestVocalizing, setIsTestVocalizing] = useState(false);

  const isDisconnected = voiceState === 'disconnected';
  const isConnecting = voiceState === 'connecting';
  const isListening = voiceState === 'listening';
  const isSpeaking = voiceState === 'speaking' || isTestVocalizing;
  const isError = voiceState === 'error';

  const activeVol = isSpeaking ? speakerVolume || 0.6 : isListening ? micVolume : 0;

  const waveHeights = [18, 40, 65, 95, 80, 50, 85, 55, 70, 35, 22];

  const CHARON_VOICE_SAMPLES = [
    "Hey boss, I'm right here and ready. My voice and jaw sync are working smoothly.",
    "Kese ho boss? Awaaz bilkul clear aa rahi hai na? Batao aaj kya kaam karna hai.",
    "Everything looks good on my end, boss. Ask me the time, open a site, or just talk.",
  ];

  const handleTriggerActiveTalking = () => {
    if (onActiveTalkingToggle) {
      onActiveTalkingToggle();
      return;
    }

    if (isSpeaking) {
      AudioReactiveCore.getInstance().stopSpeaking();
      onInterrupt();
      setIsTestVocalizing(false);
      return;
    }

    const randomSample = CHARON_VOICE_SAMPLES[Math.floor(Math.random() * CHARON_VOICE_SAMPLES.length)];
    setIsTestVocalizing(true);
    AudioReactiveCore.getInstance().speakText(
      randomSample,
      () => setIsTestVocalizing(true),
      () => setIsTestVocalizing(false)
    );
  };

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center justify-center space-y-2 select-none py-1">
      {/* 1. Concise Voice & Mechanics Bar */}
      <div className="w-full flex items-center justify-between gap-2 sm:gap-3 px-2 sm:px-4 flex-wrap sm:flex-nowrap">
        {/* Status & Mic Toggle */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (isDisconnected) {
                onToggleConnection();
              } else if (onToggleMicMute) {
                onToggleMicMute();
              }
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold transition-all shadow-md ${
              isConnecting
                ? 'bg-amber-950/60 border-amber-500/50 text-amber-300 animate-pulse'
                : isMicMuted
                ? 'bg-rose-950/60 border-rose-500/60 text-rose-300'
                : !isListening && !isSpeaking
                ? 'bg-zinc-900/80 hover:bg-zinc-850 border-zinc-800 text-zinc-300 hover:text-white'
                : ''
            }`}
            style={
              isListening
                ? {
                    backgroundColor: hexToRgba(effectiveUiAccent, 0.16),
                    borderColor: hexToRgba(effectiveUiAccent, 0.55),
                    color: effectiveUiAccent,
                    boxShadow: `0 0 14px ${hexToRgba(effectiveUiAccent, 0.2)}`,
                  }
                : isSpeaking
                ? {
                    backgroundColor: hexToRgba(effectiveUiSecondary, 0.18),
                    borderColor: hexToRgba(effectiveUiSecondary, 0.55),
                    color: effectiveUiSecondary,
                  }
                : undefined
            }
            title={isDisconnected ? "Connect Audio & Enable Microphone" : isMicMuted ? "Unmute Microphone" : "Mute Microphone"}
          >
            {isListening ? (
              <>
                <Mic className="w-3.5 h-3.5 animate-pulse" style={{ color: effectiveUiAccent }} />
                <span>LISTENING</span>
              </>
            ) : isSpeaking ? (
              <>
                <Radio className="w-3.5 h-3.5 animate-pulse" style={{ color: effectiveUiSecondary }} />
                <span>VOCALIZING</span>
              </>
            ) : isConnecting ? (
              <>
                <Radio className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                <span>CONNECTING</span>
              </>
            ) : isMicMuted ? (
              <>
                <MicOff className="w-3.5 h-3.5 text-rose-400" />
                <span>MIC MUTED</span>
              </>
            ) : (
              <>
                <MicOff className="w-3.5 h-3.5 text-zinc-500" />
                <span>AUDIO STANDBY</span>
              </>
            )}
          </button>

          {/* Test Speech / Jaw Sync Test Button */}
          <button
            onClick={handleTriggerActiveTalking}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-mono font-medium transition-all ${
              isSpeaking
                ? 'text-white animate-pulse'
                : 'bg-zinc-950/80 hover:bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
            style={
              isSpeaking
                ? {
                    backgroundColor: hexToRgba(effectiveUiSecondary, 0.22),
                    borderColor: hexToRgba(effectiveUiSecondary, 0.65),
                  }
                : undefined
            }
            title="Trigger test vocalization to inspect mandible jaw lip-sync"
          >
            <MessageSquareQuote className="w-3.5 h-3.5" style={{ color: effectiveUiAccent }} />
            <span className="hidden sm:inline">{isSpeaking ? 'Speaking...' : 'Test Speech'}</span>
          </button>
        </div>

        {/* Live Audio Reactive Waveform */}
        <div className="flex-1 max-w-[180px] sm:max-w-[220px] h-7 flex items-center justify-between gap-1 px-2.5 bg-zinc-950/80 rounded-xl border border-zinc-800/80 shadow-inner">
          {waveHeights.map((h, i) => (
            <div
              key={i}
              className="w-1 rounded-full transition-all duration-100"
              style={{
                height: `${Math.max(15, isSpeaking || isListening ? Math.min(100, h * (0.3 + activeVol * 0.9)) : 15)}%`,
                backgroundColor: isSpeaking
                  ? effectiveUiSecondary
                  : isListening
                  ? effectiveUiAccent
                  : '#52525b',
                opacity: isSpeaking || isListening ? 1 : 0.4,
              }}
            />
          ))}
        </div>

        {/* Echo Shield Toggle Pill */}
        <button
          onClick={onToggleStopListeningWhileSpeaking}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-medium transition-all ${
            !stopListeningWhileSpeaking ? 'bg-zinc-950/80 border-zinc-800 text-zinc-500 hover:text-zinc-400' : ''
          }`}
          style={
            stopListeningWhileSpeaking
              ? {
                  backgroundColor: hexToRgba(effectiveUiAccent, 0.14),
                  borderColor: hexToRgba(effectiveUiAccent, 0.45),
                  color: effectiveUiAccent,
                }
              : undefined
          }
          title="Echo-Shield stops mic capture during speech replies to avoid feedback"
        >
          {stopListeningWhileSpeaking ? (
            <>
              <Shield className="w-3 h-3" style={{ color: effectiveUiAccent }} />
              <span>Shield ON</span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-3 h-3 text-amber-400" />
              <span>Shield OFF</span>
            </>
          )}
        </button>
      </div>

      {/* 2. Central Push-to-Talk / Wake Voice Controls Row */}
      <div className="w-full flex items-center justify-center gap-4 py-1">
        <div className="relative flex items-center justify-center">
          {(isListening || isSpeaking) && (
            <div
              className="absolute -inset-3 rounded-full border animate-ping pointer-events-none"
              style={{ animationDuration: '3s', borderColor: hexToRgba(effectiveUiAccent, 0.45) }}
            />
          )}
          <div
            className="absolute -inset-1.5 rounded-full blur-md opacity-75 transition-all"
            style={{
              background: isSpeaking
                ? `linear-gradient(90deg, ${effectiveUiSecondary}, ${effectiveUiAccent})`
                : isListening
                ? effectiveUiAccent
                : 'rgba(63, 63, 70, 0.4)',
            }}
          />

          <button
            onClick={isSpeaking ? onInterrupt : onToggleConnection}
            className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all duration-300 shadow-2xl focus:outline-none ${
              isDisconnected || isError ? 'hover:scale-105' : isSpeaking ? 'animate-pulse' : ''
            }`}
            style={{
              background: isSpeaking
                ? `linear-gradient(45deg, ${effectiveUiSecondary}, #EC4899)`
                : `linear-gradient(45deg, ${effectiveUiAccent}, ${effectiveUiSecondary})`,
              boxShadow: `0 10px 28px ${hexToRgba(effectiveUiAccent, 0.35)}`,
              border: isListening ? `2px solid ${effectiveUiAccent}` : undefined,
            }}
            title={
              isSpeaking
                ? 'Interrupt ARAVAN'
                : isDisconnected
                ? 'Wake Voice Session'
                : 'Stop Voice Session'
            }
          >
            {isSpeaking ? (
              <Volume2 className="w-6 h-6 text-white animate-bounce" />
            ) : isListening ? (
              <Mic className="w-6 h-6 text-zinc-950 stroke-[2.5]" />
            ) : isConnecting ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Mic className="w-6 h-6 text-zinc-950" />
            )}
          </button>
        </div>
      </div>

      {/* Subtitle / Interaction Guide */}
      <div className="text-center">
        <div className="text-xs font-medium text-zinc-400">
          {isListening && (
            <div className="flex flex-col items-center gap-1.5">
              <span
                className="flex items-center gap-2 font-semibold text-xs tracking-wide"
                style={{ color: effectiveUiAccent }}
              >
                <span
                  className="w-2 h-2 rounded-full animate-ping"
                  style={{ backgroundColor: effectiveUiAccent }}
                />
                ARAVAN IS LISTENING TO YOUR SPEECH · SPEAK FREELY
              </span>
              <div className="w-52 h-1.5 rounded-full bg-zinc-800 overflow-hidden flex items-center shadow-inner">
                <div
                  className="h-full transition-all duration-75 rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(12, micVolume * 140))}%`,
                    background: `linear-gradient(90deg, ${effectiveUiAccent}, ${effectiveUiSecondary})`,
                  }}
                />
              </div>
            </div>
          )}
          {isSpeaking && (
            <span>
              ARAVAN is <span className="font-semibold" style={{ color: effectiveUiSecondary }}>vocalizing</span>... mic muted to avoid echo feedback
            </span>
          )}
          {isConnecting && (
            <span className="text-amber-300 animate-pulse">
              Synchronizing audio pipeline with ARAVAN neural core...
            </span>
          )}
          {(isDisconnected || isError) && (
            <span className="text-zinc-400 flex items-center justify-center gap-2 flex-wrap">
              <span className="font-medium" style={{ color: effectiveUiAccent }}>● Audio Ready:</span>
              <span>Tap the central microphone to speak with ARAVAN</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
