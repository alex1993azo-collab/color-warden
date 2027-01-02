'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const BoothCore = require('../booth-core.js');

function entry(id, score, date, extra = {}) {
  return {
    id,
    initials: 'ABC',
    score,
    stageIndex: 1,
    time: 48.5,
    reachedFinal: false,
    won: false,
    date,
    ...extra,
  };
}

test('sanitizeInitials keeps up to three uppercase ASCII letters and digits', () => {
  assert.equal(BoothCore.sanitizeInitials('a-b7c9'), 'AB7');
  assert.equal(BoothCore.sanitizeInitials('é! 4z'), '4Z');
  assert.equal(BoothCore.sanitizeInitials(null), '');
});

test('addBoothScore sorts by score, breaks ties by earlier date, and keeps ten', () => {
  const scores = Array.from({ length: 10 }, (_, i) => entry('old-' + i, 100 - i, 200 + i));
  scores.push(entry('tie-later', 99, 500));
  const sorted = BoothCore.addBoothScore(scores, entry('tie-earlier', 99, 100));
  assert.equal(sorted.length, 10);
  assert.equal(sorted[0].id, 'old-0');
  assert.equal(sorted[1].id, 'tie-earlier');
  assert.equal(sorted[2].id, 'old-1');
  assert.equal(sorted[3].id, 'tie-later');
  assert.equal(sorted.some((score) => score.id === 'old-9'), false);
  assert.deepEqual(BoothCore.addBoothScore([], entry('new-high', 900, 10))[0].id, 'new-high');
});

test('addBoothScore rejects malformed entries and normalizes initials', () => {
  const existing = entry('valid', 10, 1);
  assert.deepEqual(BoothCore.addBoothScore([], { ...existing, score: -1 }), []);
  assert.deepEqual(BoothCore.addBoothScore([], { ...existing, id: '' }), []);
  assert.deepEqual(BoothCore.addBoothScore([], { ...existing, date: NaN }), []);
  assert.deepEqual(BoothCore.addBoothScore([], { ...existing, time: -1 }), []);
  assert.equal(BoothCore.addBoothScore([], entry('normalized', 10, 1, { initials: 'a_2z' }))[0].initials, 'A2Z');
});

test('loadBoothScores and saveBoothScores round-trip through injected storage', () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); },
  };
  const scores = BoothCore.addBoothScore([], entry('round-trip', 123, 42));
  BoothCore.saveBoothScores(storage, scores);
  assert.deepEqual(BoothCore.loadBoothScores(storage), scores);
  assert.equal(values.has('colorwarden.booth.scores.v1'), true);
});

test('corrupt persisted JSON safely falls back to an empty leaderboard', () => {
  const storage = { getItem() { return '{bad json'; }, setItem() {} };
  assert.deepEqual(BoothCore.loadBoothScores(storage), []);
});

test('shouldAutoReturn uses the inclusive 20-second boundary', () => {
  assert.equal(BoothCore.BOOTH_IDLE_RETURN_MS, 20000);
  assert.equal(BoothCore.shouldAutoReturn(19999), false);
  assert.equal(BoothCore.shouldAutoReturn(20000), true);
});

test('empty booth initials default to AAA at save time', () => {
  assert.equal(BoothCore.initialsOrDefault(''), 'AAA');
  assert.equal(BoothCore.initialsOrDefault(' a! '), 'AAA');
  assert.equal(BoothCore.initialsOrDefault('b2'), 'B2A');
});