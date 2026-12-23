const { _electron: electron } = require('./electron.cjs');
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const workRoot = path.join(root, '_work');
const output = path.join(root, 'outputs', 'verification');
const profile = path.join(workRoot, 'knowledge-ui-' + randomUUID());
const backupPath = path.join(profile, 'test-backup.json');
const packaged = Boolean(process.env.WEEKLIGHT_EXECUTABLE);
const checks = [], diagnostics = [], errors = [], sessions = [];
let app, page, version = 'unknown', step;
let alpha, beta, workNote, studyNote, review;
const legacy = {
  id: 'legacy-today-plan', title: 'Release planning', notes: 'Agreed on two milestones.',
  date: dateOffset(0), time: '12:00', duration: 60, category: 'work', reminder: -1,
  priority: 'high', done: false, createdAt: Date.now() - 60000, updatedAt: Date.now()
};

function dateOffset(offset) {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
}

const state = () => page.evaluate(() => window.weeklight.get());
const dialog = () => page.locator('dialog.kb-dialog[open]').last();
const kbAction = (action, parent = page) => parent.locator('[data-kb-action="' + action + '"]');
const kbItem = id => page.locator('button[data-kb-id="' + id + '"]').first();
const taskField = name => page.locator('#task-form [name="' + name + '"]');
const nav = name => page.locator('[data-view="' + name + '"]').click();

async function check(name, fn) {
  step = name;
  await fn();
  checks.push(name);
  console.log('PASS ' + name);
}

