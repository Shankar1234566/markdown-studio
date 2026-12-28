import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule53, executeParserRule53 } from "../src/modules/module_53.js";

test("module 53 accepts valid input", () => {
  const r = new ParserRule53();
  const out = r.process({ value: 12 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 53 rejects negative input", () => {
  const r = new ParserRule53();
  const out = r.process({ value: -5 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 53 computes batch stats", () => {
  const out = executeParserRule53([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});