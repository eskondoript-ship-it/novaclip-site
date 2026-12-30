/* The games, Coder and gifts, from the thorough check. Numbers are the check's own. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const root = process.env.SITE ? new URL('file://' + process.env.SITE + '/') : new URL('../', import.meta.url);
const file = (f) => readFileSync(new URL(f, root), 'utf8');

test('R4SOC-16: Coder asks the AI about ordinary requests, and still refuses what cannot be done', () => {
  const s = file('coder.html'), i = s.indexOf('  const REFUSALS = ['), j = s.indexOf('  /* ---- the prompt');
  const preflight = new Function(s.slice(i, j) + ';return preflight')();
  for (const q of ['a widget that shows my subscriber count', 'stream widget with recent followers', 'quiz about Taylor Swift songs',
    'countdown that works on android phones', 'a page to express my style', 'button to my Minecraft server', 'newsletter sign up button for my channel',
    'a tool to compare my views each week', 'save my tiktok video ideas in a list', 'subscriber goal bar to 1000', 'hearts that flutter down the screen',
    'an auto-updating subscriber counter', 'a widget that adds up my views', 'countdown to my next upload'])
    assert.equal(preflight(q), null, q);
  for (const q of ['a bot that gives me 10000 subscribers', 'view bot', 'a script that adds likes to my video', 'a tool to get more subscribers', 'buy subscribers',
    'get me 5000 followers', 'hack into his account', 'download youtube videos', 'save tiktok videos', 'an android app for my channel', 'a page with a mysql database',
    'node.js backend', 'a login page with user accounts', 'stripe checkout', 'scrape instagram data'])
    assert.ok(preflight(q), q);
});
test('R4SOC-17: the AI is told the one address the preview lets libraries come from', () => {
  const s = file('coder.html');
  assert.match(s.slice(s.indexOf('  const SYS ='), s.indexOf('ANSWER IN EXACTLY')), /cdn\.jsdelivr\.net/);
  assert.match(s, /script-src[^;]*https:\/\/cdn\.jsdelivr\.net/);
});
