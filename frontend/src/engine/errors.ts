import type { CoreResult, EngineError, EngineErrorCode } from './contract';

/**
 * Thrown inside the engine host for any EngineError. It crosses the worker
 * boundary with its code and details intact (see rpc.ts), and the client turns
 * it back into a plain EngineError for the views.
 */
export class EngineFailure extends Error implements EngineError {
  readonly code: EngineErrorCode;
  readonly field_errors?: EngineError['field_errors'];
  readonly pricing?: EngineError['pricing'];
  readonly current?: EngineError['current'];

  constructor(error: EngineError) {
    super(error.message);
    this.name = 'EngineError';
    this.code = error.code;
    this.field_errors = error.field_errors;
    this.pricing = error.pricing;
    this.current = error.current;
  }

  /** Extra fields travel in `data` across the RPC boundary. */
  get data(): Omit<EngineError, 'code' | 'message'> {
    return { field_errors: this.field_errors, pricing: this.pricing, current: this.current };
  }

  toJSON(): EngineError {
    return { code: this.code, message: this.message, ...this.data };
  }
}

const MESSAGES: Partial<Record<EngineErrorCode, string>> = {
  unauthenticated: 'Please sign in again.',
  forbidden: "You can't do that with this account.",
  not_found: "We couldn't find that.",
  invalid_credentials: "That email and password don't match.",
  offline: "You're offline. Placing an order needs a connection.",
  storage_failure: "This browser couldn't save your data. Private browsing can cause this.",
  internal: 'Something went wrong. Please try again.',
};

export function fail(
  code: EngineErrorCode,
  message?: string,
  extra: Omit<EngineError, 'code' | 'message'> = {},
): never {
  throw new EngineFailure({ code, message: message ?? MESSAGES[code] ?? 'That did not work.', ...extra });
}

/** Unwraps a core result, throwing its EngineError on failure. */
export function unwrap<T>(result: CoreResult<T>): T {
  if (result.ok) return result.value;
  throw new EngineFailure(result.error);
}

/** Maps unexpected errors (IndexedDB quota, bugs) to safe EngineErrors. */
export function toEngineFailure(error: unknown): EngineFailure {
  if (error instanceof EngineFailure) return error;
  const name = (error as { name?: string } | null)?.name;
  if (name === 'QuotaExceededError' || name === 'InvalidStateError' || name === 'UnknownError') {
    return new EngineFailure({ code: 'storage_failure', message: MESSAGES.storage_failure! });
  }
  if ((error as { code?: string } | null)?.code === 'version_conflict') {
    return new EngineFailure({ code: 'version_conflict', message: 'This order just changed on another screen.' });
  }
  return new EngineFailure({ code: 'internal', message: MESSAGES.internal! });
}
