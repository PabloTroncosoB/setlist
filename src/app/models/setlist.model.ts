export type Song = {
  id: string;
  type: 'song';
  title: string;
  artist?: string;
  durationMs?: number;
  mbRecordingId?: string;
};

export type Pause = {
  id: string;
  type: 'pause';
  title: string;
};

export type SetlistItem = Song | Pause;

export type Setlist = {
  id: string;
  title: string;
  items: SetlistItem[];
  updatedAt: number;
  driveFileId?: string;
};

export const NEW_SONG_TITLE = 'Nueva canción';
export const NEW_PAUSE_TITLE = 'Interludio';
