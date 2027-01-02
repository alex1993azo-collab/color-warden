(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoothCore = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BOOTH_SCORES_KEY = 'colorwarden.booth.scores.v1';
  const BOOTH_IDLE_RETURN_MS = 20000;

  function sanitizeInitials(value) {
    let text = '';
    try { text = String(value == null ? '' : value); } catch (e) { return ''; }
    return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  }

  function initialsOrDefault(value) {
    return (sanitizeInitials(value) || 'AAA').padEnd(3, 'A');
  }

  function normalizeEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    if (typeof entry.id !== 'string' || !entry.id.trim()) return null;
    if (!Number.isFinite(entry.score) || entry.score < 0) return null;
    if (!Number.isInteger(entry.stageIndex) || entry.stageIndex < 0) return null;
    if (!Number.isFinite(entry.time) || entry.time < 0) return null;
    if (!Number.isFinite(entry.date) || entry.date < 0) return null;
    const endlessLevel = entry.endlessLevel === undefined ? 1 : entry.endlessLevel;
    if (!Number.isInteger(endlessLevel) || endlessLevel < 1) return null;
    return {
      id: entry.id,
      initials: initialsOrDefault(entry.initials),
      score: entry.score,
      stageIndex: entry.stageIndex,
      endless: !!entry.endless,
      endlessLevel,
      reachedFinal: !!entry.reachedFinal,
      won: !!entry.won,
      time: entry.time,
      date: entry.date,
    };
  }

  function addBoothScore(list, entry) {
    const scores = [];
    if (Array.isArray(list)) {
      for (let i = 0; i < list.length; i++) {
        const valid = normalizeEntry(list[i]);
        if (valid) scores.push({ value: valid, order: i });
      }
    }
    const added = normalizeEntry(entry);
    if (added) scores.push({ value: added, order: scores.length });
    scores.sort((a, b) => (b.value.score - a.value.score) || (a.value.date - b.value.date) || (a.order - b.order));
    return scores.slice(0, 10).map((item) => item.value);
  }

  function shouldAutoReturn(idleMs, threshold) {
    const limit = threshold === undefined ? BOOTH_IDLE_RETURN_MS : threshold;
    return Number.isFinite(idleMs) && Number.isFinite(limit) && idleMs >= limit;
  }

  function storageFor(storage) {
    if (storage !== undefined) return storage;
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
    } catch (e) { return null; }
    return null;
  }

  function loadBoothScores(storage) {
    try {
      const store = storageFor(storage);
      if (!store || typeof store.getItem !== 'function') return [];
      const raw = store.getItem(BOOTH_SCORES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      let scores = [];
      for (let i = 0; i < parsed.length; i++) scores = addBoothScore(scores, parsed[i]);
      return scores;
    } catch (e) {
      return [];
    }
  }

  function saveBoothScores(storage, list) {
    try {
      const store = storageFor(storage);
      if (!store || typeof store.setItem !== 'function') return false;
      const scores = loadFromList(list);
      store.setItem(BOOTH_SCORES_KEY, JSON.stringify(scores));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadFromList(list) {
    if (!Array.isArray(list)) return [];
    let scores = [];
    for (let i = 0; i < list.length; i++) scores = addBoothScore(scores, list[i]);
    return scores;
  }

  return {
    BOOTH_IDLE_RETURN_MS,
    sanitizeInitials,
    initialsOrDefault,
    addBoothScore,
    shouldAutoReturn,
    loadBoothScores,
    saveBoothScores,
  };
}));