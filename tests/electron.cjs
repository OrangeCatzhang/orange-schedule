// Central entry point for UI tests. Never launch an older binary that does not
// understand background mode, or allow a test to use a personal data folder.
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const work = path.resolve(__dirname, '../_work');
const background = process.env.WEEKLIGHT_VISIBLE_TESTS !== '1';
const nativeTests = ['widget-layer.cjs','window-branding-desktop.cjs','startup-desktop.cjs'];
const script = path.basename(process.argv[1] || '');
function backgroundOptions(options) {
  if (!background) return options;
  if (nativeTests.includes(script)) {
    throw new Error('This native Windows test needs an interactive desktop. Opt in with WEEKLIGHT_VISIBLE_TESTS=1.');
  }
  const dir = options.env?.WEEKLIGHT_DATA_DIR;
  if (!dir || path.dirname(path.resolve(dir)) !== work) throw Error('Expected an isolated test profile under _work');
  const resourcePath = process.platform === 'darwin' ? '../Resources/app.asar' : 'resources/app.asar';
  const source = options.executablePath
    ? require('@electron/asar').extractFile(path.join(path.dirname(options.executablePath),resourcePath),'src/main.cjs').toString('utf8')
    : fs.readFileSync(path.resolve(__dirname, '../src/main.cjs'),'utf8');
  if (!source.includes("'--background-test'")) throw Error('Rebuild with background test support before running desktop tests.');
  const args = [...(options.args || [])];
  for (const flag of ['--hidden','--background-test','--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows','--disable-background-timer-throttling']) {
    if (!args.includes(flag)) args.push(flag);
  }
  return { ...options, args };
}
async function launch(options) {
  const config = backgroundOptions(options);
  const instance = await require('playwright')._electron.launch(config);
  if (!background) return instance;
  try {
    const initial = await instance.evaluate(({ app, BrowserWindow, Notification }) => {
      Notification.isSupported = () => false;
      const events = globalThis.__visibleTestWindows = [];
      const observe = window => {
        if (window.isVisible() || window.isFocused()) events.push('visible at launch');
        for (const name of ['show','focus']) window.on(name, () => events.push(name));
      };
      BrowserWindow.getAllWindows().forEach(observe);
      app.on('browser-window-created', (_event, window) => observe(window));
      return events;
    });
    assert.deepEqual(initial, [], 'A test window became visible at launch');
  } catch (error) {
    await instance.close();
    throw error;
  }
  const close = instance.close.bind(instance);
  instance.close = async () => {
    let events;
    try {
      events = await instance.evaluate(({ BrowserWindow }) => [
        ...globalThis.__visibleTestWindows,
        ...BrowserWindow.getAllWindows().filter(w => w.isVisible() || w.isFocused()).map(() => 'visible before close')
      ]);
    } finally { await close(); }
    assert.deepEqual(events, [], 'A background test presented or focused a window');
  };
  return instance;
}
// Playwright can wait indefinitely for a hidden page to be composited on
// Windows. Capture the Electron surface directly, without activating it.
async function capture(instance, page, output, selector) {
  const rect = await page.evaluate(async selector => {
    await document.fonts.ready;
    // The DOM may already show a dialog while the compositor still holds
    // the preceding frame. Wait for the paint before capturing its bounds.
    await new Promise(resolve => requestAnimationFrame(() =>
      requestAnimationFrame(() => setTimeout(resolve, 100))));

    if (!selector) return undefined;
    const el = document.querySelector(selector);
    if (!el) throw Error('Missing capture target: ' + selector);
    const b = el.getBoundingClientRect();
    const x = Math.max(0, Math.floor(b.left)), y = Math.max(0, Math.floor(b.top));
    const width = Math.min(innerWidth, Math.ceil(b.right)) - x;
    const height = Math.min(innerHeight, Math.ceil(b.bottom)) - y;
    if (width <= 0 || height <= 0) throw Error('Capture target is outside the viewport');
    return { x, y, width, height };
  }, selector);
  const frame = await instance.browserWindow(page);
  try {
    for (let i=0; i<3; i++) {
      const png = await frame.evaluate(async (w, rect) => {
        const surface = w.webContents;
        surface.invalidate();
        const image = await Promise.race([
          surface.capturePage(rect, { stayHidden:true }),
          new Promise(resolve => setTimeout(() => resolve(null), 4500).unref())
        ]);
        return image && !image.isEmpty() ? image.toPNG().toString('base64') : null;
      }, rect);
      if (png) {
        await fs.promises.writeFile(output, Buffer.from(png,'base64'));
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 140));
    }
    throw Error('No frame available for ' + output);
  } finally { await frame.dispose(); }
}
module.exports = { _electron: { launch, background, capture }, backgroundOptions };
