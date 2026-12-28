const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],api=window.weeklight;
const i18n=window.WeeklightI18n,tr=(text,values)=>i18n.t(text,values);
const dates=window.WeeklightDates;
const paths={
 journal:'M5 4h14v16H5zM8 4v16M11 4v8l2-2 2 2V4M5 17h14',
 bars:'M4 3v17h17M8 16v-4m5 4V5m5 11V9',
 pen:'m15 5 4 4m-14 6 12-12 4 4-12 12-6 2zM12 20h8',
 picture:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M16 8h.1',
 chart:'M4 4v16h16M8 16v-4M13 16V6M18 16V9',spark:'M10 4c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8zm9-2v6m-3-3h6',flag:'M5 22V4c6-4 8 4 15 0v11c-7 4-9-4-15 0',folder:'M3 7V5h6l2 2h10v12H3z',book:'M4 4h6c1 0 2 1 2 2 1-1 2-2 4-2h4v14h-5c-2 0-3 1-3 2 0-1-1-2-3-2H4zM12 6v14',widget:'M4 4h16v16H4zM4 9h16M9 9v11M12 13h5M12 16h4',plus:'M12 5v14M5 12h14',calendar:'M4 5h16v16H4zM7 3v4M17 3v4M4 10h16M8 14h2M14 14h2M8 17h2',sun:'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',bell:'M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9M10 21h4',check:'m5 12 4 4L19 6',settings:'m9 3-1 3-3 1 1 3-2 2 2 2-1 3 3 1 1 3h6l1-3 3-1-1-3 2-2-2-2 1-3-3-1-1-3zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0m-2 4 6 6',left:'m14 6-6 6 6 6',right:'m9 6 6 6-6 6',shield:'m12 3 8 3v6c0 4-8 9-8 9s-8-5-8-9V6zM8 12l3 3 5-6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',leaf:'M20 4C7 2 2 8 6 16s16 3 14-12ZM5 21l10-12',arrow:'M7 17 17 7M7 7h10v10'};
