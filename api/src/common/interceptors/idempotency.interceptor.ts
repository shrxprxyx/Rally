import {
  BadRequestException,
  type CallHandler,
  ConflictException,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { idempotencyKeySchema } from '@rally/shared';
import { and, eq, sql } from 'drizzle-orm';
import { catchError, from, mergeMap, type Observable, of, throwError } from 'rxjs';
import { DB, type Database } from '../../db/db.module.js';
import { idempotencyKeys } from '../../db/schema/index.js';
import type { AuthedRequest } from '../guards/auth.guard.js';

// A claim with no saved response is "in flight". After this long it is treated as abandoned (a crash).
const STALE_CLAIM_SECONDS = 60;

// Safe retries (NFR-8). With an `Idempotency-Key` header, a repeated request returns the saved response
// instead of running again. Keys are per user. Only successful responses are saved, so a failed
// request can be retried with the same key. Use after AuthGuard, which sets `request.user`.
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(@Inject(DB) private readonly db: Database) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.header('idempotency-key');
    if (header === undefined) return next.handle();

    const parsed = idempotencyKeySchema.safeParse(header);
    if (!parsed.success) throw new BadRequestException('Invalid Idempotency-Key header');
    const key = parsed.data;
    const profileId = req.user!.id;
    const scope = and(eq(idempotencyKeys.profileId, profileId), eq(idempotencyKeys.key, key));

    // One atomic statement, so two concurrent requests with the same key cannot both claim it.
    const claimed = await this.db
      .insert(idempotencyKeys)
      .values({ profileId, key })
      .onConflictDoUpdate({
        target: [idempotencyKeys.profileId, idempotencyKeys.key],
        set: { createdAt: sql`now()` },
        setWhere: sql`${idempotencyKeys.response} is null
          and ${idempotencyKeys.createdAt} < now() - make_interval(secs => ${STALE_CLAIM_SECONDS})`,
      })
      .returning({ id: idempotencyKeys.id });

    if (claimed.length === 0) {
      const [saved] = await this.db.select({ response: idempotencyKeys.response }).from(idempotencyKeys).where(scope);
      if (saved?.response != null) return of(saved.response);
      throw new ConflictException({ message: 'A request with this key is still running', code: 'IDEMPOTENCY_IN_PROGRESS' });
    }

    return next.handle().pipe(
      mergeMap((body) => from(this.db.update(idempotencyKeys).set({ response: body }).where(scope)).pipe(mergeMap(() => of(body)))),
      // Failed requests are not saved: release the key so the client can retry.
      catchError((error) => from(this.db.delete(idempotencyKeys).where(scope)).pipe(mergeMap(() => throwError(() => error)))),
    );
  }
}
