import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient, isRetryable, type ApiClientDeps } from './apiClient';

type Reply = { status?: number; body?: unknown; text?: string };
const json = ({ status = 200, body, text }: Reply) =>
  new Response(status === 204 ? null : (text ?? JSON.stringify(body ?? {})), { status, headers: { 'content-type': 'application/json' } });

// A fake `fetch` that answers from a list, in order, and remembers what it was asked.
function setup(replies: (Reply | Error)[], deps: Partial<ApiClientDeps> = {}) {
  const queue = [...replies];
  const fetchMock = vi.fn(async () => {
    const next = queue.shift();
    if (next === undefined) throw new Error('no more replies');
    if (next instanceof Error) throw next;
    return json(next);
  });
  const refreshSession = vi.fn(async (): Promise<string | null> => 'new-token');
  const onSessionExpired = vi.fn();
  const api = createApiClient({
    baseUrl: 'http://api.test',
    getToken: async () => 'old-token',
    refreshSession,
    onSessionExpired,
    fetch: fetchMock as unknown as typeof fetch,
    ...deps,
  });
  const call = (index = 0) => {
    const [url, init] = fetchMock.mock.calls[index] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    return { url, init, headers: init.headers };
  };
  return { api, fetchMock, refreshSession, onSessionExpired, call };
}

const failure = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error('expected the request to fail');
};

describe('requests', () => {
  it('sends the token, a JSON body and the idempotency key to /v1', async () => {
    const t = setup([{ status: 201, body: { id: 'b1' } }]);
    const result = await t.api.post('/bookings', { courtId: 'c1' }, { idempotencyKey: 'key-12345678' });
    expect(result).toEqual({ id: 'b1' });
    const { url, init, headers } = t.call();
    expect(url).toBe('http://api.test/v1/bookings');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"courtId":"c1"}');
    expect(headers).toMatchObject({ Authorization: 'Bearer old-token', 'Content-Type': 'application/json', 'Idempotency-Key': 'key-12345678' });
  });

  it('encodes the query, skips undefined values and sends no body or content type on a GET', async () => {
    const t = setup([{ body: { items: [] } }]);
    await t.api.get('/courts', { query: { lat: 12.97, lng: 77.6, sport: 'badminton', date: undefined, name: 'a&b c' } });
    const { url, init, headers } = t.call();
    expect(url).toBe('http://api.test/v1/courts?lat=12.97&lng=77.6&sport=badminton&name=a%26b%20c');
    expect(init.body).toBeUndefined();
    expect(headers).not.toHaveProperty('Content-Type');
    expect(headers).not.toHaveProperty('Idempotency-Key');
  });

  it('sends no Authorization header when signed out', async () => {
    const t = setup([{ body: {} }], { getToken: async () => null });
    await t.api.get('/courts');
    expect(t.call().headers).not.toHaveProperty('Authorization');
  });

  it('returns nothing for a 204', async () => {
    expect(await setup([{ status: 204 }]).api.delete('/owner/courts/c1/blocks/b1')).toBeUndefined();
  });
});

describe('errors from the API', () => {
  it('keeps the message and the code of a refusal the player can act on', async () => {
    const error = await failure(setup([{ status: 409, body: { statusCode: 409, message: 'That slot is already taken', code: 'SLOT_TAKEN' } }]).api.post('/bookings', {}));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'client', status: 409, code: 'SLOT_TAKEN', message: 'That slot is already taken' });
  });

  it('reports validation problems with their details', async () => {
    const issues = [{ path: ['name'], message: 'Too small' }];
    const error = await failure(setup([{ status: 400, body: { statusCode: 400, message: 'Validation failed', issues } }]).api.patch('/me', {}));
    expect(error).toMatchObject({ kind: 'validation', status: 400, message: 'Validation failed', issues });
  });

  it('joins a list of messages, and treats a 400 without details as an ordinary refusal', async () => {
    const listed = await failure(setup([{ status: 400, body: { message: ['one', 'two'] } }]).api.get('/x'));
    expect(listed).toMatchObject({ kind: 'client', message: 'one. two' });
  });

  it('uses a friendly message for 429, and a safe one when the body has none', async () => {
    expect((await failure(setup([{ status: 429, body: {} }]).api.get('/x'))).message).toMatch(/too many requests/i);
    expect((await failure(setup([{ status: 404, text: 'not json' }]).api.get('/x'))).message).toBe('Something went wrong. Please try again.');
  });

  it('never shows a server error body to the player', async () => {
    const error = await failure(setup([{ status: 500, body: { message: 'Internal server error: relation "x" does not exist' } }]).api.get('/x'));
    expect(error).toMatchObject({ kind: 'server', status: 500 });
    expect(error.message).not.toContain('relation');
    expect((await failure(setup([{ status: 502, text: '<html>Bad gateway</html>' }]).api.get('/x'))).kind).toBe('server');
  });

  it('treats a 200 that is not JSON as a server fault', async () => {
    expect(await failure(setup([{ status: 200, text: '<html>oops</html>' }]).api.get('/x'))).toMatchObject({ kind: 'server' });
  });
});

