const {randomUUID} = require('node:crypto');
const {validWeek} = require('./weekly-review.js');

const ITEM_LIMIT = 10000;
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
const idsOf = records => new Set(records.map(record => record.id));
const isRecord = input => input !== null && typeof input === 'object' && !Array.isArray(input);
const nextUpdated = (previous = 0) => Math.max(Date.now(), Math.min(Number.MAX_SAFE_INTEGER, previous + 1));

function checkRecord(input) {
  if (!isRecord(input)) throw new Error('笔记或项目格式无效');
}

function textField(value, maxLength, message, required = false) {
  if (typeof value !== 'string') throw new Error(message);
  const text = required ? value.trim() : value;
  if (text.length > maxLength || (required && !text)) throw new Error(message);
  return text;
}

function references(value, known) {
  if (!Array.isArray(value) || value.length > ITEM_LIMIT || [...value].some(id => !known.has(id))) {
    throw new Error('关联的计划、笔记或项目不存在，请刷新后重试');
  }
  return [...new Set(value)];
}

function noteRecord(input, tasks) {
  if (!['work','study'].includes(input.type)) throw new Error('请选择笔记类型');
  if (!Array.isArray(input.tags) || input.tags.length > 20) throw new Error('每篇笔记最多可添加 20 个标签，每个标签为 1–40 字');
  const tags = input.tags.map(tag => textField(tag, 40, '每篇笔记最多可添加 20 个标签，每个标签为 1–40 字', true));
  if (!Number.isSafeInteger(input.updated) || input.updated < 0) throw new Error('笔记修改时间无效');
  return {
    id: input.id, type: input.type,
    ...(validWeek(input.reviewWeek) ? { reviewWeek:input.reviewWeek } : {}),
    title: textField(input.title, 160, '请填写 1–160 字的笔记标题', true),
    body: textField(input.body, 20000, '笔记正文最多可填写 20000 字'),
    tags: [...new Set(tags)], links: references(input.links, tasks), updated: input.updated,
    ...(Number.isSafeInteger(input.createdAt) && input.createdAt > 0 ? { createdAt: input.createdAt } : {}),
  };
}

function projectRecord(input, tasks, notes) {
  return {
    id: input.id, name: textField(input.name, 80, '请填写 1–80 字的项目名称', true),
    description: textField(input.description, 2000, '项目简介最多可填写 2000 字'),
    taskIds: references(input.taskIds, tasks), noteIds: references(input.noteIds, notes),
  };
}

function readCollection(value, convert) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > ITEM_LIMIT) throw new Error('笔记和项目各最多可保存 10000 项');
  const seen = new Set();
  return value.map(item => {
    if (!isRecord(item) || !validId(item.id) || seen.has(item.id)) throw new Error('备份包含无效或重复的笔记或项目 ID');
    seen.add(item.id);
    return convert(item);
  });
}

function readKnowledge(raw, tasks) {
  const taskIds = idsOf(tasks);
  const notes = readCollection(raw.notes, item => noteRecord(item, taskIds));
  const noteIds = idsOf(notes);
  const projects = readCollection(raw.projects, item => projectRecord(item, taskIds, noteIds));
  return {notes, projects};
}

function saveRecord(records, input, makeRecord) {
  checkRecord(input);
  const creating = input.id === undefined || input.id === '';
  const existing = creating ? undefined : records.find(record => record.id === input.id);
  if (!creating && !existing) throw new Error('笔记或项目已被删除，请重新打开');
  if (creating && records.length >= ITEM_LIMIT) throw new Error('笔记和项目各最多可保存 10000 项');
  const record = makeRecord(existing, existing?.id ?? randomUUID());
  if (creating) records.push(record);
  else records[records.indexOf(existing)] = record;
  return record;
}

function selectedProjects(state, projectIds) {
  return new Set(references(projectIds, idsOf(state.projects)));
}

function assignProjects(state, field, itemIds, selected) {
  const items = new Set(itemIds);
  for (const project of state.projects) {
    project[field] = selected.has(project.id)
      ? [...new Set([...project[field], ...items])]
      : project[field].filter(id => !items.has(id));
  }
}