async function launch() {
  const env = { ...process.env, WEEKLIGHT_DATA_DIR: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  const guards = ['--hidden', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9'];
  app = await electron.launch(packaged
    ? { executablePath: path.resolve(process.env.WEEKLIGHT_EXECUTABLE), args: guards, env }
    : { args: [root, ...guards], env });
  await app.evaluate(({ Notification, net, shell, app }) => {
    globalThis.__knowledgeSafety = { network: [], external: [], notifications: [], startup: [] };
    Notification.isSupported = () => { globalThis.__knowledgeSafety.notifications.push('probe'); return false; };
    net.fetch = async url => { globalThis.__knowledgeSafety.network.push(String(url)); throw new Error('Network disabled in desktop test'); };
    shell.openExternal = async url => { globalThis.__knowledgeSafety.external.push(String(url)); };
    app.setLoginItemSettings = settings => { globalThis.__knowledgeSafety.startup.push(settings); throw new Error('Startup writes disabled in desktop test'); };
  });
  await app.context().route(/^https?:\/\//, route => route.abort());
  const deadline = Date.now() + 15000;
  do {
    page = app.windows().find(win => win.url().endsWith('/index.html'));
    if (page) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  } while (Date.now() < deadline);
  assert(page, 'Main window did not load');
  page.setDefaultTimeout(6500);
  page.on('pageerror', error => errors.push(error.message));
  await page.locator('#calendar > *').first().waitFor({ state: 'attached' });
  const snapshot = await state();
  assert.equal(path.resolve(snapshot.dataDir), profile);
  assert.equal(snapshot.startupError, '');
  assert.equal(snapshot.settings.checkUpdates, false);
  assert.equal(snapshot.settings.sound, false);
  assert.equal(snapshot.settings.popup, false);
  assert.equal(snapshot.settings.widget.enabled, false);
  version = await app.evaluate(({ app }) => app.getVersion());
}

async function close() {
  try {
    const safety = await app.evaluate(() => globalThis.__knowledgeSafety);
    sessions.push(safety);
    assert.deepEqual(safety, { network: [], external: [], notifications: [], startup: [] });
  } finally {
    await app.close();
    app = undefined;
    page = undefined;
  }
}

async function saveDialog() {
  const modal = dialog();
  await kbAction('save', modal).click();
  await page.locator('dialog.kb-dialog[open]').waitFor({ state: 'hidden' });
}

async function createProject(name, description) {
  await nav('projects');
  await kbAction('new-project').click();
  await dialog().locator('[name=name]').fill(name);
  await dialog().locator('[name=description]').fill(description);
  await saveDialog();
  const matches = (await state()).projects.filter(item => item.name === name);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].description, description);
  return matches[0];
}

function verifyReferences(snapshot) {
  const tasks = new Set(snapshot.tasks.map(item => item.id));
  const notes = new Set(snapshot.notes.map(item => item.id));
  for (const note of snapshot.notes) {
    assert.equal(new Set(note.links).size, note.links.length, 'Duplicate task link in note ' + note.id);
    assert(note.links.every(id => tasks.has(id)), 'Dangling note link in ' + note.id);
  }
  for (const project of snapshot.projects) {
    assert.equal(new Set(project.taskIds).size, project.taskIds.length);
    assert.equal(new Set(project.noteIds).size, project.noteIds.length);
    assert(project.taskIds.every(id => tasks.has(id)), 'Dangling task in project ' + project.id);
    assert(project.noteIds.every(id => notes.has(id)), 'Dangling note in project ' + project.id);
  }
}

async function run() {
  await launch();
  await check('1.3 profile opens with its original plan and empty notebook and projects', async () => {
    const snapshot = await state();
    assert.deepEqual(snapshot.notes, []);
    assert.deepEqual(snapshot.projects, []);
    assert.equal(snapshot.tasks.length, 1);
    const migrated = snapshot.tasks[0];
    for (const key of Object.keys(legacy).filter(key => key !== 'updatedAt')) assert.deepEqual(migrated[key], legacy[key], key);
  });

  await check('Create two projects and associate an existing Today task through the task editor', async () => {
    alpha = await createProject('Release project', 'Track the next release.');
    beta = await createProject('Support project', 'Share relevant notes.');
    await nav('today');
    await page.locator('#calendar [data-task="' + legacy.id + '"]').click();
    await page.locator('#task-form [name=projectIds][value="' + alpha.id + '"]').check();
    await page.locator('#task-form [type=submit]').click();
    await page.locator('#editor[open]').waitFor({ state: 'hidden' });
    assert.deepEqual((await state()).projects.find(item => item.id === alpha.id).taskIds, [legacy.id]);
  });

  await check('Capture from Today copies remarks on request, preserves the plan, and links back to the note', async () => {
    await page.locator('#calendar [data-capture-note="' + legacy.id + '"]').click();
    const modal = dialog(), body = modal.locator('[name=body]');
    await modal.locator('[name=title]').fill('Milestone retrospective');
    assert.equal(await body.inputValue(), '');
    await kbAction('copy-task-notes', modal).click();
    assert((await body.inputValue()).includes(legacy.notes));
    await body.fill(legacy.notes + '\nDecide the acceptance criteria first.');
    await modal.locator('[name=tags]').fill('milestone');
    await saveDialog();
    const snapshot = await state();
    assert.equal(snapshot.tasks.length, 1);
    assert.equal(snapshot.tasks[0].notes, legacy.notes);
    assert.equal(snapshot.notes.length, 1);
    workNote = snapshot.notes[0];
    assert.equal(workNote.title, 'Milestone retrospective');
    assert.equal(workNote.type, 'work');
    assert.deepEqual(workNote.links, [legacy.id]);
    await nav('today');
    await page.locator('#calendar [data-open-note="' + workNote.id + '"]').click();
    await kbAction('edit-note').waitFor();
  });

  await check('Create an independent study note and search its body and tag with type filters', async () => {
    await nav('notebook');
    await kbAction('new-note').click();
    const modal = dialog();
    await modal.locator('[name=title]').fill('Retrieval practice');
    await modal.locator('[name=body]').fill('Explain the spacing effect from memory.');
    await modal.locator('[name=type]').selectOption('study');
    await modal.locator('[name=tags]').fill('recall');
    await saveDialog();
    const snapshot = await state();
    studyNote = snapshot.notes.find(item => item.title === 'Retrieval practice');
    assert(studyNote);
    assert.deepEqual(studyNote.links, []);
    assert.deepEqual(studyNote.tags, ['recall']);
    const search = page.locator('input[data-kb-search]');
    for (const term of ['spacing effect', 'recall']) {
      await search.fill(term);
      await kbItem(studyNote.id).waitFor();
      assert.equal(await kbItem(workNote.id).count(), 0);
    }
    await page.locator('[data-kb-type=work]').click();
    assert.equal(await kbItem(studyNote.id).count(), 0);
    await page.locator('[data-kb-type=study]').click();
    await kbItem(studyNote.id).waitFor();
    await search.fill('');
    await page.locator('[data-kb-type=all]').click();
  });

  await check('Schedule a study review through the normal editor and cancel a work follow-up without writing', async () => {
    await kbItem(workNote.id).click();
    await kbAction('follow-up').click();
    await page.locator('#editor[open] .close-dialog').first().click();
    assert.equal((await state()).tasks.length, 1);
    await kbItem(studyNote.id).click();
    await kbAction('follow-up').click();
    assert.equal(await taskField('date').inputValue(), dateOffset(1));
    assert.equal(await taskField('reminder').inputValue(), '10');
    await taskField('title').fill('Review retrieval practice');
    await page.locator('#task-form [name=projectIds][value="' + beta.id + '"]').check();
    await page.locator('#task-form [type=submit]').click();
    await page.locator('#editor[open]').waitFor({ state: 'hidden' });
    const snapshot = await state();
    assert.equal(snapshot.tasks.length, 2);
    review = snapshot.tasks.find(task => task.title === 'Review retrieval practice');
    assert(review);
    assert.equal(review.date, dateOffset(1));
    assert.equal(review.reminder, 10);
    assert.deepEqual(snapshot.notes.find(item => item.id === studyNote.id).links, [review.id]);
    assert.deepEqual(snapshot.projects.find(item => item.id === beta.id).taskIds, [review.id]);
  });

  await check('Share one note across projects; rename and unlink from one project', async () => {
    await nav('notebook');
    await kbItem(workNote.id).click();
    await kbAction('note-projects').click();
    for (const item of [alpha, beta]) await dialog().locator('input[type=checkbox][value="' + item.id + '"]').check();
    await saveDialog();
    let snapshot = await state();
    assert.equal(snapshot.notes.length, 2);
    for (const item of [alpha, beta]) assert(snapshot.projects.find(project => project.id === item.id).noteIds.includes(workNote.id));
    await nav('projects');
    await kbItem(alpha.id).click();
    await kbAction('edit-project').click();
    await dialog().locator('[name=name]').fill('Launch project');
    await saveDialog();
    assert.equal((await state()).projects.find(item => item.id === alpha.id).name, 'Launch project');
    await kbAction('project-notes').click();
    await dialog().locator('input[type=checkbox][value="' + workNote.id + '"]').uncheck();
    await saveDialog();
    snapshot = await state();
    assert.deepEqual(snapshot.projects.find(item => item.id === alpha.id).noteIds, []);
    assert.deepEqual(snapshot.projects.find(item => item.id === beta.id).noteIds, [workNote.id]);
    assert.deepEqual(snapshot.notes.find(item => item.id === workNote.id).links, [legacy.id]);
    verifyReferences(snapshot);
  });

  await check('Batch deletion removes only the selected part of a series from notes and projects', async () => {
    await page.evaluate(async ({ draft, until, project, note }) => {
      const api = window.weeklight;
      const written = await api.saveTask(draft, { frequency: 'daily', until }, { projectIds: [project] });
      const series = written.tasks.filter(item => item.title === draft.title).sort((a,b) => a.seriesIndex - b.seriesIndex);
      if (series.length !== 3) throw new Error('Expected three occurrences');
      await api.saveNote({ ...note, links: [series[0].id, series[1].id, series[2].id, ...note.links] });
      const preview = await api.previewTaskAction(series[1].id, 'delete');
      await api.applyTaskAction({ id: series[1].id, action: 'delete', scope: 'following', token: preview.token });
    }, {
      draft: { title: 'Daily series', notes: '', date: dateOffset(3), time: '14:00', duration: 30, category: 'work', reminder: -1 },
      until: dateOffset(5), project: alpha.id, note: workNote
    });
    const snapshot = await state();
    const remaining = snapshot.tasks.filter(item => item.title === 'Daily series');
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].seriesIndex, 0);
    assert(snapshot.projects.find(item => item.id === alpha.id).taskIds.includes(remaining[0].id));
    assert.deepEqual(new Set(snapshot.notes.find(item => item.id === workNote.id).links), new Set([remaining[0].id, legacy.id]));
    verifyReferences(snapshot);
  });

  await check('Open a shared note from a project and schedule one work follow-up with an editable reminder', async () => {
    await nav('projects');
    await kbItem(beta.id).click();
    await page.locator('.kb-link-row').filter({ hasText: workNote.title }).click();
    const before = await state();
    await kbAction('follow-up').click();
    assert.equal(await taskField('category').inputValue(), 'work');
    await taskField('title').fill('Apply milestone review');
    await taskField('date').fill(dateOffset(4));
    await taskField('date').dispatchEvent('change');
    await taskField('reminder').selectOption('30');
    await page.locator('#task-form [type=submit]').click();
    await page.locator('#editor[open]').waitFor({ state: 'hidden' });
    const after = await state(), task = after.tasks.find(item => item.title === 'Apply milestone review');
    assert.equal(after.tasks.length, before.tasks.length + 1);
    assert.equal(task.date, dateOffset(4));
    assert.equal(task.reminder, 30);
    const oldLinks = before.notes.find(item => item.id === workNote.id).links;
    assert.deepEqual(new Set(after.notes.find(item => item.id === workNote.id).links), new Set([...oldLinks, task.id]));
    assert.deepEqual(before.projects, after.projects);
  });

  await check('Export, remove linked content, then restore the full backup through the real file handlers', async () => {
    const before = await state();
    // Only the native file picker and its confirmation are replaced. The actual
    // export, import, validation and merge code reads/writes this isolated file.
    await app.evaluate(({ dialog }, filename) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: filename });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filename] });
      dialog.showMessageBox = async (_window, options) => {
        const choice = options.buttons.indexOf('使用备份版本');
        return { response: choice >= 0 ? choice : options.buttons.indexOf('导入并合并') };
      };
    }, backupPath);
    assert.equal(await page.evaluate(() => window.weeklight.exportData()), backupPath);
    const exported = JSON.parse(await fs.readFile(backupPath, 'utf8'));
    assert.deepEqual(exported.notes, before.notes);
    assert.deepEqual(exported.projects, before.projects);
    await nav('projects');
    await kbItem(beta.id).click();
    await kbAction('delete-project').click();
    await kbAction('cancel', dialog()).click();
    assert.equal((await state()).projects.length, before.projects.length);
    await kbAction('delete-project').click();
    await saveDialog();
    const withoutProject = await state();
    assert(!withoutProject.projects.some(item => item.id === beta.id));
    assert.deepEqual(withoutProject.notes, before.notes);
    await nav('notebook');
    await kbItem(workNote.id).click();
    await kbAction('delete-note').click();
    await saveDialog();
    const removed = await state();
    assert.equal(removed.tasks.length, before.tasks.length);
    assert(!removed.notes.some(item => item.id === workNote.id));
    verifyReferences(removed);
    // Exercise the conflict dialog with a different local version of the same project.
    await page.evaluate(id => window.weeklight.saveProject({ id, description: 'Local draft after export' }), alpha.id);
    await page.evaluate(() => window.weeklight.importData());
    const restored = await state();
    const byId = items => [...items].sort((a,b) => a.id.localeCompare(b.id));
    assert.deepEqual(byId(restored.notes), byId(before.notes));
    assert.deepEqual(byId(restored.projects), byId(before.projects));
    assert.deepEqual(byId(restored.tasks).map(item => item.id), byId(before.tasks).map(item => item.id));
    verifyReferences(restored);
  });

  await check('Notebook and projects survive restart and fit the English window at 1050 pixels', async () => {
    await page.evaluate(() => window.weeklight.settings({ language: 'en' }));
    const before = await state();
    await close();
    await launch();
    const after = await state();
    assert.equal(after.settings.language, 'en');
    assert.deepEqual(after.notes, before.notes);
    assert.deepEqual(after.projects, before.projects);
    verifyReferences(after);
    const window = await app.browserWindow(page);
    await window.evaluate(win => win.setSize(1050, 760));
    for (const [view, item, action] of [['notebook', workNote, 'edit-note'], ['projects', beta, 'edit-project']]) {
      await nav(view);
      await kbItem(item.id).click();
      for (const stage of ['detail', 'editor']) {
        if (stage === 'editor') await kbAction(action).click();
        const surface = stage === 'editor' ? dialog() : page.locator('#knowledge-content');
        const visible = await surface.innerText();
        assert(visible.length > 10);
        assert(!/[\u4e00-\u9fff]/.test(visible), 'Untranslated English ' + view + ' ' + stage + ': ' + visible);
        const metrics = await surface.evaluate(node => ({
          client: node.clientWidth, scroll: node.scrollWidth, viewport: innerWidth,
          left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right,
          documentWidth: document.documentElement.scrollWidth
        }));
        diagnostics.push({ view, stage, ...metrics });
        assert(metrics.client > 0 && metrics.scroll <= metrics.client + 1 && metrics.documentWidth <= metrics.viewport + 1
          && metrics.left >= -1 && metrics.right <= metrics.viewport + 1, JSON.stringify(metrics));
        if (stage === 'editor') await kbAction('cancel', surface).click();
      }
    }
    assert.deepEqual(errors, []);
  });
  await check('A notebook and a linked-task list with more than 60 entries can be searched and expanded', async () => {
    await page.evaluate(async ({ start, end, sampleId }) => {
      const api = window.weeklight;
      const snapshot = await api.saveTask({
        title: 'Reference plan', date: start, time: '09:00', duration: 30,
        category: 'work', reminder: -1, notes: ''
      }, { frequency: 'daily', until: end });
      const links = snapshot.tasks.filter(item => item.title === 'Reference plan').map(item => item.id);
      await api.saveNote({ id: sampleId, links });
      for (let index = 1; index <= 61; index++) {
        await api.saveNote({ type: 'work', title: 'Archive entry ' + index, body: '', tags: [], links: [] });
      }
    }, { start: dateOffset(7), end: dateOffset(67), sampleId: workNote.id });
    await nav('notebook');
    const search = page.locator('input[data-kb-search]');
    await search.fill('Archive entry');
    assert.equal(await page.locator('.kb-list [data-kb-id]').count(), 60);
    await kbAction('more-entries').click();
    assert.equal(await page.locator('.kb-list [data-kb-id]').count(), 61);
    await search.fill(workNote.title);
    await kbItem(workNote.id).click();
    assert.equal(await page.locator('.kb-link-row').count(), 60);
    await kbAction('more-links').click();
    assert.equal(await page.locator('.kb-link-row').count(), 61);
    assert.deepEqual(errors, []);
  });
  await close();
}

