import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { SESSION_SECONDS, appPassword, createSession, isPassword, isSession } from "../lib/auth.ts";

beforeEach(() => { process.env.APP_PASSWORD = "uma-palavra-longa"; });

test("aceita só a palavra-passe certa", () => {
  assert.equal(isPassword("uma-palavra-longa"), true);
  for (const wrong of ["outra", "", undefined, 3]) assert.equal(isPassword(wrong), false);
});

test("fica fechada sem palavra-passe ou com uma curta", () => {
  for (const value of ["", "curta"]) {
    process.env.APP_PASSWORD = value;
    assert.equal(appPassword(), null);
    assert.equal(isPassword(value), false);
    assert.throws(() => createSession());
  }
});

test("a sessão expira, não pode ser alterada e cai ao mudar a palavra-passe", () => {
  const session = createSession(1000);
  assert.equal(isSession(session, 2000), true);
  assert.equal(isSession(session, 1001 + SESSION_SECONDS * 1000), false);
  const [expires, signature] = session.split(".");
  assert.equal(isSession(`${Number(expires) + 1}.${signature}`, 2000), false);
  for (const bad of [undefined, "", "abc", `${session}.x`]) assert.equal(isSession(bad, 2000), false);
  process.env.APP_PASSWORD = "outra-palavra-longa";
  assert.equal(isSession(session, 2000), false);
});
