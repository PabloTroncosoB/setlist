import { Injectable } from '@angular/core';
import { Setlist } from '../models/setlist.model';

const STORAGE_KEY = 'setlist.app.v1';

type PersistedShape = {
  setlists: Setlist[];
  schemaVersion: number;
};

@Injectable({ providedIn: 'root' })
export class StorageService {
  private listeners: Array<(setlists: Setlist[]) => void> = [];

  readAll(): Setlist[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw) as PersistedShape;
      if (!data || !Array.isArray(data.setlists)) return [];
      return data.setlists;
    } catch {
      return [];
    }
  }

  writeAll(setlists: Setlist[]): void {
    const data: PersistedShape = { schemaVersion: 1, setlists };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    for (const l of this.listeners) l(setlists);
  }

  onChange(listener: (setlists: Setlist[]) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }
}
