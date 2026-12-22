import type { ZodType } from 'zod';

export type FieldErrors<T> = Partial<Record<keyof T, string>>;
export type Validation<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors<T> };

// Runs a form through one of the shared schemas. A failure gives one message per field, the first that applies, so
// each field shows a single sentence. The messages are the schemas' own, so the app and the API say the same thing.
export function validate<T>(schema: ZodType<T>, values: unknown): Validation<T> {
  const result = schema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? '');
    if (field && !(field in errors)) errors[field] = issue.message;
  }
  return { ok: false, errors: errors as FieldErrors<T> };
}
