const {createWindowBranding}=require('./window-branding.cjs');
const {sendToBottom,setMacWidgetLayer}=require('./window-layer.cjs');
const path=require('node:path');const {normalizePrefs}=require('./widget-model.cjs');
const i18n=require('./i18n.js');i18n.register(require('./locale-core.js'));
function createWidgetController({getState,change,isQuitting,backgroundTest=false,platform=process.platform,electron=require('electron')}){
 const {app,BrowserWindow,screen}=electron;
 const t=(key,values)=>i18n.t(key,values,getState().settings.language);
 const errorText=error=>i18n.translateError(error,getState().settings.language);
 const windowBranding=createWindowBranding({app,platform});
 const macLayer=platform==='darwin'&&!backgroundTest;
 let window=null,timer,layerUpdate=Promise.resolve();
 const preferences=()=>normalizePrefs(getState().settings.widget);
 // Serialize native calls so a late bottom operation cannot undo a newer pin setting.
 function updateLayer(){
  layerUpdate=layerUpdate.catch(()=>{}).then(async()=>{
   const target=window;if(!target||target.isDestroyed())return;
   if(macLayer){setMacWidgetLayer(target,preferences().onTop);return;}
   target.setAlwaysOnTop(preferences().onTop);
   if(!backgroundTest&&!preferences().onTop)await sendToBottom(target);
   if(!target.isDestroyed()&&preferences().onTop)target.setAlwaysOnTop(true);
  });
  return layerUpdate;
 }
 function settleLayer(){return updateLayer().catch(e=>{if(window&&!window.isDestroyed())window.webContents.send('app-error',t('便签层级设置失败：{error}',{error:errorText(e)}));});}
 function present(){
  const target=window;
  if(!target||target.isDestroyed()||!preferences().enabled||isQuitting())return;
  // macOS can set the level before showing the note, preventing a flash above
  // the calendar. The Windows helper needs a visible native window instead.
  if(macLayer){
   settleLayer().then(()=>{if(!target.isDestroyed()&&preferences().enabled&&!isQuitting())target.showInactive();});
  }else{
   if(!backgroundTest)target.showInactive();
   settleLayer();
  }
 }
 function bounds(){
  const saved=preferences().bounds,primary=screen.getPrimaryDisplay().workArea;
  let r=saved||{width:410,height:650,x:primary.x+primary.width-438,y:primary.y+44};
  const display=screen.getAllDisplays().find(d=>{const a=d.workArea;return r.x+r.width>a.x+40&&r.x<a.x+a.width-40&&r.y+r.height>a.y+40&&r.y<a.y+a.height-40;});
  const a=display?.workArea||primary;const width=Math.max(340,Math.min(r.width,a.width)),height=Math.max(380,Math.min(r.height,a.height));
  return {width,height,x:Math.round(Math.min(Math.max(r.x,a.x),a.x+a.width-width)),y:Math.round(Math.min(Math.max(r.y,a.y),a.y+a.height-height))};
 }
 function saveBounds(){clearTimeout(timer);if(!window||window.isDestroyed())return;const b=window.getBounds();if(JSON.stringify(preferences().bounds)!==JSON.stringify(b))change(s=>{s.settings.widget=normalizePrefs({...s.settings.widget,bounds:b});});}
 function debounce(){clearTimeout(timer);timer=setTimeout(()=>{try{saveBounds();}catch(e){window?.webContents.send('app-error',t('便签位置未保存：{error}',{error:errorText(e)}));}},400);}
 function open(){
  if(!preferences().enabled)change(s=>{s.settings.widget=normalizePrefs({...s.settings.widget,enabled:true});});
  if(window&&!window.isDestroyed()){if(!backgroundTest&&window.isMinimized())window.restore();present();return;}
  window=new BrowserWindow({...bounds(),minWidth:340,minHeight:380,maxWidth:680,maxHeight:1000,frame:false,transparent:true,backgroundColor:'#00000000',resizable:true,maximizable:false,fullscreenable:false,skipTaskbar:true,acceptFirstMouse:platform==='darwin',alwaysOnTop:preferences().onTop,hasShadow:true,show:false,title:t('橙子日程 · 桌面便签'),icon:windowBranding.iconPath,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
  windowBranding.apply(window,t('橙子日程'));
  window.loadFile(path.join(__dirname,'widget.html'));window.once('ready-to-show',present);
  window.on('blur',()=>{if(!preferences().onTop)settleLayer();});
  window.on('move',debounce);window.on('resize',debounce);
  window.on('close',e=>{if(!isQuitting()){e.preventDefault();close();}});
  window.on('closed',()=>{window=null;});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));window.webContents.on('will-navigate',e=>e.preventDefault());
 }
 function close(){saveBounds();if(preferences().enabled)change(s=>{s.settings.widget=normalizePrefs({...s.settings.widget,enabled:false});});window?.hide();}
 async function settings(patch){
  if(!patch||typeof patch!=='object')throw new Error('便签设置格式无效');
  const allowed=Object.fromEntries(Object.entries(patch).filter(([k])=>['mode','anchor','category','onTop','theme','showCompleted'].includes(k)));
  if(Object.hasOwn(allowed,'anchor'))allowed.datePinned=!!allowed.anchor;
  const result=change(s=>{s.settings.widget=normalizePrefs({...s.settings.widget,...allowed});});
  if(Object.hasOwn(allowed,'onTop'))await updateLayer();
  return result;
 }
 return {open,close,settings,getWindow:()=>window,restore:()=>{if(preferences().enabled)open();},shutdown:saveBounds};
}
module.exports={createWidgetController};

