const test = require('node:test');
const assert = require('node:assert/strict');
const {cleanTask,makeSeries,validateState,mergeBackup,serializeState,MAX_BACKUP_BYTES} = require('../src/core.cjs');
const {previewTaskAction,applyTaskAction} = require('../src/task-series.cjs');
const {
  saveNote,saveProject,setItemProjects,linkSavedTasks,pruneTaskLinks,
  deleteNote,deleteProject,knowledgeConflicts,
} = require('../src/knowledge-model.cjs');

const baseTask = {title:'Plan',date:'2031-05-01',time:'09:00',duration:30,reminder:5,category:'work'};
const empty = () => validateState({version:1,tasks:[]});

test('create a project before its plans and notes, attach existing items, and change membership independently', () => {
  const state = empty();
  const launch = saveProject(state,{name:' Launch '});
  const docs = saveProject(state,{name:'Documentation',description:'Guides'});
  assert.equal(launch.name,'Launch');
  assert.deepEqual(launch.taskIds,[]);
  const task = cleanTask(baseTask);
  state.tasks.push(task);
  const note = saveNote(state,{type:'work',title:' Decisions ',tags:['Api','Api'],links:[task.id]},[launch.id]);
  assert.deepEqual(note.tags,['Api']);
  assert.deepEqual(launch.noteIds,[note.id]);
  setItemProjects(state,'task',task.id,[launch.id,docs.id]);
  assert.deepEqual(launch.taskIds,[task.id]);
  assert.deepEqual(docs.taskIds,[task.id]);
  const edited = saveNote(state,{id:note.id,updated:note.updated,body:'Keep the original plan'});
  assert.deepEqual(edited.links,[task.id]);
  assert.deepEqual(launch.noteIds,[note.id]);
  assert.throws(()=>saveNote(state,{...note,body:'Stale draft'}),/已更新/);
  saveNote(state,{id:note.id,type:'study'},[]);
  assert.deepEqual(launch.noteIds,[]);
  assert.deepEqual(docs.taskIds,[task.id]);
  assert.deepEqual(saveProject(state,{id:docs.id,name:'Reference'}).taskIds,[task.id]);
  assert.deepEqual(state.notes[0].links,[task.id]);
});

test('follow-up tasks preserve recurrence, reminder fields and independent project links across bulk deletion', () => {
  const state = empty();
  const project = saveProject(state,{name:'Study'});
  const note = saveNote(state,{type:'study',title:'Recall',body:'Explain the decision'},[project.id]);
  const tasks = makeSeries(cleanTask(baseTask),{frequency:'daily',until:'2031-05-03'});
  state.tasks.push(...tasks);
  linkSavedTasks(state,tasks,{sourceNoteId:note.id,projectIds:[project.id]});
  assert.deepEqual(note.links,tasks.map(t=>t.id));
  assert.deepEqual(project.taskIds,note.links);
  for(const task of tasks)assert.equal(task.reminder,5);
  const preview = previewTaskAction(state.tasks,tasks[1].id,'delete');
  applyTaskAction(state,{id:tasks[1].id,action:'delete',scope:'following',token:preview.token});
  pruneTaskLinks(state);
  assert.deepEqual(project.taskIds,[tasks[0].id]);
  assert.deepEqual(note.links,[tasks[0].id]);
  deleteNote(state,note.id);
  assert.deepEqual(project.noteIds,[]);
  assert.equal(state.tasks.length,1);
  const other = saveNote(state,{type:'work',title:'Still here',links:[tasks[0].id]},[project.id]);
  deleteProject(state,project.id);
  assert.deepEqual(state.notes,[other]);
  assert.equal(state.tasks[0].id,tasks[0].id);
});

