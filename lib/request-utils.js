// lib/request-utils.js
// 请求队列控制和错误恢复机制（全仓唯一实现，llm-client 从这里复用）

function createAbortError() {
  if (typeof DOMException === "function") {
    return new DOMException("Aborted", "AbortError");
  }
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

export class RequestQueue {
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
    const idx = this.queue.findIndex((item) => item.taskId === taskId);
    if (idx !== -1) {
      const [item] = this.queue.splice(idx, 1);
      item.reject(createAbortError());
    }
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

export async function withRetry(fn, opts = {}) {
  const {
    maxRetries = 3,
    baseDelay = 1000,
    maxDelay = 15000,
    shouldRetry = (err) => {
      const msg = String(err?.message || err);
      if (err?.name === "AbortError" || /abort|cancel/i.test(msg)) return false;
      return /network|timeout|5\d\d|server error|rate limit|429/i.test(msg);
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

export const REQUEST_QUEUE = new RequestQueue(2);
