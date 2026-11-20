import type { Metadata } from "next";
import { FaqsPage } from "@/features/faqs/faqs-page";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description:
    "Find answers about NatureMist’s botanical powders, product uses, preparation, delivery, returns, cookie preferences and customer support.",
  alternates: { canonical: "/faqs" },
};

export default function FaqsRoute() {
  return <FaqsPage />;
}
