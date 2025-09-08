export function nowIso() {
  return new Date().toISOString();
}

export function addMinutesToIso(iso, minutes) {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() + minutes);
  return d.toISOString();
}

export function isExpired(iso) {
  return new Date(iso).getTime() <= Date.now();
}
