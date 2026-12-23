const { randomUUID } = require('node:crypto');
const { isDateKey, taskEndDate } = require('./task-dates.js');
const { localDay } = require('./important-dates.js');

const limit = 100000;
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
const eventKinds = ['complete', 'reopen', 'move', 'delete'];
function schedule(task) {
  return { start: task.date, end: taskEndDate(task), time: task.time };
}

function recordChanges(previous, next, { at = Date.now(), bulk = false } = {}) {
  const old = new Map(previous.tasks.map(task => [task.id, task]));
  const day = localDay(new Date(at));
  function log(kind, task, before) {
    const entry = { id: randomUUID(), kind, taskId: task.id, at, day, ...schedule(task) };
    if (bulk) entry.bulk = true;
    if (before) entry.before = schedule(before);
    next.taskEvents.push(entry);
  }
  for (const task of next.tasks) {
    const before = old.get(task.id);
    old.delete(task.id);
    if (before && (before.date !== task.date || before.time !== task.time || taskEndDate(before) !== taskEndDate(task))) {
      log('move', task, before);
    }
    if (task.done === !!before?.done) continue;
    if (task.done) task.completedAt = at;
    else delete task.completedAt;
    task.updatedAt = at;
    log(task.done ? 'complete' : 'reopen', task);
  }
  for (const task of old.values()) log('delete', task);
  if (next.taskEvents.length > limit) next.taskEvents = next.taskEvents.slice(-limit);
}

function readSchedule(data) {
  if (!isDateKey(data?.start) || !isDateKey(data.end) || data.start > data.end ||
      typeof data.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)) throw Error('计划历史记录无效');
  return { start: data.start, end: data.end, time: data.time };
}
function readEvents(input = []) {
  if (!Array.isArray(input) || input.length > limit) throw Error('计划历史记录无效');
  const ids = new Set();
  return input.map(event => {
    if (!validId(event?.id) || ids.has(event.id) || !validId(event.taskId) ||
        !eventKinds.includes(event.kind) || !Number.isSafeInteger(event.at) || event.at < 0 ||
        !isDateKey(event.day)) throw Error('计划历史记录无效');
    ids.add(event.id);
    const { id, taskId, kind, at, day } = event;
    return { id, kind, taskId, at, day, ...readSchedule(event), ...(event.bulk === true ? { bulk: true } : {}),
      ...(kind === 'move' ? { before: readSchedule(event.before) } : {}) };
  });
}
function mergeEvents(local, incoming) {
  const byId = new Map([...incoming, ...local].map(event => [event.id, event]));
  return [...byId.values()].sort((a, b) => a.at - b.at).slice(-limit);
}

module.exports = { recordChanges, readEvents, mergeEvents };
