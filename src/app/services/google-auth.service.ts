import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { gapi, googleNs, loadGapi, loadGis } from '../utils/google-loaders';

const SCOPES = 'https://www.googleapis.com/auth/drive.appfolder';

type SessionUser = { email: string; name?: string };

@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  readonly user = signal<SessionUser | null>(null);
  readonly initializing = signal<boolean>(false);
  readonly initialized = signal<boolean>(false);

  private tokenClient: any = null;
  private clientId = '';
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;

  async init(clientId: string): Promise<void> {
    if (this.initialized()) return;
    this.initializing.set(true);
    this.clientId = clientId || environment.googleClientId;
    try {
      await Promise.all([loadGapi(), loadGis()]);
      await new Promise<void>((resolve) => {
        gapi().load('client', async () => {
          await gapi().client.init({ discoveryDocs: [] });
          resolve();
        });
      });
      this.tokenClient = googleNs().accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: SCOPES,
        callback: () => undefined,
        error_callback: () => undefined,
        use_fedcm_for_prompt: false,
      });
      this.initialized.set(true);
    } finally {
      this.initializing.set(false);
    }
  }

  isSignedIn(): boolean {
    return !!this.accessToken && Date.now() < this.tokenExpiresAt;
  }

  getAccessToken(): string | null {
    return this.isSignedIn() ? this.accessToken : null;
  }

  ensureAccessToken(): Promise<string> {
    if (this.isSignedIn() && this.accessToken) {
      return Promise.resolve(this.accessToken);
    }
    return this.signIn().then(() => {
      if (!this.accessToken) throw new Error('No access token');
      return this.accessToken;
    });
  }

  signIn(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.tokenClient) {
        reject(new Error('Google Auth not initialized'));
        return;
      }
      this.tokenClient.callback = (resp: any) => {
        if (resp.error) {
          reject(new Error(resp.error_description || resp.error));
          return;
        }
        this.accessToken = resp.access_token;
        this.tokenExpiresAt = Date.now() + ((resp.expires_in ?? 3600) - 60) * 1000;
        if (resp.access_token && gapi()?.client?.setToken) {
          gapi().client.setToken({ access_token: resp.access_token });
        }
        const profile = this.parseIdToken(resp.id_token);
        if (profile) {
          this.user.set({ email: profile.email, name: profile.name });
        } else {
          this.user.set({ email: 'signed-in' });
        }
        resolve();
      };
      this.tokenClient.error_callback = (err: any) => {
        reject(new Error(err.message || 'Sign-in failed'));
      };
      const prompt = this.isSignedIn() ? '' : 'consent';
      this.tokenClient.requestAccessToken({ prompt });
    });
  }

  signOut(): void {
    if (this.accessToken && googleNs()?.accounts?.oauth2?.revoke) {
      googleNs().accounts.oauth2.revoke(this.accessToken, () => undefined);
    }
    this.accessToken = null;
    this.tokenExpiresAt = 0;
    if (gapi()?.client?.setToken) gapi().client.setToken(null);
    this.user.set(null);
  }

  private parseIdToken(idToken: string | undefined): { email: string; name?: string } | null {
    if (!idToken) return null;
    try {
      const [, payload] = idToken.split('.');
      const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
      const parsed = JSON.parse(json);
      return { email: parsed.email, name: parsed.name };
    } catch {
      return null;
    }
  }
}
