(() => {
  'use strict';
  const language = window.WeeklightI18n;
  const tr = (key, values) => language.t(key, values);
  const types = { work: '项目经验', study: '学习笔记' };
  const filters = { notebook: '', projects: '' };
  const selection = { notebook: null, projects: null };
  const batchSize = 60;
  let indexCount = batchSize;
  let app, host, view, lastDay, shellLanguage, search, list, detail, typeFilter = 'all', lastState;
  let dialogCount = 0;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function caption(tag, cls, key) {
    const node = el(tag, cls, tr(key));
    node.dataset.i18n = key;
    return node;
  }
  function action(key, id, onClick, cls = 'kb-button') {
    const button = caption('button', cls, key);
    button.type = 'button';
    button.dataset.kbAction = id;
    button.addEventListener('click', onClick);
    return button;
  }
  const state = () => app.getState();
  const notes = () => state().notes || [];
  const projects = () => state().projects || [];
  const tasks = () => state().tasks;
  const membershipKey = kind => kind === 'note' ? 'noteIds' : 'taskIds';
  function memberships(kind, id) {
    const key = membershipKey(kind);
    return projects().filter(project => project[key].includes(id)).map(project => project.id);
  }
  const typeLabel = note => tr(types[note.type]);
  const updatedDate = note => language.formatDate(note.updated, { year: 'numeric', month: 'short', day: 'numeric' });
  const byTaskDate = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
  function taskMeta(task) {
    const end = task.endDate && task.endDate !== task.date ? ' – ' + task.endDate : '';
    return task.date + end + (end ? '' : ' · ' + task.time) + (task.done ? ' · ' + tr('已完成') : '');
  }
  function searchBox(key) {
    const input = el('input', 'kb-search');
    input.type = 'search';
    input.placeholder = tr(key);
    input.setAttribute('aria-label', tr(key));
    input.dataset.i18nPlaceholder = key;
    input.dataset.i18nAriaLabel = key;
    return input;
  }
  function render(nextView) {
    if (!app || !['notebook', 'projects'].includes(nextView)) return;
    const lang = language.getLanguage();
    if (view !== nextView || lang !== shellLanguage || !host.contains(search)) {
      view = nextView;
      shellLanguage = lang;
      buildShell();
    } else if (lastState === state() && lastDay === window.ImportantDates.localDay(new Date())) {
      return;
    }
    updateContent();
  }
  function buildShell() {
    const notebook = view === 'notebook';
    indexCount = batchSize;
    host.replaceChildren();
    const layout = el('div', 'kb-layout');
    const index = el('section', 'kb-index');
    index.setAttribute('aria-label', tr(notebook ? '记录列表' : '项目列表'));
    const controls = el('div', 'kb-index-tools');
    const top = el('div', 'kb-index-head');
    top.append(caption('h2', '', notebook ? '我的记录' : '我的项目'),
      notebook ? action('写记录', 'new-note', () => editNote(), 'kb-button kb-primary')
        : action('新建项目', 'new-project', () => editProject(), 'kb-button kb-primary'));
    search = searchBox(notebook ? '搜索标题、正文或标签' : '搜索项目名称或说明');
    search.dataset.kbSearch = '';
    search.value = filters[view];
    search.addEventListener('input', () => { filters[view] = search.value; indexCount = batchSize; updateContent(); });
    controls.append(top, search);
    if (notebook) {
      const tabs = el('div', 'kb-filters');
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', tr('记录类型'));
      for (const [value, label] of Object.entries({ all: '全部', ...types })) {
        const button = action(label, 'filter', () => { typeFilter = value; indexCount = batchSize; updateContent(); }, 'kb-filter');
        button.dataset.kbType = value;
        tabs.append(button);
      }
      controls.append(tabs);
    }
    list = el('div', 'kb-list');
    detail = el('article', 'kb-paper');
    detail.setAttribute('aria-label', tr(notebook ? '阅读记录' : '项目详情'));
    index.append(controls, list);
    layout.append(index, detail);
    host.append(layout);
  }
  function syncNavigation() {
    if (view!=='notebook') return;
    for (const name of ['study-notes','notebook']) {
      document.querySelector('nav [data-view="'+name+'"]').classList.toggle('active', (name==='study-notes') === (typeFilter==='study'));
    }
  }
  function updateContent() {
    syncNavigation();
    const notebook = view === 'notebook';
    const query = filters[view].trim().toLocaleLowerCase();
    const source = notebook ? notes().slice().sort((a, b) => b.updated - a.updated) : projects();
    const matches = source.filter(item => {
      if (notebook && typeFilter !== 'all' && item.type !== typeFilter) return false;
      const words = notebook ? [item.title, item.body, ...item.tags] : [item.name, item.description];
      return !query || words.some(word => word.toLocaleLowerCase().includes(query));
    });
    const current = matches.find(item => item.id === selection[view]) || matches[0];
    selection[view] = current?.id || null;
    const focusId = list.contains(document.activeElement) ? document.activeElement.dataset.kbId : null;
    const scroll = list.scrollTop;
    list.replaceChildren();
    detail.replaceChildren();
    lastState = state();
    lastDay = window.ImportantDates.localDay(new Date());
    for (const tab of host.querySelectorAll('[data-kb-type]')) tab.setAttribute('aria-pressed', String(tab.dataset.kbType === typeFilter));
    if (!current) {
      const hasFilter = !!query || (notebook && typeFilter !== 'all');
      list.append(caption('p', 'kb-empty-line', hasFilter ? '没有匹配的结果' : notebook ? '记录列表为空' : '项目列表为空'));
      const blank = el('div', 'kb-blank');
      blank.append(caption('h2', '', hasFilter ? '没有匹配的结果' : notebook ? '写下第一条知识记录' : '创建第一个项目'),
        caption('p', '', hasFilter ? '试试其他搜索词或清除筛选。' : notebook ? '记下一个学到的概念，或把计划中的经验留给下次参考。' : '给项目起个名字，再把相关计划和笔记放在一起。'));
      if (hasFilter) blank.append(action('清除筛选', 'clear', () => {
        filters[view] = search.value = '';
        if (notebook) typeFilter = 'all';
        updateContent();
        search.focus();
      }));
      detail.append(blank);
      return;
    }
    const entries = document.createDocumentFragment();
    const visible = matches.slice(0, indexCount);
    if (!visible.includes(current)) visible.unshift(current);
    for (const item of visible) {
      const button = el('button', 'kb-entry');
      button.type = 'button';
      button.dataset.kbId = item.id;
      button.setAttribute('aria-current', String(item.id === current.id));
      button.append(el('strong', '', notebook ? item.title : item.name));
      button.append(el('span', 'kb-meta', notebook ? typeLabel(item) + ' · ' + updatedDate(item)
        : tr('{tasks} 项计划 · {notes} 条记录', { tasks: item.taskIds.length, notes: item.noteIds.length })));
      button.addEventListener('click', () => { selection[view] = item.id; updateContent(); });
      entries.append(button);
    }
    list.append(entries);
    if (visible.length < matches.length) list.append(action('显示更多', 'more-entries', () => {
      indexCount += batchSize;
      updateContent();
      list.children[Math.min(visible.length, list.children.length - 1)].focus();
    }, 'kb-text-button'));
    list.scrollTop = scroll;
    if (focusId) Array.from(list.children).find(child => child.dataset.kbId === focusId)?.focus({ preventScroll: true });
    if (notebook) drawNote(current);
    else drawProject(current);
  }
  function group(key, button) {
    const section = el('section', 'kb-section');
    const header = el('div', 'kb-group-head');
    header.append(caption('h3', '', key));
    if (button) header.append(button);
    section.append(header);
    return section;
  }
  function linkRow(title, meta, fn) {
    const button = el('button', 'kb-link-row');
    button.type = 'button';
    const label = el('span', 'kb-link-content');
    label.append(el('strong', '', title), el('small', 'kb-meta', meta));
    const arrow = el('span', 'kb-arrow', '›');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(label, arrow);
    button.addEventListener('click', fn);
    return button;
  }
  function addRows(section, items, makeRow) {
    let count = 0;
    function moreRows() {
      const end = Math.min(count + batchSize, items.length);
      const fragment = document.createDocumentFragment();
      for (; count < end; count++) fragment.append(makeRow(items[count]));
      section.append(fragment);
      if (count < items.length) {
        const more = action('显示更多', 'more-links', () => {
          const previousCount = section.children.length;
          more.remove();
          moreRows();
          section.children[previousCount - 1].focus();
        }, 'kb-text-button');
        section.append(more);
      }
    }
    moreRows();
  }
  function linked(items, ids) {
    const lookup = new Set(ids);
    return items.filter(item => lookup.has(item.id));
  }
  function drawNote(note) {
    const header = el('div', 'kb-detail-head');
    const badge = el('span', 'kb-badge kb-' + note.type, typeLabel(note));
    header.append(badge, action('编辑记录', 'edit-note', () => editNote(note.id)));
    detail.append(header, el('h2', 'kb-title', note.title),
      el('p', 'kb-meta', tr('更新于 {date}', { date: updatedDate(note) })));
    if (note.tags.length) {
      const tags = el('div', 'kb-tags');
      for (const tag of note.tags) tags.append(el('span', 'kb-tag', '#' + tag));
      detail.append(tags);
    }
    detail.append(note.body ? el('div', 'kb-body', note.body) : caption('p', 'kb-body kb-muted', '尚未填写正文。'));
    const taskGroup = group('关联计划', action('选择计划', 'note-tasks', () => editNoteTasks(note.id), 'kb-text-button'));
    const linkedTasks = linked(tasks(), note.links).sort(byTaskDate);
    addRows(taskGroup, linkedTasks, task => linkRow(task.title, taskMeta(task), () => app.openTask(task.id)));
    if (!linkedTasks.length) taskGroup.append(caption('p', 'kb-hint', '还没有关联计划。'));
    const related = projects().filter(project => project.noteIds.includes(note.id));
    const projectGroup = group('所属项目', action('选择项目', 'note-projects', () => chooseProjects('note', note.id), 'kb-text-button'));
    const projectButtons = el('div', 'kb-tags');
    for (const project of related) {
      const button = el('button', 'kb-project-chip', project.name);
      button.type = 'button';
      button.addEventListener('click', () => openProject(project.id));
      projectButtons.append(button);
    }
    projectGroup.append(related.length ? projectButtons : caption('p', 'kb-hint', '尚未加入项目。'));
    const footer = el('div', 'kb-footer');
    footer.append(action(note.type === 'study' ? '安排复习' : '创建跟进计划', 'follow-up', () => app.planFromNote(note), 'kb-button kb-primary'),
      action('删除记录', 'delete-note', () => removeItem('note', note), 'kb-danger'));
    detail.append(taskGroup, projectGroup, footer);
  }
  function drawProject(project) {
    const header = el('div', 'kb-detail-head');
    header.append(caption('span', 'kb-badge', '项目'), action('编辑项目', 'edit-project', () => editProject(project.id)));
    detail.append(header, el('h2', 'kb-title', project.name));
    if (project.description) detail.append(el('p', 'kb-project-description', project.description));
    const linkedTasks = linked(tasks(), project.taskIds).sort(byTaskDate);
    const linkedNotes = linked(notes(), project.noteIds).sort((a, b) => b.updated - a.updated);
    const count = linkedTasks.filter(task => task.done).length;
    const progressGroup = group('计划进度');
    const progressText = tr('已完成 {done} / {total} 项计划', { done: count, total: linkedTasks.length });
    const progress = el('progress', 'kb-progress');
    progress.max = linkedTasks.length || 1;
    progress.value = count;
    progress.setAttribute('aria-label', progressText);
    progressGroup.append(el('p', 'kb-meta', progressText), progress);
    const taskGroup = group('项目计划', action('选择计划', 'project-tasks', () => editProjectItems(project.id, 'task'), 'kb-text-button'));
    addRows(taskGroup, linkedTasks, task => linkRow(task.title, taskMeta(task), () => app.openTask(task.id)));
    if (!linkedTasks.length) taskGroup.append(caption('p', 'kb-hint', '选择已有计划，开始跟踪这个项目的进度。'));
    const noteGroup = group('项目记录', action('选择记录', 'project-notes', () => editProjectItems(project.id, 'note'), 'kb-text-button'));
    addRows(noteGroup, linkedNotes, note => linkRow(note.title, typeLabel(note) + ' · ' + updatedDate(note), () => readNote(note.id)));
    if (!linkedNotes.length) noteGroup.append(caption('p', 'kb-hint', '把已有笔记加入项目，也可以直接写一条记录。'));
    const footer = el('div', 'kb-footer');
    footer.append(action('为项目写记录', 'project-new-note', () => editNote(null, { projectId: project.id }), 'kb-button kb-primary'),
      action('删除项目', 'delete-project', () => removeItem('project', project), 'kb-danger'));
    const dates = group('重要日期', action('添加项目节点', 'project-add-date', () =>
      window.WeeklightDateView.edit(null, { projectId: project.id, kind: 'milestone' }), 'kb-text-button'));
    const milestones = state().importantDates.filter(item => item.projectId === project.id);
    for (const info of window.ImportantDates.ordered(milestones, lastDay)) {
      dates.append(linkRow(info.item.title, info.occurrence + ' · ' + window.WeeklightDateView.dayLabel(info),
        () => window.WeeklightDateView.edit(info.item.id)));
    }
    if (!milestones.length) dates.append(caption('p', 'kb-hint', '可以为项目添加截止日或阶段目标。'));
    detail.append(progressGroup, dates, taskGroup, noteGroup, footer);
  }
  function reveal(target, id) {
    filters[target] = '';
    if (target === 'notebook') typeFilter = 'all';
    selection[target] = id;
    if (target === view && search) search.value = '';
    lastState = null;
    app.showView(target);
  }
  function readNote(id) { if (notes().some(item => item.id === id)) reveal('notebook', id); }
  function openProject(id) { if (projects().some(item => item.id === id)) reveal('projects', id); }

  // Dialogs live outside the view so a broadcast or a clock tick cannot discard a draft.
  function modal(titleKey, submitKey, danger = false) {
    const dialog = el('dialog', 'kb-dialog');
    const form = el('form', 'kb-form');
    const title = caption('h2', '', titleKey);
    title.id = 'kb-dialog-heading-' + ++dialogCount;
    dialog.setAttribute('aria-labelledby', title.id);
    const content = el('div', 'kb-fields');
    const error = el('p', 'kb-error');
    error.setAttribute('role', 'alert');
    const footer = el('div', 'kb-dialog-footer');
    const cancel = action('取消', 'cancel', () => dialog.close());
    const save = caption('button', danger ? 'kb-button kb-destructive' : 'kb-button kb-primary', submitKey);
    save.type = 'submit';
    save.dataset.kbAction = 'save';
    footer.append(cancel, save);
    form.append(title, content, error, footer);
    dialog.append(form);
    dialog.addEventListener('click', event => event.stopPropagation());
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    return {
      content,
      open(onSubmit, focus) {
        let saving = false;
        dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
        form.addEventListener('submit', async event => {
          event.preventDefault();
          if (saving) return;
          saving = true;
          cancel.disabled = save.disabled = true;
          error.textContent = '';
          try {
            await onSubmit();
            dialog.close();
          } catch (err) {
            error.textContent = language.translateError(err);
          } finally {
            saving = false;
            cancel.disabled = save.disabled = false;
          }
        });
        document.body.append(dialog);
        if (focus) focus.autofocus = true;
        dialog.showModal();
      }
    };
  }
  function field(container, key, element) {
    const label = el('label', 'kb-field');
    label.append(caption('span', '', key), element);
    container.append(label);
    return element;
  }
  function textField(container, label, name, value, multiline = false) {
    const input = el(multiline ? 'textarea' : 'input');
    input.name = name;
    input.value = value || '';
    field(container, label, input);
    return input;
  }
  // The picker keeps selections when searching and paginates long repeat-task series.
  function picker(container, items, previous, emptyKey) {
    const picked = new Set(previous);
    const original = new Set(previous);
    const input = searchBox('搜索可关联的内容');
    const choices = el('div', 'kb-choices');
    let limit = batchSize;
    const draw = () => {
      const query = input.value.trim().toLocaleLowerCase();
      const found = items.filter(item => (item.name + ' ' + item.meta).toLocaleLowerCase().includes(query));
      const fragment = document.createDocumentFragment();
      for (const item of found.slice(0, limit)) {
        const row = el('label', 'kb-choice');
        const check = el('input');
        check.type = 'checkbox';
        check.value = item.id;
        check.checked = picked.has(item.id);
        check.addEventListener('change', () => { if (check.checked) picked.add(item.id); else picked.delete(item.id); });
        const label = el('span', 'kb-link-content');
        label.append(el('strong', '', item.name), el('small', 'kb-meta', item.meta));
        row.append(check, label);
        fragment.append(row);
      }
      if (!found.length) fragment.append(caption('p', 'kb-empty-line', items.length ? '没有匹配的结果' : emptyKey));
      if (limit < found.length) fragment.append(action('显示更多', 'more', () => {
        const firstNew = limit;
        limit += batchSize;
        draw();
        choices.children[firstNew]?.querySelector('input')?.focus();
      }, 'kb-text-button'));
      choices.replaceChildren(fragment);
    };
    input.addEventListener('input', () => { limit = batchSize; draw(); });
    container.append(input, choices);
    draw();
    // Merge only the links changed in this picker into the latest persisted selection.
    return latest => [...new Set([...latest.filter(id => !original.has(id) || picked.has(id)),
      ...[...picked].filter(id => !original.has(id))])];
  }
  function dataItems(kind) {
    if (kind === 'task') return tasks().slice().sort(byTaskDate).map(task => ({ id: task.id, name: task.title, meta: taskMeta(task) }));
    if (kind === 'note') return notes().slice().sort((a, b) => b.updated - a.updated).map(note => ({ id: note.id, name: note.title, meta: typeLabel(note) }));
    return projects().map(project => ({ id: project.id, name: project.name, meta: project.description }));
  }
  function requireItem(items, id) {
    const item = items.find(item => item.id === id);
    if (!item) throw Error(tr('这项内容已被删除。'));
    return item;
  }
  function editProjectItems(id, kind) {
    const key = membershipKey(kind);
    const project = requireItem(projects(), id);
    const dialog = modal(kind === 'note' ? '选择项目记录' : '选择项目计划', '保存');
    const getIds = picker(dialog.content, dataItems(kind), project[key], kind === 'note' ? '暂无可关联的记录。' : '暂无可关联的计划。');
    dialog.open(async () => {
      const current = requireItem(projects(), id);
      app.applyState(await window.weeklight.saveProject({ id, [key]: getIds(current[key]) }));
    });
  }
  function editNoteTasks(id) {
    const note = requireItem(notes(), id);
    const dialog = modal('选择关联计划', '保存');
    const getIds = picker(dialog.content, dataItems('task'), note.links, '暂无可关联的计划。');
    dialog.open(async () => {
      const current = requireItem(notes(), id);
      app.applyState(await window.weeklight.saveNote({ id, updated: current.updated, links: getIds(current.links) }));
    });
  }
  function chooseProjects(kind, id) {
    requireItem(kind === 'note' ? notes() : tasks(), id);
    const dialog = modal('选择所属项目', '保存');
    const getIds = picker(dialog.content, dataItems('project'), memberships(kind, id), '还没有项目。可在侧栏的「项目」中新建。');
    dialog.open(async () => {
      app.applyState(await window.weeklight.setItemProjects(kind, id, getIds(memberships(kind, id))));
    });
  }
  function editProject(id) {
    const project = id ? requireItem(projects(), id) : {};
    const dialog = modal(id ? '编辑项目' : '新建项目', '保存');
    const name = textField(dialog.content, '项目名称', 'name', project.name);
    name.required = true;
    name.maxLength = 80;
    const description = textField(dialog.content, '项目说明', 'description', project.description, true);
    description.maxLength = 2000;
    dialog.open(async () => {
      const previous = new Set(projects().map(item => item.id));
      if (!name.value.trim()) throw Error(tr('请填写项目名称。'));
      const next = await window.weeklight.saveProject({ ...(id ? { id } : {}), name: name.value.trim(), description: description.value });
      const selected = id || next.projects.find(item => !previous.has(item.id))?.id;
      app.applyState(next);
      openProject(selected);
    }, name);
  }
  function editNote(id, { task, projectId, initialType } = {}) {
    const note = id ? requireItem(notes(), id) : {};
    const dialog = modal(id ? '编辑记录' : '写记录', '保存');
    const title = textField(dialog.content, '记录标题', 'title', note.title || task?.title);
    title.required = true;
    title.maxLength = 160;
    const type = el('select');
    type.name = 'type';
    for (const [value, key] of Object.entries(types)) {
      const option = caption('option', '', key);
      option.value = value;
      type.append(option);
    }
    type.value = note.type || initialType || (task?.category === 'study' || (!task && !projectId && typeFilter === 'study') ? 'study' : 'work');
    field(dialog.content, '记录类型', type);
    const body = textField(dialog.content, '正文', 'body', note.body, true);
    body.maxLength = 20000;
    body.rows = 6;
    if (task) {
      dialog.content.append(el('p', 'kb-hint', tr('来自计划「{title}」', { title: task.title })));
      if (task.notes) {
        const copy = action('复制计划备注到正文', 'copy-task-notes', () => {
          body.value += (body.value ? '\n\n' : '') + task.notes;
          copy.disabled = true;
          body.focus();
        }, 'kb-text-button');
        dialog.content.append(copy);
      }
    }
    const tags = textField(dialog.content, '标签（用逗号分隔）', 'tags', (note.tags || []).join(', '));
    const startIds = id ? memberships('note', id) : projectId ? [projectId] : [];
    let getIds = latest => latest;
    if (projects().length) {
      const membership = el('details', 'kb-disclosure');
      membership.append(caption('summary', '', '所属项目'));
      getIds = picker(membership, dataItems('project'), startIds, '还没有项目。可在侧栏的「项目」中新建。');
      dialog.content.append(membership);
    }
    dialog.open(async () => {
      const previous = new Set(notes().map(item => item.id));
      const current = id ? { id, updated: note.updated } : { links: task ? [task.id] : [] };
      if (!title.value.trim()) throw Error(tr('请填写记录标题。'));
      const next = await window.weeklight.saveNote({ ...current, title: title.value.trim(),
        body: body.value, type: type.value, tags: [...new Set(tags.value.split(/[,，]/u).map(v => v.trim()).filter(Boolean))] },
        getIds(id ? memberships('note', id) : startIds));
      const selected = id || next.notes.find(item => !previous.has(item.id))?.id;
      app.applyState(next);
      readNote(selected);
    }, title);
  }
  function removeItem(kind, item) {
    const note = kind === 'note';
    const dialog = modal(note ? '删除这条记录？' : '删除这个项目？', '确定删除', true);
    dialog.content.append(el('p', 'kb-delete-name', item.title || item.name), caption('p', 'kb-hint',
      note ? '删除后将移除这条记录及其关联。已有计划和项目会保留。' : '删除后将移除项目及其关联。项目中的计划和笔记会保留。'));
    dialog.open(async () => {
      app.applyState(await (note ? window.weeklight.deleteNote(item.id) : window.weeklight.deleteProject(item.id)));
    });
  }
  function init(options) {
    app = options;
    host = document.querySelector('#knowledge-content');
    host.addEventListener('click', event => event.stopPropagation());
  }
  window.WeeklightKnowledge = Object.freeze({ init, render, readNote, openProject, chooseProjects, syncNavigation,
    writeStudyNote() { editNote(null, { initialType: 'study' }); },
    selectNotes(filter) {
      typeFilter = filter;
      filters.notebook = '';
      if (view === 'notebook' && search) search.value = '';
      lastState = null;
    },
    capture(taskId) { editNote(null, { task: requireItem(tasks(), taskId) }); },
    focusSearch() { search?.focus(); }
  });
})();
