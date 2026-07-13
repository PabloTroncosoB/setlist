export type Song = {
  id: string;
  type: 'song';
  title: string;
  artist?: string;
  durationMs?: number;
  sourceId?: string;
};

export type Pause = {
  id: string;
  type: 'pause';
  title: string;
  durationMs?: number;
};

export type SetlistItem = Song | Pause;

export type Setlist = {
  id: string;
  title: string;
  items: SetlistItem[];
  updatedAt: number;
  driveFileId?: string;
};

export const NEW_SONG_TITLE = 'New song';
export const NEW_PAUSE_TITLE = 'Interlude';
