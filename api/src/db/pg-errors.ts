// Postgres error code for an exclusion constraint violation (the `no_double_booking` constraint).
export const EXCLUSION_VIOLATION = '23P01';

// Drizzle wraps driver errors, so the Postgres code can sit on `cause`.
export function pgErrorCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.cause?.code ?? e?.code;
}
