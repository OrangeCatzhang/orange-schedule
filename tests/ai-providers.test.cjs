const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createAIService } = require('../src/ai-service.cjs');
const { providers, byId, byEndpoint, keyPage, optionsFor } = require('../src/ai-providers.js');

function fixture(t) {
  const root = path.join(__dirname,'..','_work');
  fs.mkdirSync(root,{recursive:true});
  const dir = fs.mkdtempSync(path.join(root,'_verify_preset_'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const storage = {isEncryptionAvailable:()=>true, encryptString:text=>Buffer.from(text), decryptString:b=>b.toString()};
  const calls = [];
  let code = 200;
  const ai = createAIService({dir,storage,fetchImpl:async(url,options) => {
    calls.push({url, ...options, body:JSON.parse(options.body)});
    return new Response(code===200 ? JSON.stringify({choices:[{message:{content:'OK'}}]}) : 'confidential provider error', {status:code});
  }});
  return {ai,calls,dir,setStatus:n=>{code=n;}};
}
const preset = (id, key='fake-credential') => {
  const p = byId(id);
  return {enabled:true, provider:id, model:p.models[0][0], endpoint:p.endpoint, key};
};
test('preset providers have distinct HTTPS endpoints and fixed key destinations',()=>{
  assert.deepEqual(providers.map(x=>x.id),['openai','deepseek','qwen','glm','siliconflow']);
  for (const p of providers) {
    assert.equal(byEndpoint(p.endpoint),p);
    assert.match(p.endpoint,/^https:\/\/[^?#]+\/chat\/completions$/);
    assert.match(keyPage(p.id),/^https:\/\//);
    assert.equal(p.models.length,new Set(p.models.map(([id])=>id)).size);
    assert.ok(p.models.length >= 2);
  }
  for (const invalid of ['custom','file:///x','https://example.com','__proto__',null,{}]) assert.throws(()=>keyPage(invalid));
});
test('each model uses its own endpoint, response limits and non-thinking options without additional lookups',async t=>{
  const {ai,calls} = fixture(t);
  for (const p of providers) {
    for (const [model] of p.models) {
      const config = {...preset(p.id),model};
      assert.equal(await ai.test(config),true);
      assert.equal(ai.status().enabled,false);
      assert.equal(calls.length,1);
      const request = calls.pop();
      assert.equal(request.url,p.endpoint);
      assert.equal(request.headers.Authorization,'Bearer '+config.key);
      assert.equal(request.redirect,'error');
      const body = request.body;
      assert.equal(body.model,model);
      assert.equal(body.stream,false);
      assert.equal(body.messages[1].content,'OK');
      if (p.id==='openai') {
        assert.equal(body.max_completion_tokens,48);
        assert.equal(body.reasoning_effort,'none');
        assert.ok(!('max_tokens' in body || 'temperature' in body));
      } else {
        assert.equal(body.max_tokens,48);
        if (p.id==='deepseek'||p.id==='glm') assert.deepEqual(body.thinking,{type:'disabled'});
        if (p.id==='siliconflow') assert.equal(body.enable_thinking,false);
      }
    }
  }
  assert.deepEqual(optionsFor({endpoint:'http://localhost:8080/chat',model:'deepseek-flash'},512),{max_tokens:512,temperature:0});
});
test('preset identity and key are checked before network access, no key transfer to another provider',async t=>{
  const {ai,calls} = fixture(t);
  ai.save(preset('openai'));
  await ai.test({...preset('openai',''),model:'gpt-5.4'});
  assert.equal(calls[0].headers.Authorization,'Bearer fake-credential');
  await assert.rejects(ai.test(preset('glm','')),/API 密钥/);
  await assert.rejects(ai.test({...preset('openai'),endpoint:'https://other.example.com/chat'}),/AI 设置/);
  assert.throws(()=>ai.save({...preset('deepseek'),provider:'unknown'}),/AI 设置/);
  assert.equal(calls.length,1);
  assert.equal(ai.status().endpoint,byId('openai').endpoint);
});
test('failed tests do not replace a working key, expose provider errors or reset automatic reports',async t=>{
  const {ai,dir,setStatus,calls} = fixture(t);
  ai.save({...preset('qwen'),weekly:true});
  const read = () => fs.readFileSync(path.join(dir,'model-settings.json'),'utf8');
  const before = read();
  for (const [code,pattern] of [[401,/密钥/],[403,/权限/],[404,/模型名称/],[429,/额度/],[500,/网络/]]) {
    setStatus(code);
    await assert.rejects(ai.test(preset('openai','trial-secret')),e=>pattern.test(e.message)&&!/confidential|trial-secret/.test(e.message));
    assert.equal(read(),before);
  }
  setStatus(200);
  await ai.test();
  assert.equal(calls.at(-1).url,byId('qwen').endpoint);
  assert.equal(calls.at(-1).headers.Authorization,'Bearer fake-credential');
  assert.equal(ai.status().weekly,true);
});
test('existing manual configurations keep their endpoint, key and unlisted model',async t=>{
  const {ai,calls} = fixture(t);
  const legacy = {...preset('openai'),model:'older-account-model'};
  delete legacy.provider;
  ai.save(legacy);
  await ai.test();
  assert.equal(calls[0].body.model,legacy.model);
  assert.equal(calls[0].body.reasoning_effort,undefined);
  const local = {enabled:true,provider:'custom',endpoint:'http://127.0.0.1:1234/v1/chat/completions',key:'',model:'private'};
  ai.save(local);
  await ai.test();
  assert.equal(calls[1].headers.Authorization,undefined);
  assert.equal(ai.status().hasKey,false);
});
