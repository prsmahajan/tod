import { Metadata } from "next"

export const metadata: Metadata = {
  alternates: { canonical: "/mission" },
  title: "Our Story - Ten Months of Stray Animal Feeding",
  description: "How ten months of personally funded stray animal feeding led to tod; and how you can follow the rounds or help keep them going.",
}

export default function MissionLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
