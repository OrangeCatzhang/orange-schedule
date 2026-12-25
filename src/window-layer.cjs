const {execFile}=require('node:child_process');const path=require('node:path');
function helperPath(){return require('electron').app.isPackaged?path.join(process.resourcesPath,'native','WeeklightLayer.exe'):path.join(__dirname,'native','WeeklightLayer.exe');}
function nativeHandle(window){const h=window.getNativeWindowHandle();return (h.length===8?h.readBigUInt64LE(0):BigInt(h.readUInt32LE(0))).toString();}
function sendToBottom(window){
 if(process.platform!=='win32'||!window||window.isDestroyed()||!window.isVisible())return Promise.resolve();
 return new Promise((resolve,reject)=>execFile(helperPath(),['bottom',nativeHandle(window),String(process.pid)],{windowsHide:true,timeout:3000},error=>error?reject(error):resolve()));
}
function setMacWidgetLayer(window,onTop){
 // Electron resets false to the normal level and ignores relativeLevel.
 // Use a signed offset to stay just below ordinary windows, above Finder.
 // The saved preference, not isAlwaysOnTop(), records the pin state.
 // https://github.com/electron/electron/blob/v44.4.5/shell/browser/native_window_mac.mm#L848-L872
 try{
  if(onTop)window.setAlwaysOnTop(true,'floating');
  else window.setAlwaysOnTop(true,'normal',-1);
 }catch(error){
  if(!window.isDestroyed())window.setAlwaysOnTop(false);
  throw error;
 }
}
module.exports={sendToBottom,nativeHandle,helperPath,setMacWidgetLayer};
