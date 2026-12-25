const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { setImmediate: idle } = require('node:timers/promises');
const { createWidgetController } = require('../src/widget-controller.cjs');

function note({ onTop = false, backgroundTest = false } = {}) {
  const state = { settings: { language: 'en', widget: { enabled: true, onTop } } };
  const events = [];
  const display = { workArea: { x: 0, y: 32, width: 1440, height: 810 } };
  class MockWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = { setWindowOpenHandler() {}, on() {}, send: channel => events.push([channel]) };
    }
    loadFile() {}
    isDestroyed() { return false; }
    isMinimized() { return false; }
    setAlwaysOnTop(...args) { events.push(args); }
    showInactive() { events.push(['showInactive']); }
    hide() { events.push(['hide']); }
    getBounds() { return { x: 100, y: 100, width: 410, height: 650 }; }
  }
  const controller = createWidgetController({
    getState: () => state, change: fn => fn(state), isQuitting: () => false,
    backgroundTest, platform: 'darwin',
    electron: {
      app: { isPackaged: true }, BrowserWindow: MockWindow,
      screen: { getPrimaryDisplay: () => display, getAllDisplays: () => [display] }
    }
  });
  controller.restore();
  const window = controller.getWindow();
  window.emit('ready-to-show');
  return { controller, state, window, events };
}

test('Mac note can receive the first click and is lowered before appearing without focus', async () => {
  const { controller, state, window, events } = note();
  await idle();
  assert.equal(window.options.acceptFirstMouse, true);
  assert.equal(window.options.show, false);
  assert.deepEqual(events, [[true, 'normal', -1], ['showInactive']]);
  await controller.settings({ onTop: true });
  window.emit('blur');
  await idle();
  assert.deepEqual(events.at(-1), [true, 'floating']);
  assert.equal(state.settings.widget.onTop, true);
  await controller.settings({ onTop: false });
  assert.deepEqual(events.at(-1), [true, 'normal', -1]);
  assert.equal(state.settings.widget.onTop, false);
});

test('Mac note retains its pin setting across hide and reopen, and a pending open can be canceled', async () => {
  const { controller, events } = note({ onTop: true });
  controller.close();
  await idle();
  assert(!events.some(e => e[0] === 'showInactive'));
  controller.open();
  await idle();
  assert.deepEqual(events.slice(-2), [[true, 'floating'], ['showInactive']]);
});

test('Mac note remains usable at normal level if setting a relative level fails', async () => {
  const { window, events } = note();
  const apply = window.setAlwaysOnTop.bind(window);
  window.setAlwaysOnTop = (...args) => {
    if (args.length > 1) throw Error('Level not available');
    apply(...args);
  };
  await idle();
  assert.deepEqual(events, [[false], ['app-error'], ['showInactive']]);
});

test('Mac background tests avoid both presenting the note and setting its desktop level', async () => {
  const { events } = note({ backgroundTest: true });
  await idle();
  assert.deepEqual(events, [[false]]);
});
