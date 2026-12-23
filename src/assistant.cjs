'use strict';
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { isDateKey, taskEndDate, shiftTaskDates } = require('./task-dates.js');
const { localDay, nextOccurrence } = require('./important-dates.js');
const { parseRequest, plus } = require('./assistant-parser.cjs');
const { pruneTaskLinks } = require('./knowledge-model.cjs');

// This is the complete vocabulary the model can return. Neither record IDs nor
// executable actions cross the model boundary. Every candidate is found locally.
const choices = {
  action: ['search', 'create', 'countdown', 'move', 'delete', 'complete'],
  scope: ['all', 'tasks', 'dates', 'notes', 'projects'],
  category: ['work', 'study', 'life'],
  noteType: ['work', 'study'],
  status: ['done', 'pending', 'overdue'],
  period: ['night','morning','afternoon','evening'],
  kind: ['birthday', 'anniversary', 'countdown', 'milestone'],
  repeat: ['daily', 'weekdays', 'weekly'],
  reminder: [-1, 0, 5, 10, 15, 30, 60, 1440]
};
const filterFields = ['query', 'from', 'to', 'status', 'category', 'at', 'period'];
const scheduleFields = ['title', 'date', 'time', 'duration', 'reminder'];
const allowed = {
  search: [...filterFields, 'scope', 'kind', 'noteType'],
  create: [...scheduleFields, 'category', 'endDate', 'repeat', 'until'],
  countdown: ['title', 'date', 'time', 'kind', 'annual', 'offsets'],
  move: [...filterFields, 'scope', 'shift', ...scheduleFields],
  delete: [...filterFields, 'scope'],
  complete: [...filterFields, 'scope']
};
function systemPrompt(today) {
  return [
    'Return one JSON object describing a calendar request, no extra text. Today (local) is ' + today + '. Weeks start Monday.',
    'Use action create for a new task, countdown for an important date, move for an edit, search if uncertain.',
    'Only use delete or complete on explicit instructions. Never supply IDs or commands. Omit unknown values.',
    'Fields allowed per action: ' + JSON.stringify(allowed) + '. Enumerations: ' + JSON.stringify(choices) + '.',
    'query is only the user keyword. from/to are inclusive original date filters, at is an original time filter.',
    'title/date/time are new values. Dates YYYY-MM-DD, time HH:mm in 24h local time. duration/reminder and relative shift are minutes.',
    'endDate is inclusive for one multi-day task. until is the last possible repeat start. annual is boolean, offsets is an array of day leads.'
  ].join('\n');
}
const invalid = () => { throw Error('未能识别这条指令，请换个说法'); };
function validateIntent(intent, today) {
  if (!intent || typeof intent !== 'object' || Array.isArray(intent) || !choices.action.includes(intent.action)) invalid();
  const { action } = intent;
  const normalized = { action };
  for (const [field, value] of Object.entries(intent)) {
    if (field === 'action') continue;
    if (!allowed[action].includes(field)) invalid();
    if (value == null) continue;
    if (Object.hasOwn(choices, field)) {
      if (field === 'reminder' && !choices.reminder.includes(value)) throw Error('请选用支持的提醒时间，例如提前 10 分钟');
      if (!choices[field].includes(value)) invalid();
    } else if (['from','to','date','endDate','until'].includes(field)) {
      if (!isDateKey(value) || value < '0001-01-01') throw Error('请选择有效日期');
    } else if (field === 'time' || field === 'at') {
      if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw Error('请选择有效时间');
    } else if (field === 'title' || field === 'query') {
      if (typeof value !== 'string' || value.length > (field === 'title' ? 160 : 500)) invalid();
      normalized[field] = value.trim();
      continue;
    } else if (field === 'shift') {
      if (!Number.isInteger(value) || !value || Math.abs(value) > 525600) invalid();
    } else if (field === 'duration') {
      if (!Number.isInteger(value) || value < 15 || value > 1440) throw Error('时长须为 15–1440 分钟');
    } else if (field === 'annual') {
      if (typeof value !== 'boolean') invalid();
    } else if (field === 'offsets') {
      if (!Array.isArray(value) || value.length > 366 || !value.every(n => Number.isInteger(n) && n >= 0 && n <= 365)) invalid();
    } else invalid();
    normalized[field] = value;
  }
  const f = normalized;
  if (f.from && !f.to) f.to = f.from;
  if (f.to && !f.from) f.from = f.to;
  if (f.from > f.to) throw Error('结束日期不能早于开始日期');
  if (action === 'create' || action === 'countdown') {
    if (!f.title) throw Error('请告诉我计划或重要日期的名称');
    if (action === 'countdown' && !f.date) throw Error('请告诉我重要日期是哪一天');
    f.date ??= today;
    f.time ??= '09:00';
    if (action === 'create') {
      f.category ??= /学习|读书|复习|作业|备考|英语|单词|阅读|课程|study|lesson|class/i.test(f.title) ? 'study' :
        /健身|运动|跑步|医生|家人|购物|吃饭|锻炼|休息|gym|exercise/i.test(f.title) ? 'life' : 'work';
      f.duration ??= 60;
      f.reminder ??= 10;
      if (f.repeat) f.until ??= plus(f.date, f.repeat === 'weekly' ? 27 : 29);
      if (f.until && !f.repeat) invalid();
      if (f.endDate < f.date || f.until < f.date) throw Error('结束日期不能早于开始日期');
    } else {
      f.kind ??= 'countdown';
      f.annual ??= ['birthday','anniversary'].includes(f.kind);
      f.offsets ??= [0];
    }
  } else if (action !== 'search') {
    if (f.scope && f.scope !== 'tasks') invalid();
    if (!f.from && !f.query && !f.status && !f.category && !f.at) throw Error('请指明计划名称、日期或范围');
    if (f.shift && (f.date || f.time)) invalid();
    if (action === 'move' && !f.shift && !scheduleFields.some(field => f[field] !== undefined && f[field] !== '')) invalid();
  }
  return f;
}
const normalize = value => String(value || '').normalize('NFKC').toLowerCase();
function findMatches(state, filter, today) {
  const words = normalize(filter.query).split(/\s+/).filter(Boolean);
  const matches = (...fields) => {
    if (!words.length) return true;
    const whole = normalize(fields.join(' '));
    return words.every(word => whole.includes(word));
  };
  const found = [];
  const isTaskAction = filter.action !== 'search';
  const scope = isTaskAction || filter.status || filter.category || filter.at || filter.period ? 'tasks' :
    filter.kind ? 'dates' : filter.noteType ? 'notes' : filter.scope || 'all';
  const include = name => scope === 'all' || scope === name;
  const inRange = (from, to = from) => !filter.from || (to >= filter.from && from <= filter.to);
  const taskProjects = new Map();
  const noteProjects = new Map();
  function index(map, ids, name) {
    for (const id of ids) map.set(id, (map.get(id) || '') + ' ' + name);
  }
  for (const p of state.projects) {
    index(taskProjects, p.taskIds, p.name);
    index(noteProjects, p.noteIds, p.name);
    if (include('projects') && !filter.from && matches(p.name, p.description)) found.push({ type:'project', id:p.id, title:p.name });
  }
  if (include('tasks')) for (const item of state.tasks) {
    if (!inRange(item.date, taskEndDate(item)) || (filter.at && item.time !== filter.at) ||
        (filter.category && item.category !== filter.category)) continue;
    if (filter.period) {
      const period = item.time < '05:00' ? 'night' : item.time < '12:00' ? 'morning' : item.time < '18:00' ? 'afternoon' : 'evening';
      if (period !== filter.period) continue;
    }
    if ((filter.status === 'done' && !item.done) ||
        ((filter.status === 'pending' || filter.action === 'complete') && item.done) ||
        (filter.status === 'overdue' && (item.done || taskEndDate(item) >= today))) continue;
    // A mention in a note or project is useful for search, never for a bulk edit.
    if (!(isTaskAction ? matches(item.title) : matches(item.title, item.notes, taskProjects.get(item.id)))) continue;
    found.push({ type:'task', id:item.id, title:item.title, date:item.date, endDate:taskEndDate(item), time:item.time, done:item.done });
  }
  if (include('notes')) for (const note of state.notes) {
    const date = localDay(new Date(note.updated));
    if (inRange(date) && (!filter.noteType || note.type === filter.noteType) && matches(note.title, note.body, ...note.tags, noteProjects.get(note.id))) {
      found.push({ type:'note', id:note.id, title:note.title, date });
    }
  }
  if (include('dates')) for (const item of state.importantDates) {
    const date = nextOccurrence(item, filter.from || today) || item.date;
    if (inRange(date) && (!filter.kind || item.kind === filter.kind) && matches(item.title)) {
      found.push({ type:'date', id:item.id, title:item.title, date });
    }
  }
  const orderKey = item => (item.date && item.date < today && (item.endDate || item.date) < today ? '1' : '0') +
    (item.date || '9999-12-31') + (item.time || '');
  return found.sort((a,b) => orderKey(a).localeCompare(orderKey(b)));
}
function editDraft(task, intent) {
  const draft = {};
  for (const field of scheduleFields) if (intent[field] !== undefined) draft[field] = intent[field];
  if (intent.shift) {
    const minute = Number(task.time.slice(0,2))*60 + Number(task.time.slice(3)) + intent.shift;
    const time = (minute % 1440 + 1440) % 1440;
    draft.date = plus(task.date,Math.floor(minute / 1440));
    draft.time = String(Math.floor(time/60)).padStart(2,'0') + ':' + String(time%60).padStart(2,'0');
  }
  if (draft.date) Object.assign(draft, shiftTaskDates(task, draft.date));
  return draft;
}
function createAssistant({ interpret, now = () => Date.now() } = {}) {
  let pending;
  async function request(getState, input, useAI = false, previous = null) {
    if (typeof input !== 'string' || !input.trim() || input.length > 500 || typeof useAI !== 'boolean') invalid();
    const today = localDay(new Date(now()));
    let raw = useAI ? await interpret(systemPrompt(today), input) : parseRequest(input, today);
    // A follow-up can only revise the unsaved draft visible in the same dialog.
    // It never refers to an arbitrary saved task or adds context to cloud prompts.
    if (!useAI && previous && ['create','countdown'].includes(previous.action)) {
      const revising = raw.action === 'move' && ['', '它', '时间', '这项', '这个', 'it'].includes(raw.query) && !raw.from && !raw.at && !raw.period && !raw.category;
      const settingReminder = raw.action === 'create' && raw.reminder !== undefined && !raw.title;
      if (revising || settingReminder) {
        const original = validateIntent({ ...previous.draft, action:previous.action }, today);
        const update = editDraft(original, raw);
        if (original.until && update.date) {
          const offset = (Date.parse(original.until) - Date.parse(original.date)) / 86400000;
          update.until = plus(update.date, offset);
        }
        raw = { ...original, ...update };
      }
    }
    const intent = validateIntent(raw, today);
    const state = getState();
    pending = null;
    if (['create','countdown'].includes(intent.action)) {
      const { action, ...draft } = intent;
      return { action, draft };
    }
    const matches = findMatches(state, intent, today);
    const response = { action:intent.action, matches };
    if (!matches.length || intent.action === 'search') return response;
    const tasks = new Map(state.tasks.map(t => [t.id,t]));
    if (intent.action === 'move') {
      for (const match of matches) match.draft = editDraft(tasks.get(match.id), intent);
    } else {
      const token = randomUUID();
      pending = { token, action:intent.action, expires:now()+600000, tasks:new Map(matches.map(m => [m.id, structuredClone(tasks.get(m.id))])) };
      response.token = token;
    }
    return response;
  }
  function apply(state, token, ids) {
    const proposal = pending;
    pending = null;
    const stale = () => { throw Error('计划或预览已变化，请重新查询并确认'); };
    if (!proposal || proposal.token !== token || now() > proposal.expires || !Array.isArray(ids) ||
        !ids.length || ids.length > proposal.tasks.size || new Set(ids).size !== ids.length) stale();
    const tasks = new Map(state.tasks.map(t => [t.id,t]));
    for (const id of ids) if (!tasks.has(id) || !isDeepStrictEqual(tasks.get(id), proposal.tasks.get(id))) stale();
    const chosen = new Set(ids);
    if (proposal.action === 'delete') {
      state.tasks = state.tasks.filter(t => !chosen.has(t.id));
      state.history = state.history.filter(h => !chosen.has(h.taskId));
      pruneTaskLinks(state);
    } else {
      for (const id of chosen) {
        tasks.get(id).done = true;
        tasks.get(id).snoozeUntil = null;
      }
      for (const event of state.history) if (chosen.has(event.taskId)) event.dismissed = true;
    }
  }
  return { request, apply };
}
module.exports = { createAssistant, validateIntent, findMatches, systemPrompt };
