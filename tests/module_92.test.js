import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule92, executeParserRule92 } from "../src/modules/module_92.js";

test("module 92 accepts valid input", () => {
  const r = new ParserRule92();
  const out = r.process({ value: 6 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 92 rejects negative input", () => {
  const r = new ParserRule92();
  const out = r.process({ value: -4 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 92 computes batch stats", () => {
  const out = executeParserRule92([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});