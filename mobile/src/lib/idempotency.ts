// Keys that make a payment or a booking safe to send twice (NFR-8): the API does the work once and answers a repeat of the same
// key with the first answer. Plain TypeScript, tested in idempotency.spec.ts.

// 8 to 100 characters, as the API requires. Unique enough per user, which is all a key needs (the API scopes keys to the user):
// the time in base 36 and two random numbers. It is not a secret, so Math.random is fine.
export function newIdempotencyKey(now: number = Date.now()): string {
  const random = () => Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0');
  return `${now.toString(36)}-${random()}${random()}`;
}

// Holds the key for the attempt in progress. The same request (same `what`, such as "top-up of 50000" or "court 3 at 10:00") keeps
// its key, so a retry after a network error cannot pay twice. A different request gets a new key: reusing the old one would make
// the API answer with the first request's result. Call release() once the request has succeeded.
export function createKeyHolder(makeKey: () => string = newIdempotencyKey) {
  let current: { what: string; key: string } | undefined;
  return {
    keyFor(what: string): string {
      if (current?.what !== what) current = { what, key: makeKey() };
      return current.key;
    },
    release() {
      current = undefined;
    },
  };
}
