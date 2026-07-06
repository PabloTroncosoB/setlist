import { Injectable } from '@angular/core';
import { ITSearchResponse, ITTrack } from '../models/itunes.model';

const API = 'https://itunes.apple.com/search';
const MIN_INTERVAL_MS = 1000;

type SearchResult = {
  id: string;
  title: string;
  artistName?: string;
  albumTitle?: string;
  releaseYear?: number;
  durationMs: number;
  rank: number;
};

@Injectable({ providedIn: 'root' })
export class ITunesService {
  private nextAllowedAt = 0;
  private running = false;
  private queue: Array<() => void> = [];

  async search(title: string, limit = 30): Promise<SearchResult[]> {
    const q = title.trim();
    if (!q) return [];
    return this.queueRequest(async () => {
      const params = new URLSearchParams({
        term: q,
        entity: 'song',
        limit: String(Math.min(limit, 200)),
      });
      const url = `${API}?${params.toString()}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`iTunes error: ${res.status}`);
      const data = (await res.json()) as ITSearchResponse;
      const tracks = data.results.filter(isTrack);
      return tracks
        .map(toResult)
        .sort((a, b) => b.rank - a.rank);
    });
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

function isTrack(r: ITTrack | (Partial<ITTrack> & { wrapperType: string; kind?: string })): r is ITTrack {
  const t = r as ITTrack & { wrapperType?: string; kind?: string };
  return (
    t.wrapperType === 'track' &&
    t.kind === 'song' &&
    typeof t.trackTimeMillis === 'number' &&
    t.trackTimeMillis > 0
  );
}

function toResult(t: ITTrack): SearchResult {
  const rank = score(t);
  return {
    id: `it-${t.trackId}`,
    title: t.trackName,
    artistName: t.artistName,
    albumTitle: t.collectionName,
    releaseYear: parseYear(t.releaseDate),
    durationMs: t.trackTimeMillis,
    rank,
  };
}

function parseYear(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const m = s.match(/^(\d{4})/);
  return m ? parseInt(m[1], 10) : undefined;
}

function score(t: ITTrack): number {
  let s = 0;
  const name = (t.trackName || '').toLowerCase();
  const album = (t.collectionName || '').toLowerCase();
  const explicit = (t as any).trackExplicitness;
  if (name.includes('live') || album.includes('live')) s -= 50;
  if (name.includes('remix') || album.includes('remix')) s -= 50;
  if (name.includes('karaoke') || album.includes('karaoke')) s -= 80;
  if (name.includes('cover')) s -= 30;
  if (explicit === 'explicit') s += 5;
  if (explicit === 'notExplicit') s += 10;
  return s;
}