import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/impact" },
  title: "Verified Stray Animal Feeding Updates",
  description: "Browse verified stray animal feeding photos and explore monthly INR donation totals on tod;.",
  openGraph: {
    images: ["/og-image.png"],
    title: "Feeding Updates and Monthly Donations | tod;",
    description: "Browse verified stray animal feeding photos and explore monthly INR donation totals on tod;.",
    url: "https://www.theopendraft.com/impact",
  },
};

export default function ImpactLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
