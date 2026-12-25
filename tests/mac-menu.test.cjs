const test = require('node:test');
const assert = require('node:assert/strict');
const {macMenu} = require('../src/mac-menu.cjs');
test('Mac menu exposes standard text editing and routes commands to the right windows',()=>{
  const events=[];
  const menu=macMenu({t:key=>key,showMain:()=>events.push('main'),openWidget:()=>events.push('widget'),
    newTask:()=>events.push('task'),settings:()=>events.push('settings')});
  assert(menu.some(item=>item.role==='editMenu'));
  const entries=menu.flatMap(item=>item.submenu||[]);
  const get=id=>entries.find(item=>item.id===id);
  assert.equal(get('new-task').accelerator,'Cmd+N');
  assert.equal(get('settings').accelerator,'Cmd+,');
  ['open-main','open-widget','new-task','settings'].forEach(id=>get(id).click());
  assert.deepEqual(events,['main','widget','task','settings']);
  assert(entries.some(item=>item.role==='quit'));
  assert(entries.some(item=>item.role==='close'));
});
