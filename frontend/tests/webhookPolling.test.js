import assert from "node:assert/strict";
import test from "node:test";
import { startWebhookPolling } from "../src/api/webhookPolling.js";

const flush = () => new Promise((resolve) => setImmediate(resolve));

function clock() {
  let pending;
  return {
    schedule(fn, delay) {
      assert.equal(delay, 15_000);
      pending = fn;
      return 1;
    },
    cancel() { pending = undefined; },
    next() { const fn = pending; pending = undefined; assert.ok(fn); return fn(); },
    waiting() { return Boolean(pending); },
  };
}

test("empty feed is distinct from a failed refresh and recovers on the next poll", async () => {
  const timer = clock();
  const states = [];
  let calls = 0;
  const stop = startWebhookPolling(async () => {
    calls++;
    if (calls === 1) return [];
    if (calls === 2) throw new Error("Offline");
    return [{ id: 7 }];
  }, (state) => states.push(state), timer);
  await flush();
  await timer.next();
  await timer.next();
  assert.deepEqual(states, [
    { kind: "loaded", events: [] }, { kind: "error" }, { kind: "loaded", events: [{ id: 7 }] },
  ]);
  stop();
  assert.equal(timer.waiting(), false);
});

test("401 signals sign-in and stops polling", async () => {
  const timer = clock();
  const states = [];
  startWebhookPolling(async () => { throw { response: { status: 401 } }; },
    (state) => states.push(state), timer);
  await flush();
  assert.deepEqual(states, [{ kind: "signed-out" }]);
  assert.equal(timer.waiting(), false);
});

test("stopping aborts an in-flight request and ignores its later result", async () => {
  const timer = clock();
  const states = [];
  let finish, signal;
  const stop = startWebhookPolling((value) => {
    signal = value;
    return new Promise((resolve) => { finish = resolve; });
  }, (state) => states.push(state), timer);
  assert.equal(timer.waiting(), false);
  stop();
  assert.equal(signal.aborted, true);
  finish([{ id: 5 }]);
  await flush();
  assert.deepEqual(states, []);
  assert.equal(timer.waiting(), false);
});
