import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule10, executeParserRule10 } from "../src/modules/module_10.js";

test("module 10 accepts valid input", () => {
  const r = new ParserRule10();
  const out = r.process({ value: 5 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 10 rejects negative input", () => {
  const r = new ParserRule10();
  const out = r.process({ value: -2 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 10 computes batch stats", () => {
  const out = executeParserRule10([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});