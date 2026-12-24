import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const cacheName = source.match(/const PREFIX=['"]([^'"]+)['"]/)?.[1];

test('checks the registered application scope before intercepting requests', () => {
  assert.match(source, /self\.registration\.scope/);
  assert.match(source, /u\.href\.startsWith\(self\.registration\.scope\)/);
});

test('uses an application-specific cache identity', () => {
  assert.ok(cacheName);
  assert.ok(cacheName.startsWith('a-jugar-juan-'));
});

test('never performs global CacheStorage matching or deletion', () => {
  assert.doesNotMatch(source, /\bcaches\.match\s*\(/);
  assert.doesNotMatch(source, /\bcaches\.delete\s*\(/);
});

test('reads resources through a named cache', () => {
  assert.match(source, /(?:cache|c)\.match\s*\(/);
});
