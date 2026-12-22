import { execFileSync } from 'node:child_process';

const MAX_DIFF_CHARS = 48_000;

function getDiffText() {
  try {
    const base = execFileSync('git', ['merge-base', 'origin/main', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    return execFileSync('git', ['diff', `${base}..HEAD`], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch {
    try {
      return execFileSync('git', ['diff', 'HEAD'], {
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      });
    } catch {
      return '';
    }
  }
}

const diff = getDiffText();
const chars = diff.length;
const pct = Math.round((chars / MAX_DIFF_CHARS) * 1000) / 10;
const status = chars <= MAX_DIFF_CHARS ? 'OK' : 'WARN (exceeds 48K review prompt budget)';
console.log(`[pr-budget] ${status} — diffChars=${chars} / ${MAX_DIFF_CHARS} (${pct}%)`);
