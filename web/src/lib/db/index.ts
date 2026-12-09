import 'server-only';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { env } from '../env';
import * as schema from './schema';

/** Eine Verbindung pro Prozess (auch über Hot-Reload hinweg). */
const g = globalThis as unknown as { __pkSql?: postgres.Sql };

export const sqlClient = g.__pkSql ?? postgres(env.databaseUrl, {
    max: 10,
    onnotice: () => {},
    // bigint (z. B. server_seq, COUNT) als Zahl liefern – Werte bleiben weit unter 2^53
    types: { int8: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } },
  });
if (process.env.NODE_ENV !== 'production') g.__pkSql = sqlClient;

export const db = drizzle(sqlClient, { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0];
export type Executor = DB | Tx;

/**
 * Schreibende Transaktion mit globalem Advisory-Lock.
 * Dadurch entspricht die Reihenfolge der server_seq-Werte der Commit-Reihenfolge,
 * und kein Client überspringt beim Pull eine Änderung, die später committet wird.
 */
export async function withWriteTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(424242)`);
    return fn(tx);
  });
}

export { schema };
