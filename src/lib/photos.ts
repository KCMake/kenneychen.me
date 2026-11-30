export type Photo = {
  src: string;
  name: string;
  date: string; // display text, e.g. "October 13, 2026"
  takenAt: string; // ISO
  width: number;
  height: number;
};

/** Newest first. */
export function sortPhotos(photos: Photo[]) {
  return [...photos].sort((a, b) => Date.parse(b.takenAt) - Date.parse(a.takenAt));
}
