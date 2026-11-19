import type { Metadata } from "next";
import { FaqsPage } from "@/features/faqs/faqs-page";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description:
    "Find answers about our botanical powders, hair uses, skin and body ingredient guides, product labels, preparation and orders.",
  alternates: { canonical: "/faqs" },
};

export default function FaqsRoute() {
  return <FaqsPage />;
}