test('backup validation and merge preserve 1.3 plans, full notes, projects, settings and valid relations', () => {
  const tasks = makeSeries(cleanTask({...baseTask,endDate:'2031-05-04'}),4);
  const state = validateState({version:1,tasks,settings:{sound:false,language:'en'}});
  assert.deepEqual(state.notes,[]);
  assert.deepEqual(state.projects,[]);
  const project = saveProject(state,{name:'研究'});
  const note = saveNote(state,{type:'study',title:'复习',body:'中文\nEnglish',links:[tasks[0].id]},[project.id]);
  const backup = validateState(JSON.parse(serializeState(state)));
  assert.deepEqual(backup.notes,state.notes);
  assert.deepEqual(backup.projects,state.projects);
  const legacy = validateState({version:1,tasks:[{...tasks[0],seriesId:undefined,seriesIndex:undefined,title:'Legacy'}]});
  const restored = mergeBackup(state,legacy);
  assert.equal(restored.tasks[0].seriesId,tasks[0].seriesId);
  assert.equal(restored.tasks[0].endDate,tasks[0].endDate);
  assert.equal(restored.tasks[0].title,'Legacy');
  assert.deepEqual(restored.notes,[note]);
  assert.deepEqual(restored.projects,[project]);
  assert.equal(restored.settings.sound,false);
  assert.equal(restored.settings.language,'en');
});

test('conflicting notebook records require an explicit choice, preserving unrelated records on both sides', () => {
  const state = empty();
  const project = saveProject(state,{name:'Original'});
  const note = saveNote(state,{type:'work',title:'Local'},[project.id]);
  const incoming = validateState(JSON.parse(serializeState(state)));
  saveNote(incoming,{id:note.id,body:'Backup'});
  saveProject(incoming,{id:project.id,description:'Backup description'});
  saveNote(incoming,{type:'study',title:'Only in backup'});
  saveNote(state,{type:'work',title:'Only on this computer'});
  const before = serializeState(state);
  assert.equal(knowledgeConflicts(state,incoming).length,2);
  assert.throws(()=>mergeBackup(state,incoming),/请确认/);
  assert.equal(serializeState(state),before);
  const local = mergeBackup(state,incoming,'local');
  const restored = mergeBackup(state,incoming,'backup');
  assert.deepEqual([local.notes[0].body,local.projects[0].description],['','']);
  assert.deepEqual([restored.notes[0].body,restored.projects[0].description],['Backup','Backup description']);
  assert.equal(local.notes.length,3);
  assert.equal(restored.notes.length,3);
  assert.deepEqual(restored.projects[0].noteIds,[note.id]);
  assert.equal(knowledgeConflicts(restored,incoming).length,0);
});

test('invalid and stale records are rejected and cannot silently create or overwrite other records', () => {
  const state = empty();
  const note = saveNote(state,{title:'A',type:'work'});
  assert.throws(()=>saveNote(state,{id:'unknown',title:'X',type:'work'}),/已被删除/);
  assert.throws(()=>saveProject(state,{id:'unknown',name:'X'}),/已被删除/);
  assert.throws(()=>saveNote(state,{id:note.id,links:['gone']}),/关联/);
  assert.throws(()=>saveProject(state,{name:'P',noteIds:['gone']}),/关联/);
  assert.throws(()=>saveNote(state,{id:note.id,type:'other'}),/类型/);
  assert.throws(()=>saveNote(state,{id:note.id,tags:['x'.repeat(41)]}),/标签/);
  assert.throws(()=>saveNote(state,{id:note.id,body:'x'.repeat(20001)}),/正文/);
  assert.throws(()=>setItemProjects(state,'note',note.id,['missing-project']),/关联/);
  assert.throws(()=>validateState({...state,notes:[note,{...note}]}),/重复/);
  assert.throws(()=>validateState({...state,projects:[{id:'p',name:'P',description:'',taskIds:['x'],noteIds:[]}]}),/关联/);
  assert.deepEqual(state.notes,[note]);
  assert.deepEqual(state.projects,[]);
});

test('a valid UTF-8 notebook larger than the old 20 MiB import limit round-trips', () => {
  const state = empty();
  const body = '橙'.repeat(20000);
  for(let i=0;i<355;i++) saveNote(state,{title:'记录 '+i,type:'study',body});
  const json=serializeState(state);
  assert(Buffer.byteLength(json)>20*1024*1024);
  assert(Buffer.byteLength(json)<=MAX_BACKUP_BYTES);
  assert.deepEqual(validateState(JSON.parse(json)).notes,state.notes);
});
