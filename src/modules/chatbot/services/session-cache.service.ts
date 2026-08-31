import { Injectable } from "@nestjs/common";
import { DocumentChunk } from "../types/document.interface";

interface CachedEntry {
  chunks: DocumentChunk[];
  urls: string[];
  timestamp: Date;
}

/**
 * Per-conversation session cache.
 * Direct port of Python SessionCache class.
 *
 * Caches fetched website content per conversation session
 * so the same content won't be re-processed across multiple
 * questions in the same conversation.
 */
@Injectable()
export class SessionCacheService {
  private cache = new Map<string, Map<string, CachedEntry>>();
  private ttl: number; // seconds

  constructor() {
    this.ttl = 3600; // 1 hour TTL
  }

  /**
   * Get or create a session
   */
  private getSession(sessionId: string): Map<string, CachedEntry> {
    if (!this.cache.has(sessionId)) {
      this.cache.set(sessionId, new Map());
    }
    return this.cache.get(sessionId)!;
  }

  /**
   * Get cached chunks for a website URL in a session
   */
  getCachedWebsite(
    sessionId: string,
    websiteUrl: string,
  ): { chunks: DocumentChunk[] | null; urls: string[] | null } {
    const session = this.getSession(sessionId);

    if (session.has(websiteUrl)) {
      const cached = session.get(websiteUrl)!;
      const ageSeconds = (Date.now() - cached.timestamp.getTime()) / 1000;

      if (ageSeconds < this.ttl) {
        console.log(`   ✓ Cache hit for ${websiteUrl}`);
        return { chunks: cached.chunks, urls: cached.urls };
      } else {
        session.delete(websiteUrl);
        console.log(`   ⏳ Cache expired for ${websiteUrl}`);
      }
    }

    return { chunks: null, urls: null };
  }

  /**
   * Cache website chunks for a session
   */
  cacheWebsite(
    sessionId: string,
    websiteUrl: string,
    chunks: DocumentChunk[],
    urls: string[],
  ): void {
    const session = this.getSession(sessionId);
    session.set(websiteUrl, {
      chunks,
      urls,
      timestamp: new Date(),
    });
    console.log(`   💾 Cached ${chunks.length} chunks for ${websiteUrl}`);
  }

  /**
   * Remove expired sessions/entries
   */
  cleanupExpired(): void {
    const now = Date.now();
    const expired: Array<{ sessionId: string; websiteUrl: string }> = [];

    for (const [sessionId, sessionData] of this.cache) {
      for (const [websiteUrl, cached] of sessionData) {
        const ageSeconds = (now - cached.timestamp.getTime()) / 1000;
        if (ageSeconds >= this.ttl) {
          expired.push({ sessionId, websiteUrl });
        }
      }
    }

    for (const { sessionId, websiteUrl } of expired) {
      const session = this.cache.get(sessionId);
      if (session) {
        session.delete(websiteUrl);
        if (session.size === 0) {
          this.cache.delete(sessionId);
        }
      }
    }

    if (expired.length > 0) {
      console.log(`🧹 Cleaned up ${expired.length} expired cache entries`);
    }
  }
}