async function main() {
  await fs.mkdir(profile, { recursive: true });
  await fs.mkdir(output, { recursive: true });
  let failure, archiveSha256;
  const archiveHash = async () => createHash('sha256').update(
    await fs.readFile(path.join(path.dirname(process.env.WEEKLIGHT_EXECUTABLE), 'resources', 'app.asar'))
  ).digest('hex');
  try {
    if (packaged) archiveSha256 = await archiveHash();
    const oldData = { version: 1, tasks: [legacy], history: [], settings: {
      language: 'zh-CN', sound: false, popup: false, checkUpdates: false, widget: { enabled: false, onTop: false }
    } };
    await fs.writeFile(path.join(profile, 'plans.json'), JSON.stringify(oldData), 'utf8');
    await run();
    if (packaged) assert.equal(await archiveHash(), archiveSha256, 'Packaged app changed during test');
  } catch (error) {
    failure = error;
  } finally {
    if (app) {
      try { await close(); } catch (error) { failure ||= error; }
    }
    const report = { version, packaged, archiveSha256, checks, diagnostics, errors, sessions, failure: failure ? { step, message: failure.message } : null };
    await fs.writeFile(path.join(output, 'knowledge-desktop-' + version + (packaged ? '-packaged' : '-source') + '.json'), JSON.stringify(report, null, 2));
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(workRoot));
    assert(path.basename(profile).startsWith('knowledge-ui-'));
    assert(!(await fs.lstat(profile)).isSymbolicLink());
    assert.equal(path.dirname(await fs.realpath(profile)), await fs.realpath(workRoot));
    await fs.rm(profile, { recursive: true, force: true });
  }
  if (failure) throw failure;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
