import assert from "node:assert/strict";
import test from "node:test";
import { resolveApiBase } from "../src/api/baseUrl.js";

test("configured API overrides the local default", () => {
  assert.equal(resolveApiBase(" http://127.0.0.1:8002/ ", "127.0.0.1"), "http://127.0.0.1:8002");
});
test("local hostnames stay aligned with session cookies", () => {
  assert.equal(resolveApiBase(undefined, "localhost"), "http://localhost:8000");
  assert.equal(resolveApiBase(undefined, "127.0.0.1"), "http://127.0.0.1:8000");
});
test("non-local deployments use their own origin by default", () => {
  assert.equal(resolveApiBase("", "demo.example.com"), "");
});
