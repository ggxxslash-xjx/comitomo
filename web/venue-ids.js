// These wire values are shared by offline backups, SQLite and the venue maps.
// Keep them stable across releases, independently of the interface language.
export const venueId = Object.freeze({
  east: '东', east1: '东1', east2: '东2', east3: '东3', east7: '东7',
  west: '西', west1: '西1', west2: '西2',
  south: '南', south1: '南1', south2: '南2',
  center: '中央'
});
