const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { createAIService, endpointFor } = require('../src/ai-service.cjs');

function profile(t) {
  const root = path.join(__dirname,'..','_work');
  fs.mkdirSync(root,{recursive:true});
  const dir = fs.mkdtempSync(path.join(root,'_verify_model_'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
// Unit tests use a fake reversible storage adapter. Desktop tests use Electron safeStorage.
const storage = {
  isEncryptionAvailable:()=>true,
  encryptString:text=>Buffer.from(text),
  decryptString:buffer=>buffer.toString()
};
const config = { enabled:true, endpoint:'https://example.org/v1/chat/completions', model:'example', key:'local-test-credential' };
test('model URLs require a path, no embedded credentials, and HTTPS except for loopback',()=>{
  for (const host of ['127.0.0.1','[::1]','localhost']) assert.ok(endpointFor('http://'+host+':8000/chat'));
  for (const url of ['file:///model','http://example.org/api','https://example.org','http://localhost.example.org/api',
    'https://user:pass@example.org/path','https://example.org/path?secret=value','https://example.org/path#hash']) assert.throws(()=>endpointFor(url));
});
test('AI stays off by default, no plaintext or exposed credentials, no key reuse after URL change',async t=>{
  const dir=profile(t);
  const ai=createAIService({dir,storage,fetchImpl:()=>assert.fail('Unexpected network call')});
  assert.equal(ai.status().enabled,false);
  await assert.rejects(ai.test(),/启用/);
  const status=ai.save(config);
  assert.deepEqual(Object.keys(status).sort(),['enabled','endpoint','hasKey','model','weekly']);
  assert.equal(status.hasKey,true);
  assert.ok(!fs.readFileSync(path.join(dir,'model-settings.json'),'utf8').includes(config.key));
  assert.equal(ai.save({...config,key:''}).hasKey,true);
  assert.equal(ai.save({...config,key:'',endpoint:'https://example.org/changed'}).hasKey,false);
  ai.clear();
  assert.deepEqual(fs.readdirSync(dir),[]);
  const unavailable=createAIService({dir,storage:{isEncryptionAvailable:()=>false}});
  assert.throws(()=>unavailable.save(config),/系统加密/);
  assert.equal(unavailable.status().enabled,false);
});
test('a local HTTP provider receives the requested conversation and redirects, oversized bodies, invalid JSON and error text are contained',async t=>{
  const calls=[];
  const server=createServer(async (req,res)=>{
    let body='';
    for await (const chunk of req) body+=chunk;
    calls.push({url:req.url,key:req.headers.authorization,payload:JSON.parse(body)});
    if(req.url==='/redirect'){res.writeHead(302,{location:'/unexpected'});return res.end();}
    if(req.url==='/error'){res.writeHead(401);return res.end(config.key);}
    if(req.url==='/huge')return res.end('x'.repeat(200000));
    const content = req.url==='/bad'?'unrecognized':JSON.stringify({action:'create',title:'test'});
    res.end(JSON.stringify({choices:[{message:{content}}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const ai=createAIService({dir:profile(t),storage});
  const url='http://127.0.0.1:'+server.address().port;
  ai.save({...config,endpoint:url+'/chat'});
  assert.deepEqual(await ai.interpret('instructions','test'),{action:'create',title:'test'});
  assert.equal(calls[0].key,'Bearer '+config.key);
  assert.deepEqual(calls[0].payload.messages,[{role:'system',content:'instructions'},{role:'user',content:'test'}]);
  for(const path of ['/error','/huge','/bad','/redirect']) {
    ai.save({...config,endpoint:url+path});
    await assert.rejects(ai.interpret('instructions','test'),error=>!error.message.includes(config.key)&&/AI 请求失败|有效指令/.test(error.message));
  }
  assert.equal(calls.length,5);
  assert.ok(!calls.some(call=>call.url==='/unexpected'));
});
test('automatic weekly opt-in starts with the current week, never replays older weeks or retries after a restart',t=>{
  let time=new Date('2026-12-23T12:00:00');
  const dir=profile(t);
  const create=()=>createAIService({dir,storage,now:()=>time});
  let ai=create();
  ai.save({...config,weekly:true});
  assert.equal(ai.reserveWeekly('2026-12-14'),false);
  time=new Date('2026-12-29T08:00:00');
  assert.equal(ai.reserveWeekly('2026-12-21'),true);
  ai=create();
  assert.equal(ai.reserveWeekly('2026-12-21'),false);
  assert.equal(ai.save({...config,weekly:false}).weekly,false);
  time=new Date('2027-01-04T08:00:00');
  assert.equal(ai.reserveWeekly('2026-12-28'),false);
});
test('an unresponsive model times out without retrying',async t=>{
  let count=0;
  const ai=createAIService({storage,dir:profile(t),timeout:20,fetchImpl:(_url,{signal})=>new Promise((_,reject)=>{
    count++;
    signal.addEventListener('abort',()=>reject(Error('timeout')));
  })});
  ai.save(config);
  await assert.rejects(ai.test(),/AI 请求失败/);
  assert.equal(count,1);
});
