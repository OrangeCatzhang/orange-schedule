const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyRelease, verifyPublicUpdates } = require('../scripts/verify-update-notices.cjs');
const { UPDATE_MANIFEST_URL, RELEASES_API, REPOSITORY_URL, installerName } = require('../src/update-checker.cjs');

const version = '1.11.2';
const assets = [
  {platform:'win32',arch:'x64'}, {platform:'darwin',arch:'arm64'}, {platform:'darwin',arch:'x64'}
].map(target => {
  const name = installerName(version,target);
  return { name, size: 1000, state:'uploaded', browser_download_url: REPOSITORY_URL+'/releases/download/v'+version+'/'+name };
});
const source = {tag_name:'v'+version, draft:false, prerelease:false, published_at:'2026-12-25T00:00:00Z', body:'Notes', assets};

test('notification preflight detects a stale manifest, prerelease or missing platform', () => {
  assert.throws(() => verifyRelease(source,'1.11.3'),/Expected v1.11.3/);
  assert.throws(() => verifyRelease({...source,prerelease:true},version));
  for (const asset of assets) {
    assert.throws(() => verifyRelease({...source,assets:assets.filter(a=>a!==asset)},version));
  }
});

test('post-release check reads both anonymous update paths, without user credentials or downloads', async () => {
  const calls = [];
  const ok = await verifyPublicUpdates(source,version,async (url,options) => {
    calls.push(url);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.cache,'no-store');
    assert.equal(options.method,'GET');
    return {status:200,json:async () => ({...source,assets:[...assets].reverse()})};
  });
  assert.deepEqual(calls,[UPDATE_MANIFEST_URL,RELEASES_API]);
  assert.deepEqual(ok.assets,assets);
});

test('a working release API cannot conceal an outdated public version file or changed installer', async () => {
  for (const broken of [UPDATE_MANIFEST_URL, RELEASES_API]) {
    await assert.rejects(verifyPublicUpdates(source,version,async url => ({
      status:200,json:async () => url===broken ? {...source,assets:[{...assets[0],size:1001},...assets.slice(1)]} : source
    })),/differ/);
    await assert.rejects(verifyPublicUpdates(source,version,async url => ({
      status:url===broken?403:200,json:async () => source
    })),/403/);
  }
});
