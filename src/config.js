import { getDb } from './db.js';

export function getConfigValue(key) {
  const row = getDb().prepare('SELECT value FROM config WHERE key=?').get(key);
  return row ? row.value : null;
}

export function setConfigValue(key, value) {
  getDb().prepare('INSERT OR REPLACE INTO config(key,value) VALUES (?,?)').run(key, String(value));
}

export function getStopAll() {
  const row = getDb().prepare('SELECT value FROM runtime WHERE key=?').get('stop_all');
  return row && row.value === 'true';
}

export function setStopAllFlag(val) {
  getDb().prepare('INSERT OR REPLACE INTO runtime(key,value) VALUES (?,?)').run('stop_all', val ? 'true' : 'false');
}
