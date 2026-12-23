const assert = require('node:assert/strict');
const { session, day } = require('./planning-session.cjs');
const { monday, addDays } = require('../src/weekly-review.js');

const week = addDays(monday(day(0)), -7);
const date = n => addDays(week, n);
const stamp = n => +new Date(date(n) + 'T11:30:00');
const task = (id, title, notes, n, fields = {}) => ({
  id, title, notes, date:date(n), time:'10:00', category:'work', duration:60, reminder:-1, done:false, ...fields
});
const note = (id, title, body, n, links = [], fields = {}) => ({
  id, title, body, links, tags:['未勾选的笔记标签'], type:'work', createdAt:stamp(n), updated:stamp(4), ...fields
});
const a = task('a', '整理访谈录音', '先转录第一段对话', 1);
const b = task('task_internal_id', '设计课程大纲', '把案例拆成两节课', 3, {
  done:true, completedAt:stamp(3), actualMinutes:90
});
const outside = task('other_task', '准备下一期展览', '联系展馆负责人', 8);
const linked = note('old_link', '访谈提纲', '优先核对第三个问题', -5, [a.id]);
const shared = note('note_internal_id', '课程设计方法', '每节课只介绍一个概念', -3, [a.id,b.id]);
const both = note('n', '课堂问卷', '学员希望增加练习时间', 2, [b.id]);
const fresh = note('recent_note', '阅读心得', '将纸质摘录整理成卡片', 4);
const unrelated = note('unrelated_note', '往期教学档案', '只通过项目关联', -2, [outside.id]);
const savedReport = note('saved_report', '已保存的上周周报', '保存在记录本中的旧总结', 4, [b.id], {reviewWeek:week});
const projects = [
  {id:'interview', name:'用户调研', taskIds:[a.id], noteIds:[], description:'访谈录音保存路径'},
  {id:'project_internal_id', name:'春季工作坊', taskIds:[b.id], noteIds:[unrelated.id], description:'内部讨论草案'},
  {id:'other_project', name:'城市影展', taskIds:[outside.id], noteIds:[], description:''}
];
const seed = {tasks:[a,b,outside], projects, notes:[linked,shared,both,fresh,unrelated,savedReport]};
const focus = '我常低估备课时间。请给出下周能试的两个改进办法。';
const fields = {
  titles:[a.title,b.title], remarks:[a.notes,b.notes], projects:[projects[0].name,projects[1].name],
  notes:[linked.title,linked.body,shared.title,shared.body,both.title,both.body],
  weekNotes:[both.title,both.body,fresh.title,fresh.body]
};
const optional = [...new Set([...Object.values(fields).flat(),focus])];
const forbidden = [
  outside.title,outside.notes,unrelated.title,unrelated.body,savedReport.title,savedReport.body,
  projects[0].description,projects[1].description,projects[2].name,shared.tags[0],
  b.id,shared.id,projects[1].id,'doneIds','pendingIds'
];

