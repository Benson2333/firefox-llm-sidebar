# LLM 侧边栏

> Firefox sidebar extension — summarize / translate / chat with any LLM, directly from the page you're reading.

[![License: MPL-2.0](https://img.shields.io/badge/License-MPL_2.0-brightgreen.svg)](https://opensource.org/licenses/MPL-2.0)
[![Firefox](https://img.shields.io/badge/Firefox-142%2B-orange)](https://www.mozilla.org/firefox/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json)
[![Version](https://img.shields.io/badge/Version-0.4.0-blue)](https://github.com/Benson2333/firefox-llm-sidebar/releases)

> **Privacy-first**: No analytics, no telemetry, no remote code. All data stays in your browser.

---

## ✨ Features

- **📑 Summarize** the current page (Alt+Shift+S) — one-click TL;DR, supports long articles
- **🌐 Translate** selected text or whole page (Alt+Shift+T) — bilingual output optional
- **💬 Chat** with the active LLM, optionally with page context pre-loaded; keeps the current session when you close the sidebar
- **⏹ Stop / ↻ Regenerate** — cancel any running task, retry the last answer, copy any message
- **📄 Page context chip** — see which page is attached (and how many characters) before you ask
- **⚡ Quick starters** — summarize, extract key points, translate, or explain selection from the empty chat state
- **🔍 Selection & page actions** — explain / translate / discuss the highlighted text, or summarize / translate the whole page from the right-click menu
- **⚖️ Multi-model compare** — run 2-4 models side-by-side on the same input
- **🖼 Vision** — right-click an image → "Identify with LLM 侧边栏" (supports OpenAI, Anthropic, Gemini, Ollama)
- **📂 History** — every result is saved locally (IndexedDB), searchable, exportable as Markdown
- **🧩 Prompt templates** — pre-defined + custom, supports snippet composition
- **🌙 Auto-summarize** on matching domains (e.g. auto-summarize every GitHub issue you visit)
- **🛡 Error reporting** — comprehensive diagnostics with error codes and unique error IDs
- **🎨 Themes** — Dark / Light / Sepia, follows system preference
- **⌨️ Keyboard shortcuts** — fully rebindable in `about:addons`
- **⏱️ Request timeout** — 3-minute timeout for all LLM requests
- **🔄 Auto retry** — automatic retry on network errors or server errors (exponential backoff)

---

## 🧠 Supported LLM Providers

Built-in adapters for:

| Provider | API Style | Models | Notes |
|----------|-----------|--------|-------|
| **OpenAI** | `/v1/chat/completions` | gpt-4o, gpt-4-turbo, gpt-3.5-turbo, o1, o3, … | Official + any OpenAI-compatible proxy |
| **DeepSeek** | OpenAI-compatible | deepseek-chat, deepseek-reasoner, deepseek-coder | 64K context, very cheap |
| **Anthropic** | `/v1/messages` | claude-3.5-sonnet, claude-3-opus, … | Requires CORS-enabled proxy |
| **Google Gemini** | `/v1beta/models` | gemini-1.5-pro, gemini-1.5-flash, … | Requires CORS-enabled proxy |
| **Ollama** | `/api/chat` | Any local model | Runs `ollama serve` locally, supports vision |
| **OpenAI-compatible** | Generic | Any | Kimi, 通义千问, 智谱 GLM, OpenRouter, etc. |
| **Custom** | User-defined | Any | Point to any base URL |

> **Bring your own API key.** Stored locally, never sent to any third party.

### Connect to Trae or a local gateway

Trae IDE is a model **client** — as of 2026-12 it does not expose a public browser-callable API, so the extension cannot sign in to Trae directly. If you already run an OpenAI-compatible gateway on your machine, point the extension at it:

| Gateway | Base URL preset |
|---|---|
| LiteLLM | `http://127.0.0.1:4000/v1` |
| one-api / New API | `http://127.0.0.1:3000/v1` |
| LM Studio | `http://127.0.0.1:1234/v1` |
| Ollama | `http://127.0.0.1:11434` |

In **Settings → Models → Add Provider**, pick the gateway preset (or "自定义 (OpenAI 兼容)"), fill in the base URL and model id, then set it as active. Community gateways that wrap Trae/free model stations into `/v1` also work the same way, but their stability and terms of service are your responsibility.

---

## 📦 Installation

### From Mozilla Add-ons

Visit the [LLM 侧边栏 AMO page](https://addons.mozilla.org/zh-CN/firefox/addon/llm-%E4%BE%A7%E8%BE%B9%E6%A0%8F/) and click "Add to Firefox".

### From GitHub Releases

1. Download the latest XPI from [Releases](https://github.com/Benson2333/firefox-llm-sidebar/releases)
2. Open Firefox → `about:addons`
3. Click the gear icon → "Install Add-on From File..."
4. Select the downloaded XPI file

> **Note**: Since this is an unsigned extension, you may need to set `xpinstall.signatures.required` to `false` in `about:config`.

### From source (developer mode)

1. Clone this repository
2. Open `about:debugging` in Firefox
3. Click **This Firefox** → **Load Temporary Add-on…**
4. Select `manifest.json`

Temporary add-ons work for the current session; reload after Firefox restart.

---

## 🛠 Development

```bash
# Install web-ext (Firefox's official dev CLI)
npm install -g web-ext

# Run with auto-reload in a fresh profile
web-ext run --source-dir=. --keep-profile-changes

# Lint (catches AMO-policy violations)
web-ext lint --source-dir=.

# Run unit tests (node:test)
npm test

# Build unsigned .xpi (for self-install via about:config)
web-ext build --source-dir=. --artifacts-dir=./dist

# Verify build (checks for missing files)
powershell -ExecutionPolicy Bypass -File scripts\verify-build.ps1
```

### Project structure

```
firefox-llm-sidebar/
├── manifest.json          # MV3 manifest
├── background/            # background event page
│   └── background.js
├── content/               # content scripts (runs in page)
│   └── content.js
├── sidebar/               # the sidebar UI (HTML + JS)
│   ├── sidebar.html
│   ├── sidebar.css
│   └── sidebar.js
├── options/               # settings page
│   ├── options.html
│   ├── options.css
│   └── options.js
├── lib/                   # shared modules
│   ├── error-reporter.js  # unified error capture + dedup + classification
│   ├── extractor.js       # page text extraction
│   ├── llm-client.js      # LLM API client
│   ├── storage.js         # IndexedDB wrapper (settings / history / diagnostics)
│   ├── stream-renderer.js # streaming Markdown render
│   ├── request-utils.js   # request queue, timeout, retry utilities
│   └── providers/         # LLM provider adapters
│       ├── openai_compat.js
│       ├── anthropic.js
│       ├── anthropic_compat.js
│       ├── gemini.js
│       └── ollama.js
├── vendor/                # vendored dependencies (marked, DOMPurify)
│   ├── marked.esm.js
│   └── purify.es.mjs
├── scripts/               # utility scripts
│   └── verify-build.ps1   # build verification script
└── icons/                 # extension icons
```

### Code style

- No build step — the extension is pure ES modules
- All `innerHTML` with user-provided content must go through DOMPurify
- All async browser API calls should go through `safeBrowser()` (auto-reports failures)
- Every code change must pass `node parse-all.mjs` (acorn static check) before packaging
- Use `DOMParser` instead of direct `innerHTML` assignments for security

---

## 🤝 Contributing

PRs welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

- File bugs / feature requests in [Issues](../../issues)
- For security issues, see [SECURITY.md](SECURITY.md) (private disclosure)

---

## 🔒 Privacy

Read the full [PRIVACY.md](PRIVACY.md) (also embedded in AMO submission).

**TL;DR**:
- No analytics, no telemetry, no tracking pixels
- No remote code (extension never downloads or executes external scripts)
- All user data (API keys, history, settings, diagnostics) stored in your local browser
- API keys sent **only** to the LLM provider you configured
- Page content sent **only** to the LLM provider when you explicitly request a summary/translate/chat
- Open source: [PRIVACY.md](PRIVACY.md) code is auditable on GitHub

---

## 📄 License

[Mozilla Public License 2.0](LICENSE)

Copyright © 2025 WhiteBenson

---

## 🙏 Acknowledgments

- [marked](https://github.com/markedjs/marked) — Markdown parser
- [DOMPurify](https://github.com/cure53/DOMPurify) — XSS sanitizer for rendered Markdown

---

## 📝 Changelog

### v0.4.0
- Streaming is on by default for new installs; settings copy updated
- Added stop button, chat copy / regenerate, page context chip with attached-character count
- Added quick starters for the empty chat state and a "discuss selected text" shortcut (`Alt+Shift+D`)
- Added "discuss selected text" context menu and summary/translate regenerate
- Added local OpenAI-compatible gateway presets (LiteLLM, one-api/New API, LM Studio)
- Restored chat and history messages now render Markdown; fixed the summary "ask in chat" button not appearing

### v0.3.6
- Fix innerHTML security warnings in DOMPurify and stream-renderer.js
- Add build verification script (`scripts/verify-build.ps1`)
- Add task-optimizer skill

### v0.3.5
- Fix innerHTML security warning in stream-renderer.js

### v0.3.4
- Add error codes and unique error IDs
- Add task optimizer skill

### v0.3.3
- Fix missing `vendor/purify.es.mjs` and `lib/stream-renderer.js` in XPI package

### v0.3.2
- Fix missing `lib/stream-renderer.js` in XPI package

### v0.3.1
- Fix vision capabilities across all providers
- Fix streaming usage data handling
- Fix chat history restoration
- Add request timeout control
- Add error recovery mechanism