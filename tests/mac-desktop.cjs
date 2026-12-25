// Runs on each architecture, using an isolated, hidden copy of the packaged app.
const assert = require('node:assert/strict');
const {session} = require('./planning-session.cjs');
const {version} = require('../package.json');

if (process.platform !== 'darwin' || !process.env.WEEKLIGHT_EXECUTABLE) {
  throw new Error('Set WEEKLIGHT_EXECUTABLE to the packaged macOS executable.');
}
session('mac-desktop',{},async ({app,page,read,checks,restart})=>{
  const state = await read();
  assert.equal(state.platform,'darwin');
  assert.equal(state.packaged,true);
  const identity = await app.evaluate(({Menu,app}) => {
    const menu = Menu.getApplicationMenu();
    return {
      arch:process.arch, version:app.getVersion(),
      shortcuts:['new-task','settings'].map(id=>menu.getMenuItemById(id).accelerator),
      hasEdit:menu.items.some(item=>item.role?.toLowerCase()==='editmenu'||item.label==='编辑')
    };
  });
  assert.equal(identity.arch,process.arch);
  assert.equal(identity.version,version);
  assert.deepEqual(identity.shortcuts,['Cmd+N','Cmd+,']);
  assert(identity.hasEdit);
  const click = id=>app.evaluate(({Menu},key)=>Menu.getApplicationMenu().getMenuItemById(key).click(),id);
  await click('new-task');
  await page.waitForSelector('#editor[open]');
  const form = page.locator('#task-form');
  await form.locator('[name=title]').fill('Mac smoke test');
  await form.locator('[name=duration]').selectOption('45');
  await form.locator('[name=reminder]').selectOption('-1');
  await click('settings');
  assert.equal(await page.locator('#settings-dialog[open]').count(),0);
  await form.locator('[type=submit]').click();
  await page.waitForFunction(()=>!document.querySelector('#editor').open);
  assert.equal((await read()).tasks[0].duration,45);
  checks.push('Native menu, editing, safe commands and 45-minute task');
  await click('settings');
  await page.waitForSelector('#settings-dialog[open]');
  assert((await page.locator('#startup-hint').textContent()).includes('Mac'));
  assert(!/Windows/i.test(await page.locator('#settings-dialog').innerText()));
  await page.locator('#settings-dialog .close-dialog').first().click();
  await page.evaluate(()=>window.weeklight.settings({language:'en'}));
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(await app.evaluate(({Menu})=>Menu.getApplicationMenu().getMenuItemById('new-task').label),'New task');
  checks.push('Bilingual native menu and Mac settings');
  const opened=app.waitForEvent('window');
  await click('open-widget');
  const widget=await opened;
  await widget.waitForSelector('#widget-title');
  await widget.evaluate(()=>window.weeklight.widgetSettings({mode:'week'}));
  assert.equal((await read()).settings.widget.mode,'week');
  const id=(await read()).tasks[0].id;
  await widget.evaluate(id=>window.weeklight.toggleTask(id),id);
  assert.equal((await read()).tasks[0].done,true);
  await widget.evaluate(()=>window.weeklight.closeWidget());
  checks.push('Desktop widget and calendar share task state');
  await restart();
  const after=await read();
  assert.equal(after.settings.language,'en');
  assert.equal(after.tasks[0].duration,45);
  assert.equal(after.tasks[0].done,true);
  assert.equal(after.settings.widget.mode,'week');
  checks.push('App restart preserves language, task and widget');
}).catch(e=>{console.error(e);process.exitCode=1});
