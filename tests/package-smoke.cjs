const {_electron:electron}=require('./electron.cjs');const fs=require('node:fs/promises');const path=require('node:path');const assert=require('node:assert/strict');
const metadata=require('../package.json');const build=metadata.build;
const {sanitizeFileName}=require('builder-util/out/filename');
const executableName=build.win?.executableName??build.executableName??(build.productName||metadata.productName||metadata.name);
const root=path.resolve(__dirname,'..');const data=path.join(root,'_work','package-test-'+Date.now());const exe=path.join(root,build.directories.output,'win-unpacked',sanitizeFileName(executableName)+'.exe');
const env={...process.env,WEEKLIGHT_DATA_DIR:data};delete env.ELECTRON_RUN_AS_NODE;
async function launch(){
 const instance=await electron.launch({executablePath:exe,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9'],env});
 await instance.evaluate(({Notification,net})=>{Notification.isSupported=()=>false;net.fetch=()=>{throw Error('External network disabled for test');};});
 return instance;
}
(async()=>{let app;try{await fs.mkdir(path.join(root,'outputs','verification'),{recursive:true});app=await launch();let p=await app.firstWindow();await p.waitForSelector('.month-grid');assert((await p.evaluate(()=>window.weeklight.get())).packaged);
await p.locator('[data-mode=four]').click();await p.locator('#settings-button').click();await p.locator('#load-samples').click();await p.waitForFunction(()=>!document.querySelector('#settings-dialog').open);await p.waitForTimeout(3800);
await electron.capture(app, p, path.join(root,'outputs','verification','package-four-weeks.png'));
const mainWindow=await app.browserWindow(p);await mainWindow.evaluate(w=>w.setSize(1050,780));await p.waitForTimeout(250);await electron.capture(app, p, path.join(root,'outputs','verification','package-compact.png'));await mainWindow.evaluate(w=>w.setSize(1450,950));
await p.locator('[data-mode=week]').click();await electron.capture(app, p, path.join(root,'outputs','verification','package-week.png'));
await p.locator('.new-button').click();await electron.capture(app, p, path.join(root,'outputs','verification','package-editor.png'));await p.locator('#editor .close-dialog').first().click();
await app.close();app=null;app=await launch();p=await app.firstWindow();await p.waitForSelector('.week-scroll');assert.equal((await p.evaluate(()=>window.weeklight.get())).tasks.length,12);
await fs.writeFile(path.join(root,'outputs','verification','package-smoke.json'),JSON.stringify({passed:true,packagedExecutable:exe,checks:['packaged executable launches','isolated data persists through restart','12 sample plans restored','four week, hourly and editor screenshots']},null,2));
console.log('Packaged Windows executable: PASS');
}finally{if(app)await app.close();const resolved=path.resolve(data);if(!resolved.startsWith(path.join(root,'_work')+path.sep))throw new Error('Unsafe cleanup path');await fs.rm(resolved,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
