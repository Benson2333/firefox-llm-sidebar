/**
 * @module llm-client
 * @description LLM 统一调用层
 */

class RequestQueue {
  constructor(maxConcurrent = 2) {
    this.maxConcurrent = maxConcurrent;
    this.active = 0;
    this.queue = [];
    this.abortControllers = new Map();
  }

  enqueue(taskId, fn, signal) {
    return new Promise((resolve, reject) => {
      const item = { taskId, fn, resolve, reject, signal };
      this.queue.push(item);
      this.process();
    });
  }

  abort(taskId) {
    const ac = this.abortControllers.get(taskId);
    if (ac) {
      ac.abort();
      this.abortControllers.delete(taskId);
    }
    this.queue = this.queue.filter((item) => item.taskId !== taskId);
  }

  async process() {
    while (this.active < this.maxConcurrent && this.queue.length > 0) {
      const { taskId, fn, resolve, reject, signal } = this.queue.shift();
      this.active++;

      const ac = new AbortController();
      this.abortControllers.set(taskId, ac);

      const combinedSignal = signal
        ? AbortSignal.any([signal, ac.signal])
        : ac.signal;

      try {
        const result = await fn(combinedSignal);
        resolve(result);
      } catch (e) {
        reject(e);
      } finally {
        this.active--;
        this.abortControllers.delete(taskId);
        this.process();
      }
    }
  }
}

async function withRetry(fn, opts = {}) {
  const {
    maxRetries = 3,
    baseDelay = 1000,
    maxDelay = 15000,
    shouldRetry = (err) => {
      const msg = String(err?.message || err);
      return (
        /network|timeout|5\d\d|server error|rate limit|429/i.test(msg) ||
        err.name === "AbortError"
      );
    },
  } = opts;

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries || !shouldRetry(err)) {
        throw err;
      }

      const delay = Math.min(
        baseDelay * Math.pow(2, attempt) + Math.random() * 500,
        maxDelay
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}

const REQUEST_QUEUE = new RequestQueue(2);

import { loadProviders, loadSettings, loadTemplates } from "./storage.js";

// ---------- 工厂：内置 providers ----------

import * as openaiCompat from "./providers/openai_compat.js";
import * as anthropic from "./providers/anthropic.js";
import * as anthropicCompat from "./providers/anthropic_compat.js";
import * as gemini from "./providers/gemini.js";
import * as ollama from "./providers/ollama.js";

