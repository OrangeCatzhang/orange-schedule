const { _electron: electron } = require('./electron.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { localDay } = require('../src/important-dates.js');

const root = path.resolve(__dirname, '..');
const work = path.join(root, '_work');
const profile = path.join(work, 'dates-ui-' + randomUUID());
const output = path.join(root, 'outputs', 'verification');
const env = { ...process.env, WEEKLIGHT_DATA_DIR: profile };
delete env.ELECTRON_RUN_AS_NODE;
const executable = process.env.WEEKLIGHT_EXECUTABLE;
const errors = [], checks = [];
const now = new Date();
const day = n => localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
let app, page, widget, version;
const read = () => page.evaluate(() => window.weeklight.get());
const navigate = view => page.locator('[data-view="' + view + '"]').click();
const field = name => page.locator('#date-editor [name="' + name + '"]');
const submit = async () => {
  await page.locator('#date-editor [type=submit]').click();
  await page.locator('#date-editor').waitFor({ state:'detached' });
};
async function windowFor(suffix) {
  const deadline = Date.now() + 11500;
  while (Date.now() < deadline) {
    const target = app.windows().find(p => p.url().endsWith('/' + suffix));
    if (target) {
      target.on('pageerror', e => errors.push(e.message));
      target.setDefaultTimeout(6500);
      return target;
    }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  throw Error('Window not found: ' + suffix);
}
async function launch() {
  const args = ['--hidden','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9'];
  app = await electron.launch(executable ? { executablePath: path.resolve(executable), args, env } : { args:[root,...args], env });
  await app.evaluate(({ Notification, app, net }) => {
    Notification.isSupported = () => false;
    app.setLoginItemSettings = () => { throw Error('Startup writes blocked'); };
    net.fetch = () => { throw Error('Network blocked'); };
  });
  page = await windowFor('index.html');
  await page.waitForSelector('#calendar > *');
  version = await app.evaluate(({ app }) => app.getVersion());
  assert.equal(path.resolve((await read()).dataDir), profile);
  assert.equal((await read()).startupError, '');
  widget = await windowFor('widget.html');
  await widget.waitForFunction(() => !!document.querySelector('#widget-date').value);
}
async function capture(target, name) {
  const frame = await app.browserWindow(target);
  const png = await frame.evaluate(async w => (await w.capturePage()).toPNG().toString('base64'));
  await fs.writeFile(path.join(output, name + '-' + version + (executable ? '-packaged' : '') + '.png'), Buffer.from(png,'base64'));
}
async function run() {
  await launch();
  assert.equal((await read()).settings.widget.anchor, null);
  assert.equal(await widget.locator('#widget-date').inputValue(), day(0));
  await widget.locator('#widget-next').click();
  assert.equal(await widget.locator('#widget-date').inputValue(), day(1));
  assert.equal((await read()).settings.widget.anchor, null);
  await widget.locator('#widget-today').click();
  checks.push('1.4 fixed date migrates to today, browsing is temporary');
  const taskId = await page.evaluate(async date => {
    const result = await window.weeklight.saveTask({ title:'完成展览布置', date, time:'13:00', duration:60, category:'work', reminder:-1 }, 1);
    await window.weeklight.saveProject({ name:'冬季摄影展', taskIds:[result.tasks[0].id] });
    return result.tasks[0].id;
  }, day(0));
  const project = (await read()).projects[0];
  await navigate('projects');
  await page.locator('[data-kb-action=project-add-date]').click();
  assert.equal(await field('projectId').inputValue(), project.id);
  assert.equal(await field('kind').inputValue(), 'milestone');
  await field('title').fill('摄影展开幕');
  await field('date').fill(day(7));
  await field('taskId').selectOption(taskId);
  await page.locator('#date-editor [name=offset][value="3"]').check();
  await field('custom').fill('2，5');
  await page.locator('#date-editor [data-color=apricot]').check();
  await submit();
  const target = (await read()).importantDates[0];
  assert.deepEqual(target.offsets,[0,2,3,5]);
  assert.equal(target.taskId,taskId);
  assert.equal(target.projectId,project.id);
  await page.locator('.kb-link-row').filter({hasText:'摄影展开幕'}).waitFor();
  await widget.locator('#widget-dates-list button').filter({hasText:'还有 7 天'}).waitFor();
  await widget.locator('#widget-dates-list button').first().click();
  await page.locator('#date-editor').waitFor();
  assert.equal(await field('title').inputValue(),'摄影展开幕');
  await page.keyboard.press('Escape');
  await page.locator('#date-editor').waitFor({state:'detached'});
  checks.push('Project creation path, multiple leads, linked task and desktop navigation');
  await page.locator('#new-date').click();
  await field('kind').selectOption('birthday');
  assert(await field('annual').isChecked());
  await field('date').fill(day(2));
  await field('title').fill('家人生日');
  await page.locator('#date-editor [data-color=rose]').check();
  await submit();
  await page.evaluate(async dates => {
    for(const entry of dates) await window.weeklight.saveImportantDate(entry);
  }, [
    { title:'英语考试', kind:'countdown', date:day(24), color:'blue', offsets:[1,7] },
    { title:'第一次旅行', kind:'anniversary', direction:'since', date:day(-125), color:'lilac', offsets:[] },
    { title:'完成年度读书计划', kind:'countdown', date:day(12), color:'sage', icon:'book', offsets:[0,1] }
  ]);
  await page.waitForFunction(() => document.querySelectorAll('.date-card').length === 5);
  assert.equal(await widget.locator('#widget-dates-list button').count(),3);
  await capture(page, 'important-dates');
  await capture(widget,'widget-dates');
  await page.locator('[data-date-kind=birthday]').click();
  assert.equal(await page.locator('.date-card').count(),1);
  await page.locator('[data-date-kind=all]').click();
  await page.locator('#dates-search').fill('冬季摄影展');
  assert.equal(await page.locator('.date-card').count(),1);
  await navigate('calendar');
  await widget.locator('#widget-dates-more').click();
  await page.locator('#dates-content').waitFor();
  assert.equal(await page.locator('.date-card').count(),5);
  assert.equal(await page.locator('#dates-search').inputValue(),'');
  assert.equal(await page.locator('#date-editor').count(),0);
  await navigate('calendar');
  await page.locator('#jump-date').fill(day(7));
  await page.locator('#jump-date').dispatchEvent('change');
  await page.locator('#calendar [data-important-id="' + target.id + '"]').waitFor();
  await page.locator('[data-mode=week]').click();
  await page.locator('.week-dates [data-important-id="' + target.id + '"]').click();
  await field('title').fill('摄影展开幕日');
  await submit();
  assert.equal((await read()).importantDates[0].title,'摄影展开幕日');
  checks.push('Natural-month and weekly calendar links, birthday defaults, search, top three dates');
  await page.evaluate(async id => {
    const api = window.weeklight;
    await api.toggleTask(id);
    await api.moveTask(id, '2030-05-06');
  },taskId);
  const saved = await read();
  assert(saved.tasks[0].completedAt);
  assert.deepEqual(saved.taskEvents.map(item=>item.kind),['complete','move']);
  await page.evaluate(() => window.weeklight.settings({language:'en'}));
  await navigate('dates');
  const win = await app.browserWindow(page);
  await win.evaluate(w => w.setSize(1050,720));
  assert.equal(await page.locator('#page-title').textContent(),'Important dates');
  await page.locator('#new-date').click();
  const dimensions = await page.evaluate(() => ['.workspace','#dates-content','#date-editor'].map(selector => {
    const element = document.querySelector(selector);
    return [selector,element.clientWidth,element.scrollWidth];
  }));
  assert(dimensions.every(([,width,scroll])=>width>0&&scroll<=width+1),JSON.stringify(dimensions));
  await capture(page,'important-editor-en');
  await page.keyboard.press('Escape');
  await page.locator('#date-editor').waitFor({state:'detached'});
  checks.push('Completion, rescheduling, English editor at minimum width and cancellation');
  const alert = await page.evaluate(async date => {
    const now = new Date();
    const time = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
    const next = await window.weeklight.saveImportantDate({title:'Today reminder',date,time,offsets:[0]});
    return next.importantDates.at(-1);
  },day(0));
  const popup = await windowFor('reminder.html');
  await popup.locator('[data-date-dismiss]').waitFor();
  await navigate('inbox');
  await page.locator('[data-dismiss-date]').waitFor();
  await popup.locator('[data-date-dismiss]').click();
  await page.waitForFunction(()=>document.querySelector('#reminder-count').textContent==='0');
  await app.evaluate(({powerMonitor})=>powerMonitor.emit('resume'));
  await page.waitForTimeout(1700);
  assert.equal((await read()).history.filter(h => h.importantDateId === alert.id).length,1);
  await popup.close();
  checks.push('Due date reminder, popup and inbox dismissal, no duplicate after resume');
  await widget.locator('#widget-next').click();
  await widget.locator('#quick-form [name=title]').fill('Draft');
  await widget.locator('#quick-form [name=date]').fill(day(5));
  await widget.clock.setFixedTime(new Date(day(2)+'T09:30:00'));
  await app.evaluate(({powerMonitor})=>powerMonitor.emit('resume'));
  await widget.waitForFunction(date=>document.querySelector('#widget-date').value===date,day(2));
  assert.equal(await widget.locator('#quick-form [name=date]').inputValue(),day(5));
  await widget.locator('#pin-date').click();
  await widget.waitForFunction(()=>document.querySelector('#pin-date').getAttribute('aria-pressed')==='true');
  await widget.clock.setFixedTime(new Date(day(3)+'T10:00:00'));
  await app.evaluate(({powerMonitor})=>powerMonitor.emit('resume'));
  assert.equal(await widget.locator('#widget-date').inputValue(),day(2));
  await app.close();
  app=null;
  await launch();
  assert.equal((await read()).settings.widget.anchor,day(2));
  assert.equal(await widget.locator('#widget-date').inputValue(),day(2));
  await widget.locator('#widget-today').click();
  await widget.waitForFunction(date=>document.querySelector('#widget-date').value===date,day(0));
  checks.push('Resume across midnight, preserve explicit draft date and restore explicit pin after restart');
  await navigate('dates');
  await page.locator('[data-date-id="'+target.id+'"]').click();
  await page.locator('#delete-date').click();
  await page.locator('.date-confirm .danger-button').click();
  await page.locator('#date-editor').waitFor({state:'detached'});
  const final = await read();
  assert(!final.importantDates.some(item=>item.id===target.id));
  assert(final.tasks.some(t=>t.id===taskId)&&final.projects.some(p=>p.id===project.id));
  assert.equal(final.importantDates.length,5);
  assert.deepEqual(errors,[]);
  checks.push('Explicit deletion leaves linked plan and project intact');
}
(async()=>{
  await fs.mkdir(profile,{recursive:true});
  await fs.mkdir(output,{recursive:true});
  await fs.writeFile(path.join(profile,'plans.json'), JSON.stringify({version:1,tasks:[],settings:{
    popup:true,sound:false,checkUpdates:false,language:'zh-CN',widget:{enabled:true,anchor:'2026-10-14'}
  }}));
  let failure;
  try { await run(); }
  catch (error) { failure=error; console.error(error); }
  finally {
    if(app) await app.close();
    const report={version,checks,errors,failure:failure?.message||null};
    console.log(JSON.stringify(report));
    await fs.writeFile(path.join(output,'important-dates-'+version+(executable?'-packaged':'')+'.json'),JSON.stringify(report,null,2));
    assert.equal(path.dirname(await fs.realpath(profile)),await fs.realpath(work));
    assert(path.basename(profile).startsWith('dates-ui-'));
    assert(!(await fs.lstat(profile)).isSymbolicLink());
    await fs.rm(profile,{recursive:true,force:true});
  }
  if(failure) process.exitCode=1;
})();
