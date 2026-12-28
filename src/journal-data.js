(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./task-dates.js'));
  else root.WeeklightJournalData = factory(root.WeeklightDates);
})(globalThis, function (dates) {
  'use strict';
  const scenes = ['湖畔落日','樱花溪桥','海角灯塔','秋日麦田','初雪木屋','星河露营','竹影青山'];
  const ordinal = day => Date.parse(day + 'T00:00:00Z') / 86400000;
  const shift = (day, n) => {
    const date = new Date((ordinal(day) + n) * 86400000).toISOString().slice(0,10);
    return dates.isDateKey(date) && date >= '0001-01-01' ? date : null;
  };
  function illustration(day, override) {
    if (Number.isInteger(override) && scenes[override]) return override;
    // 1970-01-01 was Thursday. Work in calendar days, independent of local DST.
    return ((ordinal(day) + 3) % 7 + 7) % 7;
  }
  function studyDays(tasks, day) {
    const days = new Map();
    for (let i = -6; i <= 0; i++) {
      const date = shift(day, i);
      if (date) days.set(date, { date, minutes: 0, count: 0, tasks: [] });
    }
    for (const task of tasks) {
      if (task.category !== 'study') continue;
      // Match the weekly report. A multi-day plan contributes only on its due date.
      const entry = days.get(dates.taskEndDate(task));
      if (!entry) continue;
      entry.tasks.push(task);
      if (Number.isInteger(task.actualMinutes)) {
        entry.minutes += task.actualMinutes;
        entry.count++;
      }
    }
    return [...days.values()];
  }
  function legacyJournals(notes) {
    return notes.filter(note => note.tags.some(tag => ['日记','diary','journal'].includes(tag.trim().toLowerCase())));
  }
  return { scenes, illustration, shift, studyDays, legacyJournals };
});
