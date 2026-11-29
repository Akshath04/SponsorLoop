// Create tables if needed and restore the simulated scenario. Safe to run repeatedly.
import { openDb, initDb, resetScenario } from '../lib/db.ts';
import { readFileSync } from 'node:fs';

const db = await openDb();
await db.exec(readFileSync('lib/schema.sql', 'utf8'));
await initDb(db);
await resetScenario(db);
console.log(`Scenario seeded into ${process.env.DATABASE_URL ? 'DATABASE_URL' : '.data/pglite'}.`);
await db.close();
