(() => {
  'use strict';
  const $=selector=>document.querySelector(selector);
  const tr=(key,values)=>window.WeeklightI18n.t(key,values);
  const context=window.WeeklightReviewContext;
  const dialog=$('#review-consent'), focus=$('#review-focus'), submit=$('#generate-review');
  const output=$('#review-records'), raw=$('#review-payload'), scroll=$('#review-preview-scroll');
  const labels={
    titles:'计划名称、分类与用时', remarks:'计划备注', projects:'所属项目名',
    notes:'到期计划的关联笔记', weekNotes:'所选周新建的笔记'
  };
  const questions=[
    ['排优先级','下周最该先做哪两件事？各自的第一步和完成标准是什么？'],
    ['找出卡点','哪些计划容易卡住？请结合记录给我一个可以尝试的改进办法。'],
    ['调整用时','比较预计和实际用时，建议我下周怎样分配时间。']
  ];
  const category={work:'工作 / 项目',study:'学习 / 成长',life:'生活 / 日常'};
  let session=null;
  function element(tag,style,text) {
    const node=document.createElement(tag);
    if (style) node.className=style;
    if (text) node.textContent=text;
    return node;
  }
  function button(text,action) {
    const node=element('button','',text);
    node.type='button';
    node.onclick=action;
    return node;
  }
  for (const field of context.fields) {
    const row=element('label','review-check');
    const checkbox=element('input');
    checkbox.type='checkbox';
    checkbox.id='review-share-'+field;
    checkbox.onchange=()=>update();
    const text=element('span');
    text.dataset.i18n=labels[field];
    row.append(checkbox,text);
    $('#review-share-fields').append(row);
  }
  for (const [title,question] of questions) {
    const shortcut=button('',()=>{
      const previous=focus.value.trim();
      const sample=tr(question);
      if (!previous || questions.some(([,s])=>tr(s)===previous)) focus.value=sample;
      else if (!previous.includes(sample) && previous.length+sample.length<focus.maxLength) focus.value=previous+'\n'+sample;
      focus.focus();
      update();
    });
    shortcut.dataset.i18n=title;
    shortcut.dataset.i18nTitle=question;
    $('#review-prompts').append(shortcut);
  }
  function reset() {
    session=null;
    submit.onclick=null;
    for (const field of context.fields) $('#review-share-'+field).checked=false;
    focus.value='';
    output.replaceChildren();
    raw.textContent='';
    $('#review-snippet-warning').hidden=true;
    $('#review-restore').hidden=true;
    scroll.scrollTop=0;
    showRaw(false);
  }
  function showRaw(visible) {
    raw.hidden=!visible;
    output.hidden=visible;
    $('#review-raw').textContent=tr(visible?'返回预览':'查看原文');
    $('#review-raw').setAttribute('aria-pressed',String(visible));
    scroll.scrollTop=0;
  }
  function record(kind,id,heading,lines) {
    const item=element('article','review-entry');
    const remove=button('×',()=>{
      session.options[kind==='task'?'omitTasks':'omitNotes'].push(id);
      update(true);
    });
    remove.dataset[kind==='task'?'omitTask':'omitNote']=id;
    remove.title=tr('本次不发送此条');
    remove.setAttribute('aria-label',tr('本次不发送「{name}」',{name:heading}));
    const head=element('div','review-entry-head');
    head.append(element('strong','',heading),remove);
    item.append(head);
    for (const text of lines) if (text) item.append(element('p','',text));
    output.append(item);
  }
  function update(keepPosition=false) {
    if (!session?.config.enabled) return;
    const {state,report,today,options}=session;
    for (const key of context.fields) options[key]=$('#review-share-'+key).checked;
    options.focus=focus.value;
    const {payload,items,detailed,skipped,shortened}=context.build(state,report,today,options);
    session.expected=JSON.stringify(payload);
    session.detailed=detailed;
    const position=scroll.scrollTop;
    output.replaceChildren();
    raw.textContent=JSON.stringify(payload,null,2);
    const count=$('#review-preview-count');
    count.textContent=payload.weekStart+' — '+payload.weekEnd;
    const total=payload.totals;
    const stats=element('p','review-totals',tr('到期 {due} 项 · 完成 {done} 项 · 预计 {minutes} 分钟',{
      due:total.due,done:total.done,minutes:total.planned
    }));
    output.append(stats);
    const warning=$('#review-snippet-warning');
    warning.hidden=!skipped&&!shortened;
    warning.textContent=tr('部分内容过长，截短 {short} 处，省略 {skip} 条。请核对预览。',{short:shortened,skip:skipped});
    if (payload.focus) output.append(element('p','review-question',payload.focus));
    if (!items.tasks.length && !items.notes.length) {
      const anyField=context.fields.some(key=>options[key]);
      output.append(element('p','review-empty',tr(payload.focus?'本次只发送上面的问题、日期和汇总数字。':anyField?'所选范围内没有可附加的记录。':
        '默认只发送日期和汇总数字。勾选左侧内容后，可以在这里逐条查看和移除。')));
    } else {
      const caption=tr('另附 {tasks} 项计划 · {notes} 篇笔记',{tasks:items.tasks.length,notes:items.notes.length});
      output.append(element('h4','',caption));
      if (!payload.inProgress) output.append(element('p','review-hint',tr('完成状态取自所选周报，文字与用时来自当前记录。')));
      for (const {id,record:r} of items.tasks) {
        const detail=[tr(r.done?'已完成':'未完成')];
        if (r.title) {
          detail.push(tr(category[r.category]),tr('预计 {count} 分钟',{count:r.plannedMinutes}));
          if (r.actualMinutes!==undefined) detail.push(tr('实际 {count} 分钟',{count:r.actualMinutes}));
        }
        record('task',id,'#'+r.number+' '+(r.title||tr('计划明细')),[detail.join(' · '),r.projects?.join(' / '),r.remarks]);
      }
      for (const {id,record:r} of items.notes) {
        record('note',id,tr('笔记 · {title}',{title:r.title}),[r.relatedTasks?.map(n=>'#'+n).join(' '),r.body]);
      }
    }
    const omitted=options.omitTasks.length+options.omitNotes.length;
    $('#review-restore').hidden=!omitted;
    $('#review-restore').textContent=tr('恢复已移除的 {count} 条记录',{count:omitted});
    submit.textContent=tr(detailed?'发送所选内容并生成':'发送统计并生成');
    scroll.scrollTop=keepPosition?position:0;
  }
  $('#review-restore').onclick=()=>{
    session.options.omitTasks=[];
    session.options.omitNotes=[];
    update();
  };
  $('#review-raw').onclick=()=>showRaw(raw.hidden);
  focus.oninput=()=>update();
  dialog.addEventListener('close',()=>{if(!dialog.open)reset();});
  window.WeeklightReviewSharing=Object.freeze({
    open({config,state,report,today,live,onSend}) {
      reset();
      session={config,state,report,today,options:{omitTasks:[],omitNotes:[]}};
      $('#review-share').hidden=$('#review-once').hidden=!config.enabled;
      dialog.classList.toggle('sharing-enabled',config.enabled);
      $('#review-ai-explain').textContent=config.enabled ?
        tr('使用 {host} 的 {model} 总结这一周。',{host:new URL(config.endpoint).host,model:config.model}) :
        tr('尚未启用 AI。你可以先配置模型，也可以继续使用本地周报。');
      $('#review-ai-explain').title=config.enabled?config.endpoint:'';
      if (config.enabled) update();
      else submit.textContent=tr('模型设置');
      submit.onclick=()=>{
        if (!session || !dialog.open) return;
        const {options,expected,detailed}=session;
        const {model,endpoint}=config;
        dialog.close();
        reset();
        if (!config.enabled) { window.WeeklightAssistant.openSettings(); return; }
        onSend(report.start,live,{options,expected,model,endpoint,language:state.settings.language},detailed);
      };
      dialog.showModal();
      dialog.scrollTop=0;
    }
  });
})();
