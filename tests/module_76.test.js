import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule76, executeParserRule76 } from "../src/modules/module_76.js";

test("module 76 accepts valid input", () => {
  const r = new ParserRule76();
  const out = r.process({ value: 8 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 76 rejects negative input", () => {
  const r = new ParserRule76();
  const out = r.process({ value: -3 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 76 computes batch stats", () => {
  const out = executeParserRule76([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});