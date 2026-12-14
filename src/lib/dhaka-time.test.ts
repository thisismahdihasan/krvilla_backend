import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dhakaDateTimeText, dhakaMoment, hourInDhaka, thisMonthInDhaka, todayInDhaka } from "./dhaka-time";

describe("todayInDhaka", () => {
  it("is already the next day in Dhaka at 19:00 UTC", () => {
    assert.equal(todayInDhaka(new Date("2026-12-31T19:00:00Z")), "2027-01-01");
  });

  it("is the same day in Dhaka in the UTC morning", () => {
    assert.equal(todayInDhaka(new Date("2026-12-13T08:00:00Z")), "2026-12-13");
  });
});

describe("thisMonthInDhaka", () => {
  it("moves to the new month at midnight in Dhaka", () => {
    assert.equal(thisMonthInDhaka(new Date("2026-11-30T18:30:00Z")), "2026-12");
  });
});

describe("hourInDhaka", () => {
  it("is six hours ahead of UTC", () => {
    assert.equal(hourInDhaka(new Date("2026-12-14T03:30:00Z")), 9);
    assert.equal(hourInDhaka(new Date("2026-12-14T18:00:00Z")), 0);
  });
});

describe("dhakaMoment", () => {
  it("is the moment a Dhaka clock shows that hour", () => {
    assert.equal(dhakaMoment("2026-12-14", 16).toISOString(), "2026-12-14T10:00:00.000Z");
    assert.equal(dhakaMoment("2026-12-15", 2).toISOString(), "2026-12-14T20:00:00.000Z");
  });
});

describe("dhakaDateTimeText", () => {
  it("shows the Dhaka date and 12-hour time", () => {
    assert.equal(dhakaDateTimeText(new Date("2026-12-14T17:45:00Z")), "14 Dec 2026, 11:45 pm");
  });

  it("moves to the next day after 18:00 UTC", () => {
    assert.equal(dhakaDateTimeText(new Date("2026-12-31T18:05:00Z")), "1 Jan 2027, 12:05 am");
  });
});
