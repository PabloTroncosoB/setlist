export type MbArtistCredit = {
  name: string;
  joinphrase?: string;
  artist: { id: string; name: string };
};

export type MbRecording = {
  id: string;
  title: string;
  length?: number;
  'artist-credit'?: MbArtistCredit[];
};

export type MbSearchResponse = {
  recordings: MbRecording[];
  count: number;
};
