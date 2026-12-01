/**
 * ScreenVisionManager.ts - ARAVAN Vision & Display Media Pipeline
 *
 * Strict Compliance:
 * - OFF by default.
 * - Browser native navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).
 * - Never bypasses permissions or captures screen without explicit user consent.
 * - Zero preceding awaits/delays before getDisplayMedia().
 * - track.stop() called immediately upon Stop Screen Vision; native track.onended handled.
 * - On-demand compressed JPEG frame capture (zero high-frequency idle capture or Gemini flooding).
 */

import { ScreenShareState, ScreenAnalysisMode, ScreenAnalysisResult } from '../types';
import { StateManager } from '../state/StateManager';
import { AudioReactiveCore } from '../audio/AudioReactiveCore';
import { MemoryManager } from '../memory/MemoryManager';

export type VisionStateListener = (state: ScreenShareState, stream: MediaStream | null) => void;
export type VisionAnalysisListener = (result: ScreenAnalysisResult) => void;

export class ScreenVisionManager {
  private static instance: ScreenVisionManager;

  private state: ScreenShareState = 'SCREEN_OFF';
  private mediaStream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private captureCanvas: HTMLCanvasElement | null = null;
  private lastError: string | null = null;

  // Analysis settings & lifecycle guard
  private currentMode: ScreenAnalysisMode = 'auto';
  private isAnalyzing = false;
  private sessionToken = 0;

  private stateListeners: Set<VisionStateListener> = new Set();
  private analysisListeners: Set<VisionAnalysisListener> = new Set();
  private errorListeners: Set<(err: string | null) => void> = new Set();

  private constructor() {
    if (typeof document !== 'undefined') {
      this.captureCanvas = document.createElement('canvas');
      this.videoElement = document.createElement('video');
      this.videoElement.autoplay = true;
      this.videoElement.muted = true;
      this.videoElement.playsInline = true;
    }
  }

  public static getInstance(): ScreenVisionManager {
    if (!ScreenVisionManager.instance) {
      ScreenVisionManager.instance = new ScreenVisionManager();
    }
    return ScreenVisionManager.instance;
  }

  public getState(): ScreenShareState {
    return this.state;
  }

  public getStream(): MediaStream | null {
    return this.mediaStream;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public setLastError(err: string | null): void {
    this.lastError = err;
    this.errorListeners.forEach((listener) => {
      try {
        listener(err);
      } catch (e) {
        console.warn('[ScreenVisionManager] Error listener error:', e);
      }
    });
  }

  public getMode(): ScreenAnalysisMode {
    return this.currentMode;
  }

  public setMode(mode: ScreenAnalysisMode): void {
    this.currentMode = mode;
  }

  public subscribeState(listener: VisionStateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state, this.mediaStream);
    return () => this.stateListeners.delete(listener);
  }

  public subscribeAnalysis(listener: VisionAnalysisListener): () => void {
    this.analysisListeners.add(listener);
    return () => this.analysisListeners.delete(listener);
  }

  public subscribeError(listener: (err: string | null) => void): () => void {
    this.errorListeners.add(listener);
    listener(this.lastError);
    return () => this.errorListeners.delete(listener);
  }

  private notifyState(newState: ScreenShareState) {
    this.state = newState;
    this.stateListeners.forEach((listener) => {
      try {
        listener(this.state, this.mediaStream);
      } catch (err) {
        console.warn('[ScreenVisionManager] Listener error:', err);
      }
    });
  }