const BUILTIN = [
  // 国际厂商
  { id: "openai", label: "OpenAI", module: openaiCompat, defaultBaseUrl: "https://api.openai.com/v1" },
  { id: "anthropic", label: "Anthropic", module: anthropic, defaultBaseUrl: "https://api.anthropic.com" },
  { id: "gemini", label: "Google Gemini", module: gemini, defaultBaseUrl: "https://generativelanguage.googleapis.com" },
  
  // 中国主流大模型厂商 - OpenAI 兼容
  { id: "deepseek", label: "DeepSeek", module: openaiCompat, defaultBaseUrl: "https://api.deepseek.com/v1" },
  { id: "dashscope", label: "通义千问 (DashScope)", module: openaiCompat, defaultBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1" },
  { id: "zhipu", label: "智谱 GLM", module: openaiCompat, defaultBaseUrl: "https://open.bigmodel.cn/api/paas/v4" },
  { id: "moonshot", label: "Moonshot (Kimi)", module: openaiCompat, defaultBaseUrl: "https://api.moonshot.cn/v1" },
  { id: "hunyuan", label: "腾讯混元", module: openaiCompat, defaultBaseUrl: "https://hunyuan.tencentcloudapi.com" },
  { id: "xinghuo", label: "讯飞星火", module: openaiCompat, defaultBaseUrl: "https://spark-api-open.xf-yun.com/v1" },
  { id: "ernie", label: "文心一言", module: openaiCompat, defaultBaseUrl: "https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop" },
  { id: "stepfun", label: "阶跃星辰", module: openaiCompat, defaultBaseUrl: "https://api.stepfun.com/v1" },
  { id: "lingyi", label: "零一万物", module: openaiCompat, defaultBaseUrl: "https://api.lingyiwanwu.com/v1" },
  { id: "doubao", label: "豆包 (火山引擎)", module: openaiCompat, defaultBaseUrl: "https://ark.cn-beijing.volces.com/api/v3" },
  { id: "internlm", label: "书生浦语", module: openaiCompat, defaultBaseUrl: "https://internlm-chat.intern-ai.org.cn/api/v1" },
  { id: "minimax", label: "MiniMax", module: openaiCompat, defaultBaseUrl: "https://api.minimax.chat/v1" },
  
  // 中国主流大模型厂商 - Anthropic 兼容
  { id: "anthropic-compat", label: "自定义 (Anthropic 兼容)", module: anthropicCompat, defaultBaseUrl: "" },
  
  // 本地
  { id: "ollama", label: "Ollama (本地)", module: ollama, defaultBaseUrl: "http://127.0.0.1:11434" },
  
  // 自定义
  { id: "custom", label: "自定义 (OpenAI 兼容)", module: openaiCompat, defaultBaseUrl: "" },
];

let _providerCache = new Map();
let _cacheVersion = 0;

export function clearProviderCache() {
  _providerCache.clear();
  _cacheVersion++;
}

export const BUILTIN_PROVIDER_META = BUILTIN.map(({ id, label, defaultBaseUrl }) => ({
  id, label, defaultBaseUrl,
}));

export function instantiateProvider(cfg) {
  // cfg 里既可能存 "deepseek"（built-in id）也可能存 "p-aa7c92a1"（用户生成的随机 id）
  // 优先用 builtinId / builtInId / id 三种字段里能匹配到 BUILTIN 的那个
  const lookupId = cfg.builtinId || cfg.builtInId || cfg.id;
  const meta = BUILTIN.find((b) => b.id === lookupId);
  if (!meta) {
    // 容错：万一老数据没 builtinId，给一个友好的错误而不是直接抛
    throw new Error(`无法识别 provider 类型（id=${cfg.id}）。请到设置页删除这个 provider 并重新添加。`);
  }
  // openai_compat 一份模块，baseUrl 不同实例化出不同 provider
  const instance = meta.module.create({ ...cfg });
  instance.id = cfg.id;
  instance.label = cfg.label || meta.label;
  return instance;
}

// ---------- 上层 API ----------

export async function getActiveProvider() {
  const providers = await loadProviders();
  const settings = await loadSettings();
  const cfg = providers.find((p) => p.id === settings.activeProviderId);
  if (!cfg) return null;
  
  const cacheKey = `provider:${cfg.id}:${_cacheVersion}`;
  if (_providerCache.has(cacheKey)) {
    return _providerCache.get(cacheKey);
  }
  
  const provider = instantiateProvider(cfg);
  _providerCache.set(cacheKey, provider);
  return provider;
}

export async function getActiveModelInfo() {
  const settings = await loadSettings();
  const providers = await loadProviders();
  const cfg = providers.find((p) => p.id === settings.activeProviderId);
  if (!cfg || !settings.activeModelId) return null;
  
  const cacheKey = `provider:${cfg.id}:${_cacheVersion}`;
  let provider = _providerCache.get(cacheKey);
  if (!provider) {
    provider = instantiateProvider(cfg);
    _providerCache.set(cacheKey, provider);
  }
  
  const model = (cfg.models || []).find((m) => m.id === settings.activeModelId);
  return { provider, model, providerCfg: cfg };
}

// 判断某个能力在当前 provider/model 上是否可用
export function supportsCapability(modelInfo, cap) {
  if (!modelInfo) return false;
  const { provider, model } = modelInfo;
  const providerCaps = provider.capabilities || {};
  const modelCaps = model?.capabilities || {};
  return !!(providerCaps[cap] || modelCaps[cap]);
}

// 渲染模板：{{var}} 替换
export function renderTemplate(tpl, vars) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => {
    return vars[k] != null ? String(vars[k]) : "";
  });
}

// 用模板构造 messages 数组（[{role, content}]）
// 模板支持两条规则：
//   {{content}} 出现的位置会替换成一段 user 消息
//   模板首行若有 "system:" 前缀（我们用一行注释标识），自动拆成 system
// 模板片段（snippet）：{{> snippetId}} 形式引用其他模板
// 嵌套深度最多 5 层防止死循环
function expandSnippets(content, templates, depth = 0) {
  if (depth > 5) return content;
  return content.replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, id) => {
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) return `[snippet not found: ${id}]`;
    return expandSnippets(tpl.content, templates, depth + 1);
  });
}

