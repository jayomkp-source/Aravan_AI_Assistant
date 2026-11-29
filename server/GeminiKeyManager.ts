/**
 * GeminiKeyManager - Dual Gemini API Key Authentication & Failover Manager
 *
 * Server-side only. Never exposes API keys, tokens, or secrets to clients or logs.
 *
 * Manages:
 * - Primary key preference (`GEMINI_API_KEY_PRIMARY`, falling back to `GEMINI_API_KEY`)
 * - Automatic failover to Backup (`GEMINI_API_KEY_BACKUP`) on auth, permission, quota, or unrecovered transient errors
 * - Strict error classification (auth vs quota vs transient vs client/invalid-request)
 * - Cooldown tracking & non-intrusive periodic health checks for automatic Primary recovery
 * - Clean read-only public AuthStatus enum for Diagnostics
 */

export type KeySlot = 'primary' | 'backup';

export type AuthKeyStatus =
  | 'PRIMARY ACTIVE'
  | 'BACKUP ACTIVE'
  | 'CHECKING CONNECTION'
  | 'PRIMARY RECOVERING'
  | 'BOTH KEYS FAILED';

export type ErrorCategory = 'auth' | 'quota' | 'transient' | 'client';

export interface ClassifiedGeminiError {
  category: ErrorCategory;
  shouldFailover: boolean;
  shouldRetryTransient: boolean;
  userFriendlyReason: 'authentication' | 'quota' | 'permissions' | 'network connectivity' | 'request';
  message: string;
  code?: number | string;
}

export interface KeyHealthRecord {
  healthy: boolean;
  lastErrorCategory: ErrorCategory | null;
  lastErrorReason: string | null;
  failedAt: number | null;
  cooldownUntil: number;
  consecutiveFailures: number;
}

export interface PublicAuthState {
  status: AuthKeyStatus;
  activeSlot: KeySlot | null;
  hasPrimary: boolean;
  hasBackup: boolean;
  sameKeyConfigured: boolean;
  sharedQuotaSuspected: boolean;
  reason: string | null;
  reasonCategory: ClassifiedGeminiError['userFriendlyReason'] | null;
  canRetry: boolean;
  lastCheckedAt: number | null;
}

export interface GeminiKeyManagerOptions {
  primaryKey?: string;
  backupKey?: string;
  recoveryCooldownMs?: number;
  maxRecoveryCooldownMs?: number;
  transientRetryDelayMs?: number;
  probePrimaryHealth?: (apiKey: string) => Promise<void>;
}

function defaultClassifyError(err: unknown): ClassifiedGeminiError {
  const anyErr = err as any;
  const rawMsg =
    anyErr?.message ||
    anyErr?.reason ||
    (typeof err === 'string' ? err : '') ||
    'Unknown Gemini API error';
  const msg = String(rawMsg);
  const lower = msg.toLowerCase();
  const code = anyErr?.code ?? anyErr?.status ?? anyErr?.error?.code;
  const statusStr = String(anyErr?.status || anyErr?.error?.status || '').toUpperCase();

  // 1. Authentication / Revoked Key / Permission Failures
  const isInvalidKey =
    code === 401 ||
    code === 1008 ||
    statusStr === 'UNAUTHENTICATED' ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('access_token_type_unsupported') ||
    lower.includes('revoked') ||
    lower.includes('expired') ||
    lower.includes('unauthenticated');

  const isPermission =
    code === 403 ||
    statusStr === 'PERMISSION_DENIED' ||
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('does not have permission') ||
    lower.includes('not enabled') ||
    lower.includes('billing');

  if (isInvalidKey) {
    return {
      category: 'auth',
      shouldFailover: true,
      shouldRetryTransient: false,
      userFriendlyReason: 'authentication',
      message: msg,
      code,
    };
  }

  if (isPermission) {
    return {
      category: 'auth',
      shouldFailover: true,
      shouldRetryTransient: false,
      userFriendlyReason: 'permissions',
      message: msg,
      code,
    };
  }

  // 2. Quota / Rate-limit Failures
  const isQuota =
    code === 429 ||
    statusStr === 'RESOURCE_EXHAUSTED' ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests');

  if (isQuota) {
    return {
      category: 'quota',
      shouldFailover: true,
      shouldRetryTransient: false,
      userFriendlyReason: 'quota',
      message: msg,
      code,
    };
  }

  // 3. Invalid Requests / Unsupported Models / User Errors (DO NOT trigger key switching)
  // Note: 400 "API_KEY_INVALID" is already caught above by isInvalidKey.
  const isClientError =
    (code === 400 ||
      code === 404 ||
      statusStr === 'INVALID_ARGUMENT' ||
      statusStr === 'NOT_FOUND') &&
    !lower.includes('api key') &&
    !lower.includes('api_key');

  if (isClientError || lower.includes('unsupported model') || lower.includes('malformed')) {
    return {
      category: 'client',
      shouldFailover: false,
      shouldRetryTransient: false,
      userFriendlyReason: 'request',
      message: msg,
      code,
    };
  }

  // 4. Temporary Service Unavailability / Network / WebSocket Drops
  const isTransient =
    code === 500 ||
    code === 502 ||
    code === 503 ||
    code === 504 ||
    code === 1006 ||
    code === 1011 ||
    code === 1012 ||
    code === 1013 ||
    statusStr === 'UNAVAILABLE' ||
    statusStr === 'INTERNAL' ||
    lower.includes('unavailable') ||
    lower.includes('internal error') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('fetch failed') ||
    lower.includes('network') ||
    lower.includes('socket hang up') ||
    lower.includes('connection');

  if (isTransient) {
    return {
      category: 'transient',
      shouldFailover: true,
      shouldRetryTransient: true,
      userFriendlyReason: 'network connectivity',
      message: msg,
      code,
    };
  }

  // Default unknown error: treat conservatively (no blind key switch unless transient/auth)
  return {
    category: 'client',
    shouldFailover: false,
    shouldRetryTransient: false,
    userFriendlyReason: 'request',
    message: msg,
    code,
  };
}

