// The app's one way to talk to the API. It adds the login token, turns every failure into an ApiError with a message a
// player can read, and signs the user in again once if the token has expired. It has no React Native imports and takes
// everything it needs as arguments, so it is tested in plain Node (src/lib/apiClient.spec.ts). `api.ts` wires it to Supabase.

export type ApiErrorKind =
  | 'network' // the request never got an answer: offline, server down, or too slow
  | 'unauthorized' // not signed in, or the session could not be renewed
  | 'validation' // the API refused what was sent (400 with details)
  | 'client' // any other 4xx: not found, forbidden, taken, wrong state, rate limited
  | 'server'; // 5xx, or an answer that is not what the API sends

export type ValidationIssue = { path: (string | number)[]; message: string };

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status?: number,
    // The machine-readable reason from the API, such as SLOT_TAKEN or INSUFFICIENT_BALANCE, so screens can react to it.
    readonly code?: string,
    readonly issues?: ValidationIssue[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const MESSAGES = {
  network: "Can't reach Rally. Check your internet connection and try again.",
  timeout: 'Rally is taking too long to answer. Try again in a moment.',
  unauthorized: 'Your session has expired. Please sign in again.',
  server: 'Something went wrong on our side. Please try again in a moment.',
  rateLimited: 'Too many requests. Wait a moment and try again.',
  unknown: 'Something went wrong. Please try again.',
} as const;

export type ApiClientDeps = {
  baseUrl: string;
  // The current access token, or null when signed out.
  getToken: () => Promise<string | null>;
  // Asks for a new token. Null means the session cannot be renewed (for example the refresh token is gone).
  refreshSession: () => Promise<string | null>;
  // Called once the session is lost for good, so the app can sign the user out.
  onSessionExpired?: () => void | Promise<void>;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

export type RequestOptions = {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  // Makes a retry of a payment or booking safe: the API gives the same answer for the same key (NFR-8).
  idempotencyKey?: string;
  signal?: AbortSignal;
};

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// What the API's error body looks like: { statusCode, message, code?, issues? } (SRS 10). Message may be text or a list of texts.
function describe(body: unknown): { message?: string; code?: string; issues?: ValidationIssue[] } {
  if (typeof body !== 'object' || body === null) return {};
  const { message, code, issues } = body as { message?: unknown; code?: unknown; issues?: unknown };
  return {
    message: typeof message === 'string' ? message : Array.isArray(message) ? message.filter((m) => typeof m === 'string').join('. ') : undefined,
    code: typeof code === 'string' ? code : undefined,
    issues: Array.isArray(issues) ? (issues as ValidationIssue[]) : undefined,
  };
}

// Whether trying the same request again could help. Never for a 4xx, because asking again gets the same answer.
export function isRetryable(error: unknown): boolean {
  return !(error instanceof ApiError) || error.kind === 'network' || error.kind === 'server';
}

export function createApiClient(deps: ApiClientDeps) {
  const doFetch = deps.fetch ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 15_000;
  let refreshing: Promise<string | null> | undefined;

  // Several requests can hit an expired token together. They share one renewal instead of each starting their own.
  const renew = () => {
    refreshing ??= deps.refreshSession().finally(() => {
      refreshing = undefined;
    });
    return refreshing;
  };

  function urlFor(path: string, query: RequestOptions['query']) {
    const params = Object.entries(query ?? {})
      .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      .join('&');
    return `${deps.baseUrl}/v1${path}${params ? `?${params}` : ''}`;
  }

  async function send(method: Method, path: string, options: RequestOptions, token: string | null): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (options.signal?.aborted) controller.abort();
    options.signal?.addEventListener('abort', () => controller.abort(), { once: true });
    try {
      return await doFetch(urlFor(path, options.query), {
        method,
        headers: {
          Accept: 'application/json',
          ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
          ...(options.idempotencyKey && { 'Idempotency-Key': options.idempotencyKey }),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch (error) {
      // The caller gave up on purpose: let that through untouched, it is not a failure to report.
      if (options.signal?.aborted) throw error;
      throw new ApiError('network', controller.signal.aborted ? MESSAGES.timeout : MESSAGES.network);
    } finally {
      clearTimeout(timer);
    }
  }

  async function toError(res: Response): Promise<ApiError> {
    const body = describe(await res.json().catch(() => undefined));
    if (res.status >= 500) return new ApiError('server', MESSAGES.server, res.status, body.code);
    if (res.status === 429) return new ApiError('client', body.message ?? MESSAGES.rateLimited, res.status, body.code);
    const kind = res.status === 400 && body.issues ? 'validation' : 'client';
    return new ApiError(kind, body.message ?? MESSAGES.unknown, res.status, body.code, body.issues);
  }

  async function request<T>(method: Method, path: string, options: RequestOptions = {}): Promise<T> {
    let res = await send(method, path, options, await deps.getToken());

    if (res.status === 401) {
      // The token may simply have expired: renew it and try once more. If that fails, the session is gone.
      const token = await renew().catch(() => null);
      if (token) res = await send(method, path, options, token);
      if (!token || res.status === 401) {
        await deps.onSessionExpired?.();
        throw new ApiError('unauthorized', MESSAGES.unauthorized, 401);
      }
    }

    if (!res.ok) throw await toError(res);
    if (res.status === 204) return undefined as T;
    try {
      return (await res.json()) as T;
    } catch {
      throw new ApiError('server', MESSAGES.server, res.status);
    }
  }

  return {
    get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) => request<T>('GET', path, options),
    post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) => request<T>('POST', path, { ...options, body }),
    put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) => request<T>('PUT', path, { ...options, body }),
    patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) => request<T>('PATCH', path, { ...options, body }),
    delete: <T>(path: string, options?: Omit<RequestOptions, 'body'>) => request<T>('DELETE', path, options),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