  /**
   * Attach an actively granted MediaStream directly from a user click handler
   */
  public async attachStream(stream: MediaStream): Promise<void> {
    this.cleanupStream();
    this.sessionToken += 1;
    this.mediaStream = stream;
    this.setLastError(null);

    if (this.videoElement) {
      this.videoElement.srcObject = stream;
      try {
        await this.videoElement.play();
      } catch (e) {
        console.warn('[ScreenVisionManager] videoElement play warning:', e);
      }
    }

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        console.log('[ScreenVisionManager] Native track.onended detected');
        this.stopScreenShare();
      };
    }

    this.notifyState('SCREEN_ACTIVE');
  }

  /**
   * Request user permission and start screen sharing via browser native getDisplayMedia.
   * MUST be called directly inside a genuine user click handler after explicit consent.
   * Performs ZERO preceding awaits, timeouts, or AI calls before getDisplayMedia().
   */
  public async startScreenShare(): Promise<MediaStream | null> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      const msg = 'Screen sharing is not supported by this browser.';
      console.warn('[ScreenVisionManager]', msg);
      this.setLastError(msg);
      this.notifyState('SCREEN_ERROR');
      return null;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      const msg = 'Screen Vision requires HTTPS or localhost.';
      console.warn('[ScreenVisionManager]', msg);
      this.setLastError(msg);
      this.notifyState('SCREEN_ERROR');
      return null;
    }

    if (
      typeof document !== 'undefined' &&
      ((document as any).permissionsPolicy?.allowsFeature?.('display-capture') === false ||
        (document as any).featurePolicy?.allowsFeature?.('display-capture') === false)
    ) {
      const msg =
        'Browser permissions policy blocked screen capture in this preview frame. Open ARAVAN in a top-level tab.';
      console.warn('[ScreenVisionManager]', msg);
      this.setLastError(msg);
      this.notifyState('SCREEN_ERROR');
      return null;
    }

    if (this.state === 'SCREEN_ACTIVE' && this.mediaStream) {
      return this.mediaStream;
    }

    try {
      // Direct synchronous invocation on user click gesture — no preceding awaits!
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      await this.attachStream(stream);
      return stream;
    } catch (err: any) {
      console.warn('[ScreenVisionManager] Screen share error:', err?.message || err);
      let errorMsg = 'Screen sharing failed.';
      const errName = err?.name || '';
      const errMsg = err?.message || '';

      if (errName === 'NotAllowedError') {
        if (errMsg.toLowerCase().includes('permissions policy') || errMsg.toLowerCase().includes('display-capture')) {
          errorMsg = 'Browser permissions policy blocked screen capture in iframe. Open ARAVAN in a top-level tab.';
        } else {
          errorMsg = 'Screen sharing permission was cancelled or denied by user.';
        }
      } else if (errName === 'SecurityError') {
        errorMsg = 'Security error: Screen sharing requires HTTPS or a top-level window.';
      } else if (errName === 'AbortError') {
        errorMsg = 'Screen capture request was aborted.';
      } else if (errName === 'NotSupportedError') {
        errorMsg = 'Screen capture is not supported on this device/display.';
      } else if (errMsg) {
        errorMsg = errMsg;
      }

      this.setLastError(errorMsg);
      this.cleanupStream();
      this.notifyState('SCREEN_OFF');
      return null;
    }
  }

  /**
   * Immediately stops all display media tracks, cancels in-flight vision responses, and resets preview state
   */
  public stopScreenShare(): void {
    this.sessionToken += 1;
    this.isAnalyzing = false;
    this.cleanupStream();
    this.notifyState('SCREEN_OFF');
  }

  private cleanupStream(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.onended = null;
          track.stop();
        } catch {
          // ignore
        }
      });
      this.mediaStream = null;
    }

    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  /**
   * Grabs a single downscaled, compressed JPEG frame on demand from the active screen stream
   */
  public captureFrame(maxWidth = 1024, maxHeight = 720, quality = 0.75): string | null {
    if (!this.videoElement || !this.captureCanvas || this.state !== 'SCREEN_ACTIVE') {
      return null;
    }

    const video = this.videoElement;
    const vWidth = video.videoWidth;
    const vHeight = video.videoHeight;

    if (!vWidth || !vHeight) {
      return null;
    }

    let targetWidth = vWidth;
    let targetHeight = vHeight;

    if (targetWidth > maxWidth) {
      targetHeight = Math.round((maxWidth / targetWidth) * targetHeight);
      targetWidth = maxWidth;
    }
    if (targetHeight > maxHeight) {
      targetWidth = Math.round((maxHeight / targetHeight) * targetWidth);
      targetHeight = maxHeight;
    }

    this.captureCanvas.width = targetWidth;
    this.captureCanvas.height = targetHeight;
    const ctx = this.captureCanvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    return this.captureCanvas.toDataURL('image/jpeg', quality);
  }

  /**
   * Trigger a vision analysis request to ARAVAN on demand
   */
  public async analyzeScreen(customPrompt?: string, mode?: ScreenAnalysisMode): Promise<string> {
    if (this.state !== 'SCREEN_ACTIVE' || !this.mediaStream) {
      return 'Screen sharing is not currently active. Enable Screen Vision first.';
    }

    if (this.isAnalyzing) {
      return 'ARAVAN is currently processing the previous screen frame.';
    }

    const targetMode = mode || this.currentMode;
    const frameData = this.captureFrame(1024, 720, 0.75);

    if (!frameData) {
      return 'Unable to capture current display frame yet. Wait a moment for the stream to initialize.';
    }

    const activeToken = this.sessionToken;
    this.isAnalyzing = true;

    try {
      let memoryContext: string | undefined;
      try {
        const memMgr = MemoryManager.getInstance();
        const contextStr = await memMgr.getRelevantContext(customPrompt || 'screen vision analysis');
        if (contextStr) {
          memoryContext = contextStr;
        }
      } catch {
        // ignore memory lookup failure
      }

      if (activeToken !== this.sessionToken || this.state !== 'SCREEN_ACTIVE') {
        return 'Screen Vision was stopped before analysis completed.';
      }

      const response = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: frameData,
          mode: targetMode,
          prompt: customPrompt,
          memoryContext,
        }),
      });

      const data = await response.json();

      if (activeToken !== this.sessionToken || this.state !== 'SCREEN_ACTIVE') {
        return 'Screen Vision was stopped before analysis completed.';
      }

      if (!data.success) {
        throw new Error(data.error || 'Vision analysis failed');
      }

      const resultText = data.text as string;
      const analysisResult: ScreenAnalysisResult = {
        text: resultText,
        mode: targetMode,
        timestamp: Date.now(),
      };

      this.analysisListeners.forEach((l) => l(analysisResult));

      StateManager.getInstance().addMessage({
        role: 'assistant',
        text: resultText,
        source: 'text',
      });

      AudioReactiveCore.getInstance().speakText(resultText);

      return resultText;
    } catch (err: any) {
      if (activeToken !== this.sessionToken || this.state !== 'SCREEN_ACTIVE') {
        return 'Screen Vision stopped.';
      }
      console.error('[ScreenVisionManager] Error performing vision analysis:', err?.message || err);
      const errorMsg = 'I had trouble interpreting your screen frame just now. Please try again in a moment.';
      StateManager.getInstance().addMessage({
        role: 'assistant',
        text: errorMsg,
        source: 'text',
      });
      return errorMsg;
    } finally {
      if (activeToken === this.sessionToken) {
        this.isAnalyzing = false;
      }
    }
  }

  public getIsAnalyzing(): boolean {
    return this.isAnalyzing;
  }
}
