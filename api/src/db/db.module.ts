import { Global, Module, type OnApplicationShutdown, Inject } from '@nestjs/common';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { loadEnv } from '../config/env.js';
import * as schema from './schema/index.js';

export const DB = Symbol('DB');
const SQL = Symbol('SQL');

export type Database = PostgresJsDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    // The API keeps no state in memory (NFR-5), so the only shared object is the pool.
    { provide: SQL, useFactory: () => postgres(loadEnv().DATABASE_URL, { max: 20 }) },
    { provide: DB, inject: [SQL], useFactory: (sql: postgres.Sql): Database => drizzle(sql, { schema }) },
  ],
  exports: [DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(SQL) private readonly sql: postgres.Sql) {}

  async onApplicationShutdown() {
    await this.sql.end();
  }
}
