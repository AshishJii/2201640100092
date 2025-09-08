// In-memory store with a simple API, easy to swap with DB later.
const db = new Map(); // code -> ShortUrl

export function hasCode(code) {
  return db.has(code);
}

export function saveShortUrl(record) {
  db.set(record.code, record);
  return record;
}

export function getShortUrl(code) {
  return db.get(code) || null;
}

export function addClick(code, click) {
  const rec = db.get(code);
  if (!rec) return false;
  rec.clicks.push(click);
  return true;
}
