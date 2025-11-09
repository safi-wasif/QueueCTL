import { getDb, migrate } from './db.js';
import { expDelay, nowISO, plusSeconds } from './util.js';
import { getConfigValue, setConfigValue, getStopAll, setStopAllFlag } from './config.js';

export async function initDb() { migrate(); }

export async function enqueueJob(j) {
  migrate();
  const id = j.id;
  const cmd = j.command;
  const mr = j.max_retries ?? Number(getConfigValue('max_retries') ?? 3);
  const ts = nowISO();
  getDb().prepare(`
    INSERT INTO jobs(id,command,state,attempts,max_retries,created_at,updated_at,next_run_at)
    VALUES(?,?,?,?,?,?,?,?)
  `).run(id, cmd, 'pending', 0, mr, ts, ts, ts);
}

export async function listJobs(state) {
  migrate();
  const sql = state ? 'SELECT * FROM jobs WHERE state=? ORDER BY created_at DESC' :
                      'SELECT * FROM jobs ORDER BY created_at DESC';
  return state ? getDb().prepare(sql).all(state) : getDb().prepare(sql).all();
}

export async function listDlq() {
  migrate();
  return getDb().prepare('SELECT * FROM jobs WHERE state=? ORDER BY updated_at DESC').all('dead');
}

export async function retryDlqJob(id) {
  migrate();
  const ts = nowISO();
  getDb().prepare(`
    UPDATE jobs SET state='pending', attempts=0, last_error=NULL, next_run_at=?, updated_at=? WHERE id=? AND state='dead'
  `).run(ts, ts, id);
}

export async function getStatus() {
  migrate();
  const d = getDb();
  const q = s => d.prepare('SELECT COUNT(*) c FROM jobs WHERE state=?').get(s).c;
  const cfg = `base=${getConfigValue('backoff_base')}, max_retries=${getConfigValue('max_retries')}`;
  const workers = countWorkers();
  return { pending: q('pending'), processing: q('processing'), failed: q('failed'), completed: q('completed'), dead: q('dead'), workers, cfg };
}

async function countWorkers() {
  try {
    const fs = await import('node:fs');
    const p = new URL('../.queuectl/workers.json', import.meta.url);
    const file = new URL(p).pathname;
    if (!fs.existsSync(file)) return 0;
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    return list.length;
  } catch { return 0; }
}

export async function setConfig(k, v) { migrate(); setConfigValue(k, v); }
export async function getConfig(k) { migrate(); return k ? getConfigValue(k) : null; }
export async function setStopAll(val) { migrate(); setStopAllFlag(!!val); }

export function fetchAndLockNext(workerId) {
  const d = getDb();
  const now = nowISO();
  const tx = d.transaction(() => {
    const row = d.prepare(`
      SELECT * FROM jobs
      WHERE state IN ('pending','failed') AND next_run_at <= ?
            AND (locked_by IS NULL OR locked_by = '')
      ORDER BY next_run_at ASC
      LIMIT 1
    `).get(now);
    if (!row) return null;
    d.prepare(`UPDATE jobs SET state='processing', locked_by=?, updated_at=? WHERE id=?`).run(workerId, nowISO(), row.id);
    return row;
  });
  return tx();
}

export function finishJobOk(id) {
  const d = getDb();
  const ts = nowISO();
  d.prepare(`UPDATE jobs SET state='completed', locked_by=NULL, updated_at=?, last_error=NULL WHERE id=?`).run(ts, id);
}

export function failJobRetry(id, attempts, maxRetries, err) {
  const d = getDb();
  const base = Number(getConfigValue('backoff_base') ?? 2);
  const ts = nowISO();
  const next = plusSeconds(expDelay(base, attempts));
  const st = attempts >= maxRetries ? 'dead' : 'failed';
  d.prepare(`
    UPDATE jobs SET attempts=?, state=?, next_run_at=?, updated_at=?, last_error=?, locked_by=NULL
    WHERE id=?
  `).run(attempts, st, st === 'dead' ? ts : next, ts, String(err).slice(0, 500), id);
}
