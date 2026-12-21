import { z } from 'zod';

// Only what the API reads today. Add each variable in the part that first uses it.
const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SUPABASE_URL: z.url(),
  // Server only. Lets the API create signed upload links for court photos. Never send it to the app.
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3000),
  // Requests per minute for one user (or one IP when not logged in). Booking is stricter (NFR-9).
  API_RATE_LIMIT: z.coerce.number().int().positive().default(120),
  BOOKING_RATE_LIMIT: z.coerce.number().int().positive().default(20),
  // Server only. The cron job sends it in the `x-internal-secret` header to call /internal/tick. Without it the tick is closed to everyone.
  // `.env.example` ships it empty, so an empty value counts as not set.
  INTERNAL_TICK_SECRET: z.preprocess((value) => (value === '' ? undefined : value), z.string().min(16).optional()),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const missing = result.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Invalid environment: ${missing}. Check .env against .env.example.`);
  }
  return result.data;
}