const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.calendar)+'"/></svg>';
$$('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const parse=s=>new Date(s+'T12:00:00');const add=(d,n)=>{d=new Date(d);d.setDate(d.getDate()+n);return d;};
const monday=d=>add(d,-(d.getDay()+6)%7);const today=()=>key(new Date());
const cats={work:{name:'工作 / 项目',short:'工作',color:'#6b9b87',bg:'#e9f3ed',ink:'#355e4b'},study:{name:'学习 / 成长',short:'学习',color:'#a195b9',bg:'#f1edf7',ink:'#6b5784'},life:{name:'生活 / 日常',short:'生活',color:'#c6a574',bg:'#fbf1df',ink:'#84602f'}};
const monthStart=d=>new Date(d.getFullYear(),d.getMonth(),1,12);
let state,view='calendar',mode=['month','four','week','list'].includes(localStorage.getItem('weeklight.calendarMode'))?localStorage.getItem('weeklight.calendarMode'):'month',selected=today(),mini=new Date(),filter=null,query='',toastTimer,editing=null,busy=false;
let anchor=mode==='month'?monthStart(new Date()):monday(new Date());
const anchorFor=d=>mode==='month'?monthStart(d):monday(d);
let dragId=null,dragOffset=0,dragCandidate=false,deferredRender=false,repeatEndAuto=true,editorSpanDays=1,editorSpanSource='end';
const knowledge=window.WeeklightKnowledge;
const journal=window.WeeklightJournal;
const isJournalView=()=>view==='diary'||view==='study';
let lastToday=today();
const dateView=window.WeeklightDateView,important=window.ImportantDates;
const isKnowledgeView=()=>view==='notebook'||view==='projects';
let sourceNote=null,editorSnapshot='',recordingStudy=false;
function currentFormValues(){
 return JSON.stringify([...new FormData($('#task-form')).entries()]);
}
function flushDeferredRender(){if(deferredRender&&!dragId&&!dragCandidate){deferredRender=false;render();}}
let showCompleted=localStorage.getItem('weeklight.showCompleted')!=='false',listStatus='all';
const matchesStatus=t=>listStatus==='all'||(listStatus==='done'?t.done:!t.done);
const isOverdue=t=>!t.done&&dates.taskEndDate(t)<today();
const sorted=ts=>ts.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
function filtered(ts=state.tasks){return sorted(ts.filter(t=>(!filter||t.category===filter)&&(!query||(t.title+' '+t.notes).toLowerCase().includes(query.toLowerCase()))));}
function inRange(t,start=anchor,days){const end=days===undefined&&mode==='month'?new Date(start.getFullYear(),start.getMonth()+1,1,12):add(start,days??(mode==='week'?7:28));return dates.overlapsRange(t,key(start),key(end));}
function dayTasks(d){return filtered().filter(t=>dates.occursOn(t,d));}
function calendarDayTasks(d){return dayTasks(d).filter(t=>showCompleted||!t.done);}
function style(t){const c=cats[t.category];return '--event-bg:'+c.bg+';--event-ink:'+c.ink+';--event-border:'+c.color;}
function fmt(d){return i18n.getLanguage()==='en'?i18n.formatDate(d,{month:'short',day:'numeric'}):d.getMonth()+1+'月'+d.getDate()+'日';}
function weekday(d){return tr(['周日','周一','周二','周三','周四','周五','周六'][d.getDay()]);}
function monthLabel(d){return i18n.getLanguage()==='en'?i18n.formatDate(d,{month:'short'}):d.getMonth()+1+'月';}
function rangeLabel(){if(mode==='month')return i18n.getLanguage()==='en'?i18n.formatDate(anchor,{year:'numeric',month:'long'}):anchor.getFullYear()+'年 '+(anchor.getMonth()+1)+'月';const end=add(anchor,mode==='week'?6:27);return i18n.getLanguage()==='en'?fmt(anchor)+(anchor.getFullYear()!==end.getFullYear()?', '+anchor.getFullYear():'')+' – '+fmt(end)+', '+end.getFullYear():anchor.getFullYear()+'年 '+fmt(anchor)+' — '+fmt(end);}
function taskSpanLabel(t){return t.date+' — '+dates.taskEndDate(t)+' · '+tr('共 {count} 天',{count:dates.spanDays(t)});}
let renderedLanguage=null;
function applyLanguage(){
 document.documentElement.dataset.platform=state.platform||'';
 i18n.setLanguage(state.settings.language||'zh-CN');
 if(renderedLanguage===i18n.getLanguage())return;
 renderedLanguage=i18n.getLanguage();
 // Only labels are translated. Keep the editor's original inputs, draft and focus intact.
 i18n.apply(document);
 if(state.platform==='darwin'){
  $('.new-button kbd').textContent='⌘N';
  $('#settings-button').title=tr('设置与备份')+' (⌘,)';
 }
 for(const selector of ['#form-error','#settings-error','#toast']){const node=$(selector);if(node.textContent)node.textContent=i18n.translateError(node.textContent);}
 $('#editor-title').textContent=tr(recordingStudy?'记学习用时':editing?'编辑计划':'新建计划');
 if(recordingStudy)$('#actual-field span').textContent=tr('实际用时（分钟）');
 const duration=$('#task-form').elements.duration;
 [...duration.options].filter(o=>!o.dataset.i18n).forEach(o=>{o.textContent=tr('{count} 分钟',{count:o.value});});
 if($('#editor').open){syncRepeatOptions(false);syncTaskSpan('language');}
 if($('#settings-dialog').open)syncSettings();
}

function toast(s){$('#toast').textContent=i18n.translateError(s);$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3500);}
async function run(fn,message){try{const result=await fn();if(message&&result!==null)toast(message);return result;}catch(e){toast(e.message.replace(/^Error invoking remote method '[^']+': Error: /,''));return null;}}
function openDialog(el){if(!el.open)el.showModal();}
function render(){
 if(!state)return;
 applyLanguage();
 $('#app-version').textContent=state.update?.currentVersion||'';
 // Keep native drag sources attached while cross-window state updates arrive.
 if(dragId||dragCandidate){deferredRender=true;return;}
 deferredRender=false;
 const now=today();
 if(now!==lastToday){
  if(view==='today'&&selected===lastToday){selected=now;mini=parse(now);anchor=anchorFor(mini);}
  journal.newDay(lastToday,now);
  lastToday=now;
 }
 $('.workspace').dataset.page=view;
 $$('.nav-item[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
 $('#today-count').textContent=state.tasks.filter(t=>t.date<=today()&&!t.done).length;
 $('#today-count').title=tr('今天及之前尚未完成的计划');
 const pending=state.history.filter(h=>!h.dismissed&&state.tasks.some(t=>t.id===h.taskId&&!t.done));
 const alertCount=pending.length+important.pendingAlerts(state).length;
 $('#reminder-count').textContent=alertCount;$('#bell-dot').style.display=alertCount?'block':'none';
 $('#categories').innerHTML=Object.entries(cats).map(([id,c])=>'<button class="category-button '+(filter===id?'active':'')+'" data-category="'+id+'"><i class="category-dot" style="--category:'+c.color+'"></i>'+tr(c.name)+'<span>'+state.tasks.filter(t=>t.category===id&&!t.done).length+'</span></button>').join('');
 const summaryTasks=state.tasks.filter(t=>inRange(t,monday(new Date()),28)),done=summaryTasks.filter(t=>t.done).length;
 const hours=summaryTasks.filter(t=>!t.done).reduce((a,t)=>a+t.duration,0)/60;
 $('#summary').innerHTML=[['calendar','未来四周',summaryTasks.length,'项计划',''],['check','已完成',done,'项计划',summaryTasks.length?Math.round(done/summaryTasks.length*100)+tr('% 完成率'):''],['clock','待办预计用时',Number(hours.toFixed(1)),'小时','']].map(a=>'<div class="stat-card"><div class="stat-icon">'+icon(a[0])+'</div><div class="stat-copy"><span>'+tr(a[1])+'</span><div class="stat-number">'+a[2]+'<small>'+tr(a[3])+'</small></div></div><div class="stat-caption">'+a[4]+'</div></div>').join('');
 $('#page-title').textContent=tr({diary:'日记',study:'学习记录',calendar:'计划日历',today:selected===today()?'今天':'当天安排',inbox:'提醒中心',done:'已完成',projects:'项目',notebook:'知识记录本',weekly:'每周回顾',dates:'重要日期'}[view]);
 $('#page-subtitle').textContent=tr({diary:'',study:'',calendar:'安排未来几周，也掌握今天要做的事。',today:i18n.formatDate(selected,{year:'numeric',month:'long',day:'numeric',weekday:'long'}).replace('日星期','日　星期'),inbox:'处理到时提醒，或选择稍后再次提醒。',done:'查看已经完成的计划，回顾每天的进展。',projects:'汇总一个项目的计划和笔记。',notebook:'整理项目经验和学习笔记，安排下一次复习。',weekly:'回顾本周进展，安排接下来的计划。',dates:'查看倒计时、生日、纪念日和项目节点。'}[view]);
 const searchButton=$('#search-button');
 const searchLabel=view==='diary'?'搜索日记':view==='study'?'搜索当天学习计划':view==='weekly'?'搜索所选周的计划':view==='dates'?'搜索日期、项目或计划':view==='projects'?'搜索项目名称或说明':view==='notebook'?'搜索标题、正文或标签':'搜索计划';
 searchButton.setAttribute('aria-label',tr(searchLabel));
 const mac=state.platform==='darwin';
 searchButton.title=isJournalView()||isKnowledgeView()||view==='dates'||view==='weekly'
  ? tr(searchLabel)+(mac?' (⌘K)':' (Ctrl+K)')
  : tr(mac?'搜索计划 ⌘K':'搜索计划 Ctrl+K');
 $('#knowledge-content').hidden=!isKnowledgeView();
 $('#dates-content').hidden=view!=='dates';
 $('#weekly-content').hidden=view!=='weekly';
 $('#journal-content').hidden=view!=='diary';
 $('#study-content').hidden=view!=='study';
 const showPlanner=!isJournalView()&&!isKnowledgeView()&&view!=='dates'&&view!=='weekly';
 $('#summary').hidden=!showPlanner||view==='today';
 $('.content-layout').hidden=!showPlanner;
 $('#today-strip').hidden=$('#agenda-title').hidden=view!=='today';
 window.WeeklightReview.badge();
 if(isJournalView()){renderMini();journal.render(view);return;}
 if(view==='weekly'){renderMini();window.WeeklightReview.render();return;}
 if(view==='dates'){renderMini();dateView.render();return;}
 if(isKnowledgeView()){renderMini();knowledge.render(view);knowledge.syncNavigation();return;}
 $('#filter-label').textContent=tr(filter?cats[filter].name:'全部计划')+(query?tr(' · 搜索结果'):'');
 $('.segmented').hidden=view!=='calendar';
 $('#previous').disabled=view!=='calendar';$('#next').disabled=view!=='calendar';
 $$('.segmented button').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode));});
 $('#date-range').textContent=view==='calendar'? rangeLabel():({today:fmt(new Date())+' · '+tr('今天'),inbox:tr('待处理提醒'),done:tr('已完成计划')}[view]);
 const isList=view==='today'||(view==='calendar'&&mode==='list');
 $('#list-filter').hidden=!isList;
 $('#date-jump-label').hidden=view!=='calendar';
 $('#jump-date').value=selected;
 $('#calendar-completed-label').hidden=view!=='calendar'||mode==='list';
 $('#show-completed').checked=showCompleted;
 $('.view-options').hidden=view==='inbox';
 $$('#list-filter button').forEach(b=>{b.classList.toggle('active',b.dataset.status===listStatus);b.setAttribute('aria-pressed',String(b.dataset.status===listStatus));});
 let visible=filtered().filter(t=>view==='today'?(dates.occursOn(t,selected)||(selected===today()&&isOverdue(t))):view==='done'?t.done:inRange(t));
 if(isList)visible=visible.filter(matchesStatus);
 else if(view==='calendar'&&!showCompleted)visible=visible.filter(t=>!t.done);
 $('#view-count').textContent=tr('{todo} 待办 · {done} 已办',{todo:visible.filter(t=>!t.done).length,done:visible.filter(t=>t.done).length});
 const gridTip=mac?'点击日期查看 · 拖动计划改期 · ⌘N 新建':'点击日期查看 · 拖动计划改期 · N 新建';
 $('#calendar-tip').textContent=tr(view==='calendar'?(mode==='list'?'日期旁 ＋ 添加计划 · 点击计划编辑':gridTip):'勾选完成 · 点击计划编辑');
 const scroll=$('.week-scroll')?.scrollTop;
 if(view==='calendar'&&(mode==='four'||mode==='month'))renderFour();
 else if(view==='calendar'&&mode==='week')renderWeek();
 else renderList(pending);
 if($('.week-scroll'))$('.week-scroll').scrollTop=scroll??8*72;
 renderMini();
 if(view==='today')journal.renderToday(selected,filtered(),importantMarks(selected));
 else renderPanel();
}
function event(t,extra='',className=''){
 const spanning=dates.spanDays(t)>1;
 return '<button class="event '+className+(spanning?' spanning':'')+(t.done?' done':'')+'" draggable="true" data-task="'+esc(t.id)+'" style="'+style(t)+extra+'" title="'+esc(t.title+' · '+(spanning?taskSpanLabel(t):t.time))+'"><span class="event-time">'+esc(spanning?tr('跨天 · {count} 天',{count:dates.spanDays(t)}):t.time)+(t.priority==='high'?'<span class="event-important">◆</span>':'')+'</span><div class="event-title">'+(t.done?'✓ ':'')+esc(t.title)+'</div></button>';
}
let dateSource,datesByYear;
function importantMarks(day,limit=Infinity){
 if(dateSource!==state.importantDates){dateSource=state.importantDates;datesByYear=new Map();}
 const year=day.slice(0,4);
 if(!datesByYear.has(year)){
  if(datesByYear.size>=4)datesByYear.clear();
  const entries=new Map();
  for(const item of dateSource){
   const date=item.annual?important.inYear(item,Number(year)):item.date;
   if(!date||!date.startsWith(year))continue;
   if(!entries.has(date))entries.set(date,[]);
   entries.get(date).push(item);
  }
  datesByYear.set(year,entries);
 }
 const items=datesByYear.get(year).get(day)||[];
 const marks=items.slice(0,limit).map(item=>'<button type="button" class="calendar-date-mark" data-color="'+esc(item.color)+'" data-important-id="'+esc(item.id)+'" title="'+esc(item.title)+'">'+esc(item.title)+'</button>').join('');
 return marks+(items.length>limit?'<button type="button" class="more-button" data-select="'+day+'">'+tr('还有 {count} 项',{count:items.length-limit})+'</button>':'');
}
function renderFour(){
 const start=mode==='month'?monday(monthStart(anchor)):anchor,last=new Date(anchor.getFullYear(),anchor.getMonth()+1,0,12);
 const count=mode==='month'?Math.ceil(dates.spanDays({date:key(start),endDate:key(last)})/7)*7:28,limit=mode==='month'?2:3;
 $('#calendar').innerHTML='<div class="weekday-row">'+['周一','周二','周三','周四','周五','周六','周日'].map(d=>'<span>'+tr(d)+'</span>').join('')+'</div><div class="month-grid '+(mode==='month'?'natural-month':'')+'" style="--month-rows:'+count/7+'">'+Array.from({length:count},(_,i)=>{
 const d=add(start,i),k=key(d),ts=calendarDayTasks(k),outside=mode==='month'&&d.getMonth()!==anchor.getMonth();
 return '<div class="day-cell '+(outside?'outside-month ':'')+(k===selected?'selected':'')+'" data-date="'+k+'"><div class="day-number"><b class="'+(k===today()?'today':'')+'">'+d.getDate()+'</b><span>'+(d.getDate()===1?monthLabel(d):'')+'</span><button class="day-add" data-new-date="'+k+'" aria-label="'+esc(tr('{date} 新建计划',{date:k}))+'">+</button></div>'+importantMarks(k,1)+ts.slice(0,limit).map(t=>event(t)).join('')+(ts.length>limit?'<button class="more-button" data-select="'+k+'">'+tr('还有 {count} 项',{count:ts.length-limit})+'</button>':'')+(!ts.length&&k===today()?'<div class="empty-hint">'+tr('暂无计划')+'<br>'+tr('点击 ＋ 添加')+'</div>':'')+'</div>';
 }).join('')+'</div>';
}
function renderWeek(){
 const days=Array.from({length:7},(_,i)=>add(anchor,i));
 const marks=days.map(day=>importantMarks(key(day),2));
 const dateBand=marks.some(Boolean)?'<div class="week-dates"><span>'+tr('重要日期')+'</span>'+marks.map(items=>'<div>'+items+'</div>').join('')+'</div>':'';
 const spanBand=filtered().some(t=>dates.spanDays(t)>1&&inRange(t)&&(!t.done||showCompleted))?'<div class="week-spans"><span class="span-label">'+tr('跨天')+'</span>'+days.map(d=>'<div class="span-cell" data-date="'+key(d)+'">'+calendarDayTasks(key(d)).filter(t=>dates.spanDays(t)>1).map(t=>event(t)).join('')+'</div>').join('')+'</div>':'';
 $('#calendar').innerHTML='<div class="week-header"><span></span>'+days.map((d,i)=>'<button data-select="'+key(d)+'" class="'+(key(d)===today()?'today':'')+'">'+weekday(d)+'<b>'+d.getDate()+'</b></button>').join('')+'</div>'+dateBand+spanBand+'<div class="week-scroll"><div class="week-body"><div class="time-labels">'+Array.from({length:24},(_,h)=>'<div>'+String(h).padStart(2,'0')+':00</div>').join('')+'</div>'+days.map(d=>{
 const ts=calendarDayTasks(key(d)).filter(t=>dates.spanDays(t)===1);const placements=[];let cluster=[],end=-1;
 const flush=()=>{const width=Math.max(1,...cluster.map(e=>e.lane+1));cluster.forEach(e=>placements.push({...e,width}));cluster=[];};
 ts.forEach(t=>{const start=+t.time.slice(0,2)*60 + +t.time.slice(3),finish=start+Math.max(t.duration,25);if(start>=end){flush();end=-1;}let lane=0;while(cluster.some(e=>e.lane===lane&&e.end>start))lane++;cluster.push({t,start,end:finish,lane});end=Math.max(end,finish);});flush();
 return '<div class="week-column">'+Array.from({length:24},(_,h)=>'<div class="hour-cell" data-date="'+key(d)+'" data-time="'+String(h).padStart(2,'0')+':00"></div>').join('')+placements.map(e=>event(e.t,';top:'+e.start*1.2+'px;height:'+Math.min(Math.max(28,e.t.duration*1.2-3),1728-e.start*1.2)+'px;left:calc('+e.lane/e.width*100+'% + 2px);width:calc('+100/e.width+'% - 4px)','week-event')).join('')+(key(d)===today()?'<div class="now-line" style="top:'+((new Date().getHours()*60+new Date().getMinutes())*1.2)+'px"></div>':'')+'</div>';
 }).join('')+'</div></div>';
}
function relationButton(attribute,id,label){
 const glyph=attribute==='data-open-project'?'folder':attribute==='data-open-note'?'book':'plus';
 return '<button type="button" class="relation-button" '+attribute+'="'+esc(id)+'">'+icon(glyph)+esc(label)+'</button>';
}
let indexedState=null,notesByTask,projectsByTask;
function indexByTask(items,field){
 const groups=new Map();
 for(const item of items)for(const id of item[field]){
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(item);
 }
 return groups;
}
function taskLinks(t,includeProjects){
 if(indexedState!==state){
  notesByTask=indexByTask(state.notes,'links');
  projectsByTask=indexByTask(state.projects,'taskIds');
  indexedState=state;
 }
 const notes=notesByTask.get(t.id)||[];
 const projects=includeProjects?(projectsByTask.get(t.id)||[]):[];
 return projects.map(project=>relationButton('data-open-project',project.id,project.name)).join('')+
  notes.map(note=>relationButton('data-open-note',note.id,note.title)).join('')+
  relationButton('data-capture-note',t.id,tr('记一条'));
}
function row(t,previewNotes=false){
 const note=previewNotes===true?String(t.notes||'').replace(/\s+/g,' ').trim():'';
 return '<div class="task-row '+(t.done?'done':'')+(isOverdue(t)?' overdue':'')+(note?' has-note':'')+(previewNotes===true?' with-relations':'')+'"><button class="task-check '+(t.done?'checked':'')+'" data-toggle="'+esc(t.id)+'" aria-label="'+esc(tr(t.done?'取消完成 {title}':'完成 {title}',{title:t.title}))+'">'+(t.done?'✓':'')+'</button><div class="task-info" role="button" tabindex="0" data-task="'+esc(t.id)+'"><strong>'+esc(t.title)+(t.priority==='high'?' <span class="event-important">◆</span>':'')+'</strong><p>'+(isOverdue(t)?'<span class="overdue-date">'+fmt(parse(t.date))+' · </span>':'')+(dates.spanDays(t)>1?esc(taskSpanLabel(t)):t.time+' · '+tr('{count} 分钟',{count:t.duration}))+(t.reminder>=0?tr(' · 提醒'):'')+'</p><span class="tag" style="background:'+cats[t.category].bg+';color:'+cats[t.category].ink+'">'+tr(cats[t.category].short)+'</span>'+(note?'<span class="task-note" title="'+esc(t.notes)+'">'+esc(note)+'</span>':'')+'</div>'+(previewNotes===true?'<div class="task-relations">'+taskLinks(t,true)+'</div>':'')+'</div>';
}
function empty(title,desc){return '<div class="empty-state"><div class="empty-icon">'+icon('leaf')+'</div><h3>'+tr(title)+'</h3><p>'+tr(desc)+'</p><button class="secondary" data-action="new">'+icon('plus')+' '+tr('安排一件事')+'</button></div>';}
function inboxQuote(){
 const message=state.reminderMessage;
 if(!message)return '';
 const count=tr('{count} 条名句',{count:state.reminderMessageCount});
 return '<section class="inbox-quote" aria-label="'+esc(tr('名言与诗句'))+'">'+
  '<div aria-live="polite" aria-atomic="true"><blockquote id="inbox-quote-text" data-id="'+esc(message.id)+'">'+esc(message.text)+'</blockquote>'+
  '<cite>'+esc(message.source)+'</cite></div>'+
  '<div class="quote-actions"><button type="button" class="text-button" id="inbox-quote-next" aria-label="'+esc(tr('换一句名句'))+'">'+
  esc(tr('换一句 ↻'))+'</button><small>'+esc(count)+'</small></div></section>';
}
function renderList(pending){
 if(view==='inbox'){
  const hs=pending.filter(h=>filtered().some(t=>t.id===h.taskId)).reverse();
  const alerts=important.pendingAlerts(state).filter(({item})=>!query||item.title.toLowerCase().includes(query.toLowerCase()));
  const alertRows=alerts.map(({entry,item})=>'<div class="reminder-row"><h3>'+esc(item.title)+'</h3><p>'+tr('重要日期')+' · '+esc(entry.occurrence)+'</p><div class="actions"><button class="small-button" data-important-id="'+esc(item.id)+'">'+tr('查看日期')+'</button><button class="text-button" data-dismiss-date="'+esc(entry.id)+'">'+tr('知道了')+'</button></div></div>').join('');
  $('#calendar').innerHTML='<div class="list-view">'+inboxQuote()+alertRows+(hs.length||alerts.length?hs.map(h=>{const t=state.tasks.find(t=>t.id===h.taskId);return '<div class="reminder-row"><h3>'+esc(t.title)+'</h3><p>'+t.date+' '+t.time+' · '+tr(cats[t.category].name)+'</p><div class="actions"><button class="small-button" data-reminder="'+t.id+'" data-action="done">'+tr('✓ 完成')+'</button><button class="small-button" data-reminder="'+t.id+'" data-action="snooze">'+tr('10 分钟后提醒')+'</button><button class="text-button" data-reminder="'+t.id+'" data-action="dismiss">'+tr('知道了')+'</button></div></div>';}).join(''):empty('暂时没有待处理提醒','计划到达提醒时间后，会出现在这里。'))+'</div>';return;
 }
 let ts=filtered().filter(t=>view==='today'?(dates.occursOn(t,selected)||(selected===today()&&isOverdue(t))):view==='done'?t.done:inRange(t));
 if(view!=='done')ts=ts.filter(matchesStatus);
 const groups=[...new Set(ts.map(t=>t.date))];
 let content='';
 if(view==='today'){
  const overdue=selected===today()?ts.filter(isOverdue):[];
  const current=ts.filter(t=>dates.occursOn(t,selected)).sort((a,b)=>a.time.localeCompare(b.time));
  if(overdue.length)content+='<section class="today-group overdue-group"><h3 class="list-group-title">'+tr('逾期未完成')+' <span>'+overdue.length+'</span></h3><p class="group-description">'+tr('可以完成这些计划，或点击修改日期。')+'</p>'+overdue.map(task=>journal.agendaRow(task,taskLinks(task,true))).join('')+'</section>';
  if(current.length)content+='<section class="today-group">'+current.map(task=>journal.agendaRow(task,taskLinks(task,true))).join('')+'</section>';
  if(content)content+='<button class="agenda-add" data-new-date="'+selected+'">'+icon('plus')+tr('添加计划')+'</button>';
 }else content=groups.map(d=>'<section class="list-day-group" data-list-date="'+d+'"><h3 class="list-group-title">'+fmt(parse(d))+' · '+weekday(parse(d))+'<span>'+ts.filter(t=>t.date===d).length+'</span>'+(view==='calendar'?'<button type="button" class="list-day-add" data-new-date="'+d+'" aria-label="'+esc(tr('{date} 添加计划',{date:d}))+'">'+icon('plus')+tr('添加计划')+'</button>':'')+'</h3>'+ts.filter(t=>t.date===d).map(row).join('')+'</section>').join('');
 const emptyTitle=view==='done'||listStatus==='done'?'还没有已完成的计划':listStatus==='todo'?'当前没有待办计划':'这段时间还没有计划';
 $('#calendar').innerHTML='<div class="list-view">'+(content||empty(query?'没有找到匹配的计划':emptyTitle,query?'试试其他关键词，或清除搜索。':listStatus!=='all'?'可以切换清单状态，或添加新的计划。':'点击「新建计划」，安排下一步。'))+'</div>';
}
function renderMini(){
 $$('.mini-week span').forEach((node,i)=>{node.textContent=(i18n.getLanguage()==='en'?['M','T','W','T','F','S','S']:['一','二','三','四','五','六','日'])[i];});
 $('#mini-label').textContent=i18n.getLanguage()==='en'?i18n.formatDate(mini,{year:'numeric',month:'long'}):mini.getFullYear()+'年 '+(mini.getMonth()+1)+'月';
 const first=monday(new Date(mini.getFullYear(),mini.getMonth(),1));
 $('#mini-days').innerHTML=Array.from({length:42},(_,i)=>{const d=add(first,i),k=key(d);return '<button data-mini="'+k+'" class="'+(d.getMonth()!==mini.getMonth()?'outside ':'')+(k===selected?'selected ':'')+(state.tasks.some(t=>dates.occursOn(t,k)&&!t.done)?'dot':'')+'" aria-label="'+k+'">'+d.getDate()+'</button>';}).join('');
}
function renderPanel(){
 const d=parse(selected),ts=dayTasks(selected),week=state.tasks.filter(t=>inRange(t,monday(d),7)),done=week.filter(t=>t.done).length,pct=week.length?Math.round(done/week.length*100):0;
 $('#day-panel').innerHTML='<div class="day-panel-inner"><div class="panel-heading"><div><div class="panel-eyebrow">'+tr(selected===today()?'今天':'所选日期')+'</div><h2 class="panel-title">'+fmt(d)+'</h2><div class="panel-subtitle">'+weekday(d)+' · '+tr('{count} 项计划',{count:ts.length})+'</div></div><button class="icon-button" data-agenda="'+selected+'" title="'+tr('查看当天安排')+'" aria-label="'+tr('查看当天安排')+'">'+icon('sun')+'</button></div>'+importantMarks(selected)+'<div class="panel-list">'+(ts.length?ts.map(row).join(''):'<div class="empty-panel"><div class="empty-icon">'+icon('leaf')+'</div><p>'+tr('这一天还没有计划')+'</p><small>'+tr('点击下方按钮添加')+'</small></div>')+'</div><button class="panel-add" data-new-date="'+selected+'">'+tr('＋ 为这天添加计划')+'</button></div><div class="week-focus"><h3>'+icon('leaf')+' '+tr('这一周的进展')+'</h3><p><strong>'+pct+'<span style="font-size:11px">%</span></strong><span style="float:right;margin-top:10px">'+tr('{done} / {total} 已完成',{done,total:week.length})+'</span></p><div class="progress-track"><i style="width:'+pct+'%"></i></div></div>';
}
function openAgenda(day){
 selected=day;mini=parse(day);anchor=anchorFor(mini);view='today';$('.workspace').scrollTop=0;render();
}
function setView(v){
 $('.workspace').scrollTop=0;
 if(v==='today'){openAgenda(today());return;}
 if(v==='diary'||v==='study')journal.go(v,today());
 if(v==='calendar'&&view==='today')anchor=anchorFor(parse(selected));
 view=v;render();
}
function syncTaskSpan(source){
 source=source==='language'?editorSpanSource:(editorSpanSource=source);
 const f=$('#task-form'),start=f.elements.date.value,end=f.elements.endDate,days=f.elements.spanDays;
 end.min=start;end.setCustomValidity('');days.setCustomValidity('');
 try{
  if(source==='start'||source==='days')end.value=dates.endDateForDays(start,source==='days'?Number(days.value):editorSpanDays);
  if(!dates.isDateKey(end.value))throw new Error('请选择有效的结束日期');
  if(end.value<start)throw new Error('结束日期不能早于开始日期');
  editorSpanDays=dates.spanDays({date:start,endDate:end.value});days.value=editorSpanDays;
 }catch(error){(source==='days'?days:end).setCustomValidity(i18n.translateError(error));}
 renderSpanHint();
}
function renderSpanHint(){
 const repeat=$('#task-form').elements.repeat.value;
 let text=tr('首尾两天都计入。一项跨天计划只完成一次，提醒按开始日期与时间触发。');
 if(!editing&&repeat!=='1'&&editorSpanDays>1){
  text+=' '+tr('每次重复会生成单独的跨天计划，每项持续 {count} 天。',{count:editorSpanDays});
  if(['daily','weekdays','weekly'].includes(repeat))text+=' '+tr('重复结束日期限制各项的开始日期，最后一项可能在此日期之后结束。');
 }
 $('#span-hint').textContent=text;
}
function syncRepeatOptions(updateEnd=true){
 const f=$('#task-form'),frequency=f.elements.repeat.value,weekdays=frequency==='weekdays',weekly=frequency==='weekly',ranged=!editing&&['daily','weekdays','weekly'].includes(frequency),until=f.elements.repeatUntil,start=f.elements.date.value;
 $('#repeat-until-field').hidden=!ranged;until.disabled=!ranged;until.required=ranged;until.min=start;
 if(updateEnd&&ranged&&start&&repeatEndAuto)until.value=key(add(parse(start),29));
 if(recordingStudy)$('#form-hint').textContent=tr('保存后将计入实际用时，计划自动标为已完成。');
 else if(editing)$('#form-hint').textContent=tr('修改仅影响当前这项计划。');
 else if(ranged){
  const days=start&&until.value?(Date.parse(until.value+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000+1:0;
  let count=weekly?Math.ceil(days/7):days;
  if(weekdays&&days>0){
   count=Math.floor(days/7)*5;const firstDay=parse(start).getDay();
   for(let i=0;i<days%7;i++)if((firstDay+i)%7!==0&&(firstDay+i)%7!==6)count++;
  }
  const rule=weekly?'':tr(weekdays?'仅周一至周五，跳过周末；不自动识别法定节假日及调休。':'包含结束当天。每天可分别修改、完成或删除。');
  $('#form-hint').textContent=days<=0?tr('请选择不早于开始日期的结束日期。'):count===0?tr('所选日期范围内没有工作日，请调整日期。'):count>10000?tr('最多生成 10000 项，请缩短日期范围。'):tr(weekly?'将创建 {count} 项每周计划。':weekdays?'将创建 {count} 项工作日计划。':'将创建 {count} 项每日计划。',{count})+rule;
 }else $('#form-hint').textContent=tr('重复计划会生成独立事项，可分别修改和完成。');
 renderSpanHint();
}
$('#task-form [name=repeat]').onchange=syncRepeatOptions;
$('#task-form [name=repeatUntil]').onchange=()=>{repeatEndAuto=false;syncRepeatOptions();};
$('#task-form [name=date]').onchange=()=>{syncTaskSpan('start');syncRepeatOptions();};
$('#task-form [name=endDate]').oninput=()=>syncTaskSpan('end');
$('#task-form [name=spanDays]').oninput=()=>syncTaskSpan('days');
function renderEditorRelations(task){
 const node=$('#task-knowledge-context');
 node.replaceChildren();
 if(state.projects.length){
  const field=document.createElement('fieldset'),legend=document.createElement('legend');
  field.className='task-projects';legend.textContent=tr('所属项目');field.append(legend);
  for(const project of state.projects){
   const label=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.name='projectIds';input.value=project.id;
   input.checked=!!task&&project.taskIds.includes(task.id);
   label.append(input,document.createTextNode(project.name));field.append(label);
  }
  node.append(field);
 }
 if(task){
  const linkedDates=state.importantDates.filter(item=>item.taskId===task.id);
  const section=document.createElement('div');
  section.className='task-editor-links';
  const label=document.createElement('span');
  label.textContent=tr('重要日期');section.append(label);
  for(const item of linkedDates){
   section.insertAdjacentHTML('beforeend',relationButton('data-important-id',item.id,item.title));
  }
  section.insertAdjacentHTML('beforeend',relationButton('data-add-date',task.id,tr('添加倒计时')));
  node.append(section);
 }
 if(task||sourceNote){
  const links=document.createElement('div');
  links.className='task-editor-links';
  const label=document.createElement('span');label.textContent=tr('关联笔记');links.append(label);
  if(task)links.insertAdjacentHTML('beforeend',taskLinks(task,false));
  else links.append(document.createTextNode(sourceNote.title));
  node.append(links);
 }
}
function openEditor(t=null,date=selected,time='09:00',fromNote=null){
 sourceNote=fromNote;recordingStudy=false;
 editing=t;repeatEndAuto=true;const f=$('#task-form');f.reset();
 f.elements.id.value=t?.id||'';f.elements.title.value=t?.title||'';f.elements.date.value=t?.date||date;f.elements.time.value=t?.time||time;
 editorSpanDays=t?dates.spanDays(t):1;f.elements.endDate.value=t?dates.taskEndDate(t):date;f.elements.spanDays.value=editorSpanDays;syncTaskSpan('end');
 for(const n of ['duration','category','reminder','notes'])if(t){if(n==='duration'&&![...f.elements.duration.options].some(o=>o.value===String(t.duration)))f.elements.duration.add(new Option(tr('{count} 分钟',{count:t.duration}),t.duration));f.elements[n].value=t[n];}
 f.elements.actualMinutes.required=false;
 f.elements.category.disabled=f.elements.reminder.disabled=false;
 f.elements.date.max=f.elements.endDate.max='9999-12-31';
 $('#actual-field span').textContent=tr('实际用时（分钟，选填）');
 $('#actual-field').hidden=!t;
 f.elements.actualMinutes.disabled=!t;
 f.elements.actualMinutes.value=t?.actualMinutes??'';
 f.elements.priority.checked=t?.priority==='high';$('#editor-title').textContent=tr(t?'编辑计划':'新建计划');$('#repeat-field').hidden=!!t;$('#delete-task').hidden=!t;$('#form-error').textContent='';
 if(sourceNote){
  f.elements.title.value=tr(sourceNote.type==='study'?'复习 · {title}':'应用 · {title}',{title:sourceNote.title}).slice(0,f.elements.title.maxLength);
  f.elements.category.value=sourceNote.type==='study'?'study':'work';
  f.elements.reminder.value='10';
 }
 renderEditorRelations(t);
 syncRepeatOptions();editorSnapshot=currentFormValues();
 openDialog($('#editor'));f.elements.title.focus();
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,[data-task],.day-cell,.hour-cell,.span-cell');if(!b)return;
 if(b.id==='inbox-quote-next'){
  b.disabled=true;
  try{await run(()=>api.nextReminderMessage());}
  finally{
   if(b.isConnected)b.disabled=false;
   if(view==='inbox'&&document.activeElement===document.body)$('#inbox-quote-next')?.focus({preventScroll:true});
  }
  return;
 }
 if(b.dataset.importantId||b.dataset.addDate){
  if($('#editor').contains(b)){
   if(currentFormValues()!==editorSnapshot){$('#form-error').textContent=tr('先保存计划的修改，再打开关联内容。');return;}
   $('#editor').close();
  }
  if(b.dataset.importantId)dateView.edit(b.dataset.importantId);
  else{
   const task=state.tasks.find(item=>item.id===b.dataset.addDate);
   if(task)dateView.edit(null,{title:task.title,date:dates.taskEndDate(task),taskId:task.id,kind:'countdown'});
  }
  return;
 }
 if(b.dataset.dismissDate){await run(()=>api.dismissDateAlert(b.dataset.dismissDate));return;}
 if(b.dataset.captureNote||b.dataset.openNote||b.dataset.openProject){
  if($('#editor').contains(b)){
   if(currentFormValues()!==editorSnapshot){$('#form-error').textContent=tr('先保存计划的修改，再打开关联内容。');return;}
   $('#editor').close();
  }
  if(b.dataset.captureNote)knowledge.capture(b.dataset.captureNote);
  else if(b.dataset.openNote)knowledge.readNote(b.dataset.openNote);
  else knowledge.openProject(b.dataset.openProject);
  return;
 }
 if(b.dataset.reminder){await run(()=>b.dataset.action==='done'?window.WeeklightTaskActions.act(b.dataset.reminder,'complete'):api.reminderAction(b.dataset.reminder,b.dataset.action),'已更新提醒');return;}
 if(b.dataset.task){const t=state.tasks.find(t=>t.id===b.dataset.task);if(t)openEditor(t);return;}
 if(b.dataset.toggle){const t=state.tasks.find(t=>t.id===b.dataset.toggle);if(t)await run(()=>window.WeeklightTaskActions.act(t.id,t.done?'reopen':'complete'));return;}
 if(b.dataset.newDate){selected=b.dataset.newDate;openEditor(null,selected);return;}
 if(b.dataset.view){
  if(b.dataset.view==='study-notes'){knowledge.selectNotes('study');setView('notebook');return;}
  if(b.dataset.view==='notebook')knowledge.selectNotes('all');
  setView(b.dataset.view);return;
 }
 if(b.dataset.mode){mode=b.dataset.mode;localStorage.setItem('weeklight.calendarMode',mode);anchor=anchorFor(parse(selected));render();return;}
 if(b.dataset.status){listStatus=b.dataset.status;render();return;}
 if(b.dataset.category){if(isJournalView()||isKnowledgeView()||view==='dates'||view==='weekly')view='calendar';filter=filter===b.dataset.category?null:b.dataset.category;render();return;}
 if(b.dataset.mini){selected=b.dataset.mini;anchor=anchorFor(parse(selected));mini=parse(selected);view='calendar';render();return;}
 if(b.dataset.select){selected=b.dataset.select;mini=parse(selected);render();return;}
 if(b.dataset.action==='new'){openEditor();return;}if(b.dataset.action==='inbox'){setView('inbox');return;}
 if(b.classList.contains('close-dialog')){b.closest('dialog').close();return;}
 if(b.dataset.date){selected=b.dataset.date;if(b.dataset.time)openEditor(null,selected,b.dataset.time);else{mini=parse(selected);render();}return;}
});
document.addEventListener('dblclick',e=>{const cell=e.target.closest('.day-cell');if(cell&&!e.target.closest('button'))openEditor(null,cell.dataset.date);});
document.addEventListener('keydown',e=>{
 if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role=button][data-task]')){e.preventDefault();e.target.click();}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(document.querySelector('dialog[open]'))return;if(isJournalView()){journal.focusSearch(view);return;}if(view==='weekly'){window.WeeklightReview.search();return;}if(view==='dates'){dateView.focusSearch();return;}if(isKnowledgeView()){knowledge.focusSearch();return;}$('#search-row').hidden=false;$('#search').focus();}
 if(!document.querySelector('dialog[open]')&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='n'){e.preventDefault();openEditor();}
});
function moveRange(days){anchor=mode==='month'?new Date(anchor.getFullYear(),anchor.getMonth()+Math.sign(days),1,12):add(anchor,days);selected=key(anchor);mini=parse(selected);render();}
$('#previous').onclick=()=>moveRange(mode==='week'?-7:-28);
$('#next').onclick=()=>moveRange(mode==='week'?7:28);
$('#go-today').onclick=()=>{anchor=anchorFor(new Date());selected=today();mini=new Date();if(view!=='calendar')view='today';render();};
$('#mini-prev').onclick=()=>{mini=new Date(mini.getFullYear(),mini.getMonth()-1,1);renderMini();};
$('#mini-next').onclick=()=>{mini=new Date(mini.getFullYear(),mini.getMonth()+1,1);renderMini();};
$('#reset-filter').onclick=()=>{filter=null;render();};
$('#open-widget').onclick=()=>run(()=>api.openWidget());
$('#show-completed').onchange=e=>{showCompleted=e.target.checked;localStorage.setItem('weeklight.showCompleted',String(showCompleted));render();};
$('#jump-date').onchange=e=>{if(!dates.isDateKey(e.target.value))return;selected=e.target.value;mini=parse(selected);anchor=anchorFor(mini);render();};
$('#search-button').onclick=()=>{if(isJournalView()){journal.focusSearch(view);return;}if(view==='weekly'){window.WeeklightReview.search();return;}if(view==='dates'){dateView.focusSearch();return;}if(isKnowledgeView()){knowledge.focusSearch();return;}$('#search-row').hidden=!$('#search-row').hidden;if(!$('#search-row').hidden)$('#search').focus();};
$('#search').oninput=e=>{query=e.target.value.trim();render();};
$('#clear-search').onclick=()=>{query='';$('#search').value='';render();};
$('#task-form').onsubmit=async e=>{
 e.preventDefault();if(busy||!e.target.reportValidity())return;busy=true;const submit=e.target.querySelector('[type=submit]');submit.disabled=true;
 const form=new FormData(e.target);
 const data=Object.fromEntries(form);delete data.projectIds;
 const options={projectIds:form.getAll('projectIds')};
 if(sourceNote)options.sourceNoteId=sourceNote.id;
 data.priority=e.target.elements.priority.checked?'high':'normal';data.done=recordingStudy||editing?.done||false;
 if(recordingStudy){data.category='study';data.reminder=-1;data.repeat='1';}
 try{state=await api.saveTask(data,editing?1:['daily','weekdays','weekly'].includes(data.repeat)?{frequency:data.repeat,until:data.repeatUntil}:Number(data.repeat),options);$('#editor').close();selected=data.date;if(view==='study')journal.go('study',data.endDate||data.date);if(!editing&&data.repeat==='weekdays'){while([0,6].includes(parse(selected).getDay()))selected=key(add(parse(selected),1));}mini=parse(selected);if(!inRange({date:selected}))anchor=anchorFor(mini);if(view==='inbox'||view==='done')view='calendar';render();toast(editing?'计划已更新':'计划已保存');}
 catch(e){$('#form-error').textContent=i18n.translateError(e);}
 finally{busy=false;submit.disabled=false;}
};
$('#delete-task').onclick=async()=>{if(!editing)return;const id=editing.id;const result=await run(()=>window.WeeklightTaskActions.act(id,'delete'),'计划已删除');if(result){state=result;$('#editor').close();render();}};
document.addEventListener('pointerdown',e=>{dragCandidate=!!e.target.closest('.event');});
for(const name of ['pointerup','pointercancel'])document.addEventListener(name,()=>{dragCandidate=false;setTimeout(flushDeferredRender,0);});
function dropCell(e){
 const cell=e.target.closest('.day-cell,.hour-cell,.span-cell');if(cell)return cell;
 const column=e.target.closest('.week-column');if(!column)return null;
 const hour=Math.max(0,Math.min(23,Math.floor((e.clientY-column.getBoundingClientRect().top)/72)));
 return column.querySelectorAll('.hour-cell')[hour];
}
function clearDrag(){dragId=null;dragOffset=0;dragCandidate=false;$$('.dragover').forEach(e=>e.classList.remove('dragover'));}
document.addEventListener('dragstart',e=>{const t=e.target.closest('.event');if(t){dragCandidate=false;dragId=t.dataset.task;const task=state.tasks.find(task=>task.id===dragId),grabDate=t.closest('[data-date]')?.dataset.date;dragOffset=task&&grabDate?Math.max(0,dates.spanDays({date:task.date,endDate:grabDate})-1):0;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';}});
document.addEventListener('dragover',e=>{const cell=dropCell(e);if(cell&&dragId){e.preventDefault();e.dataTransfer.dropEffect='move';$$('.dragover').filter(el=>el!==cell).forEach(el=>el.classList.remove('dragover'));cell.classList.add('dragover');}});
document.addEventListener('dragleave',e=>{const cell=e.target.closest('.day-cell,.hour-cell,.span-cell');if(cell&&!cell.contains(e.relatedTarget))cell.classList.remove('dragover');});
document.addEventListener('dragend',()=>{clearDrag();flushDeferredRender();});
document.addEventListener('drop',async e=>{const cell=dropCell(e),id=dragId||e.dataTransfer.getData('text/plain');if(cell&&state.tasks.some(t=>t.id===id)){e.preventDefault();const newStart=key(add(parse(cell.dataset.date),-dragOffset));clearDrag();await run(()=>api.moveTask(id,newStart,cell.dataset.time),'计划已改期');flushDeferredRender();}});
let settingsBusy=false,settingsError='';
const settingsErrorText=e=>e.message.replace(/^Error invoking remote method '[^']+': Error: /,'');
$('#settings-button').onclick=async()=>{
 settingsBusy=true;settingsError='';syncSettings();openDialog($('#settings-dialog'));
 try{state=await api.get();render();}catch(e){settingsError=settingsErrorText(e);}finally{settingsBusy=false;syncSettings();}
};
function syncSettings(){
 if(!state)return;
 $('#setting-language').value=state.settings.language||'zh-CN';$('#setting-language').disabled=settingsBusy;
 $('#setting-sound').checked=state.settings.sound;$('#setting-popup').checked=state.settings.popup;$('#setting-startup').checked=state.autostart;
 $('#setting-sound').disabled=settingsBusy;$('#setting-popup').disabled=settingsBusy;$('#setting-startup').disabled=settingsBusy||!state.packaged;
 const loginHint=state.platform==='darwin'
  ? (state.packaged?'登录 Mac 后在后台运行':'请使用打包后的 Mac 应用设置登录项')
  : (state.packaged?'登录 Windows 后在后台运行':'请使用 Windows 安装版设置开机启动');
 $('#startup-hint').textContent=tr(settingsBusy?'正在确认设置…':loginHint);
 $('#settings-error').textContent=i18n.translateError(settingsError||state.autostartError||'');$('#data-path').textContent=state.dataDir;
}
for(const [id,k] of [['sound','sound'],['popup','popup'],['startup','autostart'],['language','language']])$('#setting-'+id).onchange=async e=>{
 if(settingsBusy)return;
 const enabled=k==='language'?e.target.value:e.target.checked;settingsBusy=true;settingsError='';
 for(const input of ['sound','popup','startup','language'])$('#setting-'+input).disabled=true;
 $('#startup-hint').textContent=tr('正在保存设置…');$('#settings-error').textContent='';
 try{state=await api.settings({[k]:enabled});render();}
 catch(e){settingsError=settingsErrorText(e);try{state=await api.get();render();}catch{}}
 finally{settingsBusy=false;syncSettings();}
};
$('#test-reminder').onclick=()=>run(()=>api.testReminder(),'测试提醒已发送');
$('#export-data').onclick=async()=>{if(await journal.flush())run(()=>api.exportData(),'备份已导出');};
$('#import-data').onclick=async()=>{if(await journal.flush())run(()=>api.importData(),'备份已合并');};
$('#open-data').onclick=()=>run(()=>api.openData());
$('#quit').onclick=()=>api.quit();
$('#load-samples').onclick=async()=>{
 if(busy)return;busy=true;$('#load-samples').disabled=true;
 try{
 const base=monday(new Date());const examples=[['梳理本周优先事项',0,'09:00','work',60],['留给深度工作的时间',1,'10:00','work',120],['读完一章，记下想法',2,'19:30','study',45],['散步，给自己充充电',3,'18:00','life',30],['整理项目进展',4,'14:00','work',60],['一周回顾与下周计划',6,'17:00','life',30],['把一个新想法做成小实验',8,'09:30','study',90],['推进关键里程碑',10,'14:00','work',120],['和朋友一起吃晚餐',12,'18:30','life',90],['整理阅读笔记',16,'20:00','study',60],['项目阶段复盘',18,'15:00','work',60],['为下个月留出方向',25,'10:00','life',60]];
 for(const [title,i,time,category,duration]of examples){const name=tr('[示例] {title}',{title:tr(title)});const names=['zh-CN','en'].map(language=>i18n.t('[示例] {title}',{title:i18n.t(title,{},language)},language));if(!state.tasks.some(t=>names.includes(t.title)))await api.saveTask({title:name,date:key(add(base,i)),time,category,duration,reminder:-1,notes:tr('这是示例计划，可以修改或删除。'),priority:'normal'},1);}
 toast('已添加示例计划，提醒均为关闭');$('#settings-dialog').close();view='calendar';anchor=anchorFor(new Date());selected=today();mini=new Date();render();
 }catch(e){toast(e.message);}finally{busy=false;$('#load-samples').disabled=false;}
};
function openPlanDraft(task,draft={}){
 openEditor(task||null,draft.date,draft.time);
 const fields=$('#task-form').elements;
 for(const name of ['title','date','time','category','duration','reminder']){
  if(draft[name]===undefined)continue;
  if(name==='duration'&&![...fields.duration.options].some(o=>o.value===String(draft.duration)))fields.duration.add(new Option(tr('{count} 分钟',{count:draft.duration}),draft.duration));
  fields[name].value=draft[name];
 }
 if(draft.date)fields.endDate.value=draft.endDate||draft.date;
 if(!task&&draft.repeat){
  fields.repeat.value=draft.repeat;fields.repeatUntil.value=draft.until;repeatEndAuto=false;
 }
 syncTaskSpan('end');syncRepeatOptions(false);
}
journal.init({
 getState:()=>state, currentView:()=>view, showView:v=>{view=v;$('.workspace').scrollTop=0;render();},
 openAgenda, notify:toast, esc, icon, cats, weekday, fmt, today, taskSpanLabel,
 planFromNote:note=>openEditor(null,key(add(new Date(),1)),'09:00',note),
 recordStudy:date=>{
  openPlanDraft(null,{date,category:'study',reminder:-1,duration:30});
  if(date>today())return;
  recordingStudy=true;
  const fields=$('#task-form').elements;
  fields.date.max=fields.endDate.max=today();
  fields.category.disabled=fields.reminder.disabled=true;
  $('#repeat-field').hidden=true;
  $('#actual-field').hidden=false;
  $('#actual-field span').textContent=tr('实际用时（分钟）');
  fields.actualMinutes.disabled=false;
  fields.actualMinutes.required=true;
  fields.actualMinutes.value=30;
  $('#editor-title').textContent=tr('记学习用时');
  syncRepeatOptions();
  editorSnapshot=currentFormValues();
 }
});
window.WeeklightReview.init({
 getState:()=>state,applyState:s=>{state=s;render();},openPlanDraft,openNote:knowledge.readNote,openProject:knowledge.openProject,
 showNotebook:()=>setView('notebook'),notify:toast
});
window.WeeklightAssistant.init({
 getState:()=>state,openPlanDraft,openDate:dateView.edit,openProject:knowledge.openProject,openNote:knowledge.readNote
});
dateView.init({
 getState:()=>state,applyState:s=>{state=s;render();},showView:setView,notify:toast,
 openTask:id=>{const task=state.tasks.find(item=>item.id===id);if(task)openEditor(task);},
 openProject:id=>knowledge.openProject(id)
});
knowledge.init({
 getState:()=>state,applyState:s=>{state=s;render();},showView:setView,notify:toast,
 openTask:id=>{const task=state.tasks.find(item=>item.id===id);if(task)openEditor(task);},
 planFromNote:note=>openEditor(null,key(add(new Date(),1)),'09:00',note)
});
api.onState(s=>{state=s;render();if($('#settings-dialog').open&&!settingsBusy)syncSettings();});
// Native menu shortcuts can fire while a task or note draft is being edited.
function canOpenFromMenu(){return state&&!document.querySelector('dialog[open]');}
api.onNew(date=>{
 if(canOpenFromMenu())openEditor(null,typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)?date:selected);
});
api.onOpenSettings?.(()=>{if(canOpenFromMenu())$('#settings-button').click();});
api.onError(toast);
api.onEditTask?.(async id=>{try{state=await api.get();const task=state.tasks.find(t=>t.id===id);if(!task){toast('这项计划已被删除');return;}selected=task.date;anchor=anchorFor(parse(selected));mini=parse(selected);view='calendar';render();openEditor(task);}catch(e){toast(tr('无法打开计划：{error}',{error:e.message}));}});
api.get().then(s=>{state=s;journal.restoreUnsaved();render();if(s.startupError)toast(s.startupError);}).catch(e=>toast(tr('无法读取数据：{error}',{error:e.message})));
setInterval(()=>{if(!document.querySelector('dialog[open]'))render();},60000);
