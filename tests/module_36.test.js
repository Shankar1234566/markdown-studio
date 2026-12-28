import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule36, executeParserRule36 } from "../src/modules/module_36.js";

test("module 36 accepts valid input", () => {
  const r = new ParserRule36();
  const out = r.process({ value: 4 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 36 rejects negative input", () => {
  const r = new ParserRule36();
  const out = r.process({ value: -3 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 36 computes batch stats", () => {
  const out = executeParserRule36([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});