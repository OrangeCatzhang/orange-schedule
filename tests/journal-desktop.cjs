'use strict';
const { _electron: electron } = require('./electron.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { localDay } = require('../src/important-dates.js');
const { shift, illustration } = require('../src/journal-data.js');
const root = path.resolve(__dirname, '..');
const work = path.join(root,'_work');
const profile = path.join(work,'_verify_journal_'+randomUUID());
const shots = path.join(root,'outputs','verification','journal-'+require('../package.json').version);
const now = Date.now(), day = localDay(new Date(now));
const capture = process.env.WEEKLIGHT_JOURNAL_IMAGES === '1';
const errors = [];
let app, page;
const get = () => page.evaluate(()=>window.weeklight.get());
const nav = name => page.locator(`nav [data-view="${name}"]`).click();
const click = selector => page.locator(selector).click();
const until = (callback, arg) => page.waitForFunction(callback,arg);
function sample(en) {
  const text=(zh,english)=>en?english:zh;
  const task=(id,title,time,category,duration,notes='',done=false)=>({
    id,title,time,category,duration,notes,done,date:day,reminder:-1,priority:'normal',createdAt:now-1000,updatedAt:now
  });
  const tasks=[
    {...task('study',text('精听英语播客第 8 集','Listen to English podcast, ep. 8'),'08:30','study',45,'',true),actualMinutes:35},
    task('team',text('设计周会','Weekly design review'),'10:00','work',30,text('确认了首页的三个调整方向。','Agreed on three changes to the home page.'),true),
    {...task('research',text('整理用户访谈记录','Organize interview notes'),'14:00','work',90,text('按使用场景整理反馈，标出最常见的问题。','Group feedback by use case and highlight recurring issues.')),reminder:10,notifiedAt:now},
    task('walk',text('沿河散步','Walk along the river'),'17:30','life',30,text('带上相机，去看看今天的落日。','Bring the camera for sunset.')),
    {...task('book',text('读《乡土中国》第二章','Read chapter two of the sociology book'),'19:30','study',45,text('读完后用自己的话概括这一章。','Summarize the chapter in my own words.')),reminder:10,notifiedAt:now}
  ];
  for(const [i,n] of [35,25,60,40,65,30].entries()){
    tasks.push({...task('past'+i,text('英语听力','Listening practice'),'08:30','study',60,'',true),date:shift(day,i-6),actualMinutes:n});
  }
  for(const [i,title] of [text('走访社区图书馆','Visit the local library'),text('整理阅读笔记','Review reading notes'),
    text('提交设计方案','Submit design proposal'),text('周末徒步','Weekend hike'),text('学习小组讨论','Study group')].entries()){
    tasks.push({...task('next'+i,title,'15:00',['life','study','work','life','study'][i],60),date:shift(day,i+1)});
  }
  const notes=[
    {id:'audio',type:'study',title:text('英语听力里的弱读','Unstressed words in English'),body:text('一开始没听出 “a cup of tea” 里的 of。对照原文跟读三遍后，再听原速就清楚了。','I missed “of” in “a cup of tea.” After reading along three times, I could hear it at full speed.'),tags:[text('英语听力','Listening')],links:['study'],updated:now},
    {id:'books',type:'study',title:text('乡土社会与熟人关系','Community ties'),body:'Notes',tags:[text('阅读笔记','Reading')],links:[],updated:now-2*86400000},
    {id:'questions',type:'study',title:text('访谈提问的顺序','Interview questions'),body:'Notes',tags:[text('访谈方法','Research')],links:[],updated:now-4*86400000},
    {id:'legacy',type:'work',title:text('第一次看海','First trip to the coast'),body:text('傍晚第一次见到海，风里有盐的气味。','The sea breeze smelled of salt.'),tags:[text('日记','Journal')],links:['past0'],updated:now-6*86400000}
  ];
  const diaries=[
    [0,text('早上沿着湖边走了一圈，\n风一吹，树影就在水里摇晃。','A morning walk by the lake.\nThe trees swayed in the water.')],
    [-1,text('趁着天气好，把书搬到了阳台。坐到太阳落下，读了半本。','Read on the balcony until the sun went down.')],
    [-3,text('今天第一次不看字幕听完一段英文访谈。','I finished an interview without subtitles today.')]
  ].map(([offset,body])=>({date:shift(day,offset),body,cover:null,revision:randomUUID()}));
  return {version:1,tasks,notes,diaries,settings:{language:en?'en':'zh-CN',checkUpdates:false,popup:false,sound:false}};
}
async function start() {
  const env={...process.env,WEEKLIGHT_DATA_DIR:profile};
  delete env.ELECTRON_RUN_AS_NODE;
  const args=['--hidden','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9'];
  const exe=process.env.WEEKLIGHT_EXECUTABLE;
  app=await electron.launch(exe?{executablePath:path.resolve(exe),args,env}:{args:[root,...args],env});
  await app.context().route(/^https?:\/\//,route=>route.abort());
  page=await app.firstWindow();
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error') errors.push(e.text());});
  await page.waitForSelector('.month-grid');
  assert.equal(path.resolve((await get()).dataDir),profile);
}
async function stop() {
  if(app) {const current=app;app=null;await current.close();}
}
async function size(width,height) {
  const frame=await app.browserWindow(page);
  try {await frame.evaluate((w,size)=>w.setContentSize(...size),[width,height]);}
  finally {await frame.dispose();}
}
async function shot(file) {
  if (capture) {
    await page.mouse.move(0,0);
    await electron.capture(app,page,path.join(shots,file+'.png'));
  }
}
async function geometry(selectors) {
  const issues=await page.evaluate(selectors=>selectors.flatMap(s=>{
    const el=document.querySelector(s);
    if(!el||!el.getClientRects().length)return [s+' missing'];
    return el.scrollWidth>el.clientWidth+2?[s+' '+el.scrollWidth+'/'+el.clientWidth]:[];
  }),selectors);
  assert.deepEqual(issues,[]);
}
async function demo(en) {
  await fs.writeFile(path.join(profile,'plans.json'),JSON.stringify(sample(en)));
  await start();
  if (capture) await size(1390,858);
  const suffix=en?'-en':'';
  await shot('calendar'+suffix);
  await nav('today');
  await page.waitForSelector('#day-panel [data-scene]');
  assert.equal(await page.locator('.agenda-date').count(),7);
  assert.equal(await page.locator('#calendar .task-row').count(),5);
  assert.equal(await page.locator('#calendar .task-note').count(),4);
  assert.equal(await page.locator('#day-panel [data-scene]').getAttribute('data-scene'),String(illustration(day)));
  await shot('today'+suffix);
  await click('#day-panel [data-art]');
  assert.equal(await page.locator('.art-tile').count(),7);
  const images=await page.locator('.art-tile .painting').evaluateAll(nodes=>Promise.all(nodes.map(async n=>{
    const src=getComputedStyle(n,'::after').backgroundImage.match(/url\("(.+)"\)/)[1];
    const img=new Image();
    img.src=src;
    await img.decode();
    return src.split('/').pop();
  })));
  assert.deepEqual(images,Array.from({length:7},(_,i)=>i+'.svg'));
  await shot('covers'+suffix);
  await click('[data-close]');
  await click('.open-diary');
  assert.equal(await page.locator('#diary-body').inputValue(),sample(en).diaries[0].body);
  await shot('journal'+suffix);
  await nav('study');
  assert.equal(await page.locator('#study-rows form').count(),2);
  assert.equal(await page.locator('#study-chart strong').textContent(),'35');
  await shot('study'+suffix);
  await size(1050,720);
  for(const [name,selectors] of Object.entries({study:['.study-grid','.study-row'],diary:['#journal-content','.journal-find'],today:['.agenda-strip','.content-layout','.agenda-main']})){
    await nav(name);
    await geometry(['.workspace','.page-header','.sidebar',...selectors]);
    if(en) assert.doesNotMatch(await page.locator('.workspace').innerText(),/[\u4e00-\u9fff]/);
    await shot('compact-'+name+suffix);
  }
  await click('[data-review-note]');
  assert.equal(await page.locator('#task-form [name=category]').inputValue(),'study');
  assert.match(await page.locator('#task-form [name=title]').inputValue(),/复习|Review/);
  await page.keyboard.press('Escape');
  await nav('study-notes');
  await page.waitForSelector('[data-kb-type=study][aria-pressed=true]');
  assert.equal(await page.locator('[data-kb-id=legacy]').count(),0);
  await nav('diary');
  await click('#diary-index [data-open-note=legacy]');
  await page.waitForSelector('[data-kb-id=legacy][aria-current=true]');
  console.log('PASS bilingual dashboard, diary covers, linked notes and study chart',suffix||'zh');
}

async function changes() {
  await nav('today');
  const cover=(illustration(day)+1)%7;
  await click('#day-panel [data-art]');
  await click(`[data-cover="${cover}"]`);
  await page.waitForSelector(`#day-panel .scene${cover}`);
  await click('.open-diary');
  const first='One <em>day</em>\nA & B', second='A different day';
  await page.locator('#diary-body').fill(first);
  await click(`#diary-index [data-write="${shift(day,-1)}"]`);
  await page.locator('#diary-body').fill(second);
  await click('#diary-save');
  await page.waitForSelector('.agenda-strip');
  const entries=(await get()).diaries;
  assert.equal(entries.find(e=>e.date===day).body,first);
  assert.equal(entries.find(e=>e.date===day).cover,cover);
  assert.equal(entries.find(e=>e.date===shift(day,-1)).body,second);
  assert.equal(entries.find(e=>e.date===shift(day,-1)).cover,null);
  await nav('today');
  assert.equal(await page.locator('.excerpt em').count(),0);
  assert.equal(await page.locator('.excerpt').textContent(),first);
  await nav('study');
  const input=page.locator('.study-row[data-id=book] input');
  await input.fill('45');
  await click('.study-row[data-id=book] [type=submit]');
  await until(()=>document.querySelector('#study-chart strong').textContent==='80');
  assert.equal((await get()).tasks.find(t=>t.id==='book').actualMinutes,45);
  await click('#study-add');
  await page.locator('#task-form [name=title]').fill('A new log');
  await page.locator('#task-form [name=actualMinutes]').fill('25');
  await click('#task-form [type=submit]');
  await until(()=>document.querySelector('#study-chart strong').textContent==='105');
  await stop();
  await start();
  await nav('diary');
  assert.equal(await page.locator('#diary-body').inputValue(),first);
  await click('#diary-cover [data-art]');
  await click('[data-cover=auto]');
  await page.waitForSelector(`#diary-cover .scene${illustration(day)}`);
  await click('#diary-delete');
  await click('[data-cancel]');
  assert.equal(await page.locator('#diary-body').inputValue(),first);
  await click('#diary-delete');
  await click('[data-confirm]');
  await until(()=>document.querySelector('#diary-body').value==='');
  const result=await get();
  assert(!result.diaries.some(d=>d.date===day));
  assert.equal(result.diaries.find(d=>d.date===shift(day,-1)).body,second);
  const session = result.tasks.find(t=>t.title==='A new log');
  assert.equal(session.actualMinutes,25);
  assert.equal(session.done,true);
  assert.equal(session.reminder,-1);
  assert.equal(session.category,'study');
  await nav('study');
  await click('[data-study-step="1"]');
  await click('#study-add');
  assert.equal(await page.locator('#actual-field').isVisible(),false);
  assert.equal(await page.locator('#task-form [name=category]').isDisabled(),false);
  assert.equal(await page.locator('#task-form [name=category]').inputValue(),'study');
  await page.keyboard.press('Escape');
  console.log('PASS date-bound autosave, escaping, restart, reset, cancel, delete, actual minutes');
}
async function run() {
  await fs.mkdir(profile,{recursive:true});
  if(capture) await fs.mkdir(shots,{recursive:true});
  try {
    await demo(false);
    await stop();
    await demo(true);
    await changes();
    assert.deepEqual(errors,[]);
  } catch(err) {
    console.error(errors);
    if(capture && page && !page.isClosed()) await shot('failure').catch(()=>{});
    throw err;
  } finally {
    await stop();
    assert.equal(path.dirname(await fs.realpath(profile)),await fs.realpath(work));
    assert(path.basename(profile).startsWith('_verify_journal_'));
    assert(!(await fs.lstat(profile)).isSymbolicLink());
    await fs.rm(profile,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
