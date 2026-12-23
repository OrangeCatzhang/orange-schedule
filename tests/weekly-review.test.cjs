const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateState, mergeBackup, serializeState } = require('../src/core.cjs');
const { saveNote } = require('../src/knowledge-model.cjs');
const { createWeeklyService } = require('../src/weekly-service.cjs');
const weekly = require('../src/weekly-review.js');
const week = '2026-12-28';
const at = day => +new Date(day+'T15:00:00');
const dates = n => weekly.addDays(week,n);
const draft = {title:'private task',notes:'private body',category:'work',duration:60,time:'13:00',reminder:-1};
const task = (id, offset, fields={})=>({...draft,id,date:dates(offset),...fields});
function example() {
  const state=validateState({version:1,tasks:[
    task('span',-3,{endDate:dates(2),done:true,completedAt:at(dates(2)),actualMinutes:40}),
    task('pending',3,{category:'study',duration:90}),
    task('old',6,{category:'life',duration:30,done:true,actualMinutes:0}),
    task('carry',0,{endDate:dates(9)}),
    task('future',12,{done:true,completedAt:at(dates(3))}),
    task('earlier',-4),
    task('later',2,{createdAt:at(dates(8))})
  ],projects:[{id:'p',name:'private project',description:'test',noteIds:[],taskIds:['span','pending']},
    {id:'p2',name:'second',description:'test',noteIds:[],taskIds:['span']}],
    notes:[{id:'n',type:'study',title:'private note',body:'sample',updated:at(week),createdAt:at(week),links:[],tags:[]},
      {id:'n2',type:'work',title:'old',body:'sample',updated:at(week),links:[],tags:[]}]});
  function event(kind,id,offset,other={}) {
    const item=state.tasks.find(t=>t.id===id);
    return {id:'event'+state.taskEvents.length,taskId:id,kind,at:at(dates(offset)),day:dates(offset),start:item.date,end:item.endDate||item.date,time:item.time,...other};
  }
  state.taskEvents.push(event('complete','span',1));
  state.taskEvents.push(event('reopen','span',1));
  state.taskEvents.push(event('complete','span',2));
  state.taskEvents.push(event('complete','future',3,{bulk:true}));
  state.taskEvents.push(event('move','pending',3,{before:{start:dates(1),end:dates(1),time:'15:00'}}));
  return state;
}
test('Monday boundaries include Sunday through year and leap-month transitions',()=>{
  assert.equal(weekly.monday('2027-01-03'),week);
  assert.equal(weekly.monday('2027-01-04'),'2027-01-04');
  assert.equal(weekly.monday('2024-03-01'),'2024-02-26');
  assert.throws(()=>weekly.calculate(example(),'2026-12-31'),/周次/);
});
test('one inclusive end per task, real time only when entered, old completions separated from actual activity',()=>{
  const state=example();
  const report=weekly.calculate(state,week,dates(7));
  assert.deepEqual(weekly.totals(report),{due:3,done:2,planned:180,actual:40,recorded:2});
  assert.deepEqual(report.groups.study,{due:1,done:0,planned:90,actual:0,recorded:0});
  assert.deepEqual(report.metrics,{completed:1,futureBulk:1,ongoing:1,overdue:2,deleted:0,reopened:1,rescheduled:1,undated:1,workNotes:0,studyNotes:1});
  assert.deepEqual(report.doneIds,['span','old']);
  assert.deepEqual(report.pendingIds,['pending']);
  assert.deepEqual(weekly.projects(state,report).map(p=>[p.due,p.done]),[[2,1],[1,1]]);
  const next=weekly.calculate(state,dates(7),dates(7));
  assert.ok(!next.doneIds.includes('span'));
  assert.ok(next.pendingIds.includes('carry'));
  assert.equal(next.metrics.completed,0);
});
test('review reconstructs original date and completion after a later move and reopen',()=>{
  const state=example(), task=state.tasks[0];
  const before={start:task.date,end:task.endDate,time:task.time};
  task.done=false;
  delete task.completedAt;
  task.date=dates(10);
  task.endDate=dates(15);
  state.taskEvents.push({id:'reopened',taskId:task.id,kind:'reopen',day:dates(8),at:at(dates(8)),...before},
    {id:'moved',taskId:task.id,kind:'move',day:dates(9),at:at(dates(9)),start:task.date,end:task.endDate,time:task.time,before});
  const report=weekly.calculate(state,week,dates(10));
  assert.ok(report.doneIds.includes(task.id));
  assert.equal(report.metrics.rescheduled,1);
});
test('closed weeks are archived once, survive backup merging and exclude private text from aggregates',()=>{
  const state=example();
  const time=new Date(at(dates(7)));
  assert.equal(weekly.archive(state,time),true);
  assert.equal(weekly.archive(state,time),false);
  assert.equal(state.weeklyReviews.length,1);
  const report=state.weeklyReviews[0];
  assert.ok(!JSON.stringify(report).includes('private'));
  assert.ok(!JSON.stringify(weekly.forModel(report)).includes('span'));
  assert.deepEqual(validateState(JSON.parse(serializeState(state))).weeklyReviews,state.weeklyReviews);
  const previous=structuredClone(state);
  state.tasks[1].duration=120;
  assert.equal(weekly.forWeek(state,week,dates(8)).groups.study.planned,90);
  assert.equal(weekly.forWeek(state,week,dates(8),true).groups.study.planned,120);
  assert.equal(weekly.totals(weekly.forWeek(state,week,dates(8),true)).due,4);
  assert.equal(weekly.archive(state,new Date(at(dates(28)))),true);
  assert.equal(state.weeklyReviews.length,4);
  const merged=mergeBackup(state,previous,'local');
  assert.equal(merged.weeklyReviews.length,4);
  assert.equal(weekly.archive(state,new Date(at(dates(800)))),true);
  assert.equal(state.weeklyReviews.length,104);
  assert.equal(weekly.readArchives(state.weeklyReviews).length,104);
});
test('archives reject invalid dates, counters, duplicate IDs, injected model fields or extra report text',()=>{
  const state=example();
  weekly.archive(state,new Date(at(dates(7))));
  for(const patch of [{start:'2027-02-30'}, {metrics:{}}, {doneIds:['span','span']}, {aiText:'x'.repeat(6001)}, {generatedAt:-1}]) {
    assert.throws(()=>weekly.readArchives([{...state.weeklyReviews[0],...patch}]),/无效/);
  }
  const original=state.weeklyReviews[0];
  const sanitized=weekly.readArchives([{...original,body:'fake',metrics:{...original.metrics,body:'fake'}}]);
  assert.equal(JSON.stringify(sanitized).includes('fake'),false);
  assert.throws(()=>weekly.readArchives([original,original]),/无效/);
  assert.deepEqual(validateState({version:1,tasks:[]}).weeklyReviews,[]);
});
test('saved reports remain editable notes but do not inflate new note counts',()=>{
  const state=example();
  const note=saveNote(state,{type:'work',title:'周报',body:'复盘',reviewWeek:week,links:['span']});
  note.createdAt=at(week);
  const copy=validateState(JSON.parse(serializeState(state)));
  assert.equal(copy.notes.at(-1).reviewWeek,week);
  assert.equal(weekly.calculate(copy,week,dates(7)).metrics.workNotes,0);
});
test('automatic review is offline by default, uses only numeric summaries when authorized and never repeats a saved week',async()=>{
  const state=example();
  let consent=false;
  const prompts=[];
  const ai={reserveWeekly:()=>consent,status:()=>({weekly:consent}),generate:async (_,text)=>{prompts.push(text);return '总结';}};
  const service=createWeeklyService({getState:()=>state,change:fn=>fn(state),ai,now:()=>new Date(at(dates(7))),reportError:assert.fail});
  await service.refresh();
  assert.equal(state.weeklyReviews.length,1);
  assert.equal(prompts.length,0);
  consent=true;
  await service.refresh(true);
  assert.equal(prompts.length,1);
  assert.ok(!prompts[0].includes('private'));
  assert.ok(!prompts[0].includes('taskId'));
  assert.equal(JSON.parse(prompts[0]).totals.due,3);
  assert.equal(state.weeklyReviews[0].aiText,'总结');
  await service.refresh(true);
  assert.equal(prompts.length,1);
  assert.equal(await service.summarize(week,false),'总结');
  await assert.rejects(service.summarize(dates(14),true),/周次/);
});
test('a failed provider leaves a readable offline review, later changes invalidate outstanding draft summaries',async()=>{
  const state=example();
  const errors=[];
  const ai={reserveWeekly:()=>true,generate:async()=>{throw Error('offline');}};
  const service=createWeeklyService({getState:()=>state,change:fn=>fn(state),ai,now:()=>new Date(at(dates(7))),reportError:e=>errors.push(e.message)});
  await service.refresh();
  assert.deepEqual(errors,['offline']);
  assert.equal(weekly.totals(state.weeklyReviews[0]).done,2);
  ai.generate=async()=>{state.tasks[1].duration=115;return 'obsolete';};
  await assert.rejects(service.summarize(week,true),/统计已变化/);
});
