import test from 'node:test';
import assert from 'node:assert/strict';
import updaterConfig from './updaterConfig.cjs';

const {
  isPlaceholderValue,
  isConfiguredGitHubPublish,
  parseAppUpdateYml,
  normalizeReleaseNotes,
  formatUpdateError,
  createInitialUpdaterState,
} = updaterConfig;

test('isPlaceholderValue detects unconfigured GitHub placeholders', () => {
  assert.equal(isPlaceholderValue('YOUR_GITHUB_USERNAME'), true);
  assert.equal(isPlaceholderValue('YOUR_GITHUB_REPO'), true);
  assert.equal(isPlaceholderValue(''), true);
  assert.equal(isPlaceholderValue('sdnlombanglaok1'), false);
  assert.equal(isPlaceholderValue('xdegan-edu'), false);
});

test('isConfiguredGitHubPublish validates real GitHub owner and repo', () => {
  assert.equal(
    isConfiguredGitHubPublish({ provider: 'github', owner: 'YOUR_GITHUB_USERNAME', repo: 'xdegan-edu' }),
    false
  );
  assert.equal(
    isConfiguredGitHubPublish({ provider: 'github', owner: 'ahmadrohman', repo: 'xdegan-edu' }),
    true
  );
  assert.equal(
    isConfiguredGitHubPublish({ provider: 'generic', owner: 'ahmadrohman', repo: 'xdegan-edu' }),
    false
  );
  assert.equal(
    isConfiguredGitHubPublish({ provider: 'github', owner: 'bad/owner', repo: 'xdegan-edu' }),
    false
  );
});

test('parseAppUpdateYml parses packaged electron-updater metadata cleanly', () => {
  const parsed = parseAppUpdateYml(`
    owner: ahmadrohman
    repo: xdegan-edu
    provider: github
    updaterCacheDirName: react-example-updater
  `);
  assert.equal(isConfiguredGitHubPublish(parsed), true);
  assert.equal(parsed.owner, 'ahmadrohman');
  assert.equal(parsed.repo, 'xdegan-edu');
});

test('normalizeReleaseNotes strips HTML tags cleanly', () => {
  assert.equal(normalizeReleaseNotes('<p>Perbaikan <b>bug</b></p>'), 'Perbaikan bug');
  assert.equal(
    normalizeReleaseNotes([
      { version: '5.2.2', note: '<div>Tambah Profil Sekolah</div>' },
      { version: '5.2.1', note: 'Update Dapodik' },
    ]),
    'Tambah Profil Sekolah\nUpdate Dapodik'
  );
});

test('formatUpdateError converts technical errors to clear Indonesian messages', () => {
  assert.match(formatUpdateError(new Error('net::ERR_INTERNET_DISCONNECTED')), /koneksi internet/i);
  assert.match(formatUpdateError(new Error('Cannot find latest.yml')), /latest\.yml/i);
  assert.match(formatUpdateError(new Error('403 API rate limit exceeded')), /dibatasi/i);
});

test('createInitialUpdaterState returns complete initial state', () => {
  const state = createInitialUpdaterState('5.2.1', true);
  assert.equal(state.status, 'idle');
  assert.equal(state.currentVersion, '5.2.1');
  assert.equal(state.configured, true);
  assert.equal(state.availableVersion, null);
});

test('electron-builder.json embeds ojan26/Database GitHub auto-update target', async () => {
  const fs = await import('node:fs');
  const cfg = JSON.parse(fs.readFileSync('electron-builder.json', 'utf8'));
  const firstPublish = Array.isArray(cfg.publish) ? cfg.publish[0] : cfg.publish;
  assert.equal(isConfiguredGitHubPublish(firstPublish), true);
  assert.equal(firstPublish.provider, 'github');
  assert.equal(firstPublish.owner, 'ojan26');
  assert.equal(firstPublish.repo, 'Database');
});
