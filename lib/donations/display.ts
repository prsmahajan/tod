export function formatContribution(amount: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 0 }).format(amount);
}

export function formatContributionTotals(totals: Record<string, number>) {
  const amounts = Object.entries(totals).sort(([left], [right]) => {
    if (left === 'INR') return -1;
    if (right === 'INR') return 1;
    return left.localeCompare(right);
  });
  return amounts.length ? amounts.map(([currency, amount]) => formatContribution(amount, currency)).join(' · ') : formatContribution(0);
}

export function contributionStatus(payment: { status: string; amount: number; refundedAmount?: number }) {
  if (!payment.refundedAmount) return payment.status === 'success' ? 'Paid' : payment.status;
  return payment.refundedAmount >= payment.amount ? 'Refunded' : 'Partially refunded';
}
