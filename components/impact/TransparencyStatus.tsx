import Link from "next/link";
import React from "react";

export default function TransparencyStatus() {
  return (
    <section id="transparency" className="scroll-mt-28 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-6 sm:p-10">
      <h2 className="max-w-2xl font-heading text-3xl font-bold tracking-tight text-[var(--color-text-primary)] md:text-4xl">
        What your support helps us do
      </h2>
      <p className="mt-4 max-w-2xl leading-relaxed text-[var(--color-text-secondary)]">
        Your contribution helps buy food for stray animals and keeps feeding rounds going. If you’re deciding whether to give, you can see what people have contributed and look through photos from the rounds.
      </p>

      <div className="mt-8 grid gap-6 md:grid-cols-2 md:gap-12">
        <div className="border-t border-[var(--color-border)] pt-5">
          <h3 className="font-heading text-lg font-bold">What you can see today</h3>
          <p className="mt-2 text-sm leading-6 text-[var(--color-text-secondary)]">
            Monthly totals show verified INR payments. Feeding records show the date and photo, along with any location or animal count the uploader shared.
          </p>
        </div>
        <div className="border-t border-[var(--color-border)] pt-5">
          <h3 className="font-heading text-lg font-bold">What we’re still working on</h3>
          <p className="mt-2 text-sm leading-6 text-[var(--color-text-secondary)]">
            We’re still getting the expense records ready to share. For now, the total tells you what came in, and the feeding photos show the work people documented.
          </p>
        </div>
      </div>

      <Link href="/support" className="mt-8 inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--color-text-primary)] px-6 text-sm font-medium text-[var(--color-bg)] hover:opacity-90">
        Help fund a feeding round
      </Link>
    </section>
  );
}
