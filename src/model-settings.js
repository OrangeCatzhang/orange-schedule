(() => {
  'use strict';
  const api = window.weeklight;
  const { providers, byId, byEndpoint } = window.WeeklightModels;
  const i18n = window.WeeklightI18n;
  const tr = (key, values) => i18n.t(key, values);
  const $ = selector => document.querySelector(selector);
  const dialog = $('#ai-dialog');
  const form = $('#ai-form');
  const f = form.elements;
  const result = $('#ai-result');
  const clear = $('#ai-clear');
  const empty = { enabled:false, model:'', endpoint:'', weekly:false, hasKey:false };
  let saved = empty, generation = 0, busy = false;
  const selected = () => byId(f.provider.value);
  const endpoint = () => selected()?.endpoint || f.endpoint.value.trim();
  const retainsKey = () => saved.hasKey && endpoint() === saved.endpoint;
  function message(text = '', status = 'error') {
    result.dataset.status = status;
    result.textContent = text;
  }
  function resetNotice() {
    clear.textContent = tr('清除配置');
    message();
  }
  function showKeyInfo() {
    const provider = selected();
    $('#ai-get-key').hidden = !provider;
    $('#ai-key-label').textContent = tr(provider ? 'API 密钥' : 'API 密钥（选填）');
    f.key.placeholder = retainsKey() ? tr('已保存，留空可继续使用') :
      provider ? tr('粘贴 {name} 的 API 密钥', {name:tr(provider.label)}) : tr('本机服务无需密钥时可留空');
    $('#ai-key-help').textContent = provider
      ? tr('连接至 {host}。密钥仅在本机加密保存，不随备份导出。', {host:new URL(provider.endpoint).host})
      : tr('请核对服务地址。密钥仅在本机加密保存，不随备份导出。');
  }
  function showModelField() {
    $('#ai-model').hidden = !!selected() && !!f.preset.value;
    $('#ai-model').classList.toggle('ai-wide', !!selected());
  }
  function showProvider() {
    const p = selected();
    const matching = (p ? p.endpoint === saved.endpoint : !byEndpoint(saved.endpoint));
    const model = matching ? saved.model : '';
    const preset = p?.models.some(([id]) => id === model);
    $('#ai-presets').hidden = !p;
    $('#ai-endpoint').hidden = !!p;
    f.endpoint.value = p?.endpoint || (matching ? saved.endpoint : '');
    f.preset.replaceChildren();
    if (p) {
      for (const [id, name] of p.models) f.preset.add(new Option(name, id));
      f.preset.add(new Option(tr('手动输入模型名'), ''));
      f.preset.value = model ? (preset ? model : '') : p.models[0][0];
    }
    f.model.value = preset ? '' : model;
    f.key.value = '';
    showModelField();
    showKeyInfo();
  }
  function refreshEnabled() {
    f.weekly.disabled = !f.enabled.checked || busy;
    if (!f.enabled.checked) f.weekly.checked = false;
  }
  function display(config) {
    saved = config;
    form.reset();
    f.enabled.checked = config.enabled;
    f.weekly.checked = !!config.weekly;
    f.provider.replaceChildren(...providers.map(p => new Option(tr(p.label), p.id)),
      new Option(tr('自定义接口'), 'custom'));
    // Existing endpoints and unlisted IDs must round-trip without replacement.
    f.provider.value = config.endpoint ? (byEndpoint(config.endpoint)?.id || 'custom') : providers[0].id;
    showProvider();
    refreshEnabled();
    resetNotice();
  }
  function setBusy(value) {
    busy = value;
    for (const control of form.querySelectorAll('button:not(.close-dialog),input,select')) control.disabled = value;
    refreshEnabled();
  }
  async function open() {
    if (dialog.open) return;
    const current = ++generation;
    display(empty);
    try {
      const config = await api.aiStatus();
      if (current !== generation) return;
      display(config);
    } catch (error) { message(i18n.translateError(error)); }
    if (current === generation) dialog.showModal();
  }
  function resetDestination() {
    f.key.value = '';
    f.weekly.checked = false;
    showKeyInfo();
  }
  f.provider.onchange = () => { showProvider(); resetDestination(); };
  f.endpoint.oninput = resetDestination;
  f.enabled.onchange = refreshEnabled;
  f.preset.onchange = () => {
    showModelField();
    if (!f.preset.value) f.model.focus();
  };
  form.oninput = resetNotice;
  $('#ai-get-key').onclick = async () => {
    try { await api.openAIKeyPage(f.provider.value); }
    catch { message(tr('无法打开服务商的密钥页面，请在浏览器中访问服务商官网。')); }
  };
  function missing(field, text) {
    field.focus();
    message(tr(text));
  }
  async function save(test) {
    if (busy || !form.reportValidity()) return;
    const config = { enabled:f.enabled.checked, weekly:f.weekly.checked, provider:f.provider.value,
      endpoint:endpoint(), model:f.preset.value || f.model.value.trim(), key:f.key.value.trim() };
    if (test && !config.enabled) return missing(f.enabled, '请先勾选启用 AI');
    if (config.enabled) {
      if (!config.endpoint) return missing(f.endpoint, '请填写完整接口地址');
      if (!config.model) return missing(f.model, '请填写模型名称');
      if (selected() && !config.key && !retainsKey()) return missing(f.key, '请填写所选服务商的 API 密钥');
    }
    const current = generation;
    setBusy(true);
    resetNotice();
    try {
      if (test) {
        message(tr('正在测试连接…'), 'pending');
        await api.testAI(config);
        if (current !== generation || !dialog.open) return;
      }
      const next = await api.saveAI(config);
      if (current !== generation) return;
      display(next);
      if (test) message(tr('连接成功'), 'success');
      else dialog.close();
    } catch (error) {
      if (current === generation) message(i18n.translateError(error));
    } finally {
      config.key = '';
      if (current === generation) setBusy(false);
    }
  }
  dialog.addEventListener('close', () => {
    generation++;
    f.key.value = '';
    setBusy(false);
  });
  form.onsubmit = event => { event.preventDefault(); save(false); };
  $('#ai-test').onclick = () => save(true);
  clear.onclick = async () => {
    if (clear.textContent !== tr('确认清除')) { clear.textContent = tr('确认清除'); return; }
    const current = generation;
    setBusy(true);
    try {
      const next = await api.clearAI();
      if (current !== generation) return;
      display(next);
      message(tr('已清除本机模型配置和密钥'), 'success');
    } catch (error) {
      if (current === generation) message(i18n.translateError(error));
    } finally { if (current === generation) setBusy(false); }
  };
  window.WeeklightModelSettings = Object.freeze({open});
})();
