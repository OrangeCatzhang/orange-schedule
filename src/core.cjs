const {normalizePrefs}=require('./widget-model.cjs');
const crypto = require('node:crypto');
const {normalizeRotation}=require('./reminder-copy.cjs');
const {validateSeriesTasks}=require('./task-series.cjs');
const {normalizeLanguage}=require('./i18n.js');
const {isDateKey,shiftTaskDates}=require('./task-dates.js');
const {readKnowledge,mergeKnowledge}=require('./knowledge-model.cjs');
const {readDates,mergeDates,sameSchedule}=require('./important-store.cjs');
const {readEvents,mergeEvents}=require('./task-activity.cjs');
const {readArchives,mergeArchives}=require('./weekly-review.js');
const MAX_BACKUP_BYTES=256*1024*1024;
const CATEGORIES = ['work','study','life'];
function dateKey(d) { return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); }
function at(task) { return new Date(task.date+'T'+task.time+':00').getTime(); }
function cleanTask(input, existing) {
  if (!input || typeof input !== 'object') throw new Error('计划格式不正确');
  const title=String(input.title||'').trim();
  if (!title || title.length>160) throw new Error('请填写 1–160 字的计划名称');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date||'') || !Number.isFinite(new Date(input.date+'T12:00:00').getTime()) || dateKey(new Date(input.date+'T12:00:00'))!==input.date) throw new Error('请选择有效日期');
  // Older callers can omit endDate when editing. Preserve their task's span,
  // including when they move its start; an explicit start=end makes it one day.
  const endDate=input.endDate===undefined?(existing?.endDate?shiftTaskDates(existing,input.date).endDate||input.date:input.date):input.endDate;
  if(!isDateKey(endDate))throw new Error('请选择有效的结束日期');
  if(endDate<input.date)throw new Error('结束日期不能早于开始日期');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time||'')) throw new Error('请选择有效时间');
  const duration=Number(input.duration), reminder=Number(input.reminder);
  if (!Number.isInteger(duration)||duration<15||duration>1440) throw new Error('时长须为 15–1440 分钟');
  if (![ -1,0,5,10,15,30,60,1440 ].includes(reminder)) throw new Error('提醒时间不正确');
  if (!CATEGORIES.includes(input.category)) throw new Error('请选择有效分类');
  const task={id:existing?.id||crypto.randomUUID(),title,date:input.date,time:input.time,duration,reminder,category:input.category,priority:input.priority==='high'?'high':'normal',notes:String(input.notes||'').slice(0,5000),done:!!input.done,createdAt:existing?(Number.isFinite(existing.createdAt)&&existing.createdAt>0?existing.createdAt:0):Date.now(),updatedAt:Date.now()};
  if(endDate>input.date)task.endDate=endDate;
  if(task.done&&existing?.done&&Number.isSafeInteger(existing.completedAt)&&existing.completedAt>0)task.completedAt=existing.completedAt;
  const actual=input.actualMinutes===undefined?existing?.actualMinutes:input.actualMinutes;
  if(actual!==undefined&&actual!==null&&actual!==''){
    const minutes=Number(actual);
    if(!Number.isSafeInteger(minutes)||minutes<0||minutes>1000000)throw Error('实际用时须为 0–1000000 分钟');
    task.actualMinutes=minutes;
  }
  if (existing && existing.date===task.date && existing.time===task.time && existing.reminder===task.reminder) {
    task.notifiedAt=existing.notifiedAt||null; task.snoozeUntil=existing.snoozeUntil||null;
  }
  if(existing&&(existing.seriesId!==undefined||existing.seriesIndex!==undefined)){task.seriesId=existing.seriesId;task.seriesIndex=existing.seriesIndex;validateSeriesTasks([task]);}
  return task;
}
function dueTasks(tasks,now=Date.now()) {
  return tasks.filter(t=>!t.done && t.reminder>=0 && (t.snoozeUntil ? t.snoozeUntil<=now : !t.notifiedAt && at(t)-t.reminder*60000<=now)).sort((a,b)=>at(a)-at(b));
}
function makeSeries(task, repeat=1) {
  let count=repeat,step=7,weekdays=false;
  const start=Date.parse(task.date+'T00:00:00Z');
  if(repeat&&typeof repeat==='object'){
    if(Array.isArray(repeat)||!['daily','weekdays','weekly'].includes(repeat.frequency))throw new Error('重复设置不正确');
    const until=repeat.until;
    if(typeof until!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(until)||dateKey(new Date(until+'T12:00:00'))!==until)throw new Error('请选择有效的重复结束日期');
    if(until<task.date)throw new Error('重复结束日期不能早于开始日期');
    const days=(Date.parse(until+'T00:00:00Z')-start)/86400000+1;
    weekdays=repeat.frequency==='weekdays';
    step=repeat.frequency==='weekly'?7:1;
    count=Math.ceil(days/step);
    if(weekdays){
      count=Math.floor(days/7)*5;
      const firstDay=new Date(start).getUTCDay();
      for(let i=0;i<days%7;i++)if((firstDay+i)%7!==0&&(firstDay+i)%7!==6)count++;
      if(count===0)throw new Error('所选日期范围内没有工作日，请调整日期');
    }
    if(!Number.isInteger(count)||count<1||count>10000)throw new Error((weekdays?'工作日':step===7?'每周':'每日')+'重复最多生成 10000 项，请缩短日期范围');
  }else if(![1,4,8,12].includes(count))throw new Error('重复次数不正确');
  const seriesId=repeat===1?null:crypto.randomUUID();
  const result=[];
  for(let offset=0;result.length<count;offset+=step){
    const d=new Date(start+offset*86400000);
    if(weekdays&&(d.getUTCDay()===0||d.getUTCDay()===6))continue;
    const date=d.toISOString().slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('重复日期超出支持范围');
    result.push({...task,id:result.length?crypto.randomUUID():task.id,...shiftTaskDates(task,date),...(seriesId?{seriesId,seriesIndex:result.length}:{})});
  }
  return result;
}
const { readDiaries, mergeDiaries } = require('./diary-model.cjs');
function validateState(raw) {
  if (raw?.version!==1||!Array.isArray(raw.tasks)||raw.tasks.length>10000) throw new Error('不是有效的橙子日程备份（最多 10000 项）');
  const ids=new Set();
  const tasks=raw.tasks.map(t=>{
    if(typeof t.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(t.id)||ids.has(t.id)) throw new Error('备份包含无效或重复的计划 ID');
    ids.add(t.id);
    const c=cleanTask(t,t);
    if(Number.isFinite(t.updatedAt)&&t.updatedAt>=0)c.updatedAt=t.updatedAt;
    for(const key of ['notifiedAt','snoozeUntil']) if(t[key]!=null&&(!Number.isFinite(t[key])||t[key]<0)) throw new Error('备份中的提醒状态无效');
    return c;
  });
  validateSeriesTasks(tasks);
  const knowledge=readKnowledge(raw,tasks);
  const importantDates=readDates(raw.importantDates,{tasks,projects:knowledge.projects});
  const dateIds=new Set(importantDates.map(item=>item.id));
  const history=Array.isArray(raw.history)?raw.history.filter(entry=>{
    if(!entry||typeof entry.id!=='string'||!Number.isFinite(entry.at))return false;
    if(entry.importantDateId===undefined)return typeof entry.taskId==='string';
    return dateIds.has(entry.importantDateId)&&isDateKey(entry.occurrence)&&entry.taskId===undefined;
  }).slice(-300):[];
  return {version:1,tasks,...knowledge,diaries:readDiaries(raw.diaries),importantDates,taskEvents:readEvents(raw.taskEvents),weeklyReviews:readArchives(raw.weeklyReviews),settings:{language:normalizeLanguage(raw.settings?.language),sound:raw.settings?.sound!==false,popup:raw.settings?.popup!==false,checkUpdates:raw.settings?.checkUpdates!==false,updateNotifications:raw.settings?.updateNotifications!==false,widget:normalizePrefs(raw.settings?.widget),reminderRotation:normalizeRotation(raw.settings?.reminderRotation)},history};
}
function serializeState(state) {
  const json=JSON.stringify(state,null,2);
  if(Buffer.byteLength(json,'utf8')>MAX_BACKUP_BYTES)throw new Error('数据或备份超过 256 MiB 上限');
  return json;
}
function mergeBackup(state,incoming,choice) {
  const tasksById=new Map(state.tasks.map(task=>[task.id,task]));
  for(let task of incoming.tasks){
    const old=tasksById.get(task.id);
    if(old?.seriesId&&task.seriesId===undefined)task={...task,seriesId:old.seriesId,seriesIndex:old.seriesIndex};
    tasksById.set(task.id,task);
  }
  if(tasksById.size>10000)throw new Error('合并后超过 10000 项上限');
  const tasks=[...tasksById.values()];
  validateSeriesTasks(tasks);
  const knowledge=mergeKnowledge(state,incoming,choice);
  const importantDates=mergeDates(state,incoming,choice);
  const existingDates=new Map(state.importantDates.map(item=>[item.id,item]));
  const changed=new Set(importantDates.filter(item=>existingDates.has(item.id)&&!sameSchedule(item,existingDates.get(item.id))).map(item=>item.id));
  const history=state.history.filter(entry=>!changed.has(entry.importantDateId));
  return {...state,tasks,...knowledge,diaries:mergeDiaries(state,incoming,choice),importantDates,history,taskEvents:mergeEvents(state.taskEvents,incoming.taskEvents),weeklyReviews:mergeArchives(state.weeklyReviews,incoming.weeklyReviews)};
}
module.exports={dateKey,at,cleanTask,dueTasks,makeSeries,validateState,MAX_BACKUP_BYTES,serializeState,mergeBackup};
