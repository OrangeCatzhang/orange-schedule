const {app,BrowserWindow,ipcMain,Tray,Menu,nativeImage,Notification,dialog,shell,powerMonitor,net,safeStorage}=require('electron');
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {cleanTask,dueTasks,makeSeries,validateState,at,serializeState,MAX_BACKUP_BYTES,mergeBackup}=require('./core.cjs');
const {saveNote,saveProject,setItemProjects,linkSavedTasks,pruneTaskLinks,deleteNote,deleteProject,knowledgeConflicts}=require('./knowledge-model.cjs');
const {saveDate,deleteDate,pruneDateLinks,datesDue,recordAlerts,dateConflicts}=require('./important-store.cjs');
const {writeDiary,diaryConflicts,saveStudyTime}=require('./diary-model.cjs');
const {recordChanges}=require('./task-activity.cjs');
const {createAIService}=require('./ai-service.cjs');
const {keyPage}=require('./ai-providers.js');
const {createAssistant}=require('./assistant.cjs');
const {createWeeklyService}=require('./weekly-service.cjs');
const {validWeek}=require('./weekly-review.js');
const {shiftTaskDates}=require('./task-dates.js');
const {previewTaskAction,applyTaskAction}=require('./task-series.cjs');
const {createWidgetController}=require('./widget-controller.cjs');
const {normalizePrefs}=require('./widget-model.cjs');
const {messages,normalizeRotation,getCurrentMessage,advanceMessage,nextFromPreview}=require('./reminder-copy.cjs');
const isMac=process.platform==='darwin';
const {macMenu}=require('./mac-menu.cjs');
const {APP_ID,resolveAppId,createWindowBranding}=require('./window-branding.cjs');
const windowBranding=createWindowBranding({app});
const {createLoginSettings}=require('./login-settings.cjs');
const loginSettings=createLoginSettings({app,loginItemName:APP_ID});
const {resolveDataPath}=require('./data-path.cjs');
const {createUpdateController,AUTO_CHECK_INTERVAL_MS}=require('./update-controller.cjs');
const {createUpdateNotice}=require('./update-notice.cjs');
const {REPOSITORY_URL}=require('./update-checker.cjs');
const i18n=require('./i18n.js');
i18n.register(require('./locale-core.js'));
i18n.register(require('./locale-dates.js'));
i18n.register(require('./locale-assistant.js'));
i18n.register(require('./locale-weekly.js'));
i18n.register(require('./locale-journal.js'));
i18n.register({'文件':'File','编辑':'Edit','窗口':'Window','设置与备份':'Settings & backup','桌面便签':'Desktop note','新建计划':'New task','取消':'Cancel'});
const {readInstallerLanguage,resolveInitialLanguage}=require('./installation-language.cjs');
const dataDir=resolveDataPath(app.getPath('userData'),process.env.WEEKLIGHT_DATA_DIR);
// Background UI tests still render every window for Playwright, but never
// present them on the user's desktop. Normal --hidden sign-in keeps reminders.
const backgroundTest=process.argv.includes('--background-test');
if(backgroundTest && (!process.argv.includes('--hidden') || !process.env.WEEKLIGHT_DATA_DIR ||
  path.basename(path.dirname(dataDir))!=='_work'))throw Error('Background tests require an isolated _work profile');
fs.mkdirSync(dataDir,{recursive:true});app.setPath('userData',dataDir);
if(process.platform==='win32')app.setAppUserModelId(resolveAppId(app));
const dataFile=path.join(dataDir,'plans.json');
let state={version:1,tasks:[],notes:[],diaries:[],projects:[],importantDates:[],taskEvents:[],weeklyReviews:[],settings:{language:'zh-CN',sound:true,popup:true,checkUpdates:true,updateNotifications:true,widget:normalizePrefs(),reminderRotation:normalizeRotation()},history:[]};
let savedLanguage;const hasExistingData=fs.existsSync(dataFile);
let startupError='',startupPreferenceError='';let win,tray,popup,widgetController,quitting=false;const notifications=new Set();
const t=(key,values)=>i18n.t(key,values,state.settings.language);
const updateNoticesEnabled=()=>!quitting&&!startupError&&state.settings.checkUpdates&&state.settings.updateNotifications;
const updateNotice=createUpdateNotice({
 dataDir,currentVersion:app.getVersion(),Notification,icon:windowBranding.iconPath,
 enabled:updateNoticesEnabled,t,
 open:version=>{
  if(!win||win.isDestroyed()||updateController.snapshot().release?.version!==version)return;
  showMain();
  win.webContents.send('open-update');
 }
});
const updateController=createUpdateController({
 platform:process.platform,arch:process.arch,currentVersion:app.getVersion(),
 fetchImpl:(url,options)=>net.fetch(url,options),
 onChange:update=>{
  if(update.phase==='current')updateNotice.clear();
  broadcast();
 },
 onAutoUpdate:version=>updateNotice.announce(version)
});
try{if(hasExistingData){const raw=JSON.parse(fs.readFileSync(dataFile,'utf8'));state=validateState(raw);
 // Until 1.4, merely browsing the widget persisted the viewed date indefinitely.
 if(!state.settings.widget.datePinned)state.settings.widget.anchor=null;
 savedLanguage=raw.settings?.language;}}
