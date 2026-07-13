import { Injectable, computed, inject, signal } from '@angular/core';
import { v4 as uuid } from 'uuid';
import {
  Setlist,
  SetlistItem,
  Song,
  Pause,
  NEW_SONG_TITLE,
  NEW_PAUSE_TITLE,
} from '../models/setlist.model';
import { StorageService } from './storage.service';
import { DriveService } from './drive.service';
import { GoogleAuthService } from './google-auth.service';

export type SharedPayload = import('../utils/share').SharePayload;

const SYNC_DEBOUNCE_MS = 800;

@Injectable({ providedIn: 'root' })
export class SetlistService {
  private storage = inject(StorageService);
  private drive = inject(DriveService);
  private auth = inject(GoogleAuthService);

  private _setlists = signal<Setlist[]>([]);
  readonly setlists = computed(() => this._setlists());

  private pendingSync = new Map<string, Setlist>();
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private _lastSyncError = signal<string | null>(null);
  readonly lastSyncError = this._lastSyncError.asReadonly();

  constructor() {
    this._setlists.set(this.storage.readAll());
    this.storage.onChange((setlists) => this._setlists.set(setlists));
  }

  async hydrateFromDriveIfSignedIn(): Promise<void> {
    if (!this.auth.isSignedIn()) return;
    try {
      const files = await this.drive.listAppFiles();
      const remote: Setlist[] = [];
      for (const f of files) {
        try {
          const data = await this.drive.readJson<Setlist>(f.id);
          remote.push({ ...data, driveFileId: data.driveFileId || f.id });
        } catch {
        }
      }
      const merged = this.mergeByUpdatedAt(this._setlists(), remote);
      this._setlists.set(merged);
      this.storage.writeAll(merged);
    } catch (err: any) {
      this._lastSyncError.set(err?.message ?? 'Failed to sync from Drive');
    }
  }

  create(title: string): Setlist {
    const list: Setlist = {
      id: uuid(),
      title: title.trim() || 'New setlist',
      items: [],
      updatedAt: Date.now(),
    };
    const next = [...this._setlists(), list];
    this.commit(next);
    this.scheduleDriveSync(list);
    return list;
  }

  importFromShare(payload: SharedPayload): Setlist {
    const dedupedTitle = this.dedupeTitle(payload.title);
    const items: SetlistItem[] = payload.items.map((it) => {
      if (it.type === 'song') {
        const song: Song = {
          id: uuid(),
          type: 'song',
          title: it.title || NEW_SONG_TITLE,
        };
        if (it.artist !== undefined) song.artist = it.artist;
        if (it.durationMs !== undefined) song.durationMs = it.durationMs;
        return song;
      }
      const pause: Pause = {
        id: uuid(),
        type: 'pause',
        title: it.title || NEW_PAUSE_TITLE,
      };
      if (it.durationMs !== undefined) pause.durationMs = it.durationMs;
      return pause;
    });
    const list: Setlist = {
      id: uuid(),
      title: dedupedTitle,
      items,
      updatedAt: Date.now(),
    };
    const next = [...this._setlists(), list];
    this.commit(next);
    this.scheduleDriveSync(list);
    return list;
  }

  private dedupeTitle(base: string): string {
    const existing = new Set(this._setlists().map((s) => s.title.trim()));
    if (!existing.has(base.trim())) return base.trim();
    const m = base.match(/^(.*?)\s*\((\d+)\)\s*$/);
    const root = m ? m[1].trim() : base.trim();
    let n = 1;
    while (existing.has(`${root} (${n})`)) n += 1;
    return `${root} (${n})`;
  }

  rename(id: string, title: string): void {
    const next = this._setlists().map((s) =>
      s.id === id ? { ...s, title: title.trim() || s.title, updatedAt: Date.now() } : s,
    );
    this.commit(next);
    const list = next.find((s) => s.id === id);
    if (list) this.scheduleDriveSync(list);
  }

  remove(id: string): void {
    const list = this._setlists().find((s) => s.id === id);
    const next = this._setlists().filter((s) => s.id !== id);
    this.commit(next);
    if (list?.driveFileId) {
      this.drive.deleteFile(list.driveFileId).catch(() => undefined);
    }
  }

  byId(id: string): Setlist | undefined {
    return this._setlists().find((s) => s.id === id);
  }

