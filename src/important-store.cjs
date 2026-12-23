const { randomUUID } = require('node:crypto');
const { isDateKey } = require('./task-dates.js');
const { kinds, colors, icons, defaults, localDay, latestAlert } = require('./important-dates.js');

const MAX_DATES = 10000;
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const minuteKey = date => localDay(date) + 'T' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
function validMinute(value) {
  return typeof value === 'string' && value.length === 16 && isDateKey(value.slice(0, 10)) &&
    value[10] === 'T' && validTime(value.slice(11));
}
function references(state) {
  return { projectId: new Set(state.projects.map(item => item.id)), taskId: new Set(state.tasks.map(item => item.id)) };
}
function normalize(raw, links) {
  const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
  if (!title || title.length > 160) throw Error('请填写 1–160 字的日期名称');
  if (!isDateKey(raw.date) || raw.date < '0001-01-01') throw Error('请选择有效日期');
  const kind = raw.kind ?? 'countdown';
  const annual = raw.annual ?? ['birthday', 'anniversary'].includes(kind);
  const direction = raw.direction ?? 'until';
  const time = raw.time ?? '09:00';
  const onWidget = raw.onWidget ?? true;
  const color = raw.color ?? colors[0];
  const icon = raw.icon ?? defaults[kind];
  const offsets = raw.offsets ?? [];
  if (typeof kind !== 'string' || !Object.hasOwn(kinds, kind) || !['until', 'since'].includes(direction) ||
      typeof annual !== 'boolean' || typeof onWidget !== 'boolean' || !validTime(time) ||
      !colors.includes(color) || typeof icon !== 'string' || !Object.hasOwn(icons, icon)) throw Error('重要日期设置无效');
  if (!Array.isArray(offsets) || offsets.length > 366 ||
      [...offsets].some(n => !Number.isInteger(n) || n < 0 || n > 365)) throw Error('提醒天数须为 0–365 之间的整数');
  const item = { id: raw.id, title, date: raw.date, kind, annual, direction, color, icon, time, onWidget,
    offsets: [...new Set(offsets)].sort((a, b) => a - b) };
  for (const field of ['projectId', 'taskId']) {
    if (raw[field] == null || raw[field] === '') continue;
    if (!links[field].has(raw[field])) throw Error('关联的计划、笔记或项目不存在，请刷新后重试');
    item[field] = raw[field];
  }
  return item;
}

function readDates(source, state) {
  if (source === undefined) return [];
  if (!Array.isArray(source) || source.length > MAX_DATES) throw Error('重要日期最多可保存 10000 项');
  const known = new Set();
  const links = references(state);
  return source.map(raw => {
    if (!validId(raw?.id) || known.has(raw.id) || !validMinute(raw.alertsFrom) ||
        (raw.notifiedThrough != null && !validMinute(raw.notifiedThrough)) ||
        !Number.isSafeInteger(raw.updatedAt) || raw.updatedAt < 0) throw Error('备份中的重要日期无效或重复');
    known.add(raw.id);
    return { ...normalize(raw, links), alertsFrom: raw.alertsFrom, notifiedThrough: raw.notifiedThrough ?? null, updatedAt: raw.updatedAt };
  });
}

function sameSchedule(a, b) {
  return a.date === b.date && a.time === b.time && a.annual === b.annual && a.offsets.join() === b.offsets.join();
}
function saveDate(state, input, now = new Date()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('重要日期设置无效');
  const items = state.importantDates;
  const old = input.id ? items.find(item => item.id === input.id) : null;
  if (input.id && !old) throw Error('这项重要日期已被删除');
  if (old && input.updatedAt !== undefined && input.updatedAt !== old.updatedAt) throw Error('重要日期已更新，请重新打开后编辑');
  if (!old && items.length >= MAX_DATES) throw Error('重要日期最多可保存 10000 项');
  const item = normalize({ ...old, ...input, id: old?.id || randomUUID() }, references(state));
  const keep = old && sameSchedule(item, old);
  item.alertsFrom = keep ? old.alertsFrom : minuteKey(now);
  item.notifiedThrough = keep ? old.notifiedThrough : null;
  item.updatedAt = Math.max(now.getTime(), (old?.updatedAt || 0) + 1);
  if (old) {
    items[items.indexOf(old)] = item;
    if (!keep) state.history = state.history.filter(entry => entry.importantDateId !== old.id);
  } else items.push(item);
  return item;
}

function deleteDate(state, id) {
  state.importantDates = state.importantDates.filter(item => item.id !== id);
  state.history = state.history.filter(entry => entry.importantDateId !== id);
}
function pruneDateLinks(state) {
  const links = references(state);
  for (const item of state.importantDates) {
    for (const field of ['projectId', 'taskId']) {
      if (item[field] && !links[field].has(item[field])) delete item[field];
    }
  }
}
function datesDue(items, now = new Date()) {
  const alerts = [];
  for (const item of items) {
    const alert = latestAlert(item, now);
    if (alert) alerts.push(alert);
  }
  return alerts;
}
function recordAlerts(state, alerts, at) {
  const byId = new Map(state.importantDates.map(item => [item.id, item]));
  for (const alert of alerts) {
    byId.get(alert.id).notifiedThrough = alert.stamp;
    state.history.push({ id: randomUUID(), importantDateId: alert.id, occurrence: alert.occurrence,
      offset: alert.offset, at, dismissed: false });
  }
}
function dateConflicts(state, incoming) {
  const existing = new Map(state.importantDates.map(item => [item.id, item]));
  const conflicts = [];
  for (const item of incoming.importantDates) {
    const local = existing.get(item.id);
    if (!local) continue;
    const fields = ['title', 'kind', 'direction', 'onWidget', 'icon', 'color', 'projectId', 'taskId'];
    if (!sameSchedule(item, local) || fields.some(field => local[field] !== item[field])) {
      conflicts.push({ collection: 'importantDates', local, incoming: item });
    }
  }
  return conflicts;
}
function mergeDates(state, incoming, choice) {
  if (!['local', 'backup'].includes(choice) && dateConflicts(state, incoming).length) throw Error('请确认冲突的重要日期');
  const byId = new Map(state.importantDates.map(item => [item.id, item]));
  for (const item of incoming.importantDates) {
    const old = byId.get(item.id);
    const kept = !old || choice === 'backup' ? item : old;
    if (old && sameSchedule(old, item)) {
      byId.set(item.id, { ...kept, notifiedThrough: [old.notifiedThrough, item.notifiedThrough].filter(Boolean).sort().at(-1) || null });
    } else byId.set(item.id, kept);
  }
  if (byId.size > MAX_DATES) throw Error('重要日期最多可保存 10000 项');
  return [...byId.values()];
}

module.exports = { readDates, saveDate, deleteDate, pruneDateLinks, datesDue, recordAlerts, dateConflicts, mergeDates, sameSchedule };