export class GeminiKeyManager {
  private primaryKey: string;
  private backupKey: string;
  private activeSlot: KeySlot = 'primary';
  private status: AuthKeyStatus = 'CHECKING CONNECTION';
  private recoveryCooldownMs: number;
  private maxRecoveryCooldownMs: number;
  private transientRetryDelayMs: number;
  private probePrimaryHealthFn?: (apiKey: string) => Promise<void>;
  private recoveryTimer: ReturnType<typeof setInterval> | null = null;
  private recoveryInFlight: Promise<boolean> | null = null;
  private statusListeners: Set<(state: PublicAuthState) => void> = new Set();
  private lastCheckedAt: number | null = null;
  private sharedQuotaSuspected = false;
  private lastFailureReason: string | null = null;
  private lastFailureCategory: ClassifiedGeminiError['userFriendlyReason'] | null = null;

  private health: Record<KeySlot, KeyHealthRecord> = {
    primary: {
      healthy: true,
      lastErrorCategory: null,
      lastErrorReason: null,
      failedAt: null,
      cooldownUntil: 0,
      consecutiveFailures: 0,
    },
    backup: {
      healthy: true,
      lastErrorCategory: null,
      lastErrorReason: null,
      failedAt: null,
      cooldownUntil: 0,
      consecutiveFailures: 0,
    },
  };

  constructor(options?: GeminiKeyManagerOptions) {
    const envPrimary =
      options?.primaryKey !== undefined
        ? options.primaryKey.trim()
        : (process.env.GEMINI_API_KEY_PRIMARY || process.env.GEMINI_API_KEY || '').trim();
    const envBackup =
      options?.backupKey !== undefined
        ? options.backupKey.trim()
        : (process.env.GEMINI_API_KEY_BACKUP || '').trim();

    this.primaryKey = envPrimary;
    this.backupKey = envBackup;
    this.recoveryCooldownMs = options?.recoveryCooldownMs ?? 60_000;
    this.maxRecoveryCooldownMs = options?.maxRecoveryCooldownMs ?? 300_000;
    this.transientRetryDelayMs = options?.transientRetryDelayMs ?? 350;
    this.probePrimaryHealthFn = options?.probePrimaryHealth;

    if (!this.primaryKey && this.backupKey) {
      this.activeSlot = 'backup';
      this.status = 'BACKUP ACTIVE';
      this.health.primary.healthy = false;
      this.health.primary.lastErrorCategory = 'auth';
      this.health.primary.lastErrorReason = 'Primary API key is not configured.';
    } else if (this.primaryKey) {
      this.activeSlot = 'primary';
      this.status = 'PRIMARY ACTIVE';
    } else {
      this.status = 'BOTH KEYS FAILED';
      this.lastFailureCategory = 'authentication';
      this.lastFailureReason =
        'Neither GEMINI_API_KEY_PRIMARY nor GEMINI_API_KEY_BACKUP is configured.';
    }
  }

  classifyError(err: unknown): ClassifiedGeminiError {
    return defaultClassifyError(err);
  }

