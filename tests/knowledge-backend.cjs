const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {_electron: electron} = require('./electron.cjs');

async function run() {
  const root = path.resolve(__dirname, '..');
  const profile = path.join(root, '_work', 'knowledge-backend-' + randomUUID());
  await fs.mkdir(profile, {recursive:true});
  const legacy = {version:1,tasks:[],settings:{language:'en',sound:false,popup:false,checkUpdates:false}};
  await fs.writeFile(path.join(profile,'plans.json'),JSON.stringify(legacy));
  const env = {...process.env,WEEKLIGHT_DATA_DIR:profile};
  delete env.ELECTRON_RUN_AS_NODE;
  const args = ['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'];
  const executablePath = env.WEEKLIGHT_EXECUTABLE;
  const app = await electron.launch(executablePath ? {executablePath,args,env} : {args:[root,...args],env});
  try {
    const page = await app.firstWindow();
    const ipc = (name,...args) => page.evaluate(([name,args])=>window.weeklight[name](...args),[name,args]);
    const tasks = {title:'Follow-up',category:'work',date:'2140-05-15',time:'09:00',duration:30,reminder:5};
    const project = (await ipc('saveProject',{name:'Field notes'})).projects[0];
    const note = (await ipc('saveNote',{type:'study',title:'Recall',body:'local'},[project.id])).notes[0];
    await assert.rejects(ipc('saveTask',tasks,4,{sourceNoteId:note.id,projectIds:['missing']}),/no longer exists/);
    await assert.rejects(ipc('saveNote',{id:note.id,body:'discard'},['missing']),/no longer exists/);
    let current = await ipc('get');
    assert.equal(current.tasks.length,0);
    assert.deepEqual(current.notes,[note]);
    current = await ipc('saveTask',tasks,4,{sourceNoteId:note.id,projectIds:[project.id]});
    const taskIds = current.tasks.map(t=>t.id);
    assert.equal(taskIds.length,4);
    assert.deepEqual(current.notes[0].links,taskIds);
    assert.deepEqual(current.projects[0].taskIds,taskIds);
    const widgetPromise = app.waitForEvent('window');
    await ipc('openWidget');
    const widget = await widgetPromise;
    await widget.waitForFunction(()=>!!window.weeklight);
    await assert.rejects(widget.evaluate(()=>window.weeklight.saveProject({name:'forbidden'})),/Unknown window/);
    await assert.rejects(widget.evaluate(task=>window.weeklight.saveTask(task,1,{projectIds:[]}),tasks),/Unknown window/);
    const disk = JSON.parse(await fs.readFile(path.join(profile,'plans.json'),'utf8'));
    assert.deepEqual(disk.notes,current.notes);
    const incoming = structuredClone(disk);
    incoming.notes[0].body = 'from backup';
    incoming.projects[0].name = 'Recovered project';
    await fs.writeFile(path.join(profile,'incoming.json'),JSON.stringify(incoming));
    await app.evaluate(({dialog,app})=>{
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[app.getPath('userData')+'/incoming.json']});
      dialog.showMessageBox=async(_window,options)=>({
        response: options.buttons.length===2 ? 1 : globalThis.__conflictChoice,
      });
    });
    for(const choice of [0,1,2]){
      await app.evaluate((_,choice)=>{globalThis.__conflictChoice=choice;},choice);
      const result=await ipc('importData');
      if(choice===0)assert.equal(result,null);
      const loaded=await ipc('get');
      assert.equal(loaded.notes[0].body,choice===2?'from backup':'local');
      assert.equal(loaded.projects[0].name,choice===2?'Recovered project':'Field notes');
    }
    assert((await fs.readdir(profile)).some(name=>name.startsWith('before-import-')));
    const preview=await ipc('previewTaskAction',taskIds[1],'delete');
    current=await ipc('applyTaskAction',{id:taskIds[1],action:'delete',scope:'following',token:preview.token});
    assert.deepEqual(current.notes[0].links,[taskIds[0]]);
    assert.deepEqual(current.projects[0].taskIds,[taskIds[0]]);
    current=await ipc('deleteTask',taskIds[0]);
    assert.deepEqual(current.notes[0].links,[]);
    assert.deepEqual(current.projects[0].taskIds,[]);
    console.log('Passed notebook IPC, isolated window access, recurring links, transactional rollback and backup conflict choices.');
  } finally {
    await app.close();
    assert.equal(path.dirname(await fs.realpath(profile)),await fs.realpath(path.join(root,'_work')));
    assert.match(path.basename(profile),/^knowledge-backend-[a-f0-9-]+$/);
    assert.equal((await fs.lstat(profile)).isSymbolicLink(),false);
    await fs.rm(profile,{recursive:true,force:true,maxRetries:3});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
