import { Setlist } from '../models/setlist.model';

export type ShareItem =
  | { type: 'song'; title: string; artist?: string; durationMs?: number }
  | { type: 'pause'; title: string; durationMs?: number };

export type SharePayload = {
  title: string;
  items: ShareItem[];
};

export function encodeSharePayload(setlist: Setlist): string {
  const payload: SharePayload = {
    title: setlist.title,
    items: setlist.items.map((it) => {
      if (it.type === 'song') {
        const item: ShareItem = { type: 'song', title: it.title };
        if (it.artist !== undefined) item.artist = it.artist;
        if (it.durationMs !== undefined) item.durationMs = it.durationMs;
        return item;
      }
      const pauseItem: ShareItem = { type: 'pause', title: it.title };
      if (it.durationMs !== undefined) pauseItem.durationMs = it.durationMs;
      return pauseItem;
    }),
  };
  const json = JSON.stringify(payload);
  return base64UrlEncode(json);
}

export function decodeSharePayload(encoded: string): SharePayload | null {
  try {
    const json = base64UrlDecode(encoded);
    const data = JSON.parse(json) as SharePayload;
    if (!data || typeof data.title !== 'string' || !Array.isArray(data.items)) return null;
    return data;
  } catch {
    return null;
  }
}

function base64UrlEncode(input: string): string {
  const utf8 = unescape(encodeURIComponent(input));
  const b64 = btoa(utf8);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const utf8 = atob(b64);
  return decodeURIComponent(escape(utf8));
}