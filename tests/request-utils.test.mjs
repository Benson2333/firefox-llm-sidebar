import test from "node:test";
import assert from "node:assert/strict";

import { RequestQueue, withRetry } from "../lib/request-utils.js";

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("并发上限：最多同时执行 maxConcurrent 个任务", async () => {
  const queue = new RequestQueue(2);
  const resolvers = [];
  let executing = 0;
  let maxExecuting = 0;

  const tasks = [];
  for (let i = 0; i < 5; i++) {
    tasks.push(
      queue.enqueue(`t${i}`, () => {
        executing++;
        maxExecuting = Math.max(maxExecuting, executing);
        return new Promise((resolve) => {
          resolvers.push(() => {
            executing--;
            resolve(i);
          });
        });
      })
    );
  }

  await flush();
  assert.equal(queue.active, 2, "前两个任务应立即开始");

  for (let done = 0; done < 5; done++) {
    const resolveNext = resolvers.shift();
    assert.ok(resolveNext, `第 ${done + 1} 个任务应已启动`);
    resolveNext();
    await flush();
    assert.ok(maxExecuting <= 2, "同时执行数不得超过 2");
  }

  const results = await Promise.all(tasks);
  assert.deepEqual(results, [0, 1, 2, 3, 4]);
});

test("取消排队项：立即以 AbortError reject，且任务不会执行", async () => {
  const queue = new RequestQueue(2);
  const blockers = [];

  const p1 = queue.enqueue("t1", () => new Promise((resolve) => blockers.push(resolve)));
  const p2 = queue.enqueue("t2", () => new Promise((resolve) => blockers.push(resolve)));

  let ran3 = false;
  const p3 = queue.enqueue("t3", () => {
    ran3 = true;
    return Promise.resolve("t3");
  });

  await flush();
  assert.equal(queue.active, 2);
  assert.equal(queue.queue.length, 1, "t3 应在排队中");

  queue.abort("t3");
  await assert.rejects(p3, (err) => err.name === "AbortError");
  assert.equal(ran3, false, "被取消的排队任务不应执行");

  blockers.forEach((resolve) => resolve());
  await Promise.all([p1, p2]);
  assert.equal(ran3, false);
});

test("5xx 自动重试：失败两次后成功", async () => {
  let calls = 0;
  const result = await withRetry(
    () => {
      calls++;
      if (calls < 3) throw new Error("HTTP 500 server error");
      return "ok";
    },
    { maxRetries: 2, baseDelay: 1, maxDelay: 5 }
  );

  assert.equal(calls, 3);
  assert.equal(result, "ok");
});

test("AbortError 不重试：只调用一次即失败", async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(
      () => {
        calls++;
        throw new DOMException("Aborted", "AbortError");
      },
      { maxRetries: 3, baseDelay: 1, maxDelay: 5 }
    ),
    (err) => err.name === "AbortError"
  );
  assert.equal(calls, 1);
});
