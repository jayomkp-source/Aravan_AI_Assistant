/**
 * CosmicBackground.tsx - Living Futuristic Cosmic Environment
 *
 * - Subtle Stars: hundreds of tiny drifting, twinkling stars with varied sizes & luminosities.
 * - Distant Planets: 1 large distant ringed planet + 1 distant ice orbiter drifting in corners.
 * - Nebula: Layered slow-drifting cosmic dust and gas clouds synchronized with active theme / cosmic color.
 * - Cursor Parallax: Background shifts subtly opposite to mouse without affecting skull tracking.
 * - Live Cosmic Events: Occasional rare subtle shooting star.
 * - Audio-Reactive: Reacts subtly to voiceState.
 * - High Performance: 2D Canvas + hardware accelerated CSS with zero WebGL conflicts.
 */

import React, { useEffect, useRef } from 'react';
import { VoiceState, ScreenShareState } from '../types';
import { useTheme, hexToRgba, hexToRgb } from '../context/ThemeContext';

interface CosmicBackgroundProps {
  voiceState: VoiceState;
  speakerVolume?: number;
  micVolume?: number;
  screenState?: ScreenShareState;
}

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  baseAlpha: number;
  twinkleSpeed: number;
  driftX: number;
  driftY: number;
}

interface ShootingStar {
  x: number;
  y: number;
  len: number;
  speed: number;
  angle: number;
  alpha: number;
  active: boolean;
}