  hasAnyKey(): boolean {
    return Boolean(this.primaryKey || this.backupKey);
  }

  hasBackupKey(): boolean {
    return Boolean(this.backupKey && this.backupKey !== this.primaryKey);
  }

  getKeyForSlot(slot: KeySlot): string {
    return slot === 'primary' ? this.primaryKey : this.backupKey;
  }

  getActiveSlot(): KeySlot {
    return this.activeSlot;
  }

  getHealthSnapshot(): Record<KeySlot, KeyHealthRecord> {
    return {
      primary: { ...this.health.primary },
      backup: { ...this.health.backup },
    };
  }

  setProbeFunction(fn: (apiKey: string) => Promise<void>): void {
    this.probePrimaryHealthFn = fn;
  }

  subscribe(listener: (state: PublicAuthState) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.getPublicState());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private emitStatus(): void {
    const snapshot = this.getPublicState();
    for (const listener of this.statusListeners) {
      try {
        listener(snapshot);
      } catch {
        // ignore listener errors
      }
    }
  }

  private updateStatus(status: AuthKeyStatus): void {
    if (this.status !== status) {
      this.status = status;
      this.emitStatus();
    }
  }

  getPublicState(): PublicAuthState {
    const sameKeyConfigured = Boolean(
      this.primaryKey && this.backupKey && this.primaryKey === this.backupKey
    );
    return {
      status: this.status,
      activeSlot: this.status === 'BOTH KEYS FAILED' ? null : this.activeSlot,
      hasPrimary: Boolean(this.primaryKey),
      hasBackup: this.hasBackupKey(),
      sameKeyConfigured,
      sharedQuotaSuspected: this.sharedQuotaSuspected,
      reason: this.lastFailureReason,
      reasonCategory: this.lastFailureCategory,
      canRetry: this.hasAnyKey(),
      lastCheckedAt: this.lastCheckedAt,
    };
  }

  /**
   * Starts periodic background recovery check when on backup so new sessions
   * automatically return to Primary once Primary is healthy again.
   * Never interrupts active conversations just to switch back.
   */
  startRecoveryMonitor(intervalMs = 30_000): void {
    if (this.recoveryTimer) return;
    this.recoveryTimer = setInterval(() => {
      if (this.activeSlot === 'backup' && this.primaryKey && !this.recoveryInFlight) {
        const now = Date.now();
        if (now >= this.health.primary.cooldownUntil) {
          this.attemptPrimaryRecovery().catch(() => {});
        }
      }
    }, intervalMs);
    if (typeof (this.recoveryTimer as any).unref === 'function') {
      (this.recoveryTimer as any).unref();
    }
  }

  stopRecoveryMonitor(): void {
    if (this.recoveryTimer) {
      clearInterval(this.recoveryTimer);
      this.recoveryTimer = null;
    }
  }

  /**
   * Determines which key slot should be used for a NEW session/request,
   * respecting primary preference and cooldown recovery without ping-ponging.
   */
  async selectPreferredSlotForNewRequest(): Promise<{ slot: KeySlot; key: string } | null> {
    if (!this.hasAnyKey()) {
      this.updateStatus('BOTH KEYS FAILED');
      return null;
    }

    const now = Date.now();

    // If previously both keys failed, allow a clean manual/user-initiated retry cycle starting with Primary
    if (this.status === 'BOTH KEYS FAILED') {
      if (this.primaryKey) {
        this.health.primary.healthy = true;
        this.health.backup.healthy = this.hasBackupKey();
        this.activeSlot = 'primary';
        this.sharedQuotaSuspected = false;
        this.updateStatus('CHECKING CONNECTION');
        return { slot: 'primary', key: this.primaryKey };
      }
      if (this.backupKey) {
        this.health.backup.healthy = true;
        this.activeSlot = 'backup';
        this.updateStatus('CHECKING CONNECTION');
        return { slot: 'backup', key: this.backupKey };
      }
    }

    // Prefer Primary if healthy
    if (this.primaryKey && this.health.primary.healthy) {
      this.activeSlot = 'primary';
      return { slot: 'primary', key: this.primaryKey };
    }

    // If Primary was failed but cooldown elapsed and we have a probe, test Primary recovery cleanly
    if (
      this.primaryKey &&
      !this.health.primary.healthy &&
      now >= this.health.primary.cooldownUntil &&
      this.probePrimaryHealthFn
    ) {
      const recovered = await this.attemptPrimaryRecovery();
      if (recovered) {
        return { slot: 'primary', key: this.primaryKey };
      }
    } else if (
      this.primaryKey &&
      !this.health.primary.healthy &&
      now >= this.health.primary.cooldownUntil &&
      !this.probePrimaryHealthFn
    ) {
      // No probe configured: allow new session to try primary directly once cooldown passed
      this.activeSlot = 'primary';
      this.updateStatus('PRIMARY RECOVERING');
      return { slot: 'primary', key: this.primaryKey };
    }

    // Otherwise use Backup if available and not failed
    if (this.hasBackupKey() && this.health.backup.healthy) {
      this.activeSlot = 'backup';
      this.updateStatus('BACKUP ACTIVE');
      return { slot: 'backup', key: this.backupKey };
    }

    // Backup is also marked failed, try Primary if available as a recovery retry
    if (this.primaryKey) {
      this.activeSlot = 'primary';
      this.updateStatus('CHECKING CONNECTION');
      return { slot: 'primary', key: this.primaryKey };
    }

    return null;
  }

