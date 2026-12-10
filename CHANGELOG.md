# Changelog

All notable changes to **LLM 侧边栏** are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versioning: [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Planned
- Cloud sync (optional, end-to-end encrypted, opt-in)
- Firefox for Android support
- i18n (zh-CN, en-US)

## [0.4.0] - 2026-12-10

### Added
- 侧边栏顶部「停止生成」按钮：可一键中止当前所有进行中的总结 / 翻译 / 对话任务
- 聊天消息支持「复制」与「重新生成最后一条回答」
- 聊天工具栏显示当前页面标识（标题），并显示实际附带的字数；提取结果 60 秒内复用，连续提问更快
- 聊天空态新增快捷入口：总结本页、提取要点、翻译本页、解释选中
- 新增「讨论选中文本」快捷键（默认 `Alt+Shift+D`）
- 关闭再打开 sidebar 时恢复本次浏览器会话内的聊天记录（`storage.session`）
- 右键菜单新增「用 Sidebar AI 讨论选中文本」，选中内容会填入对话输入框
- 右键菜单新增「总结此页」「翻译此页」，无需先打开侧边栏
- 总结 / 翻译结果支持「重新生成」（复用上次模板）
- 新增本地 OpenAI 兼容网关预设：LiteLLM、one-api / New API、LM Studio

### Changed
- 新安装默认开启流式输出（已有用户的设置保持不变）；设置页文案同步调整
- 多模型对比任务不再重复接管结果区 sink
- 恢复的聊天记录 / 历史对话改为 Markdown 渲染，与流式输出观感一致；「复制」仍取原始文本

### Fixed
- 修复同步 sink 包装丢失 `showFollowupButton` / `showCopyButton` 选项，导致「用对话追问」按钮不出现
- 渲染器初始化失败时会回调 `onError`，不再静默吞掉错误

## [0.3.7] - 2026-12-10

### Fixed
- 取消排队中的请求时，`RequestQueue.abort()` 现在会以 `AbortError` reject 对应的 Promise，不再永久挂起
- `abort` 消息不再被后台主分发器当作未知类型并回发 `unknown msg type: abort`；新增 `abort` case 调用 `abortTask()`
- 默认重试规则不再重试 `AbortError` / abort / cancel，仅对 network / timeout / 5xx / 429 生效

### Changed
- 请求控制层收敛：`RequestQueue` 与 `withRetry` 只保留在 `lib/request-utils.js`，`lib/llm-client.js` 改为复用，删除重复实现
- 构建脚本不再错误排除 `lib/stream-renderer.js` 与 `vendor/purify.es.mjs`（此前 `npm run build` 产物缺少这两个文件）

### Added
- `tests/request-utils.test.mjs`（4 个 `node:test` 用例）与 `npm test`
- CI 增加单元测试步骤；构建忽略 `tests/**`

## [0.3.1]–[0.3.6] 补记 - 2026-07-05

> 此前条目缺失，以下为摘要；完整说明见 GitHub Releases。

- **0.3.1**：视觉能力修复、流式 usage 修复、聊天历史恢复、非流式取消、超时/重试/并发控制、Provider 缓存
- **0.3.2 / 0.3.3**：修复 XPI 缺失 `lib/stream-renderer.js` 与 `vendor/purify.es.mjs`
- **0.3.4 / 0.3.5**：错误码与唯一错误 ID、`innerHTML` 安全警告修复
- **0.3.6**：全部 `innerHTML` 改为 `DOMParser`、`scripts/verify-build.ps1`、任务优化器 Skill

## [0.2.0] - 2026-06-17

### Changed
- **Renamed**: "LLM 侧边栏" (was "LLM Sidebar" / "Sidebar AI") — 更适合中文用户
- **New icon**: 青绿渐变聊天气泡 + 大写 "S" 字母
- **Version bump**: 0.1.0 → 0.2.0 (manifest version)

## [0.1.0] - 2026-06-17

## [0.1.0] - 2026-06-17

### Added
- Initial public release
- **Summarize** current page (Alt+Shift+S)
- **Translate** selected text or whole page (Alt+Shift+T), with optional bilingual output
- **Chat** with active LLM, with optional page context
- **Selection tools**: right-click → "Explain selection" / "Translate selection"
- **Multi-model compare**: run 2-4 models side-by-side
- **History**: persisted in IndexedDB, searchable, exportable as Markdown
- **Prompt templates**: 5 built-in + unlimited custom, supports snippet composition
- **Auto-summarize** on matching domains (e.g. every GitHub issue)
- **Themes**: Dark / Light / Sepia, follows system
- **Keyboard shortcuts**: fully rebindable in `about:addons`
- **Comprehensive error reporting**:
  - Unified `reportError()` API in `lib/error-reporter.js`
  - Auto-captures `unhandledrejection` and `window.onerror`
  - Wraps `browser.*` API calls via `safeBrowser()` Proxy — no silent failures
  - Wraps `fetch` globally — network errors auto-classified
  - 9-way error classification (auth / network / ratelimit / server / timeout / extract / code / abort / unknown) with human-friendly hints
  - 60s deduplication window — repeated identical errors collapse
  - 10-item error queue with prev/next/clear-all in the notice dialog
  - Unread-error badge in the sidebar (pulsing red dot)
  - Per-error diagnostic in the Options page (filterable, exportable, testable)
  - Failed-history entries store full error context (stack, last diagnostic, provider/model)
- **Configuration import/export** (cross-device sync, API keys masked)
- **Diagnostic bundle export** — one-click JSON dump for bug reports

### Supported LLM Providers
- OpenAI (and any OpenAI-compatible: DeepSeek, Kimi, 通义千问, 智谱, OpenRouter, etc.)
- Anthropic Claude (via CORS-enabled proxy)
- Google Gemini (via CORS-enabled proxy)
- Ollama (local)
- Custom OpenAI-compatible endpoint

### Security
- All LLM API calls go through background page (privileged context) — CORS-free for users
- All rendered Markdown is sanitized with DOMPurify
- All `innerHTML` with user-supplied content goes through `escapeHtml()` / `escape()`
- No remote scripts, no eval, no `new Function()`
- No analytics, no telemetry, no tracking

[Unreleased]: https://github.com/Benson2333/firefox-llm-sidebar/compare/v0.3.7...HEAD
[0.3.7]: https://github.com/Benson2333/firefox-llm-sidebar/releases/tag/v0.3.7
[0.1.0]: https://github.com/Benson2333/firefox-llm-sidebar/releases/tag/v0.1.0
