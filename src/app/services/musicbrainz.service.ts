import { Injectable } from '@angular/core';
import { MbRecording, MbSearchResponse } from '../models/mb-recording.model';
import { environment } from '../../environments/environment';

const USER_AGENT = 'SetlistApp/1.0 ( contact@example.com )';
const MIN_INTERVAL_MS = 1100;
const PAGE_SIZE = 100;
const HARD_LIMIT = 1000;
const MAX_RETRIES = 4;
const RETRY_BASE_MS = 800;

@Injectable({ providedIn: 'root' })
export class MusicbrainzService {
  private nextAllowedAt = 0;
  private running = false;
  private queue: Array<() => void> = [];

  async search(title: string): Promise<MbRecording[]> {
    const query = `recording:"${escape(title)}"`;
    return this.queueRequest(async () => {
      const firstPage = await this.fetchPageWithRetry(query, 0, PAGE_SIZE);
      const total = Math.min(firstPage.count ?? 0, HARD_LIMIT);
      const all: MbRecording[] = [...(firstPage.recordings ?? [])];
      let offset = PAGE_SIZE;
      while (offset < total) {
        let page: MbSearchResponse | null = null;
        try {
          page = await this.fetchPageWithRetry(query, offset, PAGE_SIZE);
        } catch {
          break;
        }
        for (const r of page.recordings ?? []) {
          all.push(r);
          if (all.length >= HARD_LIMIT) break;
        }
        if ((page.recordings?.length ?? 0) < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }
      return all;
    });
  }

  private async fetchPageWithRetry(
    query: string,
    offset: number,
    limit: number,
  ): Promise<MbSearchResponse> {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        return await this.fetchPage(query, offset, limit);
      } catch (err: any) {
        lastErr = err;
        const transient = this.isTransient(err);
        if (!transient || attempt === MAX_RETRIES - 1) break;
        const delay = RETRY_BASE_MS * Math.pow(2, attempt);
        await new Promise<void>((r) => setTimeout(r, delay));
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  private isTransient(err: any): boolean {
    const msg = String(err?.message ?? err ?? '');
    return (
      msg.includes('TLS') ||
      msg.includes('socket') ||
      msg.includes('ECONNRESET') ||
      msg.includes('ECONNREFUSED') ||
      msg.includes('ETIMEDOUT') ||
      msg.includes('fetch failed') ||
      msg.includes('NetworkError') ||
      msg.includes('500') ||
      msg.includes('502') ||
      msg.includes('503') ||
      msg.includes('504')
    );
  }

  private async fetchPage(query: string, offset: number, limit: number): Promise<MbSearchResponse> {
    const params = new URLSearchParams({
      query,
      fmt: 'json',
      limit: String(limit),
      offset: String(offset),
    });
    const url = `${environment.musicBrainzBaseUrl}/recording/?${params.toString()}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    });
    if (!res.ok) {
      throw new Error(`MusicBrainz error: ${res.status}`);
    }
    return (await res.json()) as MbSearchResponse;
  }

  private queueRequest<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const task = async () => {
        const now = Date.now();
        const wait = Math.max(0, this.nextAllowedAt - now);
        this.nextAllowedAt = now + wait + MIN_INTERVAL_MS;
        await new Promise<void>((r) => setTimeout(r, wait));
        try {
          resolve(await fn());
        } catch (err) {
          reject(err);
        } finally {
          this.running = false;
          const next = this.queue.shift();
          if (next) {
            this.running = true;
            next();
          }
        }
      };
      if (this.running) {
        this.queue.push(task);
      } else {
        this.running = true;
        task();
      }
    });
  }
}

function escape(input: string): string {
  return input.replace(/"/g, '\\"');
}