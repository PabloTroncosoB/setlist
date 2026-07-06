export type ITArtist = {
  artistId: number;
  artistName: string;
};

export type ITCollection = {
  collectionId: number;
  collectionName: string;
  releaseDate?: string;
};

export type ITTrack = {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName: string;
  trackTimeMillis: number;
  releaseDate: string;
  trackViewUrl?: string;
  previewUrl?: string;
};

export type ITSearchResponse = {
  resultCount: number;
  results: Array<ITTrack | (Partial<ITTrack> & { wrapperType: string; kind?: string })>;
};