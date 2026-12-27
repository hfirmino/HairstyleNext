import assert from "node:assert/strict";
import { test } from "node:test";
import { hasAvatar } from "../lib/avatars.ts";
import { findPiece } from "../lib/hair-fit.ts";
import { AGES, GENDERS, HAIRCUTS, LENGTHS } from "../lib/haircuts.ts";

test("cada corte tem um id único", () => {
  assert.equal(new Set(HAIRCUTS.map((cut) => cut.id)).size, HAIRCUTS.length);
});

test("cada corte tem um avatar", () => {
  assert.deepEqual(HAIRCUTS.filter((cut) => !hasAvatar(cut.id)), []);
});

test("os cortes para crianças funcionam sem enviar a fotografia", () => {
  assert.deepEqual(HAIRCUTS.filter((cut) => cut.ages.includes("crianca") && !findPiece(cut.id)), []);
});

test("há pelo menos três cortes em cada combinação de filtros, e dois para crianças", () => {
  for (const gender of GENDERS) {
    for (const length of LENGTHS) {
      for (const age of AGES) {
        const found = HAIRCUTS.filter(
          (cut) => cut.gender === gender.id && cut.length === length.id && cut.ages.includes(age.id),
        );
        assert.ok(found.length >= (age.id === "crianca" ? 2 : 3), `${gender.id}, ${length.id}, ${age.id}: ${found.length}`);
      }
    }
  }
});
