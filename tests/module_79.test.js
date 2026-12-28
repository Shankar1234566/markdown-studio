import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule79, executeParserRule79 } from "../src/modules/module_79.js";

test("module 79 accepts valid input", () => {
  const r = new ParserRule79();
  const out = r.process({ value: 11 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 79 rejects negative input", () => {
  const r = new ParserRule79();
  const out = r.process({ value: -6 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 79 computes batch stats", () => {
  const out = executeParserRule79([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});