function saveNote(state, input, projectIds) {
  const selected = projectIds === undefined ? undefined : selectedProjects(state, projectIds);
  const note = saveRecord(state.notes, input, (previous, id) => {
    if (previous && input.updated !== undefined && input.updated !== previous.updated) throw new Error('笔记已更新，请重新打开后编辑');
    return noteRecord({
      body: '', tags: [], links: [], ...previous, ...input, id, updated: nextUpdated(previous?.updated),
      createdAt: previous ? previous.createdAt : Date.now(),
    }, idsOf(state.tasks));
  });
  if (selected) assignProjects(state, 'noteIds', [note.id], selected);
  return note;
}

function saveProject(state, input) {
  return saveRecord(state.projects, input, (previous, id) => projectRecord({
    description: '', taskIds: [], noteIds: [], ...previous, ...input, id,
  }, idsOf(state.tasks), idsOf(state.notes)));
}

function setItemProjects(state, kind, id, projectIds) {
  const records = kind === 'task' ? state.tasks : kind === 'note' ? state.notes : null;
  if (!records || !records.some(item => item.id === id)) throw new Error('关联的计划、笔记或项目不存在，请刷新后重试');
  assignProjects(state, kind === 'task' ? 'taskIds' : 'noteIds', [id], selectedProjects(state, projectIds));
}

function linkSavedTasks(state, savedTasks, options) {
  if (options === undefined) return;
  if (!isRecord(options)) throw new Error('计划关联设置无效');
  const taskIds = savedTasks.map(task => task.id);
  const selected = options.projectIds === undefined ? undefined : selectedProjects(state, options.projectIds);
  if (options.sourceNoteId !== undefined) {
    const note = state.notes.find(item => item.id === options.sourceNoteId);
    if (!note) throw new Error('关联的计划、笔记或项目不存在，请刷新后重试');
    note.links = [...new Set([...note.links, ...taskIds])];
    note.updated = nextUpdated(note.updated);
  }
  if (selected) assignProjects(state, 'taskIds', taskIds, selected);
}

function pruneTaskLinks(state) {
  const known = idsOf(state.tasks);
  for (const note of state.notes) {
    const links = note.links.filter(id => known.has(id));
    if (links.length !== note.links.length) {
      note.links = links;
      note.updated = nextUpdated(note.updated);
    }
  }
  for (const project of state.projects) project.taskIds = project.taskIds.filter(id => known.has(id));
}

function deleteNote(state, id) {
  state.notes = state.notes.filter(note => note.id !== id);
  for (const project of state.projects) project.noteIds = project.noteIds.filter(noteId => noteId !== id);
}

function deleteProject(state, id) {
  state.projects = state.projects.filter(project => project.id !== id);
}

function differentContent(a, b) {
  return Object.keys(a).some(key => {
    if (key === 'updated' || key === 'createdAt') return false;
    if (!Array.isArray(a[key])) return a[key] !== b[key];
    const ids = new Set(a[key]);
    return ids.size !== b[key].length || b[key].some(id => !ids.has(id));
  });
}

function knowledgeConflicts(state, incoming) {
  const conflicts = [];
  for (const collection of ['notes', 'projects']) {
    const existing = new Map(state[collection].map(item => [item.id, item]));
    for (const item of incoming[collection]) {
      const local = existing.get(item.id);
      if (local && differentContent(item, local)) conflicts.push({collection, local, incoming: item});
    }
  }
  return conflicts;
}

function mergeKnowledge(state, incoming, choice) {
  if (!['local', 'backup'].includes(choice) && knowledgeConflicts(state, incoming).length) {
    throw new Error('备份含有同 ID 的不同笔记或项目，请确认保留的版本');
  }
  const result = {};
  for (const collection of ['notes', 'projects']) {
    const byId = new Map(state[collection].map(item => [item.id, item]));
    for (const item of incoming[collection]) {
      if (!byId.has(item.id) || choice === 'backup') byId.set(item.id, item);
    }
    if (byId.size > ITEM_LIMIT) throw new Error('笔记和项目各最多可保存 10000 项');
    result[collection] = [...byId.values()];
  }
  return result;
}

module.exports = {
  readKnowledge, saveNote, saveProject, setItemProjects, linkSavedTasks,
  pruneTaskLinks, deleteNote, deleteProject, knowledgeConflicts, mergeKnowledge,
};