export async function buildMessagesFromTemplate(templateId, vars) {
  const templates = await loadTemplates();
  const tpl = templates.find((t) => t.id === templateId);
  if (!tpl) throw new Error(`Template not found: ${templateId}`);
  // 先展开片段引用，再做变量替换
  const expanded = expandSnippets(tpl.content, templates);
  const rendered = renderTemplate(expanded, vars);

  // 简单协议：模板里如果有 ===SYSTEM=== / ===USER=== 分隔符，按标记拆分；
  // 没有就整段作为 user 消息。
  const sysMatch = rendered.split("===USER===");
  if (sysMatch.length === 2) {
    return [
      { role: "system", content: sysMatch[0].replace("===SYSTEM===", "").trim() },
      { role: "user", content: sysMatch[1].trim() },
    ];
  }
  return [{ role: "user", content: rendered }];
}

const DEFAULT_TIMEOUT_MS = 180000;

function withTimeout(promise, ms, signal, errorMsg) {
  return new Promise((resolve, reject) => {
    let finished = false;
    
    const timeout = setTimeout(() => {
      if (finished) return;
      finished = true;
      signal?.abort();
      reject(new Error(errorMsg));
    }, ms);
    
    promise.then(
      (result) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        resolve(result);
      },
      (err) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        reject(err);
      }
    );
  });
}

export async function streamChat({ provider, model, messages, temperature, maxTokens, signal, taskId }) {
  return REQUEST_QUEUE.enqueue(taskId || `stream-${Date.now()}`, (combinedSignal) =>
    withRetry(
      () =>
        withTimeout(
          provider.chat({
            model: model.id,
            messages,
            stream: true,
            temperature,
            maxTokens,
            signal: combinedSignal,
          }),
          DEFAULT_TIMEOUT_MS,
          combinedSignal,
          "请求超时（超过 3 分钟）"
        ),
      {
        maxRetries: 2,
        baseDelay: 1000,
        shouldRetry: (err) => {
          const msg = String(err?.message || err);
          return /network|timeout|5\d\d|server error/i.test(msg) && !/abort|cancel/i.test(msg);
        },
      }
    )
  );
}

export async function oneShotChat({ provider, model, messages, temperature, maxTokens, signal, taskId }) {
  return REQUEST_QUEUE.enqueue(taskId || `oneshot-${Date.now()}`, (combinedSignal) =>
    withRetry(
      () =>
        withTimeout(
          provider.chat({
            model: model.id,
            messages,
            stream: false,
            temperature,
            maxTokens,
            signal: combinedSignal,
          }),
          DEFAULT_TIMEOUT_MS,
          combinedSignal,
          "请求超时（超过 3 分钟）"
        ),
      {
        maxRetries: 2,
        baseDelay: 1000,
        shouldRetry: (err) => {
          const msg = String(err?.message || err);
          return /network|timeout|5\d\d|server error/i.test(msg) && !/abort|cancel/i.test(msg);
        },
      }
    )
  );
}

export async function visionSendImage({ provider, model, imageBlob, imageDataUrl, prompt = "", signal, taskId }) {
  if (provider && typeof provider.visionSendImage === "function") {
    return REQUEST_QUEUE.enqueue(taskId || `vision-${Date.now()}`, (combinedSignal) =>
      withRetry(
        () =>
          withTimeout(
            provider.visionSendImage({ model: model.id, imageBlob, imageDataUrl, prompt, signal: combinedSignal }),
            DEFAULT_TIMEOUT_MS,
            combinedSignal,
            "请求超时（超过 3 分钟）"
          ),
        {
          maxRetries: 2,
          baseDelay: 1000,
          shouldRetry: (err) => {
            const msg = String(err?.message || err);
            return /network|timeout|5\d\d|server error/i.test(msg) && !/abort|cancel/i.test(msg);
          },
        }
      )
    );
  }

  const content = `${prompt}\n\n${imageDataUrl || ""}`.trim();
  const messages = [{ role: "user", content }];
  return oneShotChat({ provider, model, messages, temperature: 0.0, maxTokens: 2000, signal, taskId });
}

export function abortTask(taskId) {
  REQUEST_QUEUE.abort(taskId);
}
