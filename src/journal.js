(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const i18n = window.WeeklightI18n, api = window.weeklight, data = window.WeeklightJournalData;
  const tr = (key, values) => i18n.t(key, values);
  let app, esc, icon, diaryDay, studyDay, indexLimit = 50;
  const state = () => app.getState();
  const dayLabel = date => i18n.formatDate(date, {month:'long',day:'numeric',weekday:'long'}).replace('日星期','日，星期');
  const shortDate = date => app.fmt(new Date(date + 'T12:00:00'));
  const weekday = date => app.weekday(new Date(date + 'T12:00:00'));
  const diary = date => state().diaries.find(entry => entry.date === date);
  const notes = () => state().notes.filter(n => n.type === 'study').sort((a,b) => b.updated - a.updated);
  const valid = day => window.WeeklightDates.isDateKey(day) && day >= '0001-01-01';
  const button = (attributes, label, display = esc(label)) =>
    `<button type="button" ${attributes} aria-label="${esc(label)}" title="${esc(label)}">${display}</button>`;
  const timeLabel = minutes => {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return [h && tr('{n} 小时',{n:h}), (m || !h) && tr('{count} 分钟',{count:m})].filter(Boolean).join(' ');
  };
  const time = minutes => {
    const value = (minutes + 1440) % 1440;
    return [Math.floor(value / 60), value % 60].map(v => String(v).padStart(2,'0')).join(':');
  };
  function agendaRow(task, relations) {
    const cat = app.cats[task.category];
    const [h,m] = task.time.split(':').map(Number), start = 60*h + m;
    const note = task.notes.replace(/\s+/g,' ').trim();
    const span = task.endDate && task.endDate !== task.date;
    const overdue = !task.done && (task.endDate || task.date) < app.today();
    const meta = span ? app.taskSpanLabel(task) : overdue ? task.date : '';
    const action = tr(task.done ? '取消完成 {title}' : '完成 {title}', {title:task.title});
    const id = esc(task.id);
    const detail = task.category === 'study' && Number.isInteger(task.actualMinutes)
      ? tr('已学 {time}',{time:timeLabel(task.actualMinutes)})
      : task.reminder >= 0 && !task.done ? icon('bell') + (start < task.reminder ? tr('前一天') + ' ' : '') + time(start-task.reminder) : '';
    return `<div class="task-row with-relations${task.done?' done':''}${overdue?' overdue':''}${note?' has-note':''}" style="--accent:${cat.color};--label:${cat.ink};--tint:${cat.bg}">
      <div class="agenda-time">${task.time}<span>${span ? shortDate(task.endDate) : (start+task.duration>=1440?'+1 ':'')+time(start+task.duration)}</span></div>
      ${button(`class="task-check${task.done?' checked':''}" data-toggle="${id}"`,action,task.done?icon('check'):'')}
      <div class="agenda-main">
        <div class="task-info" role="button" tabindex="0" data-task="${id}">
          <strong>${esc(task.title)}${task.priority==='high'?' <span class="event-important">◆</span>':''}</strong>
          <span class="agenda-meta">${detail}<span class="tag">${tr(cat.short)}</span></span>
          ${meta?`<span class="agenda-dates">${esc(meta)}</span>`:''}
          ${note?`<span class="task-note" title="${esc(task.notes)}">${esc(note)}</span>`:''}
        </div>
        <div class="task-relations">${relations}</div>
      </div></div>`;
  }
  function strip(day, tasks) {
    const offset = (new Date(day+'T12:00:00').getDay()+6)%7;
    const arrow = n => {
      const target = data.shift(day,n);
      return button(`class="icon-button" ${target?`data-agenda="${target}"`:'disabled'}`,tr(n<0?'上一周':'下一周'),icon(n<0?'left':'right'));
    };
    const days = Array.from({length:7},(_,i) => {
      const key = data.shift(day,i-offset);
      if (!key) return '<i></i>';
      const items = tasks.filter(task => window.WeeklightDates.occursOn(task,key));
      const dots = [...new Set(items.map(t=>t.category))].map(c=>`<i style="background:${app.cats[c].color}"></i>`).join('');
      return button(`class="agenda-date ${key===app.today()?'is-today':''}" data-agenda="${key}" aria-pressed="${key===day}"`,
        key+' · '+tr('{count} 项计划',{count:items.length}),
        `<span>${weekday(key)}</span><b>${Number(key.slice(8))}</b><span class="agenda-dots">${dots}</span>`);
    });
    return arrow(-7)+days.join('')+arrow(7);
  }
  function renderToday(day, tasks, marks) {
    const dayTasks = tasks.filter(t => window.WeeklightDates.occursOn(t,day));
    const n = dayTasks.length, done = dayTasks.filter(t=>t.done).length;
    $('#today-strip').innerHTML = `<div class="agenda-strip">${strip(day,tasks)}</div>${marks?`<div class="agenda-marks">${marks}</div>`:''}`;
    $('#agenda-title').innerHTML = `<h2>${tr(day===app.today()?'今日安排':'当天安排')}</h2>
      <i style="--progress:${n ? Math.round(done/n*100) : 0}%"></i>
      <span>${tr('{done} / {total} 已完成',{done,total:n})}</span>`+
      (day!==app.today()?button(`class="journal-soft" data-agenda="${app.today()}"`,tr('今天')):'');
    $('#day-panel').innerHTML = `${cover(day,true)}
      <section class="journal-section"><div class="journal-split">
        <h2>${tr('学习记录')}</h2>
        ${button(`class="text-button" data-study="${day}"`,tr('查看学习记录'),tr('详情')+icon('right'))}
      </div>${chart(day,true)}</section><section class="journal-section">${noteList(true)}</section>`;
  }

  function cover(day, compact) {
    const item = drafts.get(day) || diary(day);
    const scene = data.illustration(day,item?.cover);
    const content = item?.body.trim();
    const title = compact ? day===app.today()?tr('今日日记'):tr('{day}的日记',{day:shortDate(day)}) : dayLabel(day);
    const change = button(`class="change-cover" data-art="${day}"`,tr('换插图'),icon('picture')+`<span>${tr('换插图')}</span>`);
    const writing = content?tr('继续写'):tr('写日记');
    const body = compact ? `<p class="excerpt">${esc(content?.slice(0,220)||tr('写下今天想记住的一件事。'))}</p>
      ${button(`class="open-diary" data-write="${day}"`,writing,`<span>${icon('pen')}${writing}</span>`)}`
      : `<span class="diary-year">${i18n.formatDate(day,{year:'numeric'})}</span>`;
    return `<div class="painting scene${scene}" data-scene="${scene}"><h2>${esc(title)}</h2>${body}${change}</div>`;
  }
  function modal(label, html) {
    const dialog = document.createElement('dialog');
    dialog.className = 'journal-dialog';
    dialog.setAttribute('aria-label',label);
    dialog.innerHTML = `<div class="journal-split"><h2>${esc(label)}</h2>${button('class="icon-button" data-close',tr('关闭'),'×')}</div>`+html;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.addEventListener('click', e=>e.stopPropagation());
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }
  function gallery(day) {
    const current = drafts.get(day) || diary(day);
    const auto = current?.cover == null, scene = data.illustration(day,current?.cover);
    const items = data.scenes.map((key,i) => button(`class="art-tile" data-cover="${i}" aria-pressed="${scene===i}"`,tr(key),
      `<span class="painting scene${i}"></span><span>${tr(key)}${scene===i?icon('check'):''}</span>`)).join('');
    const dialog = modal(tr('选择日记插图'),`<div class="journal-split art-hint"><span>${day} · ${tr(data.scenes[scene])}</span><span>${tr(auto?'按日期自动轮换':'已为这一天指定插图')}</span></div>
      <div class="art-grid">${items}</div>
      <div class="journal-split"><p class="journal-hint">${tr('只更改这一天的插图。')}</p>
      ${button('class="secondary" data-cover="auto"',tr('恢复自动轮换'))}</div>
      <p class="error-message" role="alert"></p>`);
    dialog.addEventListener('click',async e=>{
      const tile = e.target.closest('[data-cover]');
      if (!tile || tile.disabled) return;
      const value = tile.dataset.cover;
      const draft = edit(day);
      draft.cover = value==='auto'?null:Number(value);
      const buttons = [...dialog.querySelectorAll('[data-cover]')];
      buttons.forEach(b=>b.disabled=true);
      if (await save(day)) dialog.close();
      else {
        dialog.querySelector('[role=alert]').textContent = draft.error;
        buttons.forEach(b=>b.disabled=false);
      }
    });
  }

  // One queue per date. Save results for an older date never replace today's editor.
  const drafts = new Map();
  const recoveryKey = 'orange.journal.unsaved';
  function edit(day) {
    if (!drafts.has(day)) {
      drafts.set(day, { date:day, body:'', cover:null, revision:null, ...diary(day) });
    }
    return drafts.get(day);
  }
  function keepUnsaved() {
    try {
      const entries = [...drafts.values()].map(({date,body,cover,revision})=>({date,body,cover,revision}));
      if (entries.length) localStorage.setItem(recoveryKey,JSON.stringify(entries));
      else localStorage.removeItem(recoveryKey);
    } catch { /* Saving to the main data file still works if browser storage is restricted. */ }
  }
  function restoreUnsaved() {
    try {
      for (const item of JSON.parse(localStorage.getItem(recoveryKey)||'[]')) {
        if (!valid(item.date)||typeof item.body!=='string'||item.body.length>20000||
            !(item.cover===null || (Number.isInteger(item.cover)&&data.scenes[item.cover]))) continue;
        const {date,body,cover,revision} = item;
        const saved = diary(date);
        if (saved?.body===body && saved?.cover===cover) continue;
        drafts.set(date,{date,body,cover,revision,error:tr('已恢复未保存的草稿，请检查后保存。')});
      }
      if (drafts.size) app.notify(tr('日记中有未保存的草稿。'));
      keepUnsaved();
    } catch { /* Do not let corrupt browser storage prevent access to saved entries. */ }
  }
  function status() {
    const draft = drafts.get(diaryDay);
    const saved = diary(diaryDay);
    const message = draft?.error || (draft ? tr(draft.saving?'正在保存日记…':'尚未保存') : tr(saved?'已保存在本机':'日记仅保存在本机'));
    $('#diary-status').textContent = message;
    $('#diary-status').classList.toggle('error-message',!!draft?.error);
    $('#diary-delete').hidden = !saved;
    $('#diary-reload').hidden = !draft?.error;
    $('#diary-save').setAttribute('aria-busy',String(!!draft?.saving));
  }
  async function send(day, draft) {
    for (;;) {
      const {body,cover,revision} = draft;
      const result = await api.saveDiary({date:day,body,cover,revision});
      draft.revision = result.diaries.find(entry=>entry.date===day)?.revision ?? null;
      if (body===draft.body && cover===draft.cover) return;
    }
  }
  async function save(day) {
    const draft = drafts.get(day);
    if (!draft) return true;
    clearTimeout(draft.timer);
    if (draft.saving) return draft.saving;
    draft.error = '';
    draft.saving = send(day,draft).then(()=>{
      drafts.delete(day);
      return true;
    }).catch(error=>{
      draft.error = i18n.translateError(error);
      if (day!==diaryDay || app.currentView()!=='diary') app.notify(draft.error);
      return false;
    }).finally(()=>{
      draft.saving = null;
      keepUnsaved();
      if (day===diaryDay && app.currentView()==='diary') renderDiary();
    });
    if (day===diaryDay) status();
    return draft.saving;
  }
  async function flush() {
    const results = await Promise.all([...drafts.keys()].map(save));
    if (results.includes(false)) {
      app.notify(tr('有日记未能保存。请返回日记页查看。'));
      return false;
    }
    return true;
  }
  function index() {
    const node = $('#diary-index');
    const q = $('#diary-search').value.toLocaleLowerCase().trim();
    const all = new Map(state().diaries.map(item=>[item.date,item]));
    for (const [date,entry] of drafts) all.set(date,entry);
    if (!all.has(diaryDay)) all.set(diaryDay,{date:diaryDay,body:''});
    const entries = [...all.values()].filter(e=>!q||e.date.includes(q)||e.body.toLocaleLowerCase().includes(q))
      .sort((a,b)=>b.date.localeCompare(a.date));
    const legacy = data.legacyJournals(state().notes).filter(n=>!q||[n.title,n.body].some(t=>t.toLocaleLowerCase().includes(q)))
      .sort((a,b)=>b.updated-a.updated);
    const html = entries.slice(0,indexLimit).map(({date,body})=>{
      const title = (date===app.today()?tr('今天')+' · ':'')+
        (date.slice(0,4)===app.today().slice(0,4)?shortDate(date):date)+'　'+weekday(date);
      const text = body.trim().slice(0,100) || tr('写日记');
      return button(`class="diary-entry" data-write="${date}" aria-current="${date===diaryDay}"`,date,
        `<strong>${esc(title)}${drafts.has(date)?' · '+tr('草稿'):''}</strong><span>${esc(text)}</span>`);
    }).join('');
    node.innerHTML = html + (legacy.length ? `<h3>${tr('带日记标签的笔记')}</h3>`+
      legacy.slice(0,indexLimit).map(n=>button(`class="diary-entry" data-open-note="${esc(n.id)}"`,n.title,
        `<strong>${esc(n.title)}</strong><span>${esc(n.body.slice(0,100))}</span>`)).join('') : '')+
      (Math.max(entries.length,legacy.length)>indexLimit?button('class="text-button" data-more-journals',tr('显示更多日记')):'')+
      (!entries.length&&!legacy.length?`<p class="journal-hint">${tr('没有匹配的结果')}</p>`:'');
  }
  function renderDiary() {
    const input = $('#diary-body'), current = drafts.get(diaryDay) || diary(diaryDay);
    const value = current?.body || '';
    if (input.dataset.day!==diaryDay || input.value!==value) {
      input.dataset.day=diaryDay;
      input.value=value;
      input.scrollTop=0;
    }
    if (document.activeElement!==$('#diary-jump')) $('#diary-jump').value=diaryDay;
    const key = [diaryDay,current?.cover,i18n.getLanguage()].join('/');
    if ($('#diary-cover').dataset.key!==key) {
      $('#diary-cover').dataset.key=key;
      $('#diary-cover').innerHTML=cover(diaryDay,false);
    }
    index();
    status();
  }
  function confirmEntry(removing) {
    const day = diaryDay, current = diary(day);
    const title = tr(removing?'删除这篇日记？':'放弃草稿并重新载入？');
    const dialog = modal(title,`<p class="journal-hint">${day} · ${tr('此操作无法撤销。')}</p>
      <div class="modal-footer">${button('class="secondary" data-cancel',tr('取消'))}
      ${button('class="primary" data-confirm',tr(removing?'确定删除':'放弃草稿'))}</div><p role="alert" class="error-message"></p>`);
    dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
    dialog.querySelector('[data-confirm]').onclick=async e=>{
      e.currentTarget.disabled=true;
      try {
        const pending = drafts.get(day);
        clearTimeout(pending?.timer);
        if (pending?.saving) await pending.saving;
        if (removing) await api.saveDiary({...current,remove:true});
        drafts.delete(day);
        keepUnsaved();
        dialog.close();
        renderDiary();
      } catch(error) {
        dialog.querySelector('[role=alert]').textContent=i18n.translateError(error);
      }
    };
  }
  function initDiary() {
    const input = $('#diary-body');
    $('#diary-today').onclick=()=>openDiary(app.today());
    $('#diary-jump').onchange=e=>{
      if (valid(e.target.value)) openDiary(e.target.value);
      else e.target.value=diaryDay;
    };
    $('#diary-search').oninput=()=>{ indexLimit=50; index(); };
    $('#diary-index').addEventListener('click',e=>{
      if (e.target.closest('[data-more-journals]')) { indexLimit+=50; index(); }
    });
    input.oninput=()=>{
      const draft = edit(input.dataset.day);
      draft.body=input.value;
      draft.error='';
      clearTimeout(draft.timer);
      draft.timer=setTimeout(()=>save(draft.date),550);
      keepUnsaved();
      status();
    };
    input.onblur=()=>{ const draft=drafts.get(input.dataset.day); if (draft && !draft.error) save(draft.date); };
    input.onkeydown=e=>{
      if ((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s') { e.preventDefault();save(input.dataset.day); }
    };
    $('#diary-save').onclick=async()=>{
      const day = diaryDay;
      if (await save(day) && day===diaryDay && app.currentView()==='diary') app.openAgenda(day);
    };
    $('#diary-plans').onclick=()=>app.openAgenda(diaryDay);
    $('#diary-delete').onclick=()=>confirmEntry(true);
    $('#diary-reload').onclick=()=>confirmEntry(false);
    window.addEventListener('beforeunload',keepUnsaved);
  }
  function openDiary(day) {
    go('diary',day);
    app.showView('diary');
    $('#diary-body').focus({preventScroll:true});
  }

  function chart(day,compact) {
    const days = data.studyDays(state().tasks,day), current = days.at(-1);
    const max = Math.max(1,...days.map(s=>s.minutes));
    const sum = days.reduce((n,s)=>n+s.minutes,0);
    const bars = days.map(({date,minutes})=>{
      const label = compact?weekday(date):Number(date.slice(5,7))+'/'+Number(date.slice(8));
      return button(`class="study-bar" data-study="${date}" aria-pressed="${date===day}"`,date+' · '+timeLabel(minutes),
        `${compact?'':`<span>${minutes}</span>`}<span class="study-track">
        <i style="height:${minutes?Math.max(3,100*minutes/max):0}%"></i></span><span>${label}</span>`);
    }).join('');
    return `<div class="journal-split chart-values"><div><strong>${current.minutes}</strong> ${tr('分钟')}</div>
      <span>${tr('近 7 天共 {time}',{time:timeLabel(sum)})}</span></div><div class="study-bars">${bars}</div>`;
  }
  function noteList(compact) {
    const all = notes(), items = all.slice(0,compact?1:6);
    const heading = `<div class="journal-split"><h2>${tr('学习笔记')}</h2>${button('class="icon-button" data-study-note',tr('写学习笔记'),icon('pen'))}</div>`;
    if (!items.length) return heading+`<p class="journal-hint">${tr('记下今天学到的内容，之后可以安排复习。')}</p>`+
      button('class="journal-soft" data-study-note',tr('写学习笔记'));
    return heading+items.map(note=>{
      const title = esc(note.title), id = esc(note.id);
      const date = i18n.formatDate(new Date(note.updated),{month:'short',day:'numeric'});
      const meta = `<small>${esc(date)}${note.tags.length?' · '+esc(note.tags[0]):''}</small>`;
      return button(`class="study-note" data-open-note="${id}"`,note.title,
        `<strong>${title}</strong>${compact?`<span>${esc(note.body.trim().slice(0,200))}</span>`:meta}`)+
        (compact?`<div class="journal-split study-note-end">${meta}
          ${button(`class="journal-soft" data-review-note="${id}"`,tr('安排复习'),icon('calendar')+tr('安排复习'))}</div>`:'');
    }).join('')+(!compact&&all.length>6?button('class="text-button" data-all-study-notes',tr('全部学习笔记')):'');
  }

  const pendingMinutes = new Map();
  function studyRows() {
    const host = $('#study-rows');
    const query = $('#study-search').value.trim().toLocaleLowerCase();
    const items = data.studyDays(state().tasks,studyDay).at(-1).tasks
      .filter(t=>!query||[t.title,t.notes].some(v=>v.toLocaleLowerCase().includes(query)))
      .sort((a,b)=>a.time.localeCompare(b.time));
    const active = host.contains(document.activeElement)?document.activeElement:null;
    const rows = new Map([...host.querySelectorAll('form')].map(row=>[row.dataset.id,row]));
    if (!items.length) {
      host.innerHTML=`<p class="journal-hint">${tr(query?'没有匹配的结果':'这一天还没有学习计划。可以直接记录学习用时。')}</p>`;
      return;
    }
    if (!rows.size) host.replaceChildren();
    items.forEach((task,i)=>{
      let row=rows.get(task.id);
      if (!row) {
        row=document.createElement('form');
        row.dataset.id=task.id;
        row.className='study-row';
        row.innerHTML=`<button type="button" class="study-task" data-task="${esc(task.id)}"><strong></strong><small></small></button>
        <input type="number" name="minutes" min="0" max="1000000" step="1"><span></span><button type="submit" class="journal-soft"></button>`;
        row.oninput=()=>{
          const input=row.elements.minutes;
          pendingMinutes.set(task.id,{value:input.value,previous:JSON.parse(input.dataset.previous)});
        };
        row.onsubmit=async e=>{
          e.preventDefault();
          const input=row.elements.minutes, submit=row.querySelector('[type=submit]');
          if (submit.disabled) return;
          const previous=JSON.parse(input.dataset.previous);
          const minutes=input.value===''?null:input.valueAsNumber;
          try {
            input.disabled=submit.disabled=true;
            await api.saveStudyTime(task.id,minutes,previous);
            pendingMinutes.delete(task.id);
            app.notify(tr('已保存学习用时'));
          } catch(error) {
            pendingMinutes.delete(task.id);
            app.notify(i18n.translateError(error));
          } finally {
            input.disabled=submit.disabled=false;
            if (app.currentView()==='study') studyRows();
          }
        };
      }
      rows.delete(task.id);
      const input=row.elements.minutes;
      const draft=pendingMinutes.get(task.id);
      if (active!==input || !draft) {
        input.value=draft?draft.value:task.actualMinutes??'';
        input.dataset.previous=JSON.stringify(draft?draft.previous:task.actualMinutes??null);
      }
      input.placeholder=tr('填写');
      input.setAttribute('aria-label',tr('{title} 的实际用时（分钟）',{title:task.title}));
      row.querySelector('strong').textContent=task.title;
      row.querySelector('small').textContent=(task.endDate?task.date+' — '+task.endDate:task.time)+' · '+tr('计划 {count} 分钟',{count:task.duration});
      row.querySelector('span').textContent=tr('分钟');
      row.querySelector('[type=submit]').textContent=tr('保存');
      if (host.children[i]!==row) host.insertBefore(row,host.children[i]||null);
    });
    rows.forEach(row=>row.remove());
  }
  function renderStudy() {
    $('#study-day').textContent=dayLabel(studyDay);
    $('#study-add [data-i18n]').textContent=tr(studyDay>app.today()?'新建学习计划':'记学习用时');
    if (document.activeElement!==$('#study-jump')) $('#study-jump').value=studyDay;
    $('#study-chart').innerHTML=chart(studyDay,false);
    $('#study-notes').innerHTML=noteList(false);
    for (const b of document.querySelectorAll('[data-study-step]')) b.disabled=!data.shift(studyDay,Number(b.dataset.studyStep));
    studyRows();
  }
  function openStudy(day) {
    if (!valid(day)) return;
    go('study',day);
    app.showView('study');
  }
  function go(view,day) {
    if (view==='diary') {
      diaryDay=day;
      $('#diary-search').value='';
      indexLimit=50;
    } else {
      studyDay=day;
      $('#study-search').value='';
    }
  }
  function newDay(yesterday,today) {
    if (studyDay===yesterday && !$('#study-rows').contains(document.activeElement)) studyDay=today;
    if (diaryDay===yesterday && document.activeElement!==$('#diary-body') && !drafts.has(diaryDay)) diaryDay=today;
  }
  function init(options) {
    app=options;
    ({esc,icon}=app);
    diaryDay=studyDay=app.today();
    initDiary();
    $('#study-today').onclick=()=>openStudy(app.today());
    $('#study-add').onclick=()=>app.recordStudy(studyDay);
    $('#study-jump').onchange=e=>valid(e.target.value)?openStudy(e.target.value):e.target.value=studyDay;
    $('#study-search').oninput=studyRows;
    document.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if (!b) return;
      const d=b.dataset;
      if (d.agenda) app.openAgenda(d.agenda);
      if (d.art) gallery(d.art);
      if (d.write) openDiary(d.write);
      if (d.study) openStudy(d.study);
      if (d.studyStep) openStudy(data.shift(studyDay,Number(d.studyStep)));
      if (d.allStudyNotes!==undefined) $('nav [data-view=study-notes]').click();
      if (d.studyNote!==undefined) window.WeeklightKnowledge.writeStudyNote();
      if (d.reviewNote) {
        const note=state().notes.find(n=>n.id===d.reviewNote);
        if (note) app.planFromNote(note);
      }
    });
  }
  function focusSearch(view) { $(view==='diary'?'#diary-search':'#study-search').focus(); }
  function render(view) { if (view==='diary') renderDiary(); else renderStudy(); }
  window.WeeklightJournal=Object.freeze({init,go,flush,render,focusSearch,renderToday,agendaRow,newDay,restoreUnsaved});

})();
