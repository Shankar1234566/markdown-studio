import test from "node:test";
import assert from "node:assert/strict";
import { ParserRule78, executeParserRule78 } from "../src/modules/module_78.js";

test("module 78 accepts valid input", () => {
  const r = new ParserRule78();
  const out = r.process({ value: 10 });
  assert.equal(out.valid, true);
  assert.equal(out.status, "ok");
});

test("module 78 rejects negative input", () => {
  const r = new ParserRule78();
  const out = r.process({ value: -5 });
  assert.equal(out.valid, false);
  assert.equal(out.status, "invalid");
});

test("module 78 computes batch stats", () => {
  const out = executeParserRule78([{ value: 5 }, { value: -1 }, { value: 12 }]);
  assert.equal(out.stats.total, 3);
  assert.equal(out.stats.passed, 2);
});