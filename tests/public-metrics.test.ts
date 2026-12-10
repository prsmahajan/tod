import assert from "node:assert/strict";
import test from "node:test";
import { reportingMonth, reportingMonthBounds, verifiedRazorpayInr } from "../lib/donations/public-month";

test("public totals use India calendar months and reject invalid filters", () => {
  const now = new Date("2026-12-31T18:35:00Z");
  assert.equal(reportingMonth(now), "2027-01");
  assert.deepEqual(reportingMonthBounds("2027-01", now), [
    "2026-12-31T18:30:00.000Z", "2027-01-31T18:30:00.000Z",
  ]);
  for (const invalid of ["2027-1", "2027-13", "2027-02", "1999-12", "2027-00"]) {
    assert.equal(reportingMonthBounds(invalid, now), null);
  }
});

test("only provider-confirmed INR captures and full refunds enter public reporting", () => {
  const payment = { currency: "INR", status: "captured", amount: 25000, created_at: 1796060000 };
  const expected = { currency: "INR", paymentDate: "2026-11-30T17:33:20.000Z" };
  assert.deepEqual(verifiedRazorpayInr(payment, 250), expected);
  assert.deepEqual(verifiedRazorpayInr({ ...payment, status: "refunded" }, 250), expected);
  assert.equal(verifiedRazorpayInr({ ...payment, currency: "USD" }, 250), null);
  assert.equal(verifiedRazorpayInr({ ...payment, status: "authorized" }, 250), null);
  assert.equal(verifiedRazorpayInr(payment, 251), null);
  assert.equal(verifiedRazorpayInr({ ...payment, created_at: null }, 250), null);
});
