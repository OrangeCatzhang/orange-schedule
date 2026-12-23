(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const api = window.weeklight, i18n = window.WeeklightI18n;
  const tr = (key,values) => i18n.t(key,values);
  const model = window.WeeklightWeekly;
  const today = () => window.ImportantDates.localDay(new Date());
  const currentWeek = () => model.monday(today());
  const root = $('#review-body');
  const category = {work:'工作 / 项目',study:'学习 / 成长',life:'生活 / 日常'};
  const readKey = 'orange.lastReadReview';
  let app, selected = null, live = false, tab = 'pending', filter = '', limit = 8;
  let summary = null, pending = false, saving = false, lastWeek;
  function el(tag,className = '',text = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }
  function button(text,className,action) {
    const node = el('button',className,text);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  function status(message) {
    const box = $('#review-error');
    box.hidden = !message;
    box.textContent = message || '';
  }
  function duration(minutes) {
    const hours = Math.floor(minutes/60), rest = minutes%60;
    return [hours ? tr('{count} 小时',{count:hours}) : '',rest || !hours ? tr('{count} 分钟',{count:rest}) : ''].filter(Boolean).join(' ');
  }
  function latest() {
    const start = model.addDays(currentWeek(),-7);
    return app.getState().weeklyReviews.find(item=>item.start===start &&
      (item.doneIds.length || item.pendingIds.length || Object.values(item.metrics).some(Boolean)));
  }
  function badge() {
    const previous = latest();
    $('#weekly-badge').hidden = !previous || previous.start === localStorage.getItem(readKey);
    $('#weekly-badge').title = tr('上周回顾已生成');
  }
  function select(start) {
    if (!model.validWeek(start) || start > currentWeek()) return;
    selected = start;
    live = false;
    filter = '';
    tab = 'pending';
    limit = 8;
    status('');
    render();
  }
  function data() {
    const state = app.getState();
    const report = model.forWeek(state,selected,today(),live);
    const total = model.totals(report);
    const tasks = new Map(state.tasks.map(task => [task.id,task]));
    const sortTasks = ids => ids.map(id=>tasks.get(id)).filter(Boolean)
      .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    const active = summary?.week === selected && summary.live === live && summary.language === i18n.getLanguage();
    if (active && summary.expected !== JSON.stringify(window.WeeklightReviewContext.build(state,report,today(),summary.options).payload)) {
      summary=null;
    }
    const result=active && summary;
    return { report, total, metrics:report.metrics, text:result ? result.text : report.aiText, detailed:!!result?.detailed,
      projects:model.projects(state,report),
      done:sortTasks(report.doneIds), pending:sortTasks(report.pendingIds),
      saved:state.notes.find(note=>note.reviewWeek===selected),
      rate:total.due ? Math.round(100*total.done/total.due) : null };
  }
  function overview({total,metrics,report,pending:unfinished}) {
    const lines = [];
    if (total.due) {
      lines.push(tr('共 {due} 项计划到期，已完成 {done} 项，剩余 {pending} 项。',{
        due:total.due,done:total.done,pending:total.due-total.done
      }));
      const key = model.categories.slice().sort((a,b)=>report.groups[b].planned-report.groups[a].planned)[0];
      lines.push(tr('预计投入最多的是「{category}」，共 {time}。',{category:tr(category[key]),time:duration(report.groups[key].planned)}));
    } else lines.push(tr('这一周没有到期的计划。'));
    if (metrics.ongoing) lines.push(tr('另有 {count} 项跨周计划，按结束日期统计。',{count:metrics.ongoing}));
    if (metrics.undated) lines.push(tr('有 {count} 项已完成的旧计划缺少完成时间，未计入完成记录。',{count:metrics.undated}));
    if (metrics.futureBulk) lines.push(tr('另有 {count} 项未来计划被批量提前完成，未计入完成记录。',{count:metrics.futureBulk}));
    if (unfinished.some(t=>!t.done && window.WeeklightDates.taskEndDate(t)<today())) {
      lines.push(tr('仍有计划已过期，可在未完成清单里重新安排日期。'));
    }
    return lines;
  }
  function metric(title,value,sub) {
    const item = el('div','review-metric');
    item.append(el('span','',tr(title)),el('strong','',value),el('small','',sub));
    return item;
  }
  function renderSummary(info) {
    const {total,metrics,report,rate,text} = info;
    const panel = el('div','review-overview review-card');
    const ring = el('div','review-ring');
    ring.style.setProperty('--percent',(rate || 0)+'%');
    const inner = el('div');
    inner.append(el('strong','',rate === null ? '—' : rate+'%'),el('small','',tr('完成率')));
    ring.append(inner);
    const copy = el('div','review-intro');
    const heading = selected === currentWeek() ? '本周概览' : selected === model.addDays(currentWeek(),-7) ? '上周概览' : '周概览';
    copy.append(el('h2','',tr(heading)),el('p','',overview(info).join(' ')));
    const source = el('div','review-source');
    const archived = app.getState().weeklyReviews.some(r=>r.start===selected);
    const description = report.generatedAt ? tr('自动归档于 {date}',{date:window.ImportantDates.localDay(new Date(report.generatedAt))}) :
      selected===currentWeek() ? tr('本周尚未结束，数据随计划更新。') : tr('根据现有计划和已记录的历史统计。');
    source.append(el('span','',description));
    if (selected < currentWeek()) {
      const toggle = button(tr(live ? (archived ? '查看归档' : '按历史统计') : '按当前状态重算'),'text-button review-recalculate',()=>{live=!live;render();});
      toggle.title = tr('重新统计不会改写归档。');
      source.append(toggle);
    }
    copy.append(source);
    panel.append(ring,copy);
    const numbers = el('div','review-metrics');
    numbers.append(metric('预计投入',duration(total.planned),tr('按到期计划汇总')),
      metric('实际用时',total.recorded ? duration(total.actual) : tr('未记录'),tr('已填写 {n} / {all} 项',{n:total.recorded,all:total.due})),
      metric('完成记录',String(metrics.completed),tr('按勾选日期去重')),
      metric('新增笔记',String(metrics.workNotes+metrics.studyNotes),tr('工作 {work} · 学习 {study}',{work:metrics.workNotes,study:metrics.studyNotes})));
    panel.append(numbers);
    root.append(panel);
    if (text) {
      const aiCard = el('section','review-card review-model');
      aiCard.append(el('h3','',tr(info.detailed?'AI 总结与行动建议':'AI 总结')),el('p','',text),el('small','',tr('由模型生成，请核对后使用。')));
      root.append(aiCard);
    }
  }
  function renderBreakdown(info) {
    const card = el('section','review-card review-breakdown');
    card.append(el('h3','',tr('时间分配')));
    for (const key of model.categories) {
      const group = info.report.groups[key];
      const row = el('div','review-time');
      row.dataset.kind = key;
      const label = el('div','review-time-label');
      label.append(el('strong','',tr(category[key])),el('span','',tr('完成 {done} / {total}',{done:group.done,total:group.due})));
      const bar = el('div','review-bar');
      const fill = el('i');
      fill.style.width = (info.total.planned ? 100*group.planned/info.total.planned : 0)+'%';
      bar.append(fill);
      row.append(label,bar,el('small','',tr('预计 {plan} · 实际 {real}',{
        plan:duration(group.planned),real:group.recorded ? duration(group.actual) : tr('未记录')
      })));
      card.append(row);
    }
    const m = info.metrics;
    card.append(el('div','review-activity',tr('改期 {move} · 重新打开 {reopen} · 删除 {del} · 逾期未完成 {overdue}',{
      move:m.rescheduled,reopen:m.reopened,del:m.deleted,overdue:m.overdue
    })));
    return card;
  }
  function taskList(info) {
    const card = el('section','review-card review-tasks');
    const header = el('div','review-task-head');
    header.append(el('h3','',tr('到期计划')));
    for (const key of ['pending','done']) {
      const count = key === 'pending' ? info.report.pendingIds.length : info.report.doneIds.length;
      const btn = button(tr(key==='pending'?'未完成':'已完成')+' '+count,'review-switch',()=>{
        tab=key;limit=8;render();
      });
      btn.dataset.reviewTab=key;
      btn.setAttribute('aria-pressed',String(tab===key));
      header.append(btn);
    }
    const input = el('input','review-search');
    input.type='search';
    input.placeholder=tr('搜索所选周的计划');
    input.setAttribute('aria-label',input.placeholder);
    input.value=filter;
    const list = el('div','review-task-list');
    function update() {
      list.replaceChildren();
      const matches = info[tab].filter(t=>(t.title+' '+t.notes).toLowerCase().includes(filter.toLowerCase().trim()));
      const missing = (tab==='pending'?info.report.pendingIds:info.report.doneIds).length - info[tab].length;
      for (const task of matches.slice(0,limit)) {
        const row = el('div','review-task');
        const link = button('','review-task-open',()=>app.openPlanDraft(task));
        const changed = !!task.done !== (tab==='done') || window.WeeklightDates.taskEndDate(task) > model.addDays(selected,6) ||
          window.WeeklightDates.taskEndDate(task) < selected;
        const detail = [window.WeeklightDates.taskEndDate(task),tr(category[task.category]), changed ? tr('状态或日期已更新') : ''];
        link.append(el('strong','',task.title),el('small','',detail.filter(Boolean).join(' · ')));
        row.append(link);
        if (tab==='pending' && !task.done && !changed) {
          const start = model.addDays(currentWeek(),7);
          const move = button(tr('安排到下周'),'text-button review-arrange',
            ()=>app.openPlanDraft(task,window.WeeklightDates.shiftTaskDates(task,start)));
          move.title=tr('先在编辑窗口核对 {date}，保存后才会改期。',{date:start});
          row.append(move);
        }
        list.append(row);
      }
      if (!matches.length) list.append(el('p','review-blank',tr(filter?'没有匹配的计划':tab==='pending'?'这周没有未完成的到期计划。':'还没有已完成的到期计划。')));
      if (matches.length>limit) list.append(button(tr('显示更多结果'),'text-button',()=>{limit+=20;update();}));
      if (missing) list.append(el('p','review-blank',tr('其中 {count} 项已从计划中删除，仅保留统计。',{count:missing})));
    }
    input.oninput=()=>{filter=input.value;limit=8;update();};
    card.append(header,input,list);
    update();
    return card;
  }
  function projectList(info) {
    const card=el('section','review-card review-projects');
    card.append(el('h3','',tr('项目进度')),el('p','',tr('按当前项目关联统计，共享计划在周报总数中只算一次。')));
    const list=el('div');
    function show(max) {
      list.replaceChildren();
      for (const p of info.projects.slice(0,max)) {
        const item=button('','review-project',()=>app.openProject(p.id));
        item.append(el('strong','',p.name),el('small','',tr('完成 {done} / {total}',{done:p.done,total:p.due})));
        list.append(item);
      }
      if (info.projects.length>max) list.append(button(tr('显示更多结果'),'text-button',()=>show(max+20)));
    }
    show(6);
    card.append(list);
    return card;
  }
  function markdown(info,short = false) {
    const {report,total,metrics:m} = info;
    const lines=['# '+tr('周报')+' · '+report.start+' — '+model.addDays(report.start,6),'',...overview(info),'',
      '- '+tr('完成记录')+' · '+m.completed,
      '- '+tr('预计投入')+' · '+duration(total.planned),
      '- '+tr('实际用时')+' · '+(total.recorded ? duration(total.actual) : tr('未记录'))+' · '+tr('已填写 {n} / {all} 项',{n:total.recorded,all:total.due}),
      '- '+tr('改期 {move} · 重新打开 {reopen} · 删除 {del} · 逾期未完成 {overdue}',{move:m.rescheduled,reopen:m.reopened,del:m.deleted,overdue:m.overdue}),
      '- '+tr('新增笔记')+' · '+tr('工作 {work} · 学习 {study}',{work:m.workNotes,study:m.studyNotes}),'','## '+tr('时间分配')];
    for (const key of model.categories) {
      const group=report.groups[key];
      lines.push('- '+tr(category[key])+' · '+tr('完成 {done} / {total}',{done:group.done,total:group.due})+' · '+
        tr('预计 {plan} · 实际 {real}',{plan:duration(group.planned),real:group.recorded ? duration(group.actual) : tr('未记录')}));
    }
    const safe = value => value.replace(/[\r\n]/g,' ').replace(/([\\*_<>#\[\]])/g,'\\$1');
    if (info.text) lines.push('','## '+tr(info.detailed?'AI 总结与行动建议':'AI 总结'),
      info.text.split(/\r?\n/).map(safe).join('\n'),tr('由模型生成，请核对后使用。'));
    for (const key of ['pending','done']) {
      if (!info[key].length) continue;
      lines.push('','## '+tr(key==='pending'?'未完成':'已完成'));
      const entries=short?info[key].slice(0,12):info[key];
      for (const task of entries) lines.push('- '+safe(task.title));
      if (entries.length<info[key].length) lines.push(tr('另有 {count} 项可在关联计划中查看。',{count:info[key].length-entries.length}));
    }
    if (info.projects.length) {
      lines.push('','## '+tr('项目进度'));
      for (const p of info.projects.slice(0,short?10:undefined)) lines.push('- '+safe(p.name)+' · '+p.done+' / '+p.due);
    }
    return lines.join('\n');
  }
  function render() {
    const current = currentWeek();
    if (!selected) selected = !$('#weekly-badge').hidden ? latest()?.start || current : current;
    if (lastWeek && selected === lastWeek && current !== lastWeek) selected = current;
    lastWeek = current;
    if (selected > current) selected = current;
    const previous=latest();
    if (selected === previous?.start) { localStorage.setItem(readKey,selected); badge(); }
    const info=data();
    const dateFormat=day=>i18n.formatDate(day,{month:'short',day:'numeric',year:'numeric'});
    $('#review-period').textContent=dateFormat(selected)+' — '+dateFormat(model.addDays(selected,6));
    $('#review-jump').value=selected;
    $('#review-jump').max=today();
    $('#review-prev').disabled=selected<='0001-01-01';
    $('#review-next').disabled=selected>=current;
    $('#review-last').classList.toggle('active',selected===model.addDays(current,-7));
    $('#review-current').classList.toggle('active',selected===current);
    $('#review-save').textContent=tr(info.saved ? '查看已存周报' : '存入记录本');
    $('#review-save').disabled=saving;
    $('#review-ai').disabled=pending;
    $('#review-ai [data-i18n]').textContent=tr(pending?'正在生成…':'AI 总结');
    const focused=document.activeElement?.classList.contains('review-search');
    const range=focused?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
    root.replaceChildren();
    renderSummary(info);
    const grid=el('div','review-grid');
    grid.append(renderBreakdown(info),taskList(info));
    root.append(grid);
    if (info.projects.length) root.append(projectList(info));
    root.append(el('p','review-method',tr('每周一自动归档上周数据。跨天计划只按结束日期统计一次。实际用时来自手动填写，未填写的计划不计入实际用时。')));
    if (focused) { const box=$('.review-search');box.focus({preventScroll:true});box.setSelectionRange(...range); }
  }
  $('#review-prev').onclick=()=>select(model.addDays(selected,-7));
  $('#review-next').onclick=()=>select(model.addDays(selected,7));
  $('#review-current').onclick=()=>select(currentWeek());
  $('#review-last').onclick=()=>select(model.addDays(currentWeek(),-7));
  $('#review-jump').onchange=e=>{
    if (e.target.value && e.target.checkValidity()) select(model.monday(e.target.value));
    else e.target.value=selected;
  };
  $('#review-save').onclick=async()=>{
    if (saving) return;
    const info=data();
    if (info.saved) { app.openNote(info.saved.id); return; }
    const week=selected;
    saving=true;
    $('#review-save').disabled=true;
    try {
      const next=await api.saveNote({type:'work',title:tr('周报')+' · '+week,body:markdown(info,true),
        tags:[tr('周报')],links:[...info.pending,...info.done].map(t=>t.id),reviewWeek:week});
      app.applyState(next);
      app.notify('周报已存入知识记录本');
    } catch(error) { status(i18n.translateError(error)); }
    finally { saving=false;$('#review-save').disabled=false; }
  };
  $('#review-export').onclick=async()=>{
    try { if (await api.exportReview(selected,markdown(data()))) app.notify('周报已导出'); }
    catch(error) { status(i18n.translateError(error)); }
  };
  async function sendReview(week,mode,consent,detailed) {
    if (pending) return;
    if (selected!==week || live!==mode) { status(tr('周报内容已变化，请重新确认预览')); return; }
    pending=true;
    status('');
    render();
    try {
      const text=await api.weeklyAI(week,mode,consent);
      const {language,options,expected}=consent;
      summary={week,live:mode,text,language,options,expected,detailed};
    } catch(error) { if (selected===week) status(i18n.translateError(error)); }
    finally { pending=false;if (!$('#weekly-content').hidden) render(); }
  }
  $('#review-ai').onclick=async()=>{
    if (pending) return;
    try {
      const config=await api.aiStatus();
      const state=app.getState(),day=today();
      const report=model.forWeek(state,selected,day,live);
      if (!$('#review-consent').open) window.WeeklightReviewSharing.open({config,state,report,today:day,live,onSend:sendReview});
    } catch(error) { status(i18n.translateError(error)); }
  };
  window.WeeklightReview=Object.freeze({init:context=>{app=context;},badge,render,search:()=>$('.review-search')?.focus()});
})();
