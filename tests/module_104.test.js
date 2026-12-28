import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule104, executeParserRule104 } from "../src/modules/module_104.js";

test("module 104 accepts valid input", () => {
  const r = new ParserRule104();
  const out = r.process({ value: 9 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 104 rejects negative input", () => {
  const r = new ParserRule104();
  const out = r.process({ value: -6 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 104 computes batch stats", () => {
  const out = executeParserRule104([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});