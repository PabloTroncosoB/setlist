# SetlistApp

Single-page Angular app to manage musical setlists: songs and pauses (interludios), drag-to-reorder, MusicBrainz duration lookup, Google sign-in and Google Drive sync.

## Features

- Create, rename, and delete multiple setlists.
- Add, edit, reorder (drag-and-drop), and remove **songs** and **pauses (interludios)** with the same hierarchy.
- Each song has a **Tiempo** button that queries MusicBrainz and lets you pick a version (artist + duration). Manual entry fallback is also supported.
- Total duration summary at the bottom of each setlist.
- Print button renders a clean printable view (title + ordered list + total) and triggers the browser print dialog.
- **Local-first**: all changes are saved to `localStorage` immediately.
- **Optional Google Drive sync**: sign in with Google to mirror setlists as JSON files inside the hidden app folder.
- Schema-versioned JSON, easy to back up or hand-edit.

## Project structure

```
src/
├─ index.html
├─ main.ts
├─ styles.scss
├─ environments/
│  ├─ environment.ts        # development (googleClientId = '')
│  └─ environment.prod.ts   # production
└─ app/
   ├─ app.{ts,html,scss}
   ├─ app.config.ts         # bootstrap providers (router, animations, http)
   ├─ app.routes.ts
   ├─ models/
   │  ├─ setlist.model.ts
   │  └─ mb-recording.model.ts
   ├─ services/
   │  ├─ storage.service.ts        # localStorage CRUD
   │  ├─ setlist.service.ts        # domain logic + write-through sync
   │  ├─ google-auth.service.ts    # GIS initialization, token management
   │  ├─ drive.service.ts          # Drive API (multipart upload via REST)
   │  ├─ musicbrainz.service.ts    # 1 req/sec rate-limited search
   │  └─ print.service.ts          # (placeholder)
   ├─ components/
   │  ├─ sign-in-button/
   │  └─ time-picker-dialog/
   ├─ pages/
   │  └─ setlist-list/
   │  └─ setlist-editor/
   └─ utils/
      ├─ duration.ts               # ms <-> "m:ss" / "Hh Mm"
      ├─ debounce.ts
      └─ google-loaders.ts         # dynamic loaders for gapi + GIS
```

## Setup

### Prerequisites

- Node.js 20+ (tested on Node 26).
- Angular CLI 22+ (`npm i -g @angular/cli`).

### Install

```bash
cd setlist-app
npm install
```

### Google OAuth & Drive API configuration (required only if you want Drive sync)

1. Open <https://console.cloud.google.com/>.
2. Create or select a project.
3. **APIs & Services → Library** → enable the **Google Drive API**.
4. **APIs & Services → OAuth consent screen** → configure the basic info (External, support email, leave scopes empty in the wizard — we request a non-sensitive scope at runtime).
5. **APIs & Services → Credentials → Create credentials → OAuth client ID** → Application type **Web application**.
6. Under **Authorized JavaScript origins**, add:
   - `http://localhost:4200` (development)
   - The origin where you'll deploy.
7. Copy the client ID.
8. Open `src/environments/environment.ts` and paste it into `googleClientId`.
9. Repeat for `environment.prod.ts` if you build with `--configuration=production`. (Or replace at build time.)
10. On first sign-in Google will warn the app is in "Testing" — that's fine, you can add your account as a test user.

> The OAuth scope used is `https://www.googleapis.com/auth/drive.file`, which only gives the app access to files it itself creates. Files are stored in the hidden `appDataFolder` with metadata flag `appProperties: { app: "setlist-app" }`.

### Run

```bash
npm start
# open http://localhost:4200
```

The dev server uses `proxy.conf.json` to forward `/mb/*` requests to MusicBrainz so the browser can call the API without being blocked by CORS.

### Build

```bash
npm run build
# output: dist/setlist-app
```

If you set a production `googleClientId`, the production build is used.

### MusicBrainz in production

MusicBrainz does not send `Access-Control-Allow-Origin` headers, so a browser SPA cannot call it directly. The default `environment.prod.ts` points to `https://musicbrainz.org/ws/2`, which will only work in a desktop browser if the user installs a CORS-allowing extension, or in a deployed environment where you set up your own reverse proxy.

Two options for production:

1. **Reverse proxy**: deploy this app behind nginx/Caddy and forward `/mb/*` to `https://musicbrainz.org/ws/2/`. Then set `musicBrainzBaseUrl` in `environment.prod.ts` to `/mb`.
2. **Public CORS proxy**: replace `musicBrainzBaseUrl` with a full URL like `https://your-cors-proxy.example.com/musicbrainz?url=`. Note that the free `corsproxy.io` now blocks anonymous use; alternatives like `https://cors.sh/` require account setup. Pick a provider you trust — all queries are proxied through it.

## Data model

```ts
type Song = {
  id: string;
  type: 'song';
  title: string;
  artist?: string;
  durationMs?: number;
  mbRecordingId?: string;
};
type Pause = {
  id: string;
  type: 'pause';
  title: string;
};
type SetlistItem = Song | Pause;

type Setlist = {
  id: string;
  title: string;
  items: SetlistItem[];
  updatedAt: number;
  driveFileId?: string;
};
```

On Drive each setlist is `setlists/<id>.json` containing the JSON above.

## Sync behavior

- **localStorage** is the primary write target. Every mutation synchronously writes under `setlist.app.v1`.
- When **signed in**, mutations are also queued for Drive. A debounced (800ms) flush uploads one or more changed setlists using the REST multipart endpoint.
- On app load, when signed in, the app lists files inside the app folder, downloads each, and merges by `updatedAt` (max wins).
- If the Drive request fails (e.g. 401 / expired token), the change remains in localStorage and is retried on the next mutation. A snackbar-style error surfaces from `SetlistService.lastSyncError$` (currently logged to console only).

## Smoke test (manual)

1. `npm start`. Open <http://localhost:4200>.
2. Click **Nuevo setlist**, name it "Smoke", press Enter.
3. Click **Canción** twice. Two new songs appear.
4. Click **Pausa**, add a pause titled "Hablar".
5. Drag the pause above the first song (drag from the handle icon).
6. Open the first song's **Tiempo**, type "Bark at the Moon", click Buscar, pick a result. The duration `M:SS` should appear.
7. Set a time for the second song. The footer should display **Tiempo total**.
8. Reload — setlist, order, durations persist from localStorage.
9. Click **Conectar Google Drive**. Sign in. After a moment the footer should show "Sincronizado con Google Drive".
10. Open <https://drive.google.com/drive/my-drive> → at the top-right click the gear → **Settings → Manage Apps** → confirm "SetlistApp" is listed (since files are in the hidden app folder, you won't see them in My Drive; they are accessible from the app only).
11. Click **Imprimir**. A popup with a clean layout opens, and the browser print dialog follows.
12. Use the back arrow, then in **Mis setlists** rename the setlist (pencil icon) and delete it (trash icon).

## Notes

- The MusicBrainz API allows 1 request per second; `MusicbrainzService` enforces this in a single in-memory queue.
- The provided `User-Agent` header (`SetlistApp/1.0 ( contact@example.com )`) is required by MusicBrainz. Replace the contact email before deploying publicly.
- Drive sync requires the user to be signed in. If not signed in, the app still works offline from `localStorage`.
- All Times are stored in milliseconds. Display uses `M:SS` for songs (hours added when ≥ 1h) and `Hh Mm` for the setlist total.

## Scripts

- `npm start` — dev server with HMR on `http://localhost:4200`.
- `npm run build` — production build to `dist/setlist-app`.

## License

MIT (see `LICENSE`).