  /**
   * Probes Primary health while Backup remains active (no disruption to active sessions).
   */
  async attemptPrimaryRecovery(): Promise<boolean> {
    if (!this.primaryKey || !this.probePrimaryHealthFn) return false;
    if (this.recoveryInFlight) return this.recoveryInFlight;

    const wasOnBackup = this.activeSlot === 'backup';
    this.recoveryInFlight = (async () => {
      const prevStatus = this.status;
      this.updateStatus('PRIMARY RECOVERING');
      try {
        await this.probePrimaryHealthFn!(this.primaryKey);
        this.reportSuccess('primary');
        this.activeSlot = 'primary';
        this.updateStatus('PRIMARY ACTIVE');
        console.log('[ARAVAN Auth] Primary API key recovered; future requests prefer Primary.');
        return true;
      } catch (err) {
        const classified = this.classifyError(err);
        const rec = this.health.primary;
        rec.healthy = false;
        rec.lastErrorCategory = classified.category;
        rec.lastErrorReason = classified.message;
        rec.failedAt = Date.now();
        rec.consecutiveFailures += 1;
        const backoff = Math.min(
          this.maxRecoveryCooldownMs,
          this.recoveryCooldownMs * Math.pow(2, Math.min(3, rec.consecutiveFailures - 1))
        );
        rec.cooldownUntil = Date.now() + backoff;
        this.lastCheckedAt = Date.now();
        this.updateStatus(wasOnBackup ? 'BACKUP ACTIVE' : prevStatus);
        return false;
      } finally {
        this.recoveryInFlight = null;
      }
    })();

    return this.recoveryInFlight;
  }

  reportSuccess(slot: KeySlot): void {
    const rec = this.health[slot];
    rec.healthy = true;
    rec.lastErrorCategory = null;
    rec.lastErrorReason = null;
    rec.failedAt = null;
    rec.cooldownUntil = 0;
    rec.consecutiveFailures = 0;

    this.lastCheckedAt = Date.now();
    this.lastFailureReason = null;
    this.lastFailureCategory = null;
    if (slot === 'primary') {
      this.sharedQuotaSuspected = false;
    }

    this.activeSlot = slot;
    this.updateStatus(slot === 'primary' ? 'PRIMARY ACTIVE' : 'BACKUP ACTIVE');
  }

  reportFailure(slot: KeySlot, err: unknown): ClassifiedGeminiError {
    const classified = this.classifyError(err);
    this.lastCheckedAt = Date.now();

    if (!classified.shouldFailover) {
      // Client/request errors do NOT taint key health
      return classified;
    }

    const rec = this.health[slot];
    rec.healthy = false;
    rec.lastErrorCategory = classified.category;
    rec.lastErrorReason = classified.message;
    rec.failedAt = Date.now();
    rec.consecutiveFailures += 1;
    const backoff = Math.min(
      this.maxRecoveryCooldownMs,
      this.recoveryCooldownMs * Math.pow(2, Math.min(3, rec.consecutiveFailures - 1))
    );
    rec.cooldownUntil = Date.now() + backoff;

    this.lastFailureReason = classified.message;
    this.lastFailureCategory = classified.userFriendlyReason;

    // Detect if both keys fail with quota (possible shared Google Cloud project quota)
    if (
      slot === 'backup' &&
      classified.category === 'quota' &&
      this.health.primary.lastErrorCategory === 'quota'
    ) {
      this.sharedQuotaSuspected = true;
    }

    const otherSlot: KeySlot = slot === 'primary' ? 'backup' : 'primary';
    const otherKey = this.getKeyForSlot(otherSlot);
    const otherUsable =
      Boolean(otherKey) &&
      (otherSlot === 'primary' || this.hasBackupKey()) &&
      this.health[otherSlot].healthy;
    if (!otherUsable) {
      this.updateStatus('BOTH KEYS FAILED');
    } else if (slot === 'primary' && this.hasBackupKey()) {
      this.activeSlot = 'backup';
      this.updateStatus('BACKUP ACTIVE');
    } else if (slot === 'backup' && this.health.primary.healthy) {
      this.activeSlot = 'primary';
      this.updateStatus('PRIMARY ACTIVE');
    }

    return classified;
  }

