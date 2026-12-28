'use strict';
const { randomUUID } = require('node:crypto');
const { isDateKey } = require('./task-dates.js');

function validateEntry(entry) {
  if (!isDateKey(entry?.date) || entry.date < '0001-01-01' ||
      typeof entry.body !== 'string' || entry.body.length > 20000 ||
      !(entry.cover === null || (Number.isInteger(entry.cover) && entry.cover >= 0 && entry.cover < 7))) {
    throw Error('日记的日期、内容或插图无效');
  }
}
function readDiaries(items = []) {
  if (!Array.isArray(items)) throw Error('日记备份无效');
  const dates = new Set();
  return items.map(item => {
    validateEntry(item);
    const { date, body, cover, revision } = item;
    if (dates.has(date) || typeof revision !== 'string' || !/^[a-f0-9-]{36}$/.test(revision)) {
      throw Error('日记备份无效');
    }
    dates.add(date);
    return { date, body, cover, revision };
  });
}
const same = (a, b) => a.body === b.body && a.cover === b.cover;

function writeDiary(state, input) {
  validateEntry(input);
  const { date, body, cover, revision, remove } = input;
  const existing = state.diaries.find(item => item.date === date);
  if ((existing?.revision ?? null) !== revision) {
    throw Error('这篇日记已在别处更新。请先复制草稿，再重新载入。');
  }
  if (remove === true) {
    state.diaries = state.diaries.filter(entry => entry.date !== date);
    return;
  }
  if (existing && same(existing, input)) return;
  if (!existing?.body.trim() && !body.trim() && cover === null) {
    if (existing) state.diaries = state.diaries.filter(entry => entry.date !== date);
    return;
  }
  if (existing?.body.trim() && !body.trim()) throw Error('如需清空已有日记，请使用删除日记。');
  const item = { date, body, cover, revision: randomUUID() };
  if (existing) Object.assign(existing, item);
  else state.diaries.push(item);
}

function diaryConflicts(state, incoming) {
  const local = new Map((state.diaries || []).map(item => [item.date, item]));
  const conflicts = [];
  for (const item of incoming.diaries || []) {
    const current = local.get(item.date);
    if (current && !same(current, item)) conflicts.push({ kind: 'diary', local: current, incoming: item });
  }
  return conflicts;
}
function mergeDiaries(state, incoming, choice) {
  const result = new Map((state.diaries || []).map(item => [item.date, item]));
  for (const item of incoming.diaries || []) {
    const current = result.get(item.date);
    if (!current) result.set(item.date, item);
    else if (!same(current, item)) {
      if (!['local', 'backup'].includes(choice)) throw Error('请先选择冲突日记的版本');
      // A changed import must invalidate any editor opened before the merge.
      if (choice === 'backup') result.set(item.date, { ...item, revision: randomUUID() });
    }
  }
  return [...result.values()];
}

function saveStudyTime(state, id, minutes, previous) {
  const task = state.tasks.find(item => item.id === id);
  if (task?.category !== 'study') throw Error('这项学习计划已被删除或修改');
  if ((task.actualMinutes ?? null) !== previous) throw Error('实际用时已更改，请重新载入。');
  if (minutes === null) delete task.actualMinutes;
  else {
    if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > 1000000) {
      throw Error('实际用时须为 0–1000000 分钟');
    }
    task.actualMinutes = minutes;
  }
  task.updatedAt = Date.now();
}

module.exports = { readDiaries, writeDiary, diaryConflicts, mergeDiaries, saveStudyTime };
