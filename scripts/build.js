'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function verifySyntax(file) {
  execFileSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'pipe' });
}

function referencedLocalAssets(html) {
  const references = [];
  const attrs = /\b(?:src|href)\s*=\s*(["'])(.*?)\1/gi;
  let match;
  while ((match = attrs.exec(html))) references.push(match[2]);
  const ogImage = /<meta\b(?=[^>]*\bproperty\s*=\s*["']og:image["'])[^>]*\bcontent\s*=\s*(["'])(.*?)\1/i.exec(html);
  if (ogImage) references.push(ogImage[2]);
  return references;
}

function verifyAssets() {
  const html = read('index.html');
  for (const reference of referencedLocalAssets(html)) {
    if (!reference || reference[0] === '#' || /^(?:data:|mailto:|tel:)/i.test(reference)) continue;
    if (/^https?:\/\//i.test(reference) || reference.startsWith('//')) {
      throw new Error('External asset URL is not allowed: ' + reference);
    }
    const clean = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
    const assetPath = path.resolve(root, clean);
    if (assetPath !== root && !assetPath.startsWith(root + path.sep)) {
      throw new Error('Asset path escapes the project root: ' + reference);
    }
    if (!fs.existsSync(assetPath) || !fs.statSync(assetPath).isFile()) {
      throw new Error('Referenced local asset does not exist: ' + reference);
    }
  }
}

function verifyOfflineSources() {
  const files = ['index.html', 'style.css', 'game.js', 'booth-core.js'];
  const externalUrl = /https?:\/\//ig;
  for (const file of files) {
    const source = read(file).replace(/xmlns\s*=\s*(["'])http:\/\/www\.w3\.org\/2000\/svg\1/gi, '');
    if (externalUrl.test(source)) throw new Error('External http(s) URL found in ' + file);
    externalUrl.lastIndex = 0;
  }
}

try {
  verifySyntax('booth-core.js');
  verifySyntax('game.js');
  const html = read('index.html');
  if (!/<script\s+src=["']booth-core\.js["']\s*>/i.test(html)) {
    throw new Error('booth-core.js script tag is missing from index.html');
  }
  verifyAssets();
  verifyOfflineSources();
  console.log('Build verification OK: JavaScript syntax, local assets, BoothCore script, and offline URLs.');
} catch (error) {
  console.error('Build verification FAILED: ' + error.message);
  process.exitCode = 1;
}