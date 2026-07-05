// lib/providers/anthropic.js
// Anthropic Messages API
// 文档：https://docs.anthropic.com/en/api/messages

export const capabilities = {
  chat: true,
  streaming: true,
  vision: true,
  tools: true,
};

export function create(cfg) {
  const baseUrl = (cfg.baseUrl || "https://api.anthropic.com").replace(/\/$/, "");
  const apiKey = cfg.apiKey || "";

  const models = (cfg.models || []).map((m) => ({
    id: m.id,
    label: m.label || m.id,
    contextWindow: m.contextWindow || 200000,
    capabilities: { vision: !!m.vision, tools: !!m.tools },
  }));

  async function listRemoteModels() {
    // Anthropic 当前没有公开的 list models 接口。
    // 给一份常用 id 让用户选。
    return [
      { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet", contextWindow: 200000, vision: true, tools: true, kind: "chat" },
      { id: "claude-3-5-sonnet-latest", label: "Claude 3.5 Sonnet", contextWindow: 200000, vision: true, tools: true, kind: "chat" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku", contextWindow: 200000, vision: true, tools: true, kind: "chat" },
      { id: "claude-3-opus-latest", label: "Claude 3 Opus", contextWindow: 200000, vision: true, tools: true, kind: "chat" },
      { id: "claude-3-sonnet-20240229", label: "Claude 3 Sonnet", contextWindow: 200000, vision: true, tools: true, kind: "chat" },
      { id: "claude-3-haiku-20240307", label: "Claude 3 Haiku", contextWindow: 200000, vision: true, tools: true, kind: "chat" },
    ];
  }

  async function chat({ model, messages, stream, temperature = 0.7, maxTokens = 4096, signal }) {
    for (const msg of messages) {
      const content = msg.content || "";
      if (/data:image\//.test(content)) {
        try {
          const m = content.match(/(data:image\/.+?;base64,[A-Za-z0-9+/=]+)/);
          const dataUrl = m ? m[1] : null;
          if (dataUrl) {
            const promptText = content.replace(dataUrl, "").trim();
            return await visionSendImage({ model, imageDataUrl: dataUrl, prompt: promptText, signal });
          }
        } catch (e) {
          console.warn('[anthropic] image upload failed, falling back to chat:', e);
          break;
        }
      }
    }

    // 拆 system：从 messages 里抠 role=system 的合并成 system 字段
    const sysMsgs = messages.filter((m) => m.role === "system");
    const userMsgs = messages.filter((m) => m.role !== "system");
    const system = sysMsgs.map((m) => m.content).join("\n\n");

    const body = {
      model,
      messages: userMsgs,
      max_tokens: maxTokens,
      temperature,
      stream,
    };
    if (system) body.system = system;

    const res = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        // 注意：浏览器侧 fetch 需要服务端允许，这里扩展 background 是特权上下文，
        // 不会触发 CORS。但用户若用自定义 baseUrl，可能需要确保 CORS。
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Anthropic ${res.status}: ${errText.slice(0, 300)}`);
    }

    if (!stream) {
      const data = await res.json();
      return {
        content: data.content?.[0]?.text || "",
        usage: data.usage,
      };
    }
    return streamFromSSE(res, signal);
  }

  async function visionSendImage({ model, imageBlob, imageDataUrl, prompt = "", signal }) {
    let imageUrl = imageDataUrl;
    if (!imageUrl && imageBlob) {
      const reader = new FileReader();
      imageUrl = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("读取图片失败"));
        reader.readAsDataURL(imageBlob);
      });
    }
    if (!imageUrl) throw new Error("no image provided");

    const match = imageUrl.match(/^data:(image\/[a-zA-Z+.-]+);base64,(.+)$/);
    if (!match) throw new Error("无效的图片数据格式");

    const mediaType = match[1];
    const base64Data = match[2];

    const content = [
      {
        type: "image",
        source: {
          type: "base64",
          media_type: mediaType,
          data: base64Data,
        },
      },
    ];
    if (prompt) {
      content.push({ type: "text", text: prompt });
    }

    const body = {
      model,
      messages: [{ role: "user", content }],
      max_tokens: 4096,
      temperature: 0.2,
      stream: false,
    };

    const res = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Anthropic ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    return {
      content: data.content?.[0]?.text || "",
      usage: data.usage,
    };
  }

  return { capabilities, models, listRemoteModels, chat, visionSendImage };
}

async function streamFromSSE(res, signal) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buf = "";
  let usage = null;

  async function* iterator() {
    try {
      while (true) {
        if (signal?.aborted) {
          reader.cancel();
          return;
        }
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) !== -1) {
          const chunk = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          for (const line of chunk.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            try {
              const obj = JSON.parse(payload);
              // event types:
              //   content_block_delta -> delta.text
              //   message_stop -> end
              if (obj.type === "content_block_delta" && obj.delta?.text) {
                yield obj.delta.text;
              }
              // 收集 usage（如果有）
              if (obj.usage) {
                usage = obj.usage;
              }
              if (obj.message?.usage) {
                usage = obj.message.usage;
              }
            } catch {
              /* ignore */
            }
          }
        }
      }
    } finally {
      try { reader.releaseLock(); } catch {}
    }
  }

  const it = iterator();
  it.usage = () => usage;
  return it;
}
