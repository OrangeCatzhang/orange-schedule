const test = require('node:test');
const assert = require('node:assert/strict');
const { describe, onDay, nextOccurrence, ordered, daysBetween } = require('../src/important-dates.js');
const { saveDate, deleteDate, datesDue, recordAlerts, pruneDateLinks, dateConflicts } = require('../src/important-store.cjs');
const { recordChanges } = require('../src/task-activity.cjs');
const { cleanTask, validateState, serializeState, mergeBackup } = require('../src/core.cjs');
const { saveNote, saveProject } = require('../src/knowledge-model.cjs');
const empty = () => validateState({ version: 1, tasks: [] });
const clock = value => new Date(value + ':00');
const reload = state => validateState(JSON.parse(serializeState(state)));
const task = () => cleanTask({ title: 'Study', category: 'study', duration: 30, reminder: -1, date: '2027-01-06', time: '12:00' });

test('countdowns use local calendar days across daylight saving, month and year boundaries', () => {
  assert.equal(daysBetween('2026-03-08', '2026-03-09'), 1);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  const date = { date: '2026-12-23', direction: 'until' };
  assert.equal(describe(date, '2026-12-22').days, 1);
  assert.equal(describe(date, '2026-12-23').label, '今天');
  assert.equal(describe(date, '2026-12-24').label, '已过 {count} 天');
  assert.equal(describe({ ...date, direction: 'since' }, '2026-12-25').days, 2);
  assert.deepEqual(ordered([date, { date: '2026-12-26' }], '2026-12-24').map(i => i.distance), [2, -1]);
});

test('annual dates keep their original reference and handle February 29 without drifting', () => {
  const b = { date: '2020-02-29', annual: true, direction: 'since' };
  assert.equal(nextOccurrence(b, '2019-01-01'), b.date);
  assert.equal(nextOccurrence(b, '2027-02-28'), '2027-02-28');
  assert.equal(nextOccurrence(b, '2027-03-01'), '2028-02-29');
  assert.equal(nextOccurrence(b, '2028-03-01'), '2029-02-28');
  assert(onDay(b, '2027-02-28') && !onDay(b, '2028-02-28'));
  assert(!onDay(b, '2019-02-28'));
  assert.equal(describe(b, '2021-02-28').days, 365);
});

test('multiple reminders cross New Year, catch up once, and survive restarts and edits', () => {
  let s = empty();
  const birthday = saveDate(s, { title: 'Birthday', date: '1999-01-04', kind: 'birthday', offsets: [0, 3, 3, 7], time: '08:00' }, clock('2026-11-20T10:01'));
  assert.deepEqual(birthday.offsets, [0,3,7]);
  const due = stamp => datesDue(s.importantDates, clock(stamp));
  assert.deepEqual(due('2026-12-28T07:59'), []);
  assert.equal(due('2026-12-28T08:00')[0].offset, 7);
  const missed = due('2027-01-02T14:00');
  assert.equal(missed.length, 1);
  assert.equal(missed[0].offset, 3);
  recordAlerts(s, missed, +clock('2027-01-02T14:00'));
  s = reload(s);
  assert.equal(s.history[0].occurrence, '2027-01-04');
  saveDate(s, { id: birthday.id, title: 'Renamed' }, clock('2027-01-02T15:00'));
  assert.equal(due('2027-01-02T15:00').length, 0);
  assert.equal(due('2027-01-04T08:00')[0].offset, 0);
  assert.equal(due('2027-01-05T08:00').length, 0);
  assert.equal(due('2027-12-28T08:00')[0].occurrence, '2028-01-04');
  assert.equal(s.importantDates.length, 1);
  deleteDate(s, birthday.id);
  assert.deepEqual(s.history, []);
});

test('newly created dates skip already missed leads, stale writes and impossible dates are rejected', () => {
  const s = empty();
  const item = saveDate(s, { title: 'Target', date: '2030-04-05', offsets: [7,0] }, clock('2030-04-04T10:00'));
  assert.equal(datesDue(s.importantDates, clock('2030-04-04T10:30')).length, 0);
  assert.equal(datesDue(s.importantDates, clock('2030-04-05T10:00')).length, 1);
  for (const patch of [{ date:'2030-02-29' }, { time:'24:00' }, { offsets:[366] }, { offsets:[1.1] }, { updatedAt:1 },
    { title:'  ' }, { kind:'unknown' }, { color:'bad' }, { projectId:'missing' }, { taskId:'missing' }]) {
    assert.throws(() => saveDate(s, { id: item.id, ...patch }));
  }
  assert.deepEqual(s.importantDates, [item]);
});

test('date references and conflicts are preserved across backup, repeated import and link cleanup', () => {
  const s = empty();
  const plan = task();
  s.tasks.push(plan);
  const project = saveProject(s, { name: 'Test' });
  const item = saveDate(s, { title: 'Launch', date:'2031-10-01', projectId: project.id, taskId: plan.id });
  assert.deepEqual(reload(s).importantDates, [item]);
  const imported = mergeBackup(empty(), reload(s));
  assert.equal(mergeBackup(imported, reload(s)).importantDates.length, 1);
  assert.equal(mergeBackup(imported, empty()).importantDates.length, 1);
  saveDate(imported, { id: item.id, title: 'Changed' });
  assert.equal(dateConflicts(s, imported).length, 1);
  assert.throws(() => mergeBackup(s, imported));
  assert.equal(mergeBackup(s, imported, 'local').importantDates[0].title, 'Launch');
  assert.equal(mergeBackup(s, imported, 'backup').importantDates[0].title, 'Changed');
  s.tasks = []; s.projects = [];
  pruneDateLinks(s);
  assert.equal(reload(s).importantDates[0].title, 'Launch');
  assert(!item.taskId && !item.projectId);
});

test('legacy records have unknown completion/creation times, new records retain accurate history', () => {
  let s = empty();
  const plan = task();
  s.tasks.push({ ...plan, done:true });
  s.notes.push({ id:'old', type:'work', title:'Old', body:'', tags:[], links:[], updated:1000 });
  s = reload(s);
  assert.equal(s.tasks[0].completedAt, undefined);
  assert.equal(s.notes[0].createdAt, undefined);
  const record = saveNote(s, { type:'study', title:'Study' });
  assert(record.createdAt > 0);
  assert.equal(saveNote(s, { id:record.id, title:'Edited' }).createdAt, record.createdAt);
  const update = change => {
    const next = structuredClone(s);
    change(next);
    recordChanges(s, next, { at: +clock('2027-01-08T10:00') });
    s = reload(next);
  };
  update(s => { s.tasks[0].done = false; });
  update(s => { s.tasks[0].done = true; });
  assert.equal(s.tasks[0].completedAt, +clock('2027-01-08T10:00'));
  update(s => { s.tasks[0] = cleanTask({ ...s.tasks[0], date:'2027-01-10', actualMinutes:42 }, s.tasks[0]); });
  assert.equal(s.tasks[0].actualMinutes, 42);
  assert.equal(s.tasks[0].completedAt, +clock('2027-01-08T10:00'));
  update(s => { s.tasks[0].done = false; });
  assert.equal(s.tasks[0].completedAt, undefined);
  update(s => { s.tasks = []; });
  assert.deepEqual(s.taskEvents.map(event => event.kind), ['reopen','complete','move','reopen','delete']);
  assert.equal(s.taskEvents[2].before.start, plan.date);
  assert.deepEqual(mergeBackup(s, reload(s)).taskEvents, s.taskEvents);
});
