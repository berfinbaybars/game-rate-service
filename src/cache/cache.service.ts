import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Cache namespaces. Every key lives under a namespace version; invalidating a namespace bumps
 * the version, so all of its keys become unreachable at once and expire on their own TTL.
 *
 * - games:   game lists, game details and rating distributions (changed by game and review writes)
 * - catalog: genres, platforms, developers and publishers
 */
export type CacheNamespace = 'games' | 'catalog';

const KEY_PREFIX = 'gr';
const DEFAULT_TTL_SECONDS = 60;

/**
 * Optional read-through cache on Redis. When REDIS_URL is unset or Redis is unreachable,
 * every call falls through to the loader, so Redis is never required for correctness.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
	private readonly logger = new Logger(CacheService.name);
	private readonly redis: Redis | null = null;
	private readonly ttlSeconds: number;
	private lastErrorLog = 0;

	constructor(config: ConfigService) {
		const ttl = Number(config.get<string>('CACHE_TTL_SECONDS'));
		this.ttlSeconds =
			Number.isInteger(ttl) && ttl > 0 ? ttl : DEFAULT_TTL_SECONDS;

		const url = config.get<string>('REDIS_URL');
		if (!url || !/^rediss?:\/\//.test(url)) {
			if (url) this.logger.warn('REDIS_URL is not a redis:// URL; caching disabled');
			return;
		}
		this.redis = new Redis(url, {
			// Fail fast instead of queueing: a slow cache must never slow down requests.
			enableOfflineQueue: false,
			maxRetriesPerRequest: 1,
			commandTimeout: 250,
			connectTimeout: 2000,
		});
		this.redis.on('error', (error: Error) => this.logError(error));
	}

	get enabled(): boolean {
		return this.redis?.status === 'ready';
	}

	/** Returns the cached value for key, or runs loader and caches its result. */
	async wrap<T>(
		namespace: CacheNamespace,
		key: string,
		loader: () => Promise<T>,
		ttlSeconds = this.ttlSeconds,
	): Promise<T> {
		const redis = this.redis;
		if (!redis || !this.enabled) return loader();

		let fullKey: string;
		try {
			const version = (await redis.get(this.versionKey(namespace))) ?? '0';
			fullKey = `${KEY_PREFIX}:${namespace}:${version}:${key}`;
			const hit = await redis.get(fullKey);
			if (hit !== null) return JSON.parse(hit) as T;
		} catch (error) {
			this.logError(error as Error);
			return loader();
		}

		const value = await loader();
		// Undefined cannot be serialized; null (e.g. "not found") is not cached either so
		// newly created records show up immediately.
		if (value !== undefined && value !== null) {
			redis
				.set(fullKey, JSON.stringify(value), 'EX', ttlSeconds)
				.catch((error: Error) => this.logError(error));
		}
		return value;
	}

	/** Makes every cached key in the given namespaces unreachable. */
	async invalidate(...namespaces: CacheNamespace[]): Promise<void> {
		const redis = this.redis;
		if (!redis || !this.enabled || !namespaces.length) return;
		try {
			const pipeline = redis.pipeline();
			for (const namespace of namespaces) pipeline.incr(this.versionKey(namespace));
			await pipeline.exec();
		} catch (error) {
			// Stale entries still expire after their TTL.
			this.logError(error as Error);
		}
	}

	/** Stable cache key for a query object, independent of property order. */
	static keyFor(prefix: string, params: object): string {
		const entries = Object.entries(params)
			.filter(([, value]) => value !== undefined && value !== null && value !== '')
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([name, value]) => `${name}=${encodeURIComponent(String(value))}`);
		return `${prefix}?${entries.join('&')}`;
	}

	async onModuleDestroy(): Promise<void> {
		if (!this.redis) return;
		try {
			await this.redis.quit();
		} catch {
			this.redis.disconnect();
		}
	}

	private versionKey(namespace: CacheNamespace): string {
		return `${KEY_PREFIX}:ns:${namespace}`;
	}

	private logError(error: Error): void {
		const now = Date.now();
		if (now - this.lastErrorLog < 30_000) return;
		this.lastErrorLog = now;
		this.logger.warn(`Redis unavailable, serving uncached: ${error.message}`);
	}
}
