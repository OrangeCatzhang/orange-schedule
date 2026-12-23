(() => {
  'use strict';
  const model = window.ImportantDates;
  const api = window.weeklight;
  const tr = (key, values) => window.WeeklightI18n.t(key, values);
  const today = () => model.localDay(new Date());
  const format = day => window.WeeklightI18n.formatDate(day, { year: 'numeric', month: 'short', day: 'numeric' });
  const root = document.querySelector('#dates-content');
  const search = root.querySelector('input');
  const grid = root.querySelector('.dates-grid');
  const symbols = {
    calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1',
    cake: 'M3 20h18M4 19v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7M4 14q2 4 4 0 2 4 4 0 2 4 4 0 2 4 4 0M8 10V7m4 3V7m4 3V7M8 4v-.5m4 0V3m4 1v-.5',
    heart: 'M12 21 4 13C-2 6 7 0 12 7 17 0 26 6 20 13Z',
    flag: 'M5 22V4c6-4 8 4 15 0v11c-7 4-9-4-15 0',
    star: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
    book: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14'
  };
  let app, filter = 'all', limit = 60;
  const state = () => app.getState();
  const dayLabel = info => model.formatCount(info, tr);
  const offsetLabel = day => day === 0 ? tr('当天') : day === 1 ? tr('提前 1 天') : tr('提前 {count} 天', { count: day });
  const node = (tag, cls, text) => {
    const result = document.createElement(tag);
    if (cls) result.className = cls;
    if (text !== undefined) result.textContent = text;
    return result;
  };
  function glyph(icon) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', symbols[icon]);
    svg.append(path);
    return svg;
  }
  function button(cls, text, click) {
    const b = node('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', click);
    return b;
  }
  function card(info, projects, tasks) {
    const { item, occurrence, days, label } = info;
    const box = node('article', 'date-card');
    box.dataset.color = item.color;
    const open = button('date-card-open', '', () => edit(item.id));
    open.dataset.dateId = item.id;
    const heading = node('span', 'date-card-head');
    const symbol = node('span', 'date-symbol');
    symbol.append(glyph(item.icon));
    heading.append(symbol, node('strong', '', item.title));
    const metric = node('span', 'date-metric');
    if (label.includes('{count}')) {
      const [before, after] = model.formatCount(info, tr, '|').split('|');
      metric.append(before, node('b', '', days), after);
    } else metric.append(node('b', '', tr(label)));
    const hint = item.annual ? tr('每年 · 下次 {date}', { date: format(occurrence) }) : format(item.date);
    open.append(heading, metric, node('span', 'date-caption', hint));
    if (item.direction === 'since' && item.annual && item.date !== occurrence) {
      open.append(node('span', 'date-caption', tr('始于 {date}', { date: format(item.date) })));
    }
    const footer = node('div', 'date-card-meta');
    const alerts = item.offsets.map(offsetLabel);
    const summary = item.offsets.length ? item.time + ' · ' + alerts.join(' / ') : tr('不提醒');
    const note = node('span', '', summary);
    note.title = summary;
    footer.append(note);
    if (item.onWidget) footer.append(node('span', 'date-widget-mark', tr('桌面便签')));
    const links = node('div', 'date-links');
    if (projects.has(item.projectId)) links.append(button('date-linked', projects.get(item.projectId), () => app.openProject(item.projectId)));
    if (tasks.has(item.taskId)) links.append(button('date-linked', tasks.get(item.taskId), () => app.openTask(item.taskId)));
    box.append(open, footer, links);
    return box;
  }
  function render() {
    const data = state();
    const query = search.value.trim().toLocaleLowerCase();
    const projects = new Map(data.projects.map(item => [item.id, item.name]));
    const tasks = new Map(data.tasks.map(item => [item.id, item.title]));
    const results = data.importantDates.filter(item => (filter === 'all' || filter === item.kind) &&
      [item.title, item.date, projects.get(item.projectId), tasks.get(item.taskId)].some(value => value?.toLocaleLowerCase().includes(query)));
    const cards = model.ordered(results, today()).slice(0, limit);
    const focused = grid.contains(document.activeElement) && document.activeElement.dataset.dateId;
    grid.replaceChildren(...cards.map(info => card(info, projects, tasks)));
    if (focused) Array.from(grid.querySelectorAll('[data-date-id]')).find(el => el.dataset.dateId === focused)?.focus({ preventScroll: true });
    root.querySelectorAll('[data-date-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dateKind === filter)));
    if (!cards.length) {
      const empty = node('div', 'dates-empty');
      const isEmpty = !data.importantDates.length;
      empty.append(glyph('calendar'), node('h2', '', tr(isEmpty ? '添加第一个重要日期' : '没有匹配的结果')),
        node('p', '', tr(isEmpty ? '记下考试、生日或项目截止日，在桌面查看还有多少天。' : '试试其他搜索词或清除筛选。')));
      empty.append(button('secondary', tr(isEmpty ? '新建日期' : '清除筛选'), () => {
        if (isEmpty) edit();
        else { filter = 'all'; search.value = ''; render(); }
      }));
      grid.append(empty);
    }
    if (results.length > limit) grid.append(button('secondary', tr('显示更多'), () => { limit += 60; render(); }));
  }
  function field(parent, key, input) {
    const label = node('label', 'field');
    label.append(node('span', '', tr(key)), input);
    parent.append(label);
    return input;
  }
  function input(name, type, value) {
    const control = node('input');
    control.type = type;
    control.name = name;
    control.value = value;
    return control;
  }
  function select(name, options, current) {
    const control = node('select');
    control.name = name;
    for (const [value, text] of options) control.add(new Option(text, value));
    control.value = current || '';
    return control;
  }
  function check(parent, key, name, checked) {
    const label = node('label', 'date-check');
    const box = input(name, 'checkbox', '1');
    box.checked = checked;
    label.append(box, tr(key));
    parent.append(label);
    return box;
  }
  function picker(parent, items, linkedTask, linkedProject) {
    const { tasks, projects } = items;
    const linkFields = node('div', 'date-form-grid');
    const none = ['', tr('不关联')];
    const project = select('projectId', [none, ...projects.map(p => [p.id, p.name])], linkedProject);
    field(linkFields, '关联项目', project);
    const task = select('taskId', [none], '');
    field(linkFields, '关联计划', task);
    const searchTasks = input('taskSearch', 'search', '');
    searchTasks.placeholder = tr('搜索名称或备注…');
    if (tasks.length > 50) field(parent, '查找计划', searchTasks);
    const sorted = tasks.slice().sort((a, b) => b.date.localeCompare(a.date));
    function fill(id) {
      const q = searchTasks.value.trim().toLocaleLowerCase();
      const matches = sorted.filter(t => t.id === id || (t.title + ' ' + t.notes).toLocaleLowerCase().includes(q));
      const batch = matches.slice(0, 100);
      const current = matches.find(t => t.id === id);
      if (current && !batch.includes(current)) batch.unshift(current);
      task.options.length = 1;
      for (const t of batch) task.add(new Option(t.date + ' · ' + t.title, t.id));
      task.value = id || '';
      if (matches.length > batch.length) {
        const hint = new Option(tr('输入关键词缩小范围'), '');
        hint.disabled = true;
        task.add(hint);
      }
    }
    fill(linkedTask);
    searchTasks.oninput = () => fill(task.value);
    parent.append(linkFields);
  }
  function edit(id, seed = {}) {
    const data = state();
    const old = id && data.importantDates.find(item => item.id === id);
    if (id && !old) { app.notify('这项重要日期已被删除'); return; }
    if (document.querySelector('dialog[open]')) { app.notify('请先关闭当前编辑窗口'); return; }
    const item = old || seed;
    const kindValue = item.kind || (item.projectId ? 'milestone' : filter === 'all' ? 'countdown' : filter);
    const dialog = node('dialog', 'important-dialog');
    dialog.id = 'date-editor';
    dialog.setAttribute('aria-labelledby', 'date-editor-title');
    const form = node('form');
    const head = node('div', 'modal-head');
    const heading = node('h2', '', tr(old ? '编辑重要日期' : '新建日期'));
    heading.id = 'date-editor-title';
    const close = button('icon-button', '×', () => dialog.close());
    close.setAttribute('aria-label', tr('关闭'));
    head.append(heading, close);
    form.append(head);
    const title = field(form, '日期名称', input('title', 'text', item.title || ''));
    title.placeholder = tr('例如，考试、生日、交付截止日');
    title.maxLength = 160;
    title.required = true;
    const settings = node('div', 'date-form-grid');
    const kind = field(settings, '日期类型', select('kind', Object.entries(model.kinds).map(([k,v]) => [k,tr(v)]), kindValue));
    const date = field(settings, '日期', input('date', 'date', item.date || today()));
    date.required = true;
    date.min = '0001-01-01';
    date.max = '9999-12-31';
    const direction = field(settings, '计时方式', select('direction', [['until', tr('倒计时')], ['since', tr('正计时')]], item.direction || 'until'));
    const icon = field(settings, '图标', select('icon', Object.entries(model.icons).map(([k,v]) => [k,tr(v)]), item.icon || model.defaults[kindValue]));
    const toggles = node('div', 'date-toggles');
    const annual = check(toggles, '每年重复', 'annual', item.annual ?? ['birthday', 'anniversary'].includes(kindValue));
    const onWidget = check(toggles, '显示在桌面便签', 'onWidget', item.onWidget ?? true);
    const leap = node('p', 'date-help', tr('2 月 29 日在平年按 2 月 28 日提醒。'));
    function checkLeap() { leap.hidden = !annual.checked || !date.value.endsWith('-02-29'); }
    annual.onchange = date.onchange = checkLeap;
    checkLeap();
    kind.onchange = () => {
      annual.checked = ['birthday', 'anniversary'].includes(kind.value);
      icon.value = model.defaults[kind.value];
      checkLeap();
    };
    const colors = node('fieldset', 'date-colors');
    colors.append(node('legend', '', tr('颜色')));
    const colorNames = ['鼠尾草绿', '杏橙', '淡紫', '海蓝', '玫瑰'];
    model.colors.forEach((color, index) => {
      const radio = input('color', 'radio', color);
      radio.dataset.color = color;
      radio.checked = (item.color || 'sage') === color;
      radio.setAttribute('aria-label', tr(colorNames[index]));
      radio.title = tr(colorNames[index]);
      colors.append(radio);
    });
    form.append(settings, colors, toggles, leap);
    const alarms = node('fieldset', 'date-alarms');
    alarms.append(node('legend', '', tr('提醒日期（可多选）')));
    const offsets = item.offsets || [0];
    const common = [0, 1, 3, 7, 15];
    for (const n of common) {
      const label = node('label', 'date-check');
      const box = input('offset', 'checkbox', n);
      box.checked = offsets.includes(n);
      label.append(box, offsetLabel(n));
      alarms.append(label);
    }
    const custom = input('custom', 'text', offsets.filter(n => !common.includes(n)).join(', '));
    custom.placeholder = tr('例如 2, 10, 30');
    const clock = input('time', 'time', item.time || '09:00');
    clock.required = true;
    const timeRow = node('div', 'date-form-grid');
    field(timeRow, '其他提前天数', custom);
    field(timeRow, '提醒时间', clock);
    form.append(alarms, timeRow);
    picker(form, data, item.taskId, item.projectId);
    const message = node('p', 'error-message');
    message.setAttribute('role', 'alert');
    const footer = node('div', 'modal-footer');
    const save = node('button', 'primary', tr('保存'));
    save.type = 'submit';
    let saving = false;
    async function commit(fn) {
      if (saving) return;
      saving = save.disabled = close.disabled = true;
      message.textContent = '';
      try {
        const next = await fn();
        if (!old) { filter = 'all'; search.value = ''; }
        app.applyState(next);
        dialog.close();
      } catch (e) { message.textContent = window.WeeklightI18n.translateError(e); }
      finally { saving = save.disabled = close.disabled = false; }
    }
    if (old) {
      const remove = button('danger-button', tr('删除日期'), () => {
        if (saving) return;
        const confirm = node('dialog', 'date-confirm');
        confirm.append(node('h2', '', tr('删除这个重要日期？')), node('p', '', item.title),
          node('p', 'date-help', tr('关联的计划和项目将保留。')));
        const controls = node('div', 'modal-footer');
        controls.append(button('secondary', tr('取消'), () => confirm.close()),
          button('danger-button', tr('确定删除'), () => { confirm.close(); commit(() => api.deleteImportantDate(id)); }));
        confirm.append(controls);
        document.body.append(confirm);
        confirm.onclose = () => confirm.remove();
        confirm.showModal();
      });
      remove.id = 'delete-date';
      footer.append(remove);
    }
    footer.append(node('div', 'spacer'), button('secondary', tr('取消'), () => { if (!saving) dialog.close(); }), save);
    form.append(message, footer);
    dialog.append(form);
    dialog.onclose = () => dialog.remove();
    dialog.oncancel = e => { if (saving) e.preventDefault(); };
    form.onsubmit = e => {
      e.preventDefault();
      const values = new FormData(form);
      const extras = custom.value.trim().split(/[\s,，、]+/u).filter(Boolean);
      if (extras.some(value => !/^\d{1,3}$/.test(value) || +value > 365)) {
        message.textContent = tr('提醒天数须为 0–365 之间的整数');
        custom.focus();
        return;
      }
      const patch = { title: title.value, date: date.value, time: clock.value, direction: direction.value,
        kind: kind.value, icon: icon.value, color: values.get('color'), annual: annual.checked, onWidget: onWidget.checked,
        taskId: values.get('taskId'), projectId: values.get('projectId'),
        offsets: [...new Set([...values.getAll('offset'), ...extras].map(Number))] };
      if (old) { patch.id = id; patch.updatedAt = old.updatedAt; }
      commit(() => api.saveImportantDate(patch));
    };
    document.body.append(dialog);
    dialog.showModal();
    title.focus();
  }

  function init(options) {
    app = options;
    const tabs = root.querySelector('.date-filters');
    for (const [kind, title] of Object.entries({all: '全部', ...model.kinds})) {
      const b = button('', tr(title), () => { filter = kind; limit = 60; render(); });
      b.dataset.i18n = title;
      b.dataset.dateKind = kind;
      tabs.append(b);
    }
    search.oninput = () => { limit = 60; render(); };
    root.querySelector('#new-date').onclick = () => edit();
    api.onOpenImportantDate(id => {
      if (id === null) { filter='all'; search.value=''; limit=60; }
      app.showView('dates');
      if (id !== null) edit(id);
    });
  }
  window.WeeklightDateView = { init, edit, render, focusSearch: () => search.focus(), dayLabel };
})();
