// Local stand-in for the scheduler: calls POST /v1/internal/tick every minute, like Supabase Cron will once deployed.
// Run it in its own window next to `pnpm --filter api start:dev`:  pnpm --filter api cron
const port = process.env.PORT ?? '3000';
const secret = process.env.INTERNAL_TICK_SECRET;
const url = process.env.TICK_URL ?? `http://localhost:${port}/v1/internal/tick`;
const everyMs = 60_000;

if (!secret) {
  console.error('INTERNAL_TICK_SECRET is not set. Put a random string of 16 or more characters in .env, then restart the API and this script.');
  process.exit(1);
}

async function tick() {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'x-internal-secret': secret } });
    console.log(`${new Date().toISOString()} tick ${res.status} ${await res.text()}`);
  } catch (error) {
    console.error(`${new Date().toISOString()} tick failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

await tick();
setInterval(tick, everyMs);
