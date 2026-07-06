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
    if (!res.ok) throw new Error(`Drive read error: ${res.status}`);
    return (await res.json()) as T;
  }

  async upsert(setlist: Setlist): Promise<Setlist> {
    const token = await this.auth.ensureAccessToken();
    const body = JSON.stringify(setlist);
    if (setlist.driveFileId) {
      const url = new URL(`https://www.googleapis.com/drive/v3/files/${setlist.driveFileId}`);
      url.searchParams.set('uploadType', 'multipart');
      const boundary = `----sl-${Date.now()}`;
      const payload = buildMultipart(boundary, setlist.id, body);
      const res = await fetch(url.toString(), {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: payload,
      });
      if (res.ok) return setlist;
      if (res.status !== 404) {
        const txt = await res.text();
        throw new Error(`Drive update error: ${res.status} ${txt}`);
      }
      setlist = { ...setlist, driveFileId: undefined };
    }
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('uploadType', 'multipart');
    const boundary = `----sl-${Date.now()}`;
    const payload = buildMultipart(boundary, setlist.id, body);
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: payload,
    });
    if (!res.ok) {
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

function buildMultipart(boundary: string, id: string, body: string): string {
  const metadata = JSON.stringify({
    name: `${id}.json`,
    mimeType: FILE_MIME,
    appProperties: { app: 'setlist-app' },
    parents: ['appDataFolder'],
  });
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    body,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}
