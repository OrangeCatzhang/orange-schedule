(() => {
  'use strict';
  const api = window.weeklight;
  const i18n = window.WeeklightI18n;
  const tr = (key, values) => i18n.t(key, values);
  const dateTools = window.ImportantDates;
  const $ = selector => document.querySelector(selector);
  const dialog = $('#assistant-dialog');
  const log = $('#assistant-log');
  const form = $('#assistant-form');
  const input = $('#assistant-input');
  const ai = $('#use-ai');
  const settings = $('#ai-dialog');
  let app, busy = false, session = 0, previousDraft = null;
  function element(tag, className = '', text = '') {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  }
  function button(label, className, onClick) {
    const el = element('button', className, label);
    el.type = 'button';
    el.onclick = onClick;
    return el;
  }
  function explain() {
    $('#assistant-privacy').textContent = tr(ai.checked ? '本次会向所配置的模型发送输入内容和本地日期。' : '离线处理，保存或确认后才会更改数据。');
  }
  const openSettings = window.WeeklightModelSettings.open;
  settings.addEventListener('close', () => { ai.checked = false; explain(); });
  $('#open-ai-settings').onclick = $('#assistant-settings').onclick = openSettings;
  ai.onchange = async () => {
    explain();
    if (!ai.checked) return;
    try { if ((await api.aiStatus()).enabled) return; } catch {}
    ai.checked = false;
    explain();
    await openSettings();
  };

  function open() {
    if (document.querySelector('dialog[open]') || !app.getState()) return;
    session++;
    previousDraft = null;
    busy = false;
    form.reset();
    setBusy(false);
    explain();
    log.replaceChildren();
    const welcome = element('div','assistant-welcome');
    welcome.append(element('h3','',tr('想安排什么？')), element('p','',tr('可以新建、改期、完成或删除计划，也可以搜索计划、重要日期、项目和笔记。')));
    for (const example of ['明天下午三点安排英语学习','每周一上午九点开组会，持续三个月','创建明年六月十五日考试倒计时','查找本周未完成的工作','把明天的英语学习改到晚上八点']) {
      const sample = tr(example).replace('2027-06-15', (new Date().getFullYear()+1)+'-06-15');
      welcome.append(button(sample,'assistant-example', () => { input.value = sample; input.focus(); }));
    }
    log.append(welcome);
    dialog.showModal();
    input.focus();
  }
  function setBusy(value) {
    busy = value;
    form.querySelector('button').disabled = value;
    ai.disabled = value;
    $('#assistant-settings').disabled = value;
    input.disabled = value;
  }
  function openItem(match) {
    const current = app.getState();
    let task;
    if (match.type === 'task') {
      task = current.tasks.find(t => t.id === match.id);
      if (!task || (match.draft && (task.date !== match.date || task.time !== match.time || task.title !== match.title ||
          window.WeeklightDates.taskEndDate(task) !== match.endDate))) {
        log.append(element('p','assistant-error',tr('计划或预览已变化，请重新查询并确认')));
        log.scrollTop = log.scrollHeight;
        return;
      }
    }
    dialog.close();
    if (task) app.openPlanDraft(task,match.draft);
    else if (match.type === 'note') app.openNote(match.id);
    else if (match.type === 'project') app.openProject(match.id);
    else app.openDate(match.id);
  }
  function infoFor(match) {
    if (match.type === 'note') return tr('知识记录本') + ' · ' + tr('更新于 {date}', { date:match.date });
    if (match.type === 'project') return tr('项目');
    if (match.type === 'date') {
      const item = app.getState().importantDates.find(t => t.id === match.id);
      return tr('重要日期') + ' · ' + match.date + (item ? ' · ' + dateTools.formatCount(dateTools.describe(item, dateTools.localDay(new Date())), tr) : '');
    }
    return [match.date + (match.endDate !== match.date ? ' — ' + match.endDate : ''), match.time, tr(match.done ? '已完成' : '待办')].join(' · ');
  }
  function describeDraft(draft) {
    const parts = [draft.date && (draft.date + (draft.endDate ? ' — ' + draft.endDate : '')), draft.time];
    if (draft.duration) parts.push(tr('{count} 分钟',{ count:draft.duration }));
    if (draft.repeat) parts.push(tr({ daily:'每天重复', weekdays:'工作日重复（周一至周五）', weekly:'每周重复' }[draft.repeat]) + ' · ' + draft.until);
    if (draft.annual) parts.push(tr('每年重复'));
    if (draft.reminder != null) parts.push(draft.reminder < 0 ? tr('不提醒') : draft.reminder === 0 ? tr('开始时') : tr('提前 {count} 分钟提醒',{ count:draft.reminder }));
    return parts.filter(Boolean).join(' · ');
  }
  function draftCard(container, { action,draft }) {
    const date = action === 'countdown';
    const card = element('div', 'assistant-draft');
    card.append(element('div','assistant-kind',tr(date ? '重要日期草稿' : '计划草稿')), element('strong','',draft.title),
      element('p','',describeDraft(draft)), button(tr('检查并保存'),'primary assistant-review', () => {
        dialog.close();
        if (date) app.openDate(null,draft);
        else app.openPlanDraft(null,draft);
      }));
    container.append(card,element('p','assistant-followup',tr('可接着输入“改到下午四点”调整草稿。')));
  }
  function results(container, response) {
    const { action, matches, token } = response;
    if (!matches.length) {
      container.append(element('p','',tr('没有匹配的内容。可以缩短关键词，或换一个日期范围。')));
      return;
    }
    const batch = !!token, deleting = action === 'delete';
    const caption = batch ? deleting ? '选择要删除的计划（共 {count} 项）' : '选择要完成的计划（共 {count} 项）' :
      action === 'move' ? '选择一项检查修改（共 {count} 项）' : '找到 {count} 项';
    const list = element('div', 'assistant-list');
    const selected = new Set();
    const footer = element('div','assistant-batch');
    const more = button(tr('显示更多结果'),'text-button assistant-more',showMore);
    const apply = button('',deleting ? 'assistant-danger' : 'primary',commit);
    const all = button(tr('全选匹配项'), 'text-button', toggleAll);
    const message = element('p','assistant-error');
    let visible = 0, confirming = false;
    function sync() {
      confirming = false;
      apply.disabled = !selected.size;
      all.textContent = tr(selected.size === matches.length ? '取消全选' : '全选匹配项');
      apply.textContent = tr(deleting ? '删除所选 {count} 项' : '完成所选 {count} 项', { count:selected.size });
      message.textContent = '';
    }
    function toggleAll() {
      if (selected.size === matches.length) selected.clear();
      else for (const item of matches) selected.add(item.id);
      list.querySelectorAll('input').forEach(box => { box.checked = selected.has(box.value); });
      sync();
    }
    async function commit() {
      if (!selected.size || busy) return;
      if (!confirming) {
        confirming = true;
        message.textContent = tr(deleting ? '删除后无法撤销，关联的笔记和项目会保留。' : '只会完成勾选的计划。');
        apply.textContent = tr(deleting ? '确认删除 {count} 项' : '确认完成 {count} 项',{ count:selected.size });
        return;
      }
      setBusy(true);
      const current = session;
      container.querySelectorAll('input,button').forEach(el => { el.disabled = true; });
      try {
        await api.applyAssistant(token,[...selected]);
        container.replaceChildren(element('p','',tr(deleting ? '已删除 {count} 项计划' : '已完成 {count} 项计划',{count:selected.size})));
      } catch (error) { container.replaceChildren(element('p', 'assistant-error', i18n.translateError(error))); }
      finally { if (current === session) { setBusy(false); input.focus(); } }
    }
    function showMore() {
      const end = Math.min(matches.length, visible + 40);
      while (visible < end) {
        const match = matches[visible++];
        const row = batch ? element('label','assistant-row') : button('','assistant-row',() => openItem(match));
        if (batch) {
          const box = element('input');
          box.type = 'checkbox';
          box.value = match.id;
          box.checked = selected.has(match.id);
          box.onchange = () => { if (box.checked) selected.add(match.id); else selected.delete(match.id); sync(); };
          row.append(box);
        }
        const text = element('span');
        text.append(element('strong','',match.title),element('small','',infoFor(match)));
        if (match.draft) text.append(element('small','assistant-change','→ ' + [match.draft.title,describeDraft(match.draft)].filter(Boolean).join(' · ')));
        row.append(text);
        list.append(row);
      }
      more.hidden = visible >= matches.length;
    }
    container.append(element('h3','',tr(caption,{ count:matches.length })), list, more);
    if (batch) { footer.append(all,apply,message); container.append(footer); sync(); }
    showMore();
  }
  input.onkeydown = event => {
    if (!event.isComposing && event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    const current = session;
    const cloud = ai.checked;
    ai.checked = false;
    explain();
    setBusy(true);
    const previous = log.querySelector('.assistant-reply');
    if (previous) previous.remove();
    log.querySelector('.assistant-welcome')?.remove();
    while (log.children.length >= 4) log.firstChild.remove();
    const question = button(text,'assistant-question',() => { input.value = text; input.focus(); });
    question.title = tr('重新编辑这条指令');
    const container = element('div','assistant-reply',tr(cloud ? '正在等待模型回复…' : '正在查找…'));
    log.append(question, container);
    input.value = '';
    log.scrollTop = log.scrollHeight;
    try {
      const response = await api.askAssistant(text,cloud,cloud ? null : previousDraft);
      if (current !== session || !dialog.open) return;
      container.replaceChildren();
      previousDraft = response.draft ? response : null;
      if (response.draft) draftCard(container, response);
      else results(container, response);
    } catch (error) {
      container.replaceChildren(element('p','assistant-error',i18n.translateError(error)));
      if (current === session) input.value = text;
    } finally {
      if (current === session && dialog.open) {
        setBusy(false);
        input.focus();
        question.scrollIntoView({block:'start'});
      }
    }
  };
  dialog.onclose = () => { previousDraft = null; session++; log.replaceChildren(); form.reset(); };
  $('#open-assistant').onclick = open;
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') { event.preventDefault(); open(); }
  });
  window.WeeklightAssistant = Object.freeze({ init:context => { app = context; }, open, openSettings });
})();