export const CosmicBackground: React.FC<CosmicBackgroundProps> = ({
  voiceState,
  speakerVolume = 0,
  micVolume = 0,
  screenState = 'SCREEN_OFF',
}) => {
  const { effectiveCosmicAccent, effectiveCosmicSecondary } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const parallaxRef = useRef<{ targetX: number; targetY: number; currX: number; currY: number }>({
    targetX: 0,
    targetY: 0,
    currX: 0,
    currY: 0,
  });

  const stateRef = useRef({
    voiceState,
    speakerVolume,
    micVolume,
    screenState,
    cosmicAccent: effectiveCosmicAccent,
    cosmicSecondary: effectiveCosmicSecondary,
  });

  useEffect(() => {
    stateRef.current = {
      voiceState,
      speakerVolume,
      micVolume,
      screenState,
      cosmicAccent: effectiveCosmicAccent,
      cosmicSecondary: effectiveCosmicSecondary,
    };
  }, [voiceState, speakerVolume, micVolume, screenState, effectiveCosmicAccent, effectiveCosmicSecondary]);

  // Subtle cursor parallax listener
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const halfW = window.innerWidth / 2;
      const halfH = window.innerHeight / 2;
      parallaxRef.current.targetX = -((e.clientX - halfW) / halfW) * 14;
      parallaxRef.current.targetY = -((e.clientY - halfH) / halfH) * 10;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Canvas starfield & cosmic events animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const starCount = 240;
    const stars: Star[] = [];
    for (let i = 0; i < starCount; i++) {
      const baseAlpha = 0.2 + Math.random() * 0.7;
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() < 0.85 ? 0.8 + Math.random() * 0.8 : 1.8 + Math.random() * 1.2,
        alpha: baseAlpha,
        baseAlpha,
        twinkleSpeed: 0.008 + Math.random() * 0.02,
        driftX: (Math.random() - 0.5) * 0.04,
        driftY: -0.02 - Math.random() * 0.05,
      });
    }

    let shootingStar: ShootingStar | null = null;
    let nextShootingStarTime = performance.now() + 8000 + Math.random() * 15000;

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const render = (time: number) => {
      animId = requestAnimationFrame(render);

      const p = parallaxRef.current;
      p.currX += (p.targetX - p.currX) * 0.05;
      p.currY += (p.targetY - p.currY) * 0.05;

      ctx.clearRect(0, 0, width, height);

      const {
        voiceState: vs,
        speakerVolume: sv,
        cosmicAccent,
        cosmicSecondary,
      } = stateRef.current;
      const isSpeaking = vs === 'speaking';
      const isListening = vs === 'listening';
      const audioBoost = isSpeaking ? (sv || 0.5) * 0.4 : isListening ? 0.15 : 0;

      const accentRgb = hexToRgb(cosmicAccent);
      const secRgb = hexToRgb(cosmicSecondary);

      for (let i = 0; i < starCount; i++) {
        const star = stars[i];

        star.x += star.driftX;
        star.y += star.driftY;
        if (star.y < 0) star.y = height;
        if (star.x < 0) star.x = width;
        if (star.x > width) star.x = 0;

        star.alpha =
          star.baseAlpha + Math.sin(time * star.twinkleSpeed + i) * 0.25 + audioBoost * 0.35;
        const finalAlpha = Math.min(1, Math.max(0.1, star.alpha));

        const drawX = star.x + p.currX * 0.6;
        const drawY = star.y + p.currY * 0.6;

        ctx.fillStyle =
          i % 5 === 0
            ? `rgba(${Math.round((accentRgb.r + 255) / 2)}, ${Math.round((accentRgb.g + 255) / 2)}, ${Math.round((accentRgb.b + 255) / 2)}, ${finalAlpha})`
            : `rgba(235, 235, 255, ${finalAlpha})`;
        ctx.beginPath();
        ctx.arc(drawX, drawY, star.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (time > nextShootingStarTime && !shootingStar) {
        shootingStar = {
          x: Math.random() * (width * 0.7),
          y: Math.random() * (height * 0.3),
          len: 80 + Math.random() * 60,
          speed: 9 + Math.random() * 5,
          angle: Math.PI / 4 + (Math.random() - 0.5) * 0.2,
          alpha: 0.8,
          active: true,
        };
        nextShootingStarTime = time + 18000 + Math.random() * 25000;
      }

      if (shootingStar && shootingStar.active) {
        const ss = shootingStar;
        const tailX = ss.x - Math.cos(ss.angle) * ss.len;
        const tailY = ss.y - Math.sin(ss.angle) * ss.len;

        const grad = ctx.createLinearGradient(tailX, tailY, ss.x, ss.y);
        grad.addColorStop(0, `rgba(${secRgb.r}, ${secRgb.g}, ${secRgb.b}, 0)`);
        grad.addColorStop(0.7, `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${ss.alpha * 0.6})`);
        grad.addColorStop(1, `rgba(255, 255, 255, ${ss.alpha})`);

        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(ss.x, ss.y);
        ctx.stroke();

        ss.x += Math.cos(ss.angle) * ss.speed;
        ss.y += Math.sin(ss.angle) * ss.speed;
        ss.alpha -= 0.015;

        if (ss.alpha <= 0 || ss.x > width || ss.y > height) {
          shootingStar = null;
        }
      }
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none">
      {/* 1. Deep Space Base Radial Backdrop */}
      <div
        className="absolute inset-0 transition-colors duration-700"
        style={{
          background: `radial-gradient(ellipse at 50% 35%, ${hexToRgba(effectiveCosmicAccent, 0.09)} 0%, #04020a 72%)`,
        }}
      />

      {/* 2. Drifting Theme-Synchronized Nebula Clouds */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{
          background: `
            radial-gradient(circle 820px at 15% 20%, ${hexToRgba(
              effectiveCosmicSecondary,
              voiceState === 'speaking' ? 0.24 : 0.15
            )}, transparent 70%),
            radial-gradient(circle 740px at 85% 75%, ${hexToRgba(
              effectiveCosmicAccent,
              voiceState === 'listening' || screenState === 'SCREEN_ACTIVE' ? 0.22 : 0.13
            )}, transparent 70%),
            radial-gradient(circle 520px at 50% 10%, ${hexToRgba(
              effectiveCosmicAccent,
              voiceState === 'speaking' ? 0.12 : 0.06
            )}, transparent 60%)
          `,
        }}
      />

      {/* 3. Distant Planets (Theme-tinted cosmic ambiance away from central skull) */}
      <div
        className="absolute top-10 right-14 w-28 h-28 rounded-full pointer-events-none opacity-45 transition-all duration-700 hidden md:block"
        style={{
          background: `radial-gradient(circle at 35% 35%, ${hexToRgba(effectiveCosmicSecondary, 0.75)} 0%, #151026 65%, #090514 100%)`,
          boxShadow: `0 0 38px ${hexToRgba(effectiveCosmicSecondary, 0.35)}`,
        }}
      >
        <div
          className="absolute -inset-4 rounded-full pointer-events-none transition-colors duration-700"
          style={{
            transform: 'scaleY(0.3) rotate(-25deg)',
            border: `1px solid ${hexToRgba(effectiveCosmicAccent, 0.32)}`,
          }}
        />
        <div
          className="absolute -top-3 -right-2 w-2 h-2 rounded-full transition-all duration-700"
          style={{
            backgroundColor: effectiveCosmicAccent,
            boxShadow: `0 0 8px ${effectiveCosmicAccent}`,
          }}
        />
      </div>

      <div
        className="absolute bottom-16 left-12 w-16 h-16 rounded-full pointer-events-none opacity-35 transition-all duration-700 hidden sm:block"
        style={{
          background: `radial-gradient(circle at 30% 30%, ${hexToRgba(effectiveCosmicAccent, 0.9)} 0%, #0c2238 70%, #03101c 100%)`,
          boxShadow: `0 0 26px ${hexToRgba(effectiveCosmicAccent, 0.28)}`,
        }}
      />

      {/* 4. Canvas Starfield with Twinkle, Drift & Cosmic Shooting Stars */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* 5. Subtle Cosmic Vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at 50% 50%, transparent 42%, #04020a 96%)',
        }}
      />
    </div>
  );
};
