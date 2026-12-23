'use strict';
const fs = require('node:fs');
const path = require('node:path');
const models = require('./ai-providers.js');
const {localDay} = require('./important-dates.js');
const {monday, addDays, validWeek} = require('./weekly-review.js');

function endpointFor(input) {
  let url;
  try {
    if (typeof input !== 'string' || input.length > 2000) throw Error();
    url = new URL(input.trim());
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw Error();
    if (url.username || url.password || url.search || url.hash || url.pathname === '/') throw Error();
  } catch {
    throw Error('请填写完整的 HTTPS 接口地址，本机模型也可使用 localhost 或 127.0.0.1 的 HTTP 地址');
  }
  return url.href;
}
const defaults = () => ({ enabled:false, endpoint:'', model:'', encrypted:'', weekly:false });
function createAIService({ dir, storage, fetchImpl = globalThis.fetch, timeout = 25000, now = () => new Date() }) {
  const file = path.join(dir, 'model-settings.json');
  function read() {
    if (!fs.existsSync(file)) return defaults();
    try {
      const config = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (typeof config.enabled !== 'boolean' || typeof config.model !== 'string' ||
          typeof config.encrypted !== 'string' || (config.endpoint && endpointFor(config.endpoint) !== config.endpoint)) throw Error();
      return config;
    } catch { throw Error('AI 设置无法读取，请清除后重新配置'); }
  }
  function status() {
    const { enabled, endpoint, model, encrypted, weekly } = read();
    return { enabled, endpoint, model, hasKey:!!encrypted, weekly:enabled && weekly === true };
  }
  function clear() {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return status();
  }
  function prepare(input) {
    if (!input || typeof input.enabled !== 'boolean' || typeof input.model !== 'string' ||
        typeof input.endpoint !== 'string' || typeof input.key !== 'string') throw Error('请检查 AI 设置');
    const previous = read();
    const endpoint = input.enabled || input.endpoint.trim() ? endpointFor(input.endpoint) : '';
    // The main process validates the destination independently of the UI.
    if (input.provider !== undefined && input.provider !== 'custom' &&
        models.byId(input.provider)?.endpoint !== endpoint) throw Error('请检查 AI 设置');
    const model = input.model.trim();
    const key = input.key.trim();
    if ((input.enabled && !model) || model.length > 160 || key.length > 4096 || /[\r\n]/.test(model + key)) throw Error('请检查 AI 设置');
    // Never forward an existing credential to a changed endpoint.
    let encrypted = previous.endpoint === endpoint && !input.removeKey ? previous.encrypted : '';
    if (input.enabled && models.byEndpoint(endpoint) && !encrypted && !key) {
      throw Error('请填写所选服务商的 API 密钥');
    }
    if (key) {
      try {
        if (!storage.isEncryptionAvailable()) throw Error();
        encrypted = storage.encryptString(key).toString('base64');
      } catch { throw Error('系统加密服务不可用，密钥没有保存'); }
    }
    const next = { enabled:input.enabled, endpoint, model, encrypted, weekly:input.enabled && input.weekly === true };
    if (next.weekly) {
      // Consent starts this week, never send a backlog or send on connecting a provider.
      const reuse = previous.weekly === true && previous.endpoint === endpoint && previous.model === model;
      next.weeklyFrom = reuse && validWeek(previous.weeklyFrom) ? previous.weeklyFrom : monday(localDay(now()));
      if (reuse && validWeek(previous.attemptedWeek)) next.attemptedWeek = previous.attemptedWeek;
    }
    return next;
  }
  function save(input) {
    write(prepare(input));
    return status();
  }
  function write(config) {
    fs.writeFileSync(file + '.tmp', JSON.stringify(config), { encoding:'utf8', mode:0o600 });
    fs.renameSync(file + '.tmp', file);
  }
  function reserveWeekly(start) {
    const config = read();
    if (!config.enabled || config.weekly !== true || !validWeek(config.weeklyFrom) || !validWeek(start) ||
        start < config.weeklyFrom || start !== addDays(monday(localDay(now())), -7) ||
        (config.attemptedWeek && start <= config.attemptedWeek)) return false;
    write({ ...config, attemptedWeek:start });
    return true;
  }
  async function generate(system, text, limit, config = read()) {
    if (!config.enabled) throw Error('请先在设置中启用 AI 并配置模型');
    const headers = { 'Content-Type':'application/json' };
    if (config.encrypted) {
      try {
        headers.Authorization = 'Bearer ' + storage.decryptString(Buffer.from(config.encrypted, 'base64'));
      } catch { throw Error('密钥无法读取，请重新输入'); }
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let statusCode;
    try {
      const response = await fetchImpl(endpointFor(config.endpoint), {
        method:'POST', headers, signal:controller.signal, redirect:'error', credentials:'omit',
        body:JSON.stringify({ model:config.model, stream:false, ...models.optionsFor(config,limit),
          messages:[{ role:'system', content:system }, { role:'user', content:text }] })
      });
      if (!response.ok) {
        statusCode = response.status;
        await response.body?.cancel();
        throw Error();
      }
      const chunks = [];
      let bytes = 0;
      for await (const chunk of response.body) {
        bytes += chunk.byteLength;
        if (bytes > 128 * 1024) { controller.abort(); throw Error(); }
        chunks.push(Buffer.from(chunk));
      }
      const result = JSON.parse(Buffer.concat(chunks).toString('utf8')).choices?.[0]?.message?.content;
      if (typeof result !== 'string' || !result.trim() || result.length > 6000) throw Error();
      return result.trim();
    } catch {
      // Provider errors can contain the original prompt or account identifiers.
      if (statusCode === 401 || statusCode === 403) throw Error('AI 请求失败，请核对服务商、API 密钥和模型权限');
      if (statusCode === 400 || statusCode === 404 || statusCode === 422) throw Error('AI 请求失败，请检查接口地址和模型名称，或换一个模型');
      if (statusCode === 429 || statusCode === 402) throw Error('AI 请求失败，请检查服务额度或稍后再试');
      if (controller.signal.aborted) throw Error('AI 请求失败，连接超时，请稍后重试');
      throw Error('AI 请求失败，请检查地址、模型、密钥或网络。仍可离线使用。');
    } finally { clearTimeout(timer); }
  }
  async function interpret(system, input) {
    const result = await generate(system, input, 512);
    try { return JSON.parse(result.replace(/^`{3}(?:json)?\s*|\s*`{3}$/gi, '')); }
    catch { throw Error('模型未返回有效指令，请重试或使用离线模式'); }
  }
  async function test(input) {
    // A connection probe never writes over the active model or its credential.
    await generate('Reply with OK.', 'OK', 48, input === undefined ? read() : prepare(input));
    return true;
  }
  return { status, clear, save, interpret, test, generate, reserveWeekly };
}
module.exports = { createAIService, endpointFor };
