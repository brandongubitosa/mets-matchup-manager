const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { FileStore } = require('metro-cache');

const config = getDefaultConfig(__dirname);

// Metro caches transformed files in the system temp folder by default, so CI (Vercel) starts cold every
// time. Vercel restores node_modules between builds, so keeping the cache there makes builds reuse it.
// Entries are keyed by file content and config. Use `npx expo export --clear` to ignore the cache.
config.cacheStores = [new FileStore({ root: path.join(__dirname, 'node_modules/.cache/metro') })];

module.exports = config;