  touch(setlist: Setlist): void {
    const updated: Setlist = { ...setlist, updatedAt: Date.now() };
    const next = this._setlists().map((s) => (s.id === updated.id ? updated : s));
    this.commit(next);
    this.scheduleDriveSync(updated);
  }

  addSong(setlist: Setlist, title?: string): SetlistItem {
    const song: Song = {
      id: uuid(),
      type: 'song',
      title: title ?? NEW_SONG_TITLE,
    };
    this.appendItem(setlist, song);
    return song;
  }

  addPause(setlist: Setlist, title?: string): SetlistItem {
    const pause: Pause = {
      id: uuid(),
      type: 'pause',
      title: title ?? NEW_PAUSE_TITLE,
    };
    this.appendItem(setlist, pause);
    return pause;
  }

  updateSong(setlist: Setlist, songId: string, patch: Partial<Song>): void {
    const next = setlist.items.map((it) => {
      if (it.id !== songId) return it;
      if (it.type !== 'song') return it;
      return { ...it, ...patch } as Song;
    });
    this.touch({ ...setlist, items: next });
  }

  updatePauseTitle(setlist: Setlist, pauseId: string, title: string): void {
    const next = setlist.items.map((it) => {
      if (it.id !== pauseId) return it;
      if (it.type !== 'pause') return it;
      return { ...it, title } as Pause;
    });
    this.touch({ ...setlist, items: next });
  }

  setPauseDuration(setlist: Setlist, pauseId: string, ms: number | null): void {
    const next = setlist.items.map((it) => {
      if (it.id !== pauseId) return it;
      if (it.type !== 'pause') return it;
      if (ms == null) {
        const { durationMs: _drop, ...rest } = it;
        return rest as Pause;
      }
      return { ...it, durationMs: ms } as Pause;
    });
    this.touch({ ...setlist, items: next });
  }

  removeItem(setlist: Setlist, itemId: string): void {
    const next = setlist.items.filter((it) => it.id !== itemId);
    this.touch({ ...setlist, items: next });
  }

  reorder(setlist: Setlist, fromIndex: number, toIndex: number): void {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const items = [...setlist.items];
    if (fromIndex >= items.length) return;
    const [moved] = items.splice(fromIndex, 1);
    const insertAt = Math.min(toIndex, items.length);
    items.splice(insertAt, 0, moved);
    this.touch({ ...setlist, items });
  }

  setSongDuration(setlist: Setlist, songId: string, ms: number, artist?: string, sourceId?: string, title?: string): void {
    const patch: Partial<Song> = { durationMs: ms };
    if (artist !== undefined) patch.artist = artist;
    if (sourceId !== undefined) patch.sourceId = sourceId;
    if (title !== undefined) patch.title = title;
    this.updateSong(setlist, songId, patch);
  }

  private appendItem(setlist: Setlist, item: SetlistItem): void {
    this.touch({ ...setlist, items: [...setlist.items, item] });
  }

  private commit(setlists: Setlist[]): void {
    this._setlists.set(setlists);
    this.storage.writeAll(setlists);
  }

  private mergeByUpdatedAt(local: Setlist[], remote: Setlist[]): Setlist[] {
    const byId = new Map<string, Setlist>();
    for (const l of local) byId.set(l.id, l);
    for (const r of remote) {
      const existing = byId.get(r.id);
      if (!existing || (r.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        byId.set(r.id, r);
      }
    }
    return Array.from(byId.values());
  }

  private scheduleDriveSync(setlist: Setlist): void {
    if (!this.auth.isSignedIn()) return;
    this.pendingSync.set(setlist.id, setlist);
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => this.flushSync(), SYNC_DEBOUNCE_MS);
  }

  private async flushSync(): Promise<void> {
    const tasks = Array.from(this.pendingSync.values());
    this.pendingSync.clear();
    const errors: string[] = [];
    for (const s of tasks) {
      try {
        const updated = await this.drive.upsert(s);
        if (updated.driveFileId && updated.driveFileId !== s.driveFileId) {
          const merged = this._setlists().map((x) =>
            x.id === updated.id ? { ...x, driveFileId: updated.driveFileId } : x,
          );
          this.commit(merged);
        }
      } catch (err: any) {
        errors.push(err?.message ?? 'sync failed');
      }
    }
    if (errors.length) {
      this._lastSyncError.set(errors.join('; '));
    } else {
      this._lastSyncError.set(null);
    }
  }
}
