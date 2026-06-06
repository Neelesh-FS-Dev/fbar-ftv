import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

export const prisma = new PrismaClient({
  log: env.verbose ? ['query', 'warn', 'error'] : ['warn', 'error'],
});

export async function connectDb() {
  try {
    await prisma.$connect();
    console.log('✅ PostgreSQL connected');
  } catch (err) {
    console.error('❌ PostgreSQL connection failed:', (err as Error).message);
    console.error('   The API will still boot, but DB-backed routes will error.');
  }
}
