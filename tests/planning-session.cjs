const { _electron:electron } = require('./electron.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { localDay } = require('../src/important-dates.js');
const root = path.resolve(__dirname,'..');
const work = path.join(root,'_work');
const output = path.join(root,'outputs','verification');
const executable = process.env.WEEKLIGHT_EXECUTABLE;
const now = new Date();
const day = n => localDay(new Date(now.getFullYear(),now.getMonth(),now.getDate()+n));
async function session(name,seed,run) {
  const profile = path.join(work,'_verify_'+name+'_'+randomUUID());
  const env = {...process.env,WEEKLIGHT_DATA_DIR:profile};
  delete env.ELECTRON_RUN_AS_NODE;
  const calls = [], checks = [], errors = [];
  const server = http.createServer(async (req,res)=>{
    let text='';
    for await (const chunk of req) text += chunk;
    const body=JSON.parse(text);
    calls.push(body);
    const content=body.messages[1].content==='OK'?'OK':
      body.messages[0].content.includes('calendar request')?JSON.stringify({action:'create',title:'模型草稿',date:day(3),time:'16:15',category:'work'}):
      '本周回顾 · 模拟模型生成的建议。';
    res.end(JSON.stringify({choices:[{message:{content}}]}));
  });
  let app,page,frame,version,failure;
  const read=()=>page.evaluate(()=>window.weeklight.get());
  async function capture(key) {
    const file = path.join(output,key+'-'+version+(executable?'-packaged':'')+'.png');
    await electron.capture(app,page,file);
  }
  async function launch() {
    const args=['--hidden','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9'];
    app=await electron.launch(executable?{executablePath:path.resolve(executable),args,env}:{args:[root,...args],env});
    await app.evaluate(({Notification,app,net})=>{
      Notification.isSupported=()=>false;
      app.setLoginItemSettings=()=>{throw Error('Startup writes blocked');};
      net.fetch=()=>{throw Error('External network blocked');};
    });
    page=app.windows().find(p=>p.url().endsWith('/index.html')) || await app.firstWindow();
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7500);
    frame=await app.browserWindow(page);
    await frame.evaluate(w=>w.setSize(1200,820));
    version=await app.evaluate(({app})=>app.getVersion());
    await page.waitForSelector('#calendar > *');
    assert.equal(path.resolve((await read()).dataDir),profile);
    assert.equal((await read()).startupError,'');
    return {app,page,frame};
  }
  async function restart() { await app.close(); return launch(); }
  await fs.mkdir(profile,{recursive:true});
  await fs.mkdir(output,{recursive:true});
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const endpoint='http://127.0.0.1:'+server.address().port+'/v1/chat/completions';
    await fs.writeFile(path.join(profile,'plans.json'),JSON.stringify({version:1,tasks:[],settings:{
      language:'zh-CN',sound:false,popup:false,checkUpdates:false,widget:{enabled:false}
    },...seed}));
    await launch();
    await run({app,page,frame,day,read,profile,capture,restart,checks,calls,endpoint});
    assert.deepEqual(errors,[]);
  } catch(error) {
    failure=error;
    console.error(error);
    if(page&&!page.isClosed()) {
      await capture('_verify_'+name+'-failure').catch(()=>{});
      console.error(await page.locator('dialog[open]').allTextContents().catch(()=>[]));
    }
  } finally {
    server.closeAllConnections();
    server.close();
    if(app)await app.close();
    const report={version,checks,errors,failure:failure?.message||null};
    console.log(JSON.stringify(report));
    await fs.writeFile(path.join(output,name+'-'+version+(executable?'-packaged':'')+'.json'),JSON.stringify(report,null,2));
    assert.equal(path.dirname(await fs.realpath(profile)),await fs.realpath(work));
    assert(path.basename(profile).startsWith('_verify_'+name+'_'));
    assert(!(await fs.lstat(profile)).isSymbolicLink());
    await fs.rm(profile,{recursive:true,force:true,maxRetries:3});
  }
  if(failure)process.exitCode=1;
}
module.exports={day,session};
