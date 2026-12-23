(function(root,factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./weekly-review.js'),require('./important-dates.js'));
  else root.WeeklightReviewContext = factory(root.WeeklightWeekly,root.ImportantDates);
})(globalThis,(weekly,calendar)=>{
  'use strict';
  const fields = Object.freeze(['titles','remarks','projects','notes','weekNotes']);
  const maxLength = 20000;
  const fail = () => { throw Error('请重新选择周报内容'); };
  function options(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail();
    const allowed = [...fields,'focus','omitTasks','omitNotes'];
    if (Object.keys(input).some(key=>!allowed.includes(key))) fail();
    const selection = {};
    for (const key of fields) {
      if (input[key] !== undefined && typeof input[key] !== 'boolean') fail();
      selection[key] = input[key] === true;
    }
    const {focus = '',omitTasks = [],omitNotes = []} = input;
    if (typeof focus !== 'string' || focus.length > 400) fail();
    for (const ids of [omitTasks,omitNotes]) {
      if (!Array.isArray(ids) || ids.length>10000) fail();
      for (const id of ids) if (typeof id!=='string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) fail();
    }
    return {...selection,focus:focus.trim(),omitTasks:new Set(omitTasks),omitNotes:new Set(omitNotes)};
  }
  // This function runs locally in both processes. Only payload may go to the
  // model. Keys in the item lists are solely for removing records in the UI.
  function build(state,report,today,input) {
    const share = options(input);
    const stats = weekly.forModel(report);
    const payload = {...stats,inProgress:today<=stats.weekEnd};
    if (share.focus) payload.focus = share.focus;
    const items = {tasks:[],notes:[]};
    let skipped = 0, shortened = 0;
    const excludedNotes = new Set(share.omitNotes);
    const shortCounts = new WeakMap();
    // Reserve room for JSON separators and array names. Keep a note from
    // consuming the entire budget, including when task descriptions are long.
    let free = maxLength - JSON.stringify(payload).length - 160;
    const trim = (text,max,entry) => {
      if (text.length<=max) return text;
      shortCounts.set(entry,(shortCounts.get(entry)||0)+1);
      return text.slice(0,max-1).replace(/[\uD800-\uDBFF]$/,'')+'…';
    };
    function include(kind,id,record,limit,reserve=0) {
      const length = JSON.stringify(record).length + 1;
      if (items[kind].length>=limit || length>free-reserve) { skipped++;return false; }
      free-=length;
      items[kind].push({id,record});
      return true;
    }
    if (fields.some(field=>share[field])) {
      const byId = new Map(state.tasks.map(task=>[task.id,task]));
      const done = new Set(report.doneIds);
      // Keep the selected week's due-set and completion status, including
      // when an archived task has since been moved or marked complete.
      const due = [...report.pendingIds,...report.doneIds].filter(id=>byId.has(id));
      const selected = new Set(due);
      const projectNames = new Map();
      if (share.projects) for (const project of state.projects) {
        for (const id of project.taskIds) {
          if (!selected.has(id)) continue;
          const names=projectNames.get(id)||[];
          if (names.length<7) names.push(project.name);
          projectNames.set(id,names);
        }
      }
      const positions = new Map();
      if (share.titles || share.remarks || share.projects) for (const id of due) {
        const task = byId.get(id);
        const names = projectNames.get(id);
        if (!share.titles && !(share.remarks && task.notes?.trim()) && !names) continue;
        const entry = {number:items.tasks.length+1,done:done.has(id)};
        if (share.titles) {
          entry.title = task.title;
          entry.category = task.category;
          entry.plannedMinutes = task.duration;
          if (Number.isInteger(task.actualMinutes)) entry.actualMinutes=task.actualMinutes;
        }
        if (share.remarks && task.notes?.trim()) entry.remarks=trim(task.notes,800,entry);
        if (names) {
          if (names.length>6) shortCounts.set(entry,(shortCounts.get(entry)||0)+1);
          entry.projects=names.slice(0,6);
        }
        if (include('tasks',id,entry,64,(share.notes||share.weekNotes)?4500:0)) positions.set(id,entry.number);
      }
      if (share.notes || share.weekNotes) for (const note of state.notes) {
        if (note.reviewWeek) continue;
        const day = note.createdAt && calendar.localDay(new Date(note.createdAt));
        const linked = share.notes && note.links.some(id=>selected.has(id));
        const created = share.weekNotes && day && day>=stats.weekStart && day<=stats.weekEnd && day<=today;
        if (!linked && !created) continue;
        if (!created && !note.links.some(id=>selected.has(id)&&!share.omitTasks.has(id))) excludedNotes.add(note.id);
        const entry = {title:note.title};
        entry.body=trim(note.body,2000,entry);
        if (linked) {
          const refs=note.links.map(id=>positions.get(id)).filter(Boolean);
          if (refs.length) entry.relatedTasks=refs;
        }
        include('notes',note.id,entry,16);
      }
    }
    // Apply exclusions *after* enforcing the size budget. Removing a visible
    // entry must never reveal a different, previously omitted entry.
    const renumber = new Map();
    items.tasks=items.tasks.filter(item=>!share.omitTasks.has(item.id));
    items.notes=items.notes.filter(item=>!excludedNotes.has(item.id));
    items.tasks.forEach(({record},i)=>{
      renumber.set(record.number,i+1);
      record.number=i+1;
    });
    for (const {record} of items.notes) if (record.relatedTasks) {
      record.relatedTasks=record.relatedTasks.map(n=>renumber.get(n)).filter(Boolean);
      if (!record.relatedTasks.length) delete record.relatedTasks;
    }
    for (const kind of ['tasks','notes']) if (items[kind].length) {
      payload[kind]=items[kind].map(({record})=>{
        shortened+=shortCounts.get(record)||0;
        return record;
      });
    }
    const detailed = !!(payload.focus || payload.tasks || payload.notes);
    if ((payload.tasks || payload.notes) && (skipped || shortened)) payload.excerpts = {skipped,shortened};
    return {payload,items,detailed,skipped,shortened};
  }
  return Object.freeze({fields,build,maxLength});
});
