/* One escape function for the whole site (job 3). There were 39, and 19 of them left out the
   single quote. Any file that writes its own again fails here. */
import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const own = new Set(['nova.js', 'ai-worker.js', 'leaderboard-worker.js', 'pay-worker.js', 'kid-gate.js']);
test('no page file has an escape function of its own', () => {
  const bad = fs.readdirSync('.').filter((f) => /\.(js|html)$/.test(f) && !own.has(f)).filter((f) => /['"]<['"]\s*:\s*['"]&lt;['"]/.test(fs.readFileSync(f, 'utf8')) || (f !== 'tools.html' && /replace\(\/<\/g,\s*'&lt;'\)/.test(fs.readFileSync(f, 'utf8'))));
  assert.deepEqual(bad, []);
});
