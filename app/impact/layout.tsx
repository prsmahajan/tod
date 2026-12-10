import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/impact" },
  title: "Verified Stray Animal Feeding Updates",
  description: "Verified feeding updates and the current public reporting status for stray animal support.",
  openGraph: {
    images: ["/og-image.png"],
    title: "Feeding Updates and Community Support | The Open Draft",
    description: "Verified feeding updates and the current public reporting status for stray animal support.",
    url: "https://www.theopendraft.com/impact",
  },
};

export default function ImpactLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
