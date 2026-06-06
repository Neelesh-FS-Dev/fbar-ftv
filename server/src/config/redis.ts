import Redis from 'ioredis';
import { env } from './env.js';

/**
 * Redis is optional. We keep an in-memory store as a fallback and route each
 * call to the real client only when it's connected — so a missing/unhealthy
 * Redis never breaks OTP or caching in development.
 */
class MemoryStore {
  private store = new Map<string, { value: string; expiresAt: number | null }>();

  async set(key: string, value: string, _mode?: string, ttlSec?: number) {
    const expiresAt = ttlSec ? Date.now() + ttlSec * 1000 : null;
    this.store.set(key, { value, expiresAt });
    return 'OK';
  }
  async get(key: string) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }
  async del(key: string) {
    return this.store.delete(key) ? 1 : 0;
  }
  async incr(key: string) {
    const cur = Number((await this.get(key)) ?? 0) + 1;
    const entry = this.store.get(key);
    await this.set(key, String(cur), 'EX', entry?.expiresAt ? Math.ceil((entry.expiresAt - Date.now()) / 1000) : undefined);
    return cur;
  }
}

const memory = new MemoryStore();
let real: Redis | null = null;
let warned = false;

if (env.redisUrl) {
  real = new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    // Give up reconnecting after a few attempts so logs stay quiet in dev.
    retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
  });
  real.on('error', () => {
    if (!warned) {
      console.warn('⚠️  Redis unavailable — using in-memory fallback');
      warned = true;
    }
  });
  real.on('ready', () => console.log('✅ Redis connected'));
  real.connect().catch(() => {
    if (!warned) {
      console.warn('⚠️  Redis unavailable — using in-memory fallback');
      warned = true;
    }
  });
} else {
  console.log('ℹ️  No REDIS_URL set — using in-memory store');
}

function client() {
  return real && real.status === 'ready' ? real : memory;
}

export const redis = {
  get: (k: string) => (client() as any).get(k),
  del: (k: string) => (client() as any).del(k),
  incr: (k: string) => (client() as any).incr(k),
  set: (k: string, v: string, mode?: string, ttl?: number) => (client() as any).set(k, v, mode, ttl),
};

/** Set a key with a TTL (seconds). Works for both real Redis and the memory store. */
export async function setEx(key: string, value: string, ttlSec: number) {
  const c = client();
  if (c === real) return real!.set(key, value, 'EX', ttlSec);
  return memory.set(key, value, 'EX', ttlSec);
}
