"use client";

import { contributionStatus, formatContribution, formatContributionTotals } from '@/lib/donations/display';
import { Spinner } from '@/components/ui/spinner';
import LoadingSpinner from '@/components/LoadingSpinner';
import React, { useEffect, useState } from 'react';
import { useAuth } from '@/lib/neon/auth';
import { databases, DATABASE_ID, COLLECTIONS } from '@/lib/neon/client';
import { Query } from '@/lib/neon/client';
import type { Transaction } from '@/lib/neon/types';

export default function ContributionsPage() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'one-time' | 'subscription'>('all');
  const [summary, setSummary] = useState({
    total: 0, successfulAmounts: {} as Record<string, number>, successfulCount: 0,
  });
  const [cursor, setCursor] = useState<string | undefined>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const email = user?.email;
    if (!email) return;
    let current = true;

    const fetchTransactions = async () => {
      setLoading(true);
      setError(false);
      const queries = [Query.equal('userEmail', email), Query.orderDesc('$createdAt')];
      if (filter !== 'all') queries.push(Query.equal('type', filter));
      if (cursor) queries.push(Query.cursorAfter(cursor));

      try {
        const response = await databases.listDocuments(DATABASE_ID, COLLECTIONS.TRANSACTIONS, queries);
        if (!current) return;
        setTransactions(previous => cursor
          ? [...previous, ...response.documents.filter((item: Transaction) => !previous.some(row => row.$id === item.$id))]
          : response.documents);
        setSummary({
          total: response.total,
          successfulAmounts: response.successfulAmounts,
          successfulCount: response.successfulCount,
        });
      } catch {
        if (current) setError(true);
      } finally {
        if (current) setLoading(false);
      }
    };

    void fetchTransactions();
    return () => { current = false; };
  }, [user?.email, filter, cursor, attempt]);

  if (loading && !cursor) {
    return <LoadingSpinner label="Loading contributions" />;
  }

  return (
    <div className="max-w-4xl">
      <h1 className="font-heading text-3xl font-bold text-[var(--color-text-primary)]">
        My Contributions
      </h1>
      <p className="mt-2 text-[var(--color-text-secondary)]">
        Track your donations and subscription payments. Ko-fi payments appear when the checkout email matches your verified account email.
      </p>

      {/* Summary Cards */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg p-6">
          <p className="text-xs text-[var(--color-text-secondary)] uppercase tracking-wider">Total after refunds</p>
          <p className="mt-2 font-heading text-3xl font-bold text-[var(--color-text-primary)]">
            {error && !cursor ? 'Unavailable' : formatContributionTotals(summary.successfulAmounts)}
          </p>
        </div>
        <div className="bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg p-6">
          <p className="text-xs text-[var(--color-text-secondary)] uppercase tracking-wider">Successful Payments</p>
          <p className="mt-2 font-heading text-3xl font-bold text-[var(--color-text-primary)]">
            {error && !cursor ? 'Unavailable' : summary.successfulCount}
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="mt-8 flex gap-2">
        {(['all', 'one-time', 'subscription'] as const).map((f) => (
          <button
            key={f}
            onClick={() => {
              if (filter === f) return;
              setLoading(true);
              setCursor(undefined);
              setTransactions([]);
              setFilter(f);
            }}
            className={`px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
              filter === f
                ? 'bg-[var(--color-text-primary)] text-[var(--color-bg)]'
                : 'bg-[var(--color-card-bg)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            {f === 'all' ? 'All' : f === 'one-time' ? 'One-time' : 'Subscriptions'}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mt-6 text-sm">
          Could not load contribution records.{' '}
          <button type="button" onClick={() => setAttempt(current => current + 1)} className="underline">Try again</button>
        </div>
      )}

      {/* Transactions List */}
      <div className="mt-6 space-y-3">
        {transactions.length > 0 ? (
          transactions.map((transaction) => (
            <div
              key={transaction.$id}
              className="flex items-center justify-between p-4 bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg"
            >
              <div className="flex items-center gap-4">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    transaction.status === 'success'
                      ? 'bg-green-500/10 text-green-600'
                      : transaction.status === 'failed'
                      ? 'bg-red-500/10 text-red-500'
                      : 'bg-yellow-500/10 text-yellow-600'
                  }`}
                >
                  {transaction.status === 'success' ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : transaction.status === 'failed' ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--color-text-primary)]">
                    {transaction.type === 'subscription' ? 'Subscription Payment' : 'One-time Donation'}
                    {(transaction.provider === 'kofi' || transaction.planType) && (
                      <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-[var(--color-bg)] text-[var(--color-text-secondary)]">
                        {transaction.provider === 'kofi' ? 'Ko-fi' : transaction.planType}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {new Date(transaction.$createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  {(transaction.razorpayPaymentId || transaction.providerPaymentId) && (
                    <p className="text-xs text-[var(--color-text-secondary)] font-mono mt-1">
                      Reference {transaction.razorpayPaymentId || transaction.providerPaymentId}
                    </p>
                  )}
                </div>
              </div>
              <div className="text-right">
                <p className={`font-heading text-lg font-bold ${
                  transaction.status === 'success'
                    ? 'text-[var(--color-text-primary)]'
                    : transaction.status === 'failed'
                    ? 'text-red-500 line-through'
                    : 'text-yellow-600'
                }`}>
                  {formatContribution(transaction.amount, transaction.currency)}
                </p>
                <p className={`text-xs capitalize ${
                  transaction.refundedAmount ? 'text-[var(--color-text-secondary)]' : transaction.status === 'success'
                    ? 'text-green-600'
                    : transaction.status === 'failed'
                    ? 'text-red-500'
                    : 'text-yellow-600'
                }`}>
                  {contributionStatus(transaction)}
                </p>
                {!!transaction.refundedAmount && (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {formatContribution(transaction.refundedAmount, transaction.currency)} returned
                  </p>
                )}
              </div>
            </div>
          ))
        ) : !error && (
          <div className="text-center py-12 bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg">
            <svg className="w-12 h-12 mx-auto text-[var(--color-text-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="mt-4 text-[var(--color-text-secondary)]">No transactions found</p>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {filter !== 'all' ? 'Try changing the filter or ' : ''}Make your first contribution to get started.
            </p>
          </div>
        )}
      </div>
      {!error && transactions.length > 0 && transactions.length < summary.total && (
        <button
          type="button"
          disabled={loading}
          aria-busy={loading}
          onClick={() => setCursor(transactions[transactions.length - 1].$id)}
          className="mt-6 min-h-11 rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm"
        >
          {loading ? <Spinner label="Loading older contributions" /> : 'Load older contributions'}
        </button>
      )}
    </div>
  );
}
