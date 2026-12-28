'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateState, serializeState, mergeBackup } = require('../src/core.cjs');
const { readDiaries, writeDiary, diaryConflicts, saveStudyTime } = require('../src/diary-model.cjs');
const { shift, illustration, studyDays, legacyJournals } = require('../src/journal-data.js');
const weekly = require('../src/weekly-review.js');
const sharing = require('../src/weekly-context.js');
const day = '2026-12-28';
const blank = () => validateState({version:1,tasks:[]});
const entry = {date:day,body:'风吹过湖畔。\nWalking by the lake.',cover:null,revision:null};

test('old profiles load without journals and existing tagged entries remain notes',()=>{
  const state = blank();
  assert.deepEqual(state.diaries,[]);
  const notes = ['日记','Journal','DIARY','随想'].map(tag=>({tags:[tag]}));
  assert.deepEqual(legacyJournals(notes),notes.slice(0,3));
});
test('the same day has one editable entry, preserved across export, import and updates',()=>{
  const state = blank();
  writeDiary(state,entry);
  const original = {...state.diaries[0]};
  writeDiary(state,{...original,cover:5,body:'<div>\n& text'});
  const restored = validateState(JSON.parse(serializeState(state)));
  assert.equal(restored.diaries.length,1);
  assert.equal(restored.diaries[0].cover,5);
  assert.notEqual(original.revision,restored.diaries[0].revision);
  assert.deepEqual(mergeBackup(blank(),restored).diaries,state.diaries);
  assert.deepEqual(mergeBackup(restored,blank()).diaries,state.diaries);
  assert.throws(()=>writeDiary(restored,{...original,remove:true}),/已在别处更新/);
  assert.throws(()=>writeDiary(restored,{...restored.diaries[0],body:'\t'}),/删除日记/);
  writeDiary(restored,{...restored.diaries[0],remove:true});
  assert.deepEqual(restored.diaries,[]);
  assert.throws(()=>writeDiary(restored,original),/已在别处更新/);
});
test('resetting an unused cover leaves no phantom entries',()=>{
  const state = blank();
  writeDiary(state,{...entry,body:'',cover:0});
  assert.equal(state.diaries[0].cover,0);
  writeDiary(state,{...state.diaries[0],cover:null});
  assert.equal(state.diaries.length,0);
});
test('duplicate dates, invalid revisions, unsafe cover values and oversized text are rejected',()=>{
  const state = blank();
  writeDiary(state,entry);
  const saved = state.diaries[0];
  for (const data of [null,{},[null],[saved,saved],...[{cover:7},{cover:1.2},{cover:'0'},{body:2},
    {date:'0000-01-01'},{date:'2025-02-29'},{revision:'bad'},{body:'x'.repeat(20001)}].map(fields=>[{...saved,...fields}])]) {
    assert.throws(()=>readDiaries(data),/日记/);
  }
  assert.deepEqual(readDiaries([{...saved,ignored:'value'}]),[saved]);
});
test('merge prompts for a difference on one date and keeps unrelated days under either decision',()=>{
  const local = blank(), incoming = blank();
  writeDiary(local,entry);
  writeDiary(incoming,entry);
  writeDiary(incoming,{...entry,date:shift(day,1)});
  assert.equal(diaryConflicts(local,incoming).length,0);
  writeDiary(incoming,{...incoming.diaries[0],cover:3});
  assert.equal(diaryConflicts(local,incoming).length,1);
  assert.throws(()=>mergeBackup(local,incoming),/冲突/);
  const a = mergeBackup(local,incoming,'local'), b = mergeBackup(local,incoming,'backup');
  for (const result of [a,b]) {
    assert.equal(result.diaries.length,2);
    assert.deepEqual(result.diaries[1],incoming.diaries[1]);
  }
  assert.equal(a.diaries[0].cover,null);
  assert.equal(b.diaries[0].cover,3);
  assert.notEqual(b.diaries[0].revision,local.diaries[0].revision);
});
test('calendar dates advance through leap days, daylight changes and year rollover with a 7-cover cycle',()=>{
  assert.equal(shift('2024-02-28',1),'2024-02-29');
  assert.equal(shift('2026-12-31',1),'2027-01-01');
  assert.equal(shift('0001-01-01',-1),null);
  assert.equal(shift('9999-12-31',1),null);
  for(const monday of [day,'1965-01-04','2026-03-02','2026-10-26']) {
    for(let i=0;i<14;i++) assert.equal(illustration(shift(monday,i)),i%7);
    assert.equal(illustration(monday,6),6);
    assert.equal(illustration(shift(monday,1),0),0);
  }
});
test('a study log counts actual minutes once on the due date and agrees with weekly totals',()=>{
  const tasks = [
    {id:'a',category:'study',date:shift(day,-3),endDate:day,duration:60,actualMinutes:22},
    {id:'b',category:'study',date:day,duration:45},
    {id:'c',category:'study',date:day,duration:45,actualMinutes:0},
    {id:'d',category:'life',date:day,duration:45,actualMinutes:15}
  ];
  const study = studyDays(tasks,day);
  assert.equal(study.length,7);
  assert.equal(study.at(-1).count,2);
  assert.equal(study.at(-1).tasks.length,3);
  assert.equal(study.reduce((sum,d)=>sum+d.minutes,0),22);
  const state = {...blank(),tasks};
  assert.equal(weekly.calculate(state,day,day).groups.study.actual,22);
  saveStudyTime(state,'b',45,null);
  assert.equal(studyDays(tasks,day).at(-1).minutes,67);
  assert.throws(()=>saveStudyTime(state,'b',20,null),/已更改/);
  assert.throws(()=>saveStudyTime(state,'d',20,15),/学习计划/);
  for (const n of [-1,20.5,1000001,'20']) assert.throws(()=>saveStudyTime(state,'b',n,45),/实际用时/);
  saveStudyTime(state,'b',null,45);
  assert.equal(tasks[1].actualMinutes,undefined);
  assert.equal(tasks[1].duration,45);
});
test('journal entries never enter AI weekly context, even with all optional note fields selected',()=>{
  const state = blank();
  writeDiary(state,entry);
  const report = weekly.calculate(state,day,day);
  const opts = Object.fromEntries(sharing.fields.map(k=>[k,true]));
  const shared = sharing.build(state,report,day,opts);
  assert.deepEqual(shared,sharing.build(blank(),report,day,opts));
  assert.doesNotMatch(JSON.stringify(shared),/Walking by the lake/);
});
