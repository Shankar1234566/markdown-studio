import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule6, executeParserRule6 } from "../src/modules/module_6.js";

test("module 6 accepts valid input", () => {
  const r = new ParserRule6();
  const out = r.process({ value: 10 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 6 rejects negative input", () => {
  const r = new ParserRule6();
  const out = r.process({ value: -3 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 6 computes batch stats", () => {
  const out = executeParserRule6([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});