  /**
   * Formats clear, credential-safe failure description when both keys fail.
   */
  formatBothKeysFailedMessage(lastErr?: ClassifiedGeminiError): string {
    const cat = lastErr?.userFriendlyReason || this.lastFailureCategory || 'network connectivity';
    if (this.sharedQuotaSuspected) {
      return 'Quota exhausted across both primary and backup keys. Note: if both API keys belong to the same Google Cloud project, project-level quota is shared across them. Please verify quota/billing or use keys from independent projects, then retry.';
    }
    switch (cat) {
      case 'authentication':
        return 'Authentication failed for both primary and backup Gemini API keys. Please check GEMINI_API_KEY_PRIMARY and GEMINI_API_KEY_BACKUP in server secrets and retry.';
      case 'permissions':
        return 'Permission error on both primary and backup Gemini API keys (model/API access or billing not enabled). Please check project permissions and retry.';
      case 'quota':
        return 'Quota or rate limit exhausted on both primary and backup Gemini API keys. Wait briefly or verify project quota, then retry.';
      case 'network connectivity':
      default:
        return 'Network or Gemini service connection failed on both primary and backup keys. Please check connectivity and retry.';
    }
  }

  /**
   * Executes a unary Gemini operation (e.g. TTS, Vision, Test Connection)
   * with:
   * 1. Preferred key selection (Primary unless in cooldown)
   * 2. Controlled transient retry before switching keys
   * 3. Automatic failover to Backup for auth / quota / unrecovered transient errors
   * 4. Zero failover for invalid request/client errors
   */
  async executeWithFailover<T>(
    operationName: string,
    fn: (apiKey: string, slot: KeySlot) => Promise<T>
  ): Promise<{ result: T; slot: KeySlot }> {
    const initial = await this.selectPreferredSlotForNewRequest();
    if (!initial) {
      throw new Error(this.formatBothKeysFailedMessage());
    }

    const candidateSlots: KeySlot[] = [initial.slot];
    const fallbackSlot: KeySlot = initial.slot === 'primary' ? 'backup' : 'primary';
    const fallbackKey = this.getKeyForSlot(fallbackSlot);
    if (fallbackKey && fallbackKey !== initial.key) {
      candidateSlots.push(fallbackSlot);
    }

    let lastClassified: ClassifiedGeminiError | undefined;

    for (let i = 0; i < candidateSlots.length; i++) {
      const slot = candidateSlots[i];
      const apiKey = this.getKeyForSlot(slot);
      if (!apiKey) continue;

      // Retry transient network blips once on the same key before switching
      const maxAttemptsForSlot = 2;
      for (let attempt = 1; attempt <= maxAttemptsForSlot; attempt++) {
        try {
          if (i > 0 || attempt > 1) {
            this.updateStatus('CHECKING CONNECTION');
          }
          const result = await fn(apiKey, slot);
          this.reportSuccess(slot);
          return { result, slot };
        } catch (err) {
          const classified = this.classifyError(err);
          lastClassified = classified;

          // Never switch keys on invalid user parameters / malformed payloads / unsupported models
          if (!classified.shouldFailover) {
            throw err;
          }

          // Controlled retry on transient errors before failing over
          if (classified.shouldRetryTransient && attempt < maxAttemptsForSlot) {
            console.warn(
              `[ARAVAN Auth] Transient error on ${slot} during ${operationName} (attempt ${attempt}), retrying before failover...`
            );
            await new Promise((r) => setTimeout(r, this.transientRetryDelayMs));
            continue;
          }

          console.warn(
            `[ARAVAN Auth] ${slot.toUpperCase()} key failed (${classified.category}) during ${operationName}; ${
              i + 1 < candidateSlots.length ? `switching to ${candidateSlots[i + 1].toUpperCase()}...` : 'no remaining healthy keys.'
            }`
          );
          this.reportFailure(slot, err);
          break;
        }
      }
    }

    // Both keys (or single configured key) failed
    this.updateStatus('BOTH KEYS FAILED');
    throw new Error(this.formatBothKeysFailedMessage(lastClassified));
  }
}
