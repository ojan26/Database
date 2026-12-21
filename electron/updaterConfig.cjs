function isPlaceholderValue(value) {
  const clean = String(value || '').trim().toUpperCase();
  if (!clean) return true;
  return (
    clean.startsWith('YOUR_') ||
    clean === 'OWNER' ||
    clean === 'REPO' ||
    clean === 'USERNAME' ||
    clean.includes('GANTI_DENGAN')
  );
}

function isValidGitHubSegment(segment) {
  return /^[A-Za-z0-9._-]+$/.test(String(segment || '').trim());
}

function isConfiguredGitHubPublish(publishEntry) {
  if (!publishEntry || typeof publishEntry !== 'object') return false;
  if (String(publishEntry.provider || '').toLowerCase() !== 'github') return false;
  const owner = String(publishEntry.owner || '').trim();
  const repo = String(publishEntry.repo || '').trim();
  if (isPlaceholderValue(owner) || isPlaceholderValue(repo)) return false;
  return isValidGitHubSegment(owner) && isValidGitHubSegment(repo);
}

function normalizeReleaseNotes(rawNotes) {
  if (!rawNotes) return '';
  if (typeof rawNotes === 'string') {
    return rawNotes.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (Array.isArray(rawNotes)) {
    return rawNotes
      .map((entry) => {
        if (!entry) return '';
        const note = typeof entry === 'string' ? entry : entry.note || '';
        return String(note).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function formatUpdateError(err) {
  const msg = String(err?.message || err || '').trim();
  if (!msg) return 'Gagal memeriksa pembaruan dari GitHub.';
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|EAI_AGAIN|net::ERR_/i.test(msg)) {
    return 'Tidak dapat terhubung ke GitHub. Periksa koneksi internet Anda.';
  }
  if (/404|Cannot find latest\.yml/i.test(msg)) {
    return 'Berkas rilis pembaruan (latest.yml) belum ditemukan di GitHub Releases.';
  }
  if (/403|rate limit/i.test(msg)) {
    return 'Akses ke GitHub Releases sementara dibatasi. Coba beberapa saat lagi.';
  }
  return msg.slice(0, 260);
}

function createInitialUpdaterState(currentVersion, configured) {
  return {
    status: 'idle',
    currentVersion: String(currentVersion || '0.0.0'),
    availableVersion: null,
    percent: 0,
    bytesPerSecond: 0,
    transferred: 0,
    total: 0,
    releaseNotes: '',
    error: null,
    configured: Boolean(configured),
    lastCheckedAt: null,
  };
}

function parseAppUpdateYml(ymlText) {
  const result = {};
  const lines = String(ymlText || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.+)$/);
    if (match) {
      result[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return result;
}

module.exports = {
  isPlaceholderValue,
  isValidGitHubSegment,
  isConfiguredGitHubPublish,
  parseAppUpdateYml,
  normalizeReleaseNotes,
  formatUpdateError,
  createInitialUpdaterState,
};
