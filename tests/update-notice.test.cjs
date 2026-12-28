const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { createUpdateNotice } = require('../src/update-notice.cjs');
const { createUpdateController, AUTO_CHECK_INTERVAL_MS } = require('../src/update-controller.cjs');
const { REPOSITORY_URL, installerName } = require('../src/update-checker.cjs');
const { validateState } = require('../src/core.cjs');
const i18n = require('../src/i18n.js');
i18n.register(require('../src/locale-core.js'));

const currentVersion = '1.10.0';
function harness(t) {
  const work = path.resolve(__dirname, '../_work');
  fs.mkdirSync(work, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(work, '_verify_notice_'));
  const receipt = path.join(dataDir, 'update-notice.json');
  t.after(() => {
    for (const file of [receipt, receipt + '.tmp']) if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dataDir);
  });
  const probe = { supported: true, enabled: true, mode: 'show', currentLanguage: 'zh-CN', opened: [], calls: [] };
  class Notification extends EventEmitter {
    static isSupported() { return probe.supported; }
    constructor(options) { super(); this.options = options; }
    show() {
      probe.calls.push(this);
      if (probe.mode === 'throw') throw Error('No notification service');
      if (probe.mode !== 'pending') this.emit(probe.mode);
    }
    close() { this.closed = true; this.emit('close'); }
  }
  probe.reopen = () => createUpdateNotice({
    dataDir, Notification, currentVersion, icon: 'app-icon', enabled: () => probe.enabled,
    open: version => probe.opened.push(version),
    t: (key, values) => i18n.t(key, values, probe.currentLanguage)
  });
  probe.receipt = () => fs.existsSync(receipt) ? JSON.parse(fs.readFileSync(receipt, 'utf8')) : null;
  probe.ui = probe.reopen();
  return probe;
}

test('local receipt survives restarts, ignores old versions and contains only a version', t => {
  const h = harness(t);
  for (const value of [null, 'v1.11.0', '1.11.0-beta', '1.9.2', currentVersion]) h.ui.announce(value);
  assert.equal(h.calls.length, 0);
  h.ui.announce('1.10.1');
  h.ui.announce('1.10.1');
  assert.deepEqual(h.receipt(), {version:'1.10.1'});
  const afterRestart = h.reopen();
  afterRestart.announce('1.10.1');
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].options, {
    title: '橙子日程 1.10.1 可更新', body: '点击查看更新说明，选择是否下载。', icon:'app-icon', silent:true
  });
  h.currentLanguage = 'en';
  afterRestart.announce('1.11.0');
  afterRestart.announce('1.10.2');
  assert.equal(h.calls.length, 2);
  assert.match(h.calls[1].options.title, /Orange Schedule 1\.11\.0/);
  assert.match(h.calls[1].options.body, /release notes/);
  assert.deepEqual(h.opened, []);
  h.calls[1].emit('close');
  h.calls[1].emit('click');
  assert.deepEqual(h.opened, ['1.11.0']);
});

test('disabling notices, stale actions and acknowledgements cannot open unwanted updates', t => {
  const h = harness(t);
  h.enabled = false;
  h.ui.announce('1.10.1');
  assert.equal(h.calls.length, 0);
  h.enabled = true;
  h.ui.announce('1.10.1');
  h.ui.announce('1.10.2');
  assert.equal(h.calls[0].closed, true);
  h.calls[0].emit('click');
  h.ui.clear();
  h.calls[1].emit('click');
  h.ui.acknowledge('1.10.3');
  h.reopen().announce('1.10.3');
  assert.deepEqual(h.opened, []);
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.receipt(), {version:'1.10.3'});
});

test('unsupported or failed desktop notifications do not silence the next successful attempt', t => {
  const h = harness(t);
  h.supported = false;
  h.ui.announce('1.10.1');
  assert.equal(h.calls.length, 0);
  h.supported = true;
  for (const mode of ['throw', 'failed', 'pending']) {
    h.mode = mode;
    h.ui.announce('1.10.1');
    assert.equal(h.receipt(), null);
  }
  h.ui.announce('1.10.1');
  assert.equal(h.calls.length, 3);
  h.calls[2].emit('show');
  assert.deepEqual(h.receipt(), {version:'1.10.1'});
});

test('older profiles default to enabled notices without overriding disabled update checks', () => {
  const settings = fields => validateState({version:1,tasks:[],settings:fields}).settings;
  assert.equal(settings({}).updateNotifications,true);
  assert.equal(settings({checkUpdates:false}).checkUpdates,false);
  assert.equal(settings({updateNotifications:false}).updateNotifications,false);
  assert.equal(settings({updateNotifications:false}).checkUpdates,true);
});

function stub(version, target) {
  const name = installerName(version,target);
  return { tag_name:'v'+version, draft:false, prerelease:false, published_at:'2026-12-25T08:00:00Z',
    body:'Release notes are not notification content',
    assets:[{name,state:'uploaded',size:1234,browser_download_url:REPOSITORY_URL+'/releases/download/v'+version+'/'+name}] };
}
test('only fresh automatic stable releases generate a notice on the three supported builds', async t => {
  for (const target of [{platform:'win32',arch:'x64'},{platform:'darwin',arch:'arm64'},{platform:'darwin',arch:'x64'}]) {
    const h = harness(t);
    let clock = 0, data = stub(currentVersion, target);
    const c = createUpdateController({ ...target, currentVersion, now: () => clock,
      fetchImpl: async () => ({status:200,json:async () => data}), onAutoUpdate:h.ui.announce });
    const auto = () => { clock += AUTO_CHECK_INTERVAL_MS; return c.check({manual:false}); };
    assert.equal((await auto()).phase,'current');
    data = stub('1.10.1',target);
    await c.check();
    data.draft = true;
    assert.equal((await auto()).phase,'error');
    data.draft = false;
    data.prerelease = true;
    assert.equal((await auto()).phase,'error');
    data.prerelease = false;
    data.assets[0].browser_download_url='https://invalid.example/installer';
    assert.equal((await auto()).phase,'error');
    assert.equal(h.calls.length,0);
    data = stub('1.10.1', target);
    assert.equal((await auto()).phase,'available');
    assert.equal(h.calls.length,1);
    await auto();
    assert.equal(h.calls.length,1);
    data = stub('1.10.2',target);
    const pending = auto();
    assert.strictEqual(c.check(),pending);
    await pending;
    assert.equal(h.calls.length,1);
    c.dismiss();
    assert.equal((await auto()).dismissed,true);
    assert.equal(h.calls.length,1);
    data = stub('1.10.3',target);
    await auto();
    assert.equal(h.calls.length,2);
    assert.equal(h.calls.some(n=>n.options.body.includes(data.body)),false);
  }
});
