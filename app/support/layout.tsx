import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/support" },
  title: "Support Stray Animal Feeding",
  description: "Donate in INR to support stray animal feeding in India. Give once, choose weekly or monthly support, or enter a custom amount without creating an account.",
  openGraph: {
    images: ["/og-image.png"],
    title: "Support | The Open Draft",
    description: "Contribute without creating an account and see approved stray animal feeding updates.",
    url: "https://www.theopendraft.com/support",
  },
};

export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
