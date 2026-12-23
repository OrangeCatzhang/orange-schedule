(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./task-dates.js'), require('./important-dates.js'));
  else root.WeeklightWeekly = factory(root.WeeklightDates, root.ImportantDates);
})(globalThis, (dates, calendar) => {
  'use strict';
  const categories = ['work','study','life'];
  const maxWeeks = 104;
  const counts = ['due','done','planned','actual','recorded'];
  const metricNames = ['completed','futureBulk','rescheduled','deleted','reopened','ongoing','overdue','workNotes','studyNotes','undated'];
  const empty = fields => Object.fromEntries(fields.map(field => [field, 0]));
  const dayNumber = day => Date.parse(day+'T00:00:00Z') / 86400000;
  function addDays(day,n) {
    const shifted = new Date((dayNumber(day)+n)*86400000).toISOString().slice(0,10);
    if (!dates.isDateKey(shifted)) throw Error('请选择有效日期');
    return shifted;
  }
  function monday(day) {
    if (!dates.isDateKey(day)) throw Error('请选择有效日期');
    return addDays(day,-(new Date(day+'T00:00:00Z').getUTCDay()+6)%7);
  }
  const validWeek = day => dates.isDateKey(day) && day >= '0001-01-01' && day < '9999-12-26' && day === monday(day);
  function totals(report) {
    const result = empty(counts);
    for (const key of categories) for (const field of counts) result[field] += report.groups[key][field];
    return result;
  }
  // Tasks and time budgets are assigned once, to the inclusive end date.
  // Completion actions are a separate measure, including work due in other weeks.
  function calculate(state, start, today = calendar.localDay(new Date()), live = false) {
    if (!validWeek(start)) throw Error('请选择有效的周次');
    const end = addDays(start,6);
    const cutoff = today < end ? today : end;
    const historical = !live && today > end;
    const inWeek = day => !!day && day >= start && day <= cutoff;
    const report = {
      start, generatedAt:0, groups:Object.fromEntries(categories.map(key => [key,empty(counts)])),
      metrics:empty(metricNames), doneIds:[], pendingIds:[]
    };
    const { metrics, groups } = report;
    const actions = new Map();
    const moved = new Set(), deleted = new Set(), reopened = new Set();
    const after = new Map();
    for (const event of state.taskEvents || []) {
      if (event.day > cutoff && historical && event.kind === 'move') {
        const first = after.get(event.taskId);
        if (!first || event.at < first.at) after.set(event.taskId,event);
      }
      if (!inWeek(event.day)) continue;
      if (event.kind === 'move') moved.add(event.taskId);
      if (event.kind === 'delete') deleted.add(event.taskId);
      if (event.kind === 'reopen') reopened.add(event.taskId);
      if (event.kind === 'complete' || event.kind === 'reopen') {
        const last = actions.get(event.taskId);
        if (!last || event.at >= last.at) actions.set(event.taskId,event);
      }
    }
    metrics.rescheduled = moved.size;
    metrics.deleted = deleted.size;
    metrics.reopened = reopened.size;
    for (const event of actions.values()) {
      if (event.kind !== 'complete') continue;
      if (event.bulk && event.start > event.day) metrics.futureBulk++;
      else metrics.completed++;
    }
    // If the current task was reopened later, the final completion before
    // that reopen still belongs to the original week.
    const lastByCutoff = new Map();
    if (historical) for (const event of state.taskEvents || []) {
      if (event.day > cutoff || !['complete','reopen'].includes(event.kind)) continue;
      const last = lastByCutoff.get(event.taskId);
      if (!last || event.at >= last.at) lastByCutoff.set(event.taskId,event);
    }
    for (const task of state.tasks) {
      if (!live && task.createdAt && calendar.localDay(new Date(task.createdAt)) > cutoff) continue;
      const old = after.get(task.id)?.before;
      const due = old?.end || dates.taskEndDate(task);
      const from = old?.start || task.date;
      const stamp = task.completedAt ? calendar.localDay(new Date(task.completedAt)) : null;
      const event = lastByCutoff.get(task.id);
      const done = event ? event.kind === 'complete' : !!task.done && (live || !stamp || stamp <= cutoff);
      if (done && inWeek(stamp) && !actions.has(task.id)) metrics.completed++;
      if (!done && (due < cutoff || (due === end && today > end))) metrics.overdue++;
      if (from <= end && due > end) metrics.ongoing++;
      if (due < start || due > end) continue;
      const group = groups[task.category];
      group.due++;
      group.planned += task.duration;
      if (Number.isInteger(task.actualMinutes)) { group.actual += task.actualMinutes; group.recorded++; }
      if (done) {
        group.done++;
        if (!stamp && !event) metrics.undated++;
      }
      report[done ? 'doneIds':'pendingIds'].push(task.id);
    }
    for (const note of state.notes || []) {
      if (note.createdAt && !note.reviewWeek && inWeek(calendar.localDay(new Date(note.createdAt)))) {
        metrics[note.type === 'study' ? 'studyNotes':'workNotes']++;
      }
    }
    return report;
  }
  function forWeek(state,start,today = calendar.localDay(new Date()),live = false) {
    const saved = !live && start < monday(today) && state.weeklyReviews?.find(item => item.start === start);
    return saved || calculate(state,start,today,live);
  }
  function projects(state, report) {
    const doneIds = new Set(report.doneIds);
    const pendingIds = new Set(report.pendingIds);
    const result = [];
    for (const p of state.projects) {
      let due = 0, done = 0;
      for (const id of p.taskIds) {
        if (doneIds.has(id)) { done++; due++; }
        else if (pendingIds.has(id)) due++;
      }
      if (due) result.push({ id:p.id, name:p.name, due, done });
    }
    return result.sort((a,b) => b.due - a.due || a.name.localeCompare(b.name));
  }
  // Only counters and existing task IDs are archived. No note bodies, titles
  // or provider settings are copied into local counters. An explicitly enabled
  // AI summary, if present, is stored separately from those counters.
  function archive(state, now = new Date()) {
    if (!state.tasks.length && !state.notes.length && !state.taskEvents?.length) return false;
    const today = calendar.localDay(now);
    const lastWeek = addDays(monday(today),-7);
    const existing = state.weeklyReviews || [];
    const recent = existing.filter(entry=>entry.start<=lastWeek).at(-1);
    if (recent?.start === lastWeek) return false;
    const additions = [];
    const oldest = addDays(lastWeek,-7*(maxWeeks-1));
    const first = recent ? (recent.start < oldest ? oldest : addDays(recent.start,7)) : lastWeek;
    for (let start = first; start <= lastWeek; start = addDays(start,7)) {
      const report = calculate(state,start,today);
      report.generatedAt = now.getTime();
      additions.push(report);
    }
    state.weeklyReviews = mergeArchives(existing,additions);
    return true;
  }
  function mergeArchives(local = [], incoming = []) {
    const byWeek = new Map([...incoming,...local].map(item=>[item.start,item]));
    return [...byWeek.values()].sort((a,b)=>a.start.localeCompare(b.start)).slice(-maxWeeks);
  }
  function readArchives(items = []) {
    const fail = () => { throw Error('周报历史数据无效'); };
    if (!Array.isArray(items) || items.length > maxWeeks) fail();
    const starts = new Set();
    const loadCounts = (obj,fields) => Object.fromEntries(fields.map(key => {
      const n = obj?.[key];
      const limit = key === 'actual' ? 1e10 : key === 'planned' ? 14400000 : 100000;
      if (!Number.isSafeInteger(n) || n < 0 || n > limit) fail();
      return [key,n];
    }));
    const reports = items.map(item=>{
      if (!validWeek(item?.start) || starts.has(item.start) || !Number.isSafeInteger(item.generatedAt) ||
          item.generatedAt <= 0 || item.generatedAt > 8640000000000000) fail();
      starts.add(item.start);
      const report = { start:item.start, generatedAt:item.generatedAt, metrics:loadCounts(item.metrics,metricNames), groups:{} };
      if (item.aiText !== undefined) {
        if (typeof item.aiText !== 'string' || item.aiText.length > 6000) fail();
        report.aiText = item.aiText;
      }
      for (const key of categories) {
        const group = loadCounts(item.groups?.[key],counts);
        if (group.due > 10000 || group.done > group.due || group.recorded > group.due ||
            group.actual > group.recorded*1000000 || group.planned > group.due*1440) fail();
        report.groups[key] = group;
      }
      const total = totals(report);
      if (total.due > 10000 || report.metrics.undated > total.done) fail();
      const ids = new Set();
      for (const key of ['doneIds','pendingIds']) {
        if (!Array.isArray(item[key]) || item[key].length !== (key === 'doneIds' ? total.done : total.due-total.done)) fail();
        for (const id of item[key]) {
          if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ids.has(id)) fail();
          ids.add(id);
        }
        report[key] = item[key].slice();
      }
      return report;
    });
    return mergeArchives([],reports);
  }
  function forModel(report) {
    // Whitelist only validated numeric counters and week boundaries.
    return { weekStart:report.start, weekEnd:addDays(report.start,6), totals:totals(report), categories:report.groups, activity:report.metrics };
  }
  return { categories, addDays, monday, validWeek, totals, calculate, forWeek, projects, archive, mergeArchives, readArchives, forModel };
});
