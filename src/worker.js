import { spawn } from 'node:child_process';
import { getStopAll } from './config.js';
import { fetchAndLockNext, finishJobOk, failJobRetry } from './core.js';

const wid = `w-${process.pid}`;

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function runOnce() {
  const job = await fetchAndLockNext(wid);
  if (!job) return false;
  const proc = spawn(job.command, { shell: true });
  let stderr = '';
  proc.stderr.on('data', d => stderr += d.toString());
  const code = await new Promise(res => proc.on('close', res));
  if (code === 0) finishJobOk(job.id);
  else failJobRetry(job.id, job.attempts + 1, job.max_retries, stderr || `exit ${code}`);
  return true;
}

async function loop() {
  while (true) {
    if (getStopAll()) break;
    const worked = await runOnce();
    if (!worked) await sleep(250);
  }
  process.exit(0);
}

process.on('SIGTERM', () => process.exit(0));
loop();
