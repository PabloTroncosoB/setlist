import { Injectable } from '@angular/core';
import { Setlist } from '../models/setlist.model';
import { GoogleAuthService } from './google-auth.service';

const FILE_MIME = 'application/json';

type DriveFile = {
  id: string;
  name: string;
  appProperties?: Record<string, string>;
  modifiedTime?: string;
};

@Injectable({ providedIn: 'root' })
export class DriveService {
  constructor(private auth: GoogleAuthService) {}

  private handleAuthError(res: Response): void {
    if (res.status === 401) {
      this.auth.signOut();
    }
  }

  async listAppFiles(): Promise<DriveFile[]> {
    const token = await this.auth.ensureAccessToken();
    const query = [
      'trashed=false',
      `appProperties has { key='app' and value='setlist-app' }`,
    ].join(' and ');
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('q', query);
    url.searchParams.set('spaces', 'appDataFolder');
    url.searchParams.set('fields', 'files(id,name,appProperties,modifiedTime)');
    url.searchParams.set('pageSize', '200');
    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    this.handleAuthError(res);
    if (!res.ok) throw new Error(`Drive list error: ${res.status}`);
    const data = await res.json();
    return data.files ?? [];
  }

  async readJson<T>(fileId: string): Promise<T> {
    const token = await this.auth.ensureAccessToken();
    const url = new URL(`https://www.googleapis.com/drive/v3/files/${fileId}`);
    url.searchParams.set('alt', 'media');
    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    this.handleAuthError(res);
    if (!res.ok) throw new Error(`Drive read error: ${res.status}`);
    return (await res.json()) as T;
  }

  async upsert(setlist: Setlist): Promise<Setlist> {
    const token = await this.auth.ensureAccessToken();
    const body = JSON.stringify(setlist);
    const send = async (
      url: string,
      method: 'POST' | 'PATCH',
      meta: Record<string, unknown>,
    ): Promise<Response> => {
      const boundary = `setlist_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const encoder = new TextEncoder();
      const metaBytes = encoder.encode(JSON.stringify(meta));
      const bodyBytes = encoder.encode(body);
      const nl = encoder.encode('\r\n');
      const dashBoundary = encoder.encode(`--${boundary}`);
      const close = encoder.encode(`--${boundary}--`);
      const ctMeta = encoder.encode('Content-Type: application/json; charset=UTF-8\r\n\r\n');
      const ctBody = encoder.encode('Content-Type: application/json\r\n\r\n');
      const sep = encoder.encode('\r\n');
      const total =
        dashBoundary.length +
        nl.length +
        ctMeta.length +
        metaBytes.length +
        sep.length +
        dashBoundary.length +
        nl.length +
        ctBody.length +
        bodyBytes.length +
        sep.length +
        close.length +
        nl.length;
      const payload = new Uint8Array(total);
      let o = 0;
      const put = (b: Uint8Array) => {
        payload.set(b, o);
        o += b.length;
      };
      put(dashBoundary);
      put(nl);
      put(ctMeta);
      put(metaBytes);
      put(sep);
      put(dashBoundary);
      put(nl);
      put(ctBody);
      put(bodyBytes);
      put(sep);
      put(close);
      put(nl);
      return await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: payload,
      });
    };
    if (setlist.driveFileId) {
      const url = `https://www.googleapis.com/upload/drive/v3/files/${setlist.driveFileId}?uploadType=multipart`;
      const res = await send(url, 'PATCH', {
        name: `${setlist.id}.json`,
        mimeType: FILE_MIME,
        appProperties: { app: 'setlist-app' },
      });
      this.handleAuthError(res);
      if (res.ok) return setlist;
      if (res.status !== 404) {
        const txt = await res.text();
        throw new Error(`Drive update error: ${res.status} ${txt}`);
      }
      setlist = { ...setlist, driveFileId: undefined };
    }
    const url = `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;
    const res = await send(url, 'POST', {
      name: `${setlist.id}.json`,
      mimeType: FILE_MIME,
      appProperties: { app: 'setlist-app' },
      parents: ['appDataFolder'],
    });
    if (!res.ok) {
      this.handleAuthError(res);
      const txt = await res.text();
      throw new Error(`Drive create error: ${res.status} ${txt}`);
    }
    const data = await res.json();
    return { ...setlist, driveFileId: data.id };
  }

  async deleteFile(fileId: string): Promise<void> {
    try {
      const token = await this.auth.ensureAccessToken();
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (!res.ok && res.status !== 404) {
      }
    } catch {
    }
  }
}
