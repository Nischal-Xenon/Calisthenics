// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * Directories that must never end up in the Metro graph.
 *
 * Metro crawls the whole project root to build its file map. `.ideavo/`
 * holds the IDE's own working files (thousands of JSON blobs) and
 * `scripts/out/` holds generated pose sheets, so leaving them in makes the
 * bundler walk tens of thousands of files. On a device that shows up as a
 * build that stalls at "Bundling 100.00%" right before the bundle is handed
 * over to the runtime.
 *
 * The patterns are anchored to the project root on purpose: a loose `dist`
 * pattern would also match `node_modules/whatwg-fetch/dist`, which breaks
 * the Android bundle.
 *
 * None of these directories are imported by the app: `supabase/` is only
 * read by the seed scripts, which run under Bun, not Metro.
 */
const blockedDirectories = [
  /[/\\]\.ideavo[/\\].*/,
  /[/\\]scripts[/\\]out[/\\].*/,
  /[/\\]supabase[/\\].*/,
];

const existing = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
  ...blockedDirectories,
];

module.exports = config;
