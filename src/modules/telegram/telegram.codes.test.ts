import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type ButtonAction, decodeButton, encodeButton } from "./telegram.codes";

const cuid = "cmj1abcd2000008l45xyz9qrs";

describe("button codes", () => {
  const actions: ButtonAction[] = [
    { type: "SNOOZE", index: 2 },
    { type: "HIDE_ELECTRICITY" },
    { type: "SENT", target: { kind: "RENT_REMINDER", tenancyId: cuid, month: "2026-12" } },
    { type: "SENT", target: { kind: "ELECTRICITY_NEW", billId: cuid } },
    { type: "PALLI_BIDYUT_PAID", billId: cuid },
    { type: "TO_LET_POSTED", tenancyId: cuid },
  ];

  it("reads back every button exactly as it was written", () => {
    for (const action of actions) {
      assert.deepEqual(decodeButton(encodeButton(action)), action);
    }
  });

  it("stays within Telegram's 64-byte limit", () => {
    for (const action of actions) {
      assert.ok(Buffer.byteLength(encodeButton(action)) <= 64);
    }
  });

  it("ignores anything that is not one of ours", () => {
    for (const data of ["", "snz:9", "snt:XX:abc", "snt:RF:abc", "snt:EN:abc:2026-12", "pbp:a b", "tlp:", "hello"]) {
      assert.equal(decodeButton(data), null, data);
    }
  });
});
