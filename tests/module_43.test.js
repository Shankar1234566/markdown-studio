import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule43, executeParserRule43 } from "../src/modules/module_43.js";

test("module 43 accepts valid input", () => {
  const r = new ParserRule43();
  const out = r.process({ value: 11 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 43 rejects negative input", () => {
  const r = new ParserRule43();
  const out = r.process({ value: -5 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 43 computes batch stats", () => {
  const out = executeParserRule43([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});