session('review-sharing',seed,async ({page,frame,capture,checks,calls,endpoint,read})=>{
  const loc = selector => page.locator(selector);
  const box = name => loc('#review-share-'+name);
  const open = async () => {
    await loc('#review-ai').click();
    await loc('#review-consent').waitFor();
    for (const name of Object.keys(fields)) assert.equal(await box(name).isChecked(),false,name);
    assert.equal(await loc('#review-focus').inputValue(),'');
  };
  // Preview updates can cross an IPC boundary. Wait for the new snapshot
  // before comparing it to the actual message received on loopback.
  const preview = async included => {
    const excluded = optional.filter(word=>!included.includes(word));
    await page.waitForFunction(({included,excluded})=>{
      const text = document.querySelector('#review-payload')?.textContent;
      return text && included.every(s=>text.includes(s)) && excluded.every(s=>!text.includes(s));
    },{included,excluded});
    const raw = await loc('#review-payload').textContent();
    for (const word of forbidden) assert.ok(!raw.includes(word),'Unexpected preview content: '+word);
    return JSON.parse(raw);
  };
  const cancel = async () => {
    await page.keyboard.press('Escape');
    await loc('#review-consent').waitFor({state:'hidden'});
  };
  await page.evaluate(endpoint=>window.weeklight.saveAI({
    provider:'custom', model:'review-demo', endpoint, enabled:true, key:'', weekly:false
  }),endpoint);
  await loc('[data-view=weekly]').click();
  await loc('#review-last').click();
  assert.equal(await loc('#review-jump').inputValue(),week);
  await open();
  const totals = await preview([]);
  await loc('#review-prompts button').first().click();
  const prompt = await loc('#review-focus').inputValue();
  assert.match(prompt,/下周/);
  assert.equal((await preview([prompt])).focus,prompt);
  assert.match(await loc('#review-preview').innerText(),/上面的问题/);
  await loc('#review-focus').clear();
  for (const [field,words] of Object.entries(fields)) {
    await box(field).check();
    await preview(words);
    await box(field).uncheck();
    assert.deepEqual(await preview([]),totals);
  }
  await loc('#review-focus').fill(focus);
  await preview([focus]);
  await box('remarks').check();
  await preview([...fields.remarks,focus]);
  await cancel();
  assert.equal(calls.length,0);
  checks.push('Every field and custom question can be selected independently. Previewing and cancelling send nothing.');

  await open();
  assert.deepEqual(await preview([]),totals);
  for (const name of Object.keys(fields)) await box(name).check();
  await loc('#review-focus').fill(focus);
  const full = JSON.stringify(await preview(optional));
  for (const item of [shared,both]) assert.equal(full.split(item.body).length,2,'Duplicate note: '+item.title);
  const fits = () => loc('#review-consent').evaluate(el=>el.scrollWidth<=el.clientWidth+1 &&
    el.scrollHeight<=el.clientHeight+1 && document.querySelector('#generate-review').getBoundingClientRect().bottom<innerHeight);
  assert.ok(await fits(), 'Keep the send button visible while scrolling the preview');
  await capture('review-sharing');
  await loc('#review-raw').click();
  assert.ok(await loc('#review-payload').isVisible());
  assert.ok(await fits(), 'JSON must scroll inside the preview');
  await loc('#review-raw').click();
  await loc('#review-preview [data-omit-task="a"]').click();
  const retained = [b.title,b.notes,projects[1].name,shared.title,shared.body,fresh.title,fresh.body,focus];
  await preview([...retained,both.title,both.body]);
  await loc('#review-preview [data-omit-note="n"]').click();
  const expected = await preview(retained);
  await loc('#review-restore').click();
  assert.equal(JSON.stringify(await preview(optional)),full);
  await loc('#review-preview [data-omit-task="a"]').click();
  await loc('#review-preview [data-omit-note="n"]').click();
  assert.deepEqual(await preview(retained),expected);
  assert.equal(calls.length,0);
  await loc('#generate-review').click();
  await loc('#review-consent').waitFor({state:'hidden'});
  await loc('.review-model').waitFor();
  assert.equal(calls.length,1);
  assert.match(await loc('.review-model h3').innerText(),/行动建议/);
  assert.deepEqual(JSON.parse(calls[0].messages[1].content),expected);
  const sent = JSON.stringify(calls[0]);
  for (const word of [...forbidden,...optional.filter(s=>!retained.includes(s))]) {
    assert.ok(!sent.includes(word),'Unexpected request content: '+word);
  }
  const state = await read();
  assert.ok(!JSON.stringify(state.weeklyReviews).includes(focus));
  assert.equal(state.notes.length,seed.notes.length);
  assert.equal(state.tasks.length,seed.tasks.length);
  checks.push('Shared notes deduplicate. Excluding a task removes its unique project and notes. The submitted data matches the preview.');

  await open();
  assert.deepEqual(await preview([]),totals);
  await box('titles').check();
  await page.evaluate(async id=>{
    const api=window.weeklight;
    const task=(await api.get()).tasks.find(t=>t.id===id);
    await api.saveTask({...task,title:'Unconfirmed change'});
  },b.id);
  await loc('#generate-review').click();
  await loc('#review-error').waitFor();
  assert.match(await loc('#review-error').innerText(),/重新确认预览/);
  assert.equal(calls.length,1);
  assert.equal(await loc('.review-model').count(),0);
  checks.push('A stale preview is rejected before delivery and a stale detailed summary is hidden.');
  await page.evaluate(async id=>{
    const api=window.weeklight;
    const task=(await api.get()).tasks.find(t=>t.id===id);
    await api.saveTask({...task,title:'Design a workshop',notes:'Split the case study into two lessons.'});
    await api.settings({language:'en'});
  },b.id);
  await frame.evaluate(w=>w.setSize(1050,720));
  await page.waitForFunction(()=>innerWidth<1100 && document.documentElement.lang==='en');
  await open();
  await box('titles').check();
  await box('remarks').check();
  await loc('#review-preview [data-omit-task="a"]').click();
  const question = 'How can I estimate preparation time more accurately?';
  await loc('#review-focus').fill(question);
  await preview(['Design a workshop','Split the case study into two lessons.',question]);
  assert.ok(await fits(),'Fit the English dialog and send button at minimum width');
  await capture('review-sharing-en');
  await cancel();
  assert.equal(calls.length,1);
  checks.push('Sending resets all sharing options. Narrow English dialog fits and cancellation does not make another request.');
});
