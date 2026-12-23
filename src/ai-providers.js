(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WeeklightModels = api;
})(globalThis, () => {
  'use strict';
  // The first model is the initial selection. Keep the catalogue local: opening
  // settings never calls a provider (or needs an API key). See docs/planning.md.
  const providers = [
    {
      id:'openai', label:'OpenAI · GPT',
      endpoint:'https://api.openai.com/v1/chat/completions',
      keys:'https://platform.openai.com/api-keys',
      models:[['gpt-5.4-mini','GPT-5.4 mini'], ['gpt-5.4','GPT-5.4'], ['gpt-6-luna','GPT-6 Luna']]
    },
    {
      id:'deepseek', label:'DeepSeek',
      endpoint:'https://api.deepseek.com/chat/completions',
      keys:'https://platform.deepseek.com/api_keys',
      models:[['deepseek-flash','DeepSeek Flash'], ['deepseek-v4-pro','DeepSeek V4 Pro']]
    },
    {
      id:'qwen', label:'通义千问 · 北京',
      endpoint:'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      keys:'https://help.aliyun.com/zh/model-studio/get-api-key',
      models:[['qwen-plus','Qwen Plus'], ['qwen-flash','Qwen Flash']]
    },
    {
      id:'glm', label:'智谱 · GLM',
      endpoint:'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      keys:'https://bigmodel.cn/usercenter/proj-mgmt/apikeys',
      models:[['glm-4.7','GLM-4.7'], ['glm-4.7-flashx','GLM-4.7 FlashX']]
    },
    {
      id:'siliconflow', label:'硅基流动',
      endpoint:'https://api.siliconflow.cn/v1/chat/completions',
      keys:'https://cloud.siliconflow.cn/account/ak',
      models:[['deepseek-ai/DeepSeek-V4-Flash','DeepSeek V4 Flash'], ['Pro/deepseek-ai/DeepSeek-V4','DeepSeek V4 Pro']]
    }
  ];
  const byId = id => providers.find(p => p.id === id);
  const byEndpoint = url => providers.find(p => p.endpoint === url);
  const keyPage = id => {
    const provider = byId(id);
    if (!provider) throw Error('请检查 AI 设置');
    return provider.keys;
  };
  // Do not forward vendor-specific options to unrelated compatible services.
  function optionsFor({endpoint,model},limit) {
    const provider = byEndpoint(endpoint);
    const listed = provider?.models.some(([id]) => id === model);
    if (provider?.id === 'openai') {
      return {max_completion_tokens:limit, ...(listed ? {reasoning_effort:'none'} : {})};
    }
    if (listed && (provider.id === 'deepseek' || provider.id === 'glm')) {
      return {max_tokens:limit, thinking:{type:'disabled'}};
    }
    if (listed && provider.id === 'siliconflow') return {max_tokens:limit, enable_thinking:false};
    return {max_tokens:limit, temperature:0};
  }
  return Object.freeze({ providers, byId, byEndpoint, keyPage, optionsFor });
});