// Like the real fetch: it never answers, and it rejects as soon as its signal aborts, even if that already happened.
const hang = (_url: unknown, init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    const abort = () => reject(new DOMException('aborted', 'AbortError'));
    if (init.signal?.aborted) abort();
    init.signal?.addEventListener('abort', abort);
  });

describe('network failures', () => {
  it('reports a request that got no answer', async () => {
    const error = await failure(setup([new TypeError('Network request failed')]).api.get('/x'));
    expect(error).toMatchObject({ kind: 'network' });
    expect(error.message).toMatch(/internet connection/i);
  });

  it('gives up on a request that takes too long, with its own message', async () => {
    const api = createApiClient({ baseUrl: 'http://api.test', getToken: async () => null, refreshSession: async () => null, fetch: hang as unknown as typeof fetch, timeoutMs: 20 });
    const error = await failure(api.get('/x'));
    expect(error).toMatchObject({ kind: 'network' });
    expect(error.message).toMatch(/taking too long/i);
  });

  it('lets a cancel by the caller through untouched', async () => {
    const controller = new AbortController();
    const api = createApiClient({ baseUrl: 'http://api.test', getToken: async () => null, refreshSession: async () => null, fetch: hang as unknown as typeof fetch });
    const pending = failure(api.get('/x', { signal: controller.signal }));
    controller.abort();
    const error = await pending;
    expect(error).not.toBeInstanceOf(ApiError);
    expect(error.name).toBe('AbortError');
  });
});

describe('an expired session', () => {
  it('renews the token and repeats the request once', async () => {
    const t = setup([{ status: 401, body: { message: 'Missing or invalid token' } }, { body: { ok: true } }]);
    expect(await t.api.get('/me')).toEqual({ ok: true });
    expect(t.refreshSession).toHaveBeenCalledTimes(1);
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
    expect(t.call(0).headers.Authorization).toBe('Bearer old-token');
    expect(t.call(1).headers.Authorization).toBe('Bearer new-token');
    expect(t.onSessionExpired).not.toHaveBeenCalled();
  });

  it('shares one renewal between requests that fail together', async () => {
    const t = setup([{ status: 401 }, { status: 401 }, { body: { n: 1 } }, { body: { n: 2 } }]);
    const [a, b] = await Promise.all([t.api.get('/a'), t.api.get('/b')]);
    expect([a, b]).toEqual([{ n: 1 }, { n: 2 }]);
    expect(t.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('signs the user out when the session cannot be renewed', async () => {
    const t = setup([{ status: 401 }]);
    t.refreshSession.mockResolvedValue(null);
    const error = await failure(t.api.get('/me'));
    expect(error).toMatchObject({ kind: 'unauthorized', status: 401 });
    expect(error.message).toMatch(/sign in again/i);
    expect(t.onSessionExpired).toHaveBeenCalledTimes(1);
    expect(t.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats a renewal that throws the same way', async () => {
    const t = setup([{ status: 401 }]);
    t.refreshSession.mockRejectedValue(new Error('offline'));
    expect(await failure(t.api.get('/me'))).toMatchObject({ kind: 'unauthorized' });
    expect(t.onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('does not loop when the new token is refused too', async () => {
    const t = setup([{ status: 401 }, { status: 401 }]);
    expect(await failure(t.api.get('/me'))).toMatchObject({ kind: 'unauthorized' });
    expect(t.fetchMock).toHaveBeenCalledTimes(2);
    expect(t.refreshSession).toHaveBeenCalledTimes(1);
    expect(t.onSessionExpired).toHaveBeenCalledTimes(1);
  });
});

describe('isRetryable', () => {
  it('retries network and server faults and unknown errors, never a refusal', () => {
    expect(isRetryable(new ApiError('network', 'x'))).toBe(true);
    expect(isRetryable(new ApiError('server', 'x', 503))).toBe(true);
    expect(isRetryable(new Error('boom'))).toBe(true);
    expect(isRetryable(new ApiError('client', 'x', 409))).toBe(false);
    expect(isRetryable(new ApiError('validation', 'x', 400))).toBe(false);
    expect(isRetryable(new ApiError('unauthorized', 'x', 401))).toBe(false);
  });
});
