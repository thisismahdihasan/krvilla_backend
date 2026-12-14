import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { passwordChangedNotice, temporaryPasswordNotice } from "./auth.notice-text";
import { changePasswordBodySchema } from "./auth.validation";

describe("changePasswordBodySchema", () => {
  it("accepts a new password of 12 or more characters that differs from the current one", () => {
    const result = changePasswordBodySchema.safeParse({ currentPassword: "old-password-1", newPassword: "new-password-12" });
    assert.equal(result.success, true);
  });

  it("refuses a new password shorter than 12 characters", () => {
    const result = changePasswordBodySchema.safeParse({ currentPassword: "old-password-1", newPassword: "short-pass" });
    assert.equal(result.success, false);
  });

  it("refuses a new password that is the same as the current one", () => {
    const result = changePasswordBodySchema.safeParse({ currentPassword: "same-password-1", newPassword: "same-password-1" });
    assert.equal(result.success, false);
    assert.equal(result.error?.issues[0]?.message, "The new password must be different from the current one");
  });

  it("refuses a password longer than 72 characters (bcrypt reads only 72 bytes)", () => {
    const result = changePasswordBodySchema.safeParse({ currentPassword: "old-password-1", newPassword: "x".repeat(73) });
    assert.equal(result.success, false);
  });
});

describe("password notices", () => {
  const at = new Date("2026-12-14T17:45:00Z");

  it("names who changed their password and when, in Dhaka time", () => {
    const text = passwordChangedNotice({ name: "Mahdi", role: "SUPER_ADMIN" }, at);
    assert.match(text, /Mahdi \(সুপার অ্যাডমিন\) নিজের পাসওয়ার্ড বদলেছেন।/);
    assert.match(text, /সময়: 14 Dec 2026, 11:45 pm/);
  });

  it("escapes names, because Telegram reads the text as HTML", () => {
    const text = temporaryPasswordNotice({ name: "Mahdi", role: "SUPER_ADMIN" }, { name: "<b>Rahim</b>", role: "ADMIN" }, at);
    assert.match(text, /&lt;b&gt;Rahim&lt;\/b&gt;-কে/);
  });
});