catch(e){startupError=e.message;fs.copyFileSync(dataFile,path.join(dataDir,'plans-recovery-'+Date.now()+'.json'));}
const errorText=error=>i18n.translateError(error,state.settings.language);
function persist(next){const temp=dataFile+'.tmp';fs.writeFileSync(temp,serializeState(next),'utf8');if(fs.existsSync(dataFile))fs.copyFileSync(dataFile,dataFile+'.bak');fs.renameSync(temp,dataFile);state=next;}
function startupStatus(){try{return {autostart:loginSettings.getOpenAtLogin(),autostartError:''};}catch(e){return {autostart:false,autostartError:t(isMac?'无法读取 macOS 登录项状态：{error}':'无法读取 Windows 开机启动状态：{error}',{error:errorText(e)})};}}
function updateSnapshot(){const update=updateController.snapshot();return {...update,error:update.error?errorText(update.error):update.error};}
function snapshot(){return {...state,update:updateSnapshot(),dataDir,startupError:startupError?t('计划文件无法读取，已保留原文件。请从设置导入备份。{error}',{error:errorText(startupError)}):startupPreferenceError?t('语言设置暂未保存：{error}',{error:errorText(startupPreferenceError)}):'',...startupStatus(),platform:process.platform,packaged:app.isPackaged,reminderMessage:getCurrentMessage(state.settings.reminderRotation,state.settings.language),reminderMessageCount:messages.length};}
function broadcast(){for(const w of [win,popup,widgetController?.getWindow()])if(w&&!w.isDestroyed())w.webContents.send('state',snapshot());}
function change(fn){const next=structuredClone(state);fn(next);persist(next);broadcast();return snapshot();}
function changeTasks(fn,bulk=false){
 return change(next=>{
  fn(next);
  recordChanges(state,next,{bulk});
  if(next.tasks.length<state.tasks.length)pruneDateLinks(next);
 });
}
function nextReminderMessage(next){next.settings.reminderRotation=advanceMessage(next.settings.reminderRotation).rotation;}
function notificationEncouragement(){const m=getCurrentMessage(state.settings.reminderRotation,state.settings.language);return m.text+(m.url?' — '+m.source:'');}
function refreshShellLanguage(){
 for(const [window,key] of [[win,'橙子日程 · 计划你的每一周'],[popup,'橙子日程 · 提醒'],[widgetController?.getWindow(),'橙子日程 · 桌面便签']])if(window&&!window.isDestroyed()){window.setTitle(t(key));windowBranding.apply(window,t('橙子日程'));}
 const newTask=()=>{showMain();win.webContents.send('new-task');};
 const openWidget=()=>widgetController.open();
 if(isMac){
  const settings=()=>{showMain();win.webContents.send('open-settings');};
  Menu.setApplicationMenu(Menu.buildFromTemplate(macMenu({t,showMain,newTask,openWidget,settings})));
 }
 // Build the same localized menu in background tests without creating a visible tray.
 tray?.setToolTip(t('橙子日程 · 提醒在后台运行'));
 const menu=Menu.buildFromTemplate([{label:t('打开橙子日程'),click:showMain},{label:t('桌面便签'),click:openWidget},{label:t('新建计划'),click:newTask},{type:'separator'},{label:t('退出橙子日程（停止提醒）'),click:()=>{quitting=true;app.quit();}}]);
 tray?.setContextMenu(menu);
}
function showMain(){if(backgroundTest||quitting||!win||win.isDestroyed())return;if(isMac&&app.isHidden())app.show();if(win?.isMinimized())win.restore();win?.show();win?.focus();}
function createWindow(startHidden){
  win=new BrowserWindow({width:1450,height:950,minWidth:1050,minHeight:720,title:t('橙子日程 · 计划你的每一周'),backgroundColor:'#f7f8fa',icon:windowBranding.iconPath,autoHideMenuBar:true,show:false,webPreferences:{backgroundThrottling:!backgroundTest,preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  windowBranding.apply(win,t('橙子日程'));
  win.loadFile(path.join(__dirname,'index.html'));
  win.on('close',e=>{if(!quitting){e.preventDefault();win.hide();}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  if(!startHidden)win.once('ready-to-show',showMain);
}
function showReminder(){
  if(!state.settings.popup)return;
  if(popup&&!popup.isDestroyed()){if(!backgroundTest)popup.showInactive();return;}
  popup=new BrowserWindow({width:460,height:550,minWidth:400,minHeight:440,resizable:true,alwaysOnTop:!backgroundTest,title:t('橙子日程 · 提醒'),autoHideMenuBar:true,show:false,icon:windowBranding.iconPath,webPreferences:{backgroundThrottling:!backgroundTest,preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  windowBranding.apply(popup,t('橙子日程'));
  popup.loadFile(path.join(__dirname,'reminder.html'));popup.on('closed',()=>{popup=null;});
  popup.webContents.setWindowOpenHandler(()=>({action:'deny'}));popup.webContents.on('will-navigate',e=>e.preventDefault());
  if(!backgroundTest)popup.show();
}
function notify(title,body){if(Notification.isSupported()){const n=new Notification({title,body,silent:!state.settings.sound,icon:path.join(__dirname,'assets/icon.png')});notifications.add(n);n.on('click',showMain);n.on('close',()=>notifications.delete(n));n.on('failed',()=>notifications.delete(n));n.show();setTimeout(()=>notifications.delete(n),60000).unref();}}
function tick(){
 try{
  const due=dueTasks(state.tasks);
  const dateAlerts=datesDue(state.importantDates);
  if(!due.length&&!dateAlerts.length)return;
  change(next=>{
   nextReminderMessage(next);
   for(const task of due){
    const t=next.tasks.find(x=>x.id===task.id);t.notifiedAt=Date.now();t.snoozeUntil=null;
    next.history=next.history.filter(h=>h.taskId!==t.id||h.dismissed);
    next.history.push({id:crypto.randomUUID(),taskId:t.id,at:Date.now(),dismissed:false});
   }
   recordAlerts(next,dateAlerts,Date.now());
   next.history=next.history.slice(-300);
  });
  if(dateAlerts.length){
   const byId=new Map(state.importantDates.map(item=>[item.id,item]));
   const title=dateAlerts.length===1?byId.get(dateAlerts[0].id).title:t('{count} 个重要日期',{count:dateAlerts.length});
   const body=dateAlerts.slice(0,3).map(alert=>byId.get(alert.id).title+' · '+alert.occurrence).join('\n');
   notify(title,body);
  }
  if(due.length){
  const details=due.length>1?due.slice(0,3).map(task=>task.title.length>24?task.title.slice(0,24)+'…':task.title).join(' · '):due[0].date+' '+due[0].time+' · '+t(at(due[0])<Date.now()?'计划时间已到':'即将开始');
  notify(due.length>1?t('{count} 项计划等待处理',{count:due.length}):due[0].title,details+'\n'+notificationEncouragement());
  }
  showReminder();
 }catch(e){win?.webContents.send('app-error',t('提醒状态保存失败：{error}',{error:errorText(e)}));}
}
function handle(name,fn,{mainOnly=false}={}){ipcMain.handle(name,async(e,...args)=>{
 try{
  const primary=typeof mainOnly==='function'?mainOnly(args):mainOnly;
  const windows=primary?[win]:[win,popup,widgetController?.getWindow()];
  if(!windows.some(w=>w&&!w.isDestroyed()&&w.webContents===e.sender)||!e.senderFrame||e.senderFrame.parent)throw new Error('未知窗口');
  return await fn(...args);
 }catch(error){throw new Error(errorText(error));}
});}
if(!app.requestSingleInstanceLock()){app.quit();}
else{
app.on('second-instance',(_event,args)=>{if(args.includes('--widget'))widgetController?.open();else showMain();});
app.whenReady().then(()=>{
 state.settings.language=resolveInitialLanguage({savedLanguage,installerLanguage:app.isPackaged?readInstallerLanguage(process.resourcesPath):undefined,systemLocale:app.getLocale(),hasExistingData});
 if(!startupError&&savedLanguage!==state.settings.language){try{persist(state);}catch(error){startupPreferenceError=error.message;}}
 try{if(!backgroundTest)loginSettings.migrateLegacyOnce();}catch(e){console.error('Startup shortcut migration skipped:',e.message);}
 if(!isMac)Menu.setApplicationMenu(null);
 const startHidden=backgroundTest||process.argv.includes('--hidden')||process.argv.includes('--widget')||(isMac&&loginSettings.wasOpenedAtLogin());
 createWindow(startHidden);
 // The main window stays alive for reminders after the red close button.
 if(isMac)app.on('activate',showMain);
 widgetController=createWidgetController({getState:()=>state,change,isQuitting:()=>quitting,backgroundTest});
 if(!backgroundTest)tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'assets/icon.png')).resize({width:isMac?18:20,height:isMac?18:20}));
 refreshShellLanguage();
 if(!isMac){tray?.on('double-click',showMain);tray?.on('click',showMain);}
 handle('get',()=>snapshot());
 const ai=createAIService({dir:dataDir,storage:safeStorage});
 const assistant=createAssistant({interpret:ai.interpret});
 const weekly=createWeeklyService({getState:()=>state,change,ai,reportError:error=>{
  if(win&&!win.isDestroyed())win.webContents.send('app-error',errorText(error));
 }});
 const refreshWeekly=(force=false)=>{
  if(!startupError)weekly.refresh(force).catch(error=>{
   if(win&&!win.isDestroyed())win.webContents.send('app-error',errorText(error));
  });
 };
 refreshWeekly();
 setInterval(()=>refreshWeekly(),60000).unref();
 handle('weekly-ai',(week,live,consent)=>weekly.summarize(week,live,consent),{mainOnly:true});
 handle('export-review',async(week,content)=>{
  if(!validWeek(week)||typeof content!=='string'||!content.trim()||content.length>3000000)throw Error('周报内容无效');
  const target=await dialog.showSaveDialog(win,{title:t('导出周报'),defaultPath:t('周报')+'-'+week+'.md',filters:[{name:'Markdown',extensions:['md']}]});
  if(target.canceled)return null;
  fs.writeFileSync(target.filePath,content,'utf8');
  return target.filePath;
 },{mainOnly:true});
 handle('ai-status',()=>ai.status(),{mainOnly:true});
 handle('ai-save',config=>ai.save(config),{mainOnly:true});
 handle('ai-clear',()=>ai.clear(),{mainOnly:true});
 handle('ai-test',config=>ai.test(config),{mainOnly:true});
 handle('ai-key-page',id=>shell.openExternal(keyPage(id)),{mainOnly:true});
 handle('assistant-request',(text,useAI,previous)=>assistant.request(()=>state,text,useAI,previous),{mainOnly:true});
 handle('assistant-apply',(token,ids)=>changeTasks(next=>assistant.apply(next,token,ids),Array.isArray(ids)&&ids.length>1),{mainOnly:true});
 handle('save-task',(input,repeat=1,options)=>{
  const old=state.tasks.find(t=>t.id===input.id);
  if(input.id&&!old)throw new Error('计划已被删除，无法保存旧编辑内容');
  const task=cleanTask({...input,done:old?old.done:input.done},old);
  const created=old?[]:makeSeries(task,typeof repeat==='object'?repeat:Number(repeat));
  if(state.tasks.length+created.length>10000)throw new Error('计划总数不能超过 10000 项，请缩短重复范围或先导出归档');
  return changeTasks(s=>{
   if(old){
    s.tasks=s.tasks.map(item=>item.id===task.id?task:item);
    if(task.done)s.history.forEach(h=>{if(h.taskId===task.id)h.dismissed=true;});
   }else s.tasks.push(...created);
   linkSavedTasks(s,old?[task]:created,options);
  });
 },{mainOnly:args=>args[2]!==undefined});
 handle('save-important-date',item=>change(s=>saveDate(s,item)),{mainOnly:true});
 handle('delete-important-date',id=>change(s=>deleteDate(s,id)),{mainOnly:true});
 handle('dismiss-date-alert',id=>change(s=>{
  const alert=s.history.find(entry=>entry.id===id&&entry.importantDateId);
  if(alert)alert.dismissed=true;
 }));
 handle('open-important-date',id=>{
  if(id!==null&&!state.importantDates.some(item=>item.id===id))throw Error('这项重要日期已被删除');
  showMain();win.webContents.send('open-important-date',id);
 });
 handle('save-diary',entry=>change(s=>writeDiary(s,entry)),{mainOnly:true});
 handle('save-study-time',(id,minutes,previous)=>changeTasks(s=>saveStudyTime(s,id,minutes,previous)),{mainOnly:true});
 handle('save-note',(note,projectIds)=>change(s=>saveNote(s,note,projectIds)),{mainOnly:true});
 handle('save-project',project=>change(s=>saveProject(s,project)),{mainOnly:true});
 handle('set-item-projects',(kind,id,projectIds)=>change(s=>setItemProjects(s,kind,id,projectIds)),{mainOnly:true});
 handle('delete-note',id=>change(s=>deleteNote(s,id)),{mainOnly:true});
 handle('delete-project',id=>change(s=>{deleteProject(s,id);pruneDateLinks(s);}),{mainOnly:true});
 handle('preview-task-action',(id,action)=>previewTaskAction(state.tasks,id,action));
 handle('apply-task-action',request=>changeTasks(s=>{applyTaskAction(s,request);if(request.action==='delete')pruneTaskLinks(s);},request.scope==='following'));
 handle('toggle-task',id=>changeTasks(s=>{const t=s.tasks.find(x=>x.id===id);if(!t)throw new Error('计划不存在');t.done=!t.done;if(t.done){t.snoozeUntil=null;s.history.forEach(h=>{if(h.taskId===id)h.dismissed=true;});}}));
 handle('delete-task',id=>changeTasks(s=>{s.tasks=s.tasks.filter(t=>t.id!==id);s.history=s.history.filter(h=>h.taskId!==id);pruneTaskLinks(s);}));
 handle('move-task',(id,date,time)=>{const old=state.tasks.find(x=>x.id===id);if(!old)throw new Error('计划不存在');const t=cleanTask({...old,...shiftTaskDates(old,date),time:time||old.time},old);return changeTasks(s=>{s.tasks=s.tasks.map(x=>x.id===id?t:x);s.history.forEach(h=>{if(h.taskId===id)h.dismissed=true;});});});
 handle('reminder-action',(id,action)=>changeTasks(s=>{const t=s.tasks.find(x=>x.id===id);if(!t)return;if(action==='snooze'){t.snoozeUntil=Date.now()+600000;}else if(action==='done'){t.done=true;t.snoozeUntil=null;}else if(action!=='dismiss')throw new Error('操作无效');s.history.forEach(h=>{if(h.taskId===id)h.dismissed=true;});}));
 handle('settings',settings=>{
  if('language' in settings&&!['zh-CN','en'].includes(settings.language))throw new Error('不支持的界面语言');
  if(typeof settings.autostart==='boolean')loginSettings.setOpenAtLogin(settings.autostart);
  const result=change(s=>{
   if(settings.language)s.settings.language=settings.language;
   for(const key of ['sound','popup','checkUpdates','updateNotifications']){
    if(typeof settings[key]==='boolean')s.settings[key]=settings[key];
   }
  });
  if(!updateNoticesEnabled())updateNotice.clear();
  if(settings.language)refreshShellLanguage();
  return result;
 });
 handle('check-updates',async()=>{await updateController.check({manual:true});return updateSnapshot();});
 handle('dismiss-update',()=>{const u=updateController.dismiss();updateNotice.acknowledge(u.release?.version);return updateSnapshot();});
 handle('open-update-page',async()=>{await shell.openExternal(REPOSITORY_URL+'/releases/latest');return true;});
 handle('download-update',async()=>{const release=updateController.snapshot().release;if(!release)throw new Error('请先检查是否有可用更新');await shell.openExternal(release.url);updateNotice.acknowledge(release.version);return true;});
 handle('test-reminder',()=>{change(nextReminderMessage);notify(t('橙子日程提醒已准备好'),t('这是一条测试通知。')+'\n'+notificationEncouragement());showReminder();return true;});
 handle('next-reminder-message',()=>change(next=>{
  next.settings.reminderRotation=nextFromPreview(next.settings.reminderRotation).rotation;
 }));
 handle('export',async()=>{const r=await dialog.showSaveDialog(win,{title:t('导出橙子日程备份'),defaultPath:path.join(dataDir,t('橙子日程备份')+'-'+new Date().toISOString().slice(0,10)+'.json'),filters:[{name:t('JSON 备份'),extensions:['json']}]});if(!r.canceled){fs.writeFileSync(r.filePath,serializeState(state),'utf8');return r.filePath;}return null;},{mainOnly:true});
 handle('import',async()=>{
  const r=await dialog.showOpenDialog(win,{title:t('导入橙子日程备份'),properties:['openFile'],filters:[{name:t('JSON 备份'),extensions:['json']}]});
  if(r.canceled)return null;
  if(fs.statSync(r.filePaths[0]).size>MAX_BACKUP_BYTES)throw new Error('数据或备份超过 256 MiB 上限');
  const incoming=validateState(JSON.parse(fs.readFileSync(r.filePaths[0],'utf8').replace(/^\uFEFF/,'')));
  const message=incoming.importantDates.length
   ?t('导入 {tasks} 项计划、{notes} 篇笔记、{projects} 个项目和 {dates} 个重要日期？',{tasks:incoming.tasks.length,notes:incoming.notes.length,projects:incoming.projects.length,dates:incoming.importantDates.length})
   :incoming.notes.length||incoming.projects.length
   ?t('导入 {tasks} 项计划、{notes} 篇笔记和 {projects} 个项目？',{tasks:incoming.tasks.length,notes:incoming.notes.length,projects:incoming.projects.length})
   :t('导入 {count} 项计划？',{count:incoming.tasks.length});
  const confirm=await dialog.showMessageBox(win,{type:'question',buttons:[t('取消'),t('导入并合并')],defaultId:0,cancelId:0,message,
   detail:(incoming.diaries.length?t('备份另含 {count} 篇日记。',{count:incoming.diaries.length})+'\n':'')+t('相同 ID 的计划将使用备份中的内容，其余现有计划保留。导入前会自动保存完整备份。')});
  if(confirm.response!==1)return null;
  const findConflicts=()=>[...knowledgeConflicts(state,incoming),...dateConflicts(state,incoming),...diaryConflicts(state,incoming)];
  const conflicts=findConflicts();
  let choice;
  if(conflicts.length){
   const examples=conflicts.slice(0,5).map(({local,incoming:item,kind})=>{
    if(kind==='diary')return t('日记')+' · '+local.date;
    const title=local.title??local.name, other=item.title??item.name;
    return title===other?title:title+' / '+other;
   });
   const resolution=await dialog.showMessageBox(win,{type:'question',buttons:[t('取消'),t('保留本机版本'),t('使用备份版本')],cancelId:0,defaultId:0,
    message:t('有 {count} 条记录与本机内容冲突',{count:conflicts.length}),
    detail:examples.join('\n')+'\n\n'+t('请选择所有冲突项采用的版本。其余记录将合并保留。')});
   if(![1,2].includes(resolution.response))return null;
   choice=resolution.response===1?'local':'backup';
   if(!isDeepStrictEqual(conflicts,findConflicts()))throw new Error('确认期间数据已更改，请重新导入');
  }
  const merged=mergeBackup(state,incoming,choice);
  fs.writeFileSync(path.join(dataDir,'before-import-'+Date.now()+'.json'),serializeState(state),'utf8');
  persist(merged);
  broadcast();
  refreshWeekly(true);
  return snapshot();
 },{mainOnly:true});
 handle('open-data',()=>shell.openPath(dataDir));
 handle('show-main',()=>showMain());
 handle('open-widget',()=>{widgetController.open();return snapshot();});
 handle('close-widget',()=>{widgetController.close();return snapshot();});
 handle('widget-settings',patch=>widgetController.settings(patch));
 handle('edit-task',id=>{if(!state.tasks.some(t=>t.id===id))throw new Error('该计划已被删除');showMain();win.webContents.send('edit-task',id);});
 if(process.argv.includes('--widget'))widgetController.open();else widgetController.restore();
 handle('quit',()=>{quitting=true;app.quit();});
 const automaticUpdateCheck=()=>{if(!quitting&&!startupError&&state.settings.checkUpdates)updateController.check({manual:false});};
 setTimeout(()=>{automaticUpdateCheck();setInterval(automaticUpdateCheck,AUTO_CHECK_INTERVAL_MS).unref();},7000).unref();
 setTimeout(tick,3000);setInterval(tick,5000);powerMonitor.on('resume',()=>{
  refreshWeekly();
  const widget=widgetController?.getWindow();
  if(widget&&!widget.isDestroyed())widget.webContents.send('refresh-date');
  setTimeout(tick,1500);
  // Allow connectivity to resume. The controller coalesces checks within six hours.
  setTimeout(automaticUpdateCheck,10000).unref();
 });
});
app.on('before-quit',()=>{quitting=true;try{widgetController?.shutdown();}catch(e){console.error('Widget bounds not saved:',e.message);}});
app.on('window-all-closed',()=>{});
}

