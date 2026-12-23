const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseRequest } = require('../src/assistant-parser.cjs');
const { validateIntent, createAssistant, findMatches } = require('../src/assistant.cjs');
const { cleanTask, makeSeries } = require('../src/core.cjs');
const today = '2026-12-23';
const now = () => new Date(today + 'T10:00:00').getTime();
const parse = query => validateIntent(parseRequest(query, today), today);
const base = { title:'英语学习', date:'2026-12-24', time:'15:00', duration:60, reminder:10, category:'study' };
function fixture() {
  return {
    tasks:[
      { ...base, id:'a' }, { ...base, id:'b', time:'09:30' },
      { ...base, id:'c', date:'2026-12-21', endDate:'2026-12-25', title:'写报告', notes:'英语学习', category:'work' },
      { ...base, id:'d', date:'2026-12-28', title:'健身', category:'life' },
      { ...base, id:'e', date:'2026-12-30', title:'健身', category:'life', done:true }
    ],
    importantDates:[{ id:'birthday', title:'小王生日', annual:true, date:'1993-12-26', kind:'birthday' }],
    notes:[{ id:'note', title:'课程', type:'study', body:'阅读计划', tags:['单词'], links:['a','b'], updated:now() }],
    projects:[{ id:'project', name:'外语', taskIds:['a','b'], noteIds:['note'] }],
    history:[{ taskId:'a' }, { taskId:'d' }]
  };
}
test('offline Chinese and English instructions preserve time, duration, reminders and title',()=>{
  assert.deepEqual(parse('明天下午三点安排英语学习'),{action:'create',...base});
  assert.deepEqual(parse('帮我明天下午三点安排英语学习，学习两个小时，提前十分钟提醒'),{action:'create',...base,duration:120});
  assert.deepEqual(parse('schedule English class tomorrow at 3 pm for 2 hours'),{action:'create',...base,title:'English class',duration:120});
  assert.equal(parse('安排明天中午十二点半吃饭').time,'12:30');
  assert.equal(parse('明天下午三点到五点写报告').duration,120);
  assert.equal(parse('明天下午三点英语学习持续一个半小时').duration,90);
  assert.equal(parse('明天下午3:30安排阅读45分钟，提前15分钟提醒').duration,45);
  assert.equal(parse('明天下午3:30安排阅读45分钟，提前15分钟提醒').reminder,15);
  assert.equal(parse('今晚八点健身').time,'20:00');
  assert.equal(parse('明天起每天晚上八点读书半小时').title,'读书');
});
test('time ranges, relative days, part-of-day filters and shifting across midnight retain context',async()=>{
  assert.equal(parse('本周安排').action,'search');
  assert.equal(parse('明天下午三点新建计划：英语学习').title,'英语学习');
  assert.equal(parse('安排明天下午3点到5点开组会').duration,120);
  assert.equal(parse('明天上午九点到十点开会，提前半小时提醒').reminder,30);
  assert.equal(parse('三天后下午五点健身').date,'2026-12-26');
  assert.equal(parse('小王的生日还有多少天').query,'小王');
  assert.equal(parse('查找未来三天的计划').to,'2026-12-25');
  assert.throws(()=>parse('帮我下周安排开会'),/具体日期/);
  const state=fixture();
  const service=createAssistant({now});
  const match=await service.request(()=>state,'删除明天下午的英语学习');
  assert.deepEqual(match.matches.map(m=>m.id),['a']);
  const changed=await service.request(()=>state,'把明天下午的英语学习往后推十个小时');
  assert.deepEqual(changed.matches[0].draft,{date:'2026-12-25',time:'01:00'});
  const earlier=await service.request(()=>state,'把明天上午的英语学习提前半小时');
  assert.deepEqual(earlier.matches[0].draft,{date:'2026-12-24',time:'09:00'});
});
test('weekly calendar repeats honor a calendar-month end, daily and workday limits and spans remain distinct',()=>{
  const draft = parse('每周一上午九点开组会，持续三个月');
  assert.equal(draft.date,'2026-12-28');
  assert.equal(draft.until,'2027-03-27');
  const tasks = makeSeries(cleanTask(draft),{frequency:draft.repeat,until:draft.until});
  assert.equal(tasks.length,13);
  assert.equal(tasks.at(-1).date,'2027-03-22');
  assert.ok(tasks.every((t,i)=>t.seriesIndex===i && t.seriesId===tasks[0].seriesId));
  const span = parse('下周一到下周五安排出差');
  assert.equal(span.date,'2026-12-28');
  assert.equal(span.endDate,'2027-01-01');
  assert.equal(span.repeat,undefined);
  assert.equal(parse('每个工作日上午八点半背单词，连续四周').repeat,'weekdays');
  const daily = parse('每天九点跑步，持续到12月31日');
  assert.equal(daily.date,today);
  assert.equal(daily.until,'2026-12-31');
  assert.equal(daily.endDate,undefined);
});
test('date drafts support next year, leap day and annual defaults without allowing impossible dates or hours',()=>{
  assert.equal(parse('帮我设置明年六月十五日考试倒计时').date,'2027-06-15');
  assert.equal(parse('2月29日妈妈生日').date,'2028-02-29');
  const birthday = parse('2027年2月28日妈妈生日，提前七天提醒');
  assert.deepEqual(birthday.offsets,[0,7]);
  assert.equal(birthday.annual,true);
  assert.equal(birthday.title,'妈妈生日');
  assert.throws(()=>parse('2月30日妈妈生日'),/有效日期/);
  assert.throws(()=>parse('明天25:30开会'),/有效时间/);
  assert.throws(()=>parse('明天九点开会提前十二分钟提醒'),/提醒/);
  assert.throws(()=>parse('设置考试倒计时'),/哪一天/);
});
test('search crosses views and supports note text, tags, project links, recurring dates, status and overlapping tasks',()=>{
  const search = input => findMatches(fixture(),parse(input),today).map(m=>m.id).sort();
  assert.deepEqual(search('查找所有计划'),['a','b','c','d','e']);
  assert.deepEqual(search('查找明天的英语学习'),['a','b','c']);
  assert.deepEqual(search('把这周的学习笔记找出来'),['note']);
  assert.deepEqual(search('查找外语'),['a','b','note','project']);
  assert.deepEqual(search('单词'),['note']);
  assert.deepEqual(search('最近一个月有哪些工作没有完成'),['c']);
  assert.deepEqual(search('小王的生日还有几天'),['birthday']);
  assert.deepEqual(search('查询我昨天到今天的所有安排'),['c']);
  assert.deepEqual(search('Find pending tasks next week'),['d']);
});
test('move proposals preserve a multi-day duration and leave state unchanged',async()=>{
  const state = fixture(), original = structuredClone(state);
  const service = createAssistant({now});
  const r = await service.request(()=>state,'把明天的英语学习改到晚上八点');
  assert.deepEqual(r.matches.map(m=>m.id),['b','a']);
  assert.ok(r.matches.every(m=>m.draft.time==='20:00'));
  const moved = await service.request(()=>state,'把写报告改到下周一上午十点');
  assert.deepEqual(moved.matches[0].draft,{date:'2026-12-28',endDate:'2027-01-01',time:'10:00'});
  assert.deepEqual(state,original);
});
test('destructive operations match titles only and require a one-time preview, explicit subset and unchanged data',async()=>{
  const state = fixture(), service = createAssistant({now});
  await assert.rejects(service.request(()=>state,'删除所有计划'),/指明/);
  const preview = () => service.request(()=>state,'删除明天的英语学习');
  const a = await preview();
  assert.deepEqual(a.matches.map(m=>m.id),['b','a']);
  assert.throws(()=>service.apply(state,a.token,['c']),/预览/);
  const b = await preview();
  state.tasks[1].title = '变更';
  assert.throws(()=>service.apply(state,b.token,['a','b']),/预览/);
  assert.equal(state.tasks.length,5);
  const c = await preview();
  service.apply(state,c.token,['a']);
  assert.deepEqual(state.notes[0].links,['b']);
  assert.deepEqual(state.projects[0].taskIds,['b']);
  assert.deepEqual(state.history,[{taskId:'d'}]);
  assert.throws(()=>service.apply(state,c.token,['a']),/预览/);
});
test('completion is explicitly confirmed and expired previews cannot apply',async()=>{
  let time = now();
  const state = fixture(), service = createAssistant({now:()=>time});
  const r = await service.request(()=>state,'把明天的英语学习标记为已完成');
  assert.equal(r.action,'complete');
  assert.equal(r.matches.length,2);
  service.apply(state,r.token,['a']);
  assert.equal(state.tasks[0].done,true);
  assert.equal(state.history[0].dismissed,true);
  const d = await service.request(()=>state,'删除下周所有健身安排');
  assert.equal(d.matches.length,2);
  time += 601000;
  assert.throws(()=>service.apply(state,d.token,['d']),/预览/);
});
test('an offline follow-up changes only the current unsaved draft, preserving span and weekly interval',async()=>{
  const state = fixture(), service = createAssistant({now});
  const request = (text,previous)=>service.request(()=>state,text,false,previous);
  const original = await request('下周一到下周五安排出差');
  const revised = await request('改到明天下午四点',original);
  assert.equal(revised.draft.date,'2026-12-24');
  assert.equal(revised.draft.endDate,'2026-12-28');
  assert.equal(revised.draft.time,'16:00');
  const weekly = await request('Team meeting every Monday at 9 am for 3 months');
  assert.equal(weekly.draft.title,'Team meeting');
  assert.equal(weekly.draft.repeat,'weekly');
  assert.equal(weekly.draft.until,'2027-03-27');
  assert.equal((await request('Move it to 4 pm',weekly)).draft.time,'16:00');
  await assert.rejects(request('改到明天下午四点'),/指明/);
  assert.deepEqual(state,fixture());
});
test('the model only supplies validated intent and never sees calendar data or chooses a record ID',async()=>{
  const state = fixture();
  const sent = [];
  const service = createAssistant({now,interpret:async (...args)=>{sent.push(args);return { action:'delete',query:'健身' };}});
  await service.request(()=>state,'查找英语学习');
  assert.equal(sent.length,0);
  const r = await service.request(()=>state,'删掉健身',true);
  assert.equal(sent.length,1);
  assert.ok(!JSON.stringify(sent).includes('英语学习'));
  assert.equal(r.matches.length,2);
  assert.equal(state.tasks.length,5);
  for (const intent of [null, {action:'delete'}, {action:'search',id:'d'}, {action:'create',title:'abc',time:'bad'},
    {action:'move',query:'英语',title:'a',code:'unsafe'}, {action:'create',title:'abc',date:'2026-11-31'},
    {action:'delete',query:'健身',scope:'notes'}, {action:'delete',query:{}}, {action:'save'}]) {
    assert.throws(()=>validateIntent(intent,today));
  }
});
