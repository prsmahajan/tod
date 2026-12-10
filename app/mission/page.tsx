import React from "react";
import Link from "next/link";
import Footer from "@/components/Footer";

export default function MissionPage() {
  return (
    <>
      <div className="container mx-auto px-4 pb-16 pt-32 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <header className="max-w-3xl">
            <h1 className="font-heading text-4xl font-extrabold leading-tight tracking-tight md:text-6xl">
              It started with feeding stray animals
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--color-text-secondary)] md:text-xl">
              For ten months, our founder paid for feeding stray animals out of pocket. That’s the work tod; grew out of, and it’s still what we’re here to do.
            </p>
          </header>

          <div className="mt-14 grid gap-8 border-t border-[var(--color-border)] pt-8 md:grid-cols-2 md:gap-14">
            <section>
              <h2 className="font-heading text-2xl font-bold tracking-tight">Why we opened it up</h2>
              <p className="mt-3 leading-relaxed text-[var(--color-text-secondary)]">
                Feeding is something we want to keep doing regularly. If you’d like to help, you can contribute toward food for future rounds. You can give once, give regularly, or follow along and decide later.
              </p>
            </section>
            <section>
              <h2 className="font-heading text-2xl font-bold tracking-tight">How you can follow along</h2>
              <p className="mt-3 leading-relaxed text-[var(--color-text-secondary)]">
                People who feed stray animals can share dated photos from their rounds. We review each upload before publishing it. The impact page also shows verified donations by month while we get the expense records ready to share.
              </p>
            </section>
          </div>

          <section className="mt-14 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-6 sm:p-9">
            <h2 className="font-heading text-2xl font-bold tracking-tight">Help keep the next round going</h2>
            <p className="mt-3 max-w-xl leading-relaxed text-[var(--color-text-secondary)]">
              A contribution helps us buy food for the next rounds. If you’re new here, take a look at the feeding updates first.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/support" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--color-text-primary)] px-6 text-sm font-medium text-[var(--color-bg)] hover:opacity-90">
                Donate
              </Link>
              <Link href="/impact" className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--color-border)] px-6 text-sm font-medium hover:bg-[var(--color-bg)]">
                See feeding updates
              </Link>
            </div>
          </section>
        </div>
      </div>
      <Footer />
    </>
  );
}
