import assert from "node:assert/strict";
import { test } from "node:test";
import { AGES, GENDERS, HAIRCUTS, LENGTHS } from "../lib/haircuts.ts";

test("cada corte tem um id único", () => {
  assert.equal(new Set(HAIRCUTS.map((cut) => cut.id)).size, HAIRCUTS.length);
});

test("há pelo menos três cortes em cada combinação de filtros", () => {
  for (const gender of GENDERS) {
    for (const length of LENGTHS) {
      for (const age of AGES) {
        const found = HAIRCUTS.filter(
          (cut) => cut.gender === gender.id && cut.length === length.id && cut.ages.includes(age.id),
        );
        assert.ok(found.length >= 3, `${gender.id}, ${length.id}, ${age.id}: ${found.length}`);
      }
    }
  }
});
