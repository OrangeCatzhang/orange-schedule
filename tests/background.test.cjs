const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const envBefore = process.env.WEEKLIGHT_VISIBLE_TESTS;
delete process.env.WEEKLIGHT_VISIBLE_TESTS;
const { backgroundOptions, _electron } = require('./electron.cjs');
if (envBefore !== undefined) process.env.WEEKLIGHT_VISIBLE_TESTS = envBefore;

test('UI checks request hidden rendering by default without changing caller arguments', () => {
  assert.equal(_electron.background, true);
  const options = {
    args: Object.freeze([root, '--hidden']),
    env: { WEEKLIGHT_DATA_DIR: path.join(root, '_work', 'isolated-ui') }
  };
  const result = backgroundOptions(options);
  assert.equal(result.args.filter(x => x === '--hidden').length, 1);
  assert(result.args.includes('--background-test'));
  assert.deepEqual(options.args, [root, '--hidden']);
});

test('background launch fails before opening Electron for missing or non-test profiles', () => {
  for (const dir of [undefined, '', root, path.join(root, 'outputs', 'sample'), path.join(root, '_work')]) {
    assert.throws(() => backgroundOptions({args:[], env:{WEEKLIGHT_DATA_DIR:dir}}), /isolated test profile/);
  }
});

test('desktop regression scripts use the guarded launcher', () => {
  const files = fs.readdirSync(__dirname).filter(file => file.endsWith('.cjs') && file !== 'electron.cjs' && !file.endsWith('.test.cjs'));
  for (const file of files) {
    const code = fs.readFileSync(path.join(__dirname, file), 'utf8');
    assert(!/require\(['"]playwright['"]\)/.test(code), file + ' bypasses the background launcher');
    assert(!/\.showInactive\(/.test(code), file + ' displays a window during a background check');
  }
});
