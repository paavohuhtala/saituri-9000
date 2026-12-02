import assert from "node:assert/strict";
import { test } from "node:test";
import { centsToEurPrice, parseDecimalInput } from "./money.ts";

test("parseDecimalInput accepts both decimal separators", () => {
  assert.equal(parseDecimalInput("6,66"), 6.66);
  assert.equal(parseDecimalInput("6.66"), 6.66);
  assert.equal(parseDecimalInput(" 12 "), 12);
  assert.equal(parseDecimalInput("1,"), 1);
  assert.equal(parseDecimalInput(",5"), 0.5);
});

test("parseDecimalInput rejects anything else", () => {
  for (const value of ["", ",", "abc", "1,5x", "1,2,3", "-1", "1e3", "1 000"]) {
    assert.equal(parseDecimalInput(value), null, JSON.stringify(value));
  }
});

test("centsToEurPrice formats cents in Finnish", () => {
  assert.equal(centsToEurPrice(123456), "1234,56 €");
  assert.equal(centsToEurPrice(5), "0,05 €");
  assert.equal(centsToEurPrice(-250), "− 2,50 €");
});
