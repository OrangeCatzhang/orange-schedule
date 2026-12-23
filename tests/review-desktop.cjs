const { session,day } = require('./planning-session.cjs');
const { monday,addDays } = require('../src/weekly-review.js');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');

const thisWeek=monday(day(0));
const last=addDays(thisWeek,-7);
const on = n=>addDays(last,n);
const at = n=>+new Date(on(n)+'T11:30:00');
const task = (id,title,offset,category,duration,actualMinutes,done,extra={})=>({
  id,title,date:on(offset),category,time:'11:00',duration,reminder:-1,notes:'仅在本机查看',actualMinutes,done,
  ...(done?{completedAt:at(offset)}:{}),...extra
});
const seed={
  tasks:[
    task('a','整理发布记录',0,'work',90,65,true),
    task('b','英语阅读与复盘',1,'study',60,45,true),
    task('c','准备项目演示',2,'work',120,120,true),
    task('d','周末徒步',5,'life',120,110,true),
    task('e','图书馆还书',6,'life',30,undefined,false),
    task('f','整理课程笔记',3,'study',75,undefined,false,{endDate:on(4)}),
    task('g','跨周任务',4,'work',60,undefined,false,{endDate:on(9)}),
    task('h','核对会议资料',8,'work',45,undefined,false)
  ],
  notes:[{id:'n',type:'study',title:'学习方法',body:'私密笔记内容',tags:[],links:[],updated:at(2),createdAt:at(1)}],
  projects:[{id:'p',name:'冬季课程',description:'',taskIds:['a','c','f'],noteIds:['n']}]
};
session('review',seed,async({app,page,frame,checks,endpoint,calls,profile,read,capture,restart})=>{
  const loc=selector=>page.locator(selector);
  const weekly=()=>loc('[data-view=weekly]').click();
  const close=()=>page.keyboard.press('Escape');
  assert.equal((await read()).weeklyReviews.length,1);
  await loc('#weekly-badge').waitFor();
  await weekly();
  await loc('.review-overview').waitFor();
  assert.equal(await loc('#review-jump').inputValue(),last);
  assert.equal(await loc('.review-ring strong').textContent(),'67%');
  assert.equal(await loc('.review-task').count(),2);
  assert.equal(await loc('.review-project small').innerText(),'完成 2 / 3');
  assert.match(await loc('.review-metrics').innerText(),/5 小时 40 分钟/);
  assert.equal(await loc('#weekly-badge').isVisible(),false);
  assert.equal(calls.length,0);
  await frame.evaluate(w=>w.setSize(1430,940));
  await page.waitForFunction(()=>innerWidth>1360);
  await page.waitForTimeout(220);
  await capture('weekly-review');
  checks.push('Archive and unread badge on launch, due and actual time, project progress, no outbound requests');
  await loc('[data-review-tab=done]').click();
  assert.equal(await loc('.review-task').count(),4);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('zzzz');
  assert.equal(await loc('.review-task').count(),0);
  await loc('.review-search').fill('发布');
  assert.equal(await loc('.review-task').count(),1);
  await loc('.review-search').clear();
  await loc('[data-review-tab=pending]').click();
  await loc('.review-task').filter({hasText:'课程笔记'}).locator('.review-arrange').click();
  assert.equal(await loc('#task-form [name=date]').inputValue(),on(14));
  assert.equal(await loc('#task-form [name=endDate]').inputValue(),on(15));
  await close();
  assert.equal((await read()).tasks.find(t=>t.id==='f').date,on(3));
  await loc('.review-task').filter({hasText:'还书'}).locator('.review-arrange').click();
  await loc('#task-form [type=submit]').click();
  await loc('#editor').waitFor({state:'hidden'});
  assert.equal((await read()).tasks.find(t=>t.id==='e').date,on(14));
  assert.equal(await loc('.review-ring strong').textContent(),'67%');
  assert.match(await loc('.review-task-list').innerText(),/状态或日期已更新/);
  await loc('.review-recalculate').click();
  assert.match(await loc('.review-source').innerText(),/查看归档/);
  assert.equal(await loc('.review-ring strong').textContent(),'80%');
  await loc('.review-recalculate').click();
  checks.push('Keyboard filtering and moving a task through the editor, preserved span and immutable archived totals');
  await loc('#review-ai').click();
  assert.match(await loc('#review-ai-explain').innerText(),/尚未启用/);
  await loc('#generate-review').click();
  await loc('#ai-dialog').waitFor();
  assert.equal(await loc('#ai-form [name=weekly]').isChecked(),false);
  await loc('#ai-form [name=enabled]').check();
  await loc('#ai-form [name=provider]').selectOption('custom');
  await loc('#ai-form [name=endpoint]').fill(endpoint);
  await loc('#ai-form [name=model]').fill('review-test-model');
  await loc('#ai-form [name=weekly]').check();
  await loc('#ai-form [type=submit]').click();
  await loc('#ai-dialog').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(async () => (await window.weeklight.aiStatus()).weekly),true);
  assert.equal(calls.length,0);
  await loc('#review-ai').click();
  assert.match(await loc('#review-ai-explain').innerText(),/127.0.0.1/);
  assert.equal(calls.length,0);
  await loc('#generate-review').click();
  await loc('.review-model').waitFor();
  assert.equal(calls.length,1);
  const payload=JSON.parse(calls[0].messages[1].content);
  assert.equal(payload.totals.due,6);
  assert.equal(payload.totals.actual,340);
  for(const term of ['英语阅读','私密笔记','仅在本机','冬季课程','doneIds','pendingIds'])assert.ok(!JSON.stringify(calls).includes(term));
  checks.push('AI opt-in and consent, no retroactive automatic upload, only dates and aggregates sent to loopback');
  const exported=path.join(profile,'weekly.md');
  await app.evaluate(({dialog},target)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:target});},exported);
  await loc('#review-export').click();
  await loc('#toast').getByText('周报已导出').waitFor();
  const text=await fs.readFile(exported,'utf8');
  assert.match(text,/本周回顾 · 模拟模型生成的建议/);
  assert.match(text,/整理发布记录/);
  await loc('#review-save').click();
  await loc('#review-save').getByText('查看已存周报').waitFor();
  const saved=(await read()).notes.find(n=>n.reviewWeek===last);
  assert.equal(saved.links.length,6);
  assert.ok(saved.body.includes('英语阅读'));
  await loc('#review-save').click();
  await loc('#knowledge-content').waitFor();
  assert.equal((await read()).notes.length,2);
  checks.push('Real Markdown export, one linked notebook review per week without duplicate writes');
  await weekly();
  await loc('#review-current').click();
  assert.equal(await loc('#review-jump').inputValue(),thisWeek);
  assert.equal(await loc('#review-next').isDisabled(),true);
  assert.equal(await loc('.review-task').count(),2);
  await loc('#review-prev').click();
  await page.evaluate(async()=>{
    const api=window.weeklight;
    for (const [id,title] of [['e','Return library books'],['f','Organize course notes']]) {
      const task=(await api.get()).tasks.find(t=>t.id===id);
      await api.saveTask({...task,title});
    }
    await api.settings({language:'en'});
  });
  await frame.evaluate(w=>w.setSize(1050,720));
  await page.waitForFunction(()=>innerWidth<1100);
  await loc('#review-save').getByText('View saved review').waitFor();
  assert.ok(await loc('#weekly-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await loc('.workspace').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.equal(await loc('#page-title').textContent(),'Weekly review');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#toast')).opacity==='0');
  assert.ok(await loc('.sidebar-scroll .nav-item').evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth+1)));
  assert.ok(await loc('#settings-button').evaluate(node=>node.getBoundingClientRect().bottom<=innerHeight));
  await capture('weekly-review-en');
  const fresh=await restart();
  await fresh.page.locator('[data-view=weekly]').click();
  await fresh.page.locator('#review-last').click();
  assert.equal(await fresh.page.locator('.review-ring strong').innerText(),'67%');
  assert.equal((await read()).weeklyReviews.length,1);
  assert.equal((await read()).notes.filter(n=>n.reviewWeek===last).length,1);
  assert.equal(calls.length,1);
  checks.push('English minimum width layout, week navigation, saved note and aggregate archive after restart');
});
