// Read-only release check. Never publishes, uploads or contacts installed clients.
const { isDeepStrictEqual } = require('node:util');
const { createManifest } = require('./write-update-manifest.cjs');
const { UPDATE_MANIFEST_URL, RELEASES_API, parseRelease } = require('../src/update-checker.cjs');

const targets = [
  { platform:'win32', arch:'x64' },
  { platform:'darwin', arch:'arm64' },
  { platform:'darwin', arch:'x64' }
];

function verifyRelease(source, expectedVersion, reference) {
  const manifest = createManifest(source);
  if (manifest.tag_name !== 'v' + expectedVersion) {
    throw new Error('Expected v' + expectedVersion + ', received ' + manifest.tag_name);
  }
  if (reference && !isDeepStrictEqual(manifest.assets, reference.assets)) {
    throw new Error('Published installer names, sizes or URLs differ from the verified manifest.');
  }
  for (const target of targets) {
    // The first supported Windows updater appeared in 1.1.9. Simulate an older
    // version on both Mac builds as well, including the initial Mac release.
    const old = target.platform === 'win32' ? '1.1.9' : '0.0.0';
    const update = parseRelease(source, old, target);
    if (!update || update.version !== expectedVersion || parseRelease(source, expectedVersion, target) !== null) {
      throw new Error('Update missing or incorrect for ' + target.platform + '/' + target.arch);
    }
  }
  return manifest;
}

async function verifyPublicUpdates(local, expectedVersion, fetchImpl = globalThis.fetch, report = () => {}) {
  const verified = verifyRelease(local, expectedVersion);
  const failures = [];
  // 1.1.9/1.1.10 use Releases directly. Newer clients prefer the version file.
  for (const url of [UPDATE_MANIFEST_URL, RELEASES_API]) {
    const label = url === UPDATE_MANIFEST_URL ? 'Public update manifest' : 'Latest stable release';
    try {
      const reply = await fetchImpl(url, {
        method:'GET', cache:'no-store', credentials:'omit', redirect:'error',
        headers:{Accept:'application/json','User-Agent':'OrangeSchedule-release-check'},
        signal:AbortSignal.timeout(18000)
      });
      if (reply.status !== 200) {
        const limited = reply.status === 429 ||
          (reply.status === 403 && reply.headers?.get?.('x-ratelimit-remaining') === '0');
        throw new Error('HTTP ' + reply.status + (limited ? ' (anonymous quota exhausted)' : ''));
      }
      verifyRelease(await reply.json(), expectedVersion, verified);
      report(label + ' verified for v' + expectedVersion);
    } catch (error) {
      failures.push(label + ' failed verification. ' + error.message);
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
  return verified;
}

if (require.main === module) {
  const local = require('../docs/updates/latest.json');
  const { version } = require('../package.json');
  const args = process.argv.slice(2);
  const publicCheck = args.length === 1 && args[0] === '--public';
  if (args.length && !publicCheck) {
    console.error('Usage: node scripts/verify-update-notices.cjs [--public]');
    process.exitCode = 1;
  } else {
    Promise.resolve().then(() => publicCheck ? verifyPublicUpdates(local, version, globalThis.fetch, console.log) : verifyRelease(local, version))
      .then(data => {
        console.log((publicCheck ? 'Both public update sources' : 'Local manifest') + ' verified for ' + data.tag_name);
        for (const asset of data.assets) console.log(asset.name, asset.size);
      }).catch(error => { console.error(error.message); process.exitCode = 1; });
  }
}
module.exports = { verifyRelease, verifyPublicUpdates };
