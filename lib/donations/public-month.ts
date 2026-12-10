const indiaCalendar = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
});

export function reportingMonth(date = new Date()) {
  const parts = indiaCalendar.formatToParts(date);
  const year = parts.find(part => part.type === "year")?.value;
  const month = parts.find(part => part.type === "month")?.value;
  return `${year}-${month}`;
}

export function reportingMonthBounds(month: string, now = new Date()) {
  if (!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(month) || month > reportingMonth(now)) return null;

  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5)) - 1;
  const indiaOffset = 330 * 60_000;
  return [
    new Date(Date.UTC(year, monthIndex, 1) - indiaOffset).toISOString(),
    new Date(Date.UTC(year, monthIndex + 1, 1) - indiaOffset).toISOString(),
  ] as const;
}

export function verifiedRazorpayInr(payment: {
  currency?: unknown;
  status?: unknown;
  amount?: unknown;
  created_at?: unknown;
}, amount: number) {
  if (
    payment.currency !== "INR" ||
    !["captured", "refunded"].includes(String(payment.status)) ||
    !Number.isSafeInteger(payment.amount) ||
    payment.amount !== Math.round(amount * 100) ||
    typeof payment.created_at !== "number" ||
    !Number.isSafeInteger(payment.created_at) ||
    payment.created_at <= 0 ||
    payment.created_at > 4_102_444_800
  ) return null;

  return { currency: "INR", paymentDate: new Date(payment.created_at * 1000).toISOString() };
}
