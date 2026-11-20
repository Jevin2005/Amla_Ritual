import type { Metadata } from "next";
import Link from "next/link";
import { getStorefront } from "@/lib/shopify/storefront";
import { InformationPage } from "@/shared/ui/information-page";
import { PolicyDocument } from "@/shared/ui/policy-document";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Read NatureMist’s store terms for ordering, pricing, delivery, returns, website use and customer support, with guidance for our botanical products.",
  alternates: { canonical: "/terms" },
};

export default async function TermsPage() {
  const { policies } = await getStorefront();
  return <InformationPage current="terms" title="Terms of service" description="Clear information about shopping with NatureMist, using this website and understanding our botanical product guidance.">
    <PolicyDocument title="Terms of service" body={policies.terms?.body} policyUrl="https://checkout.naturemist.shop/policies/terms-of-service" detailsTitle="Shopping with NatureMist" summary={<ul>
      <li><strong>Review your order.</strong> Check the product, pack size, quantity, delivery details and final checkout total before paying.</li>
      <li><strong>Know the policies.</strong> Order acceptance, delivery, cancellations and returns follow the published store policies and applicable consumer rights.</li>
      <li><strong>Use product-specific directions.</strong> Botanical ingredient guides help you learn; the exact product label explains its intended use.</li>
    </ul>}>
      <h3>Our current botanical range</h3>
      <p>NatureMist offers Amla, Reetha, Shikakai, Hibiscus, Bhringraj and Indigo powders, individually and in sets. Refer to the current product listing for ingredients, plant part, size, price and availability. A set of jars does not by itself specify a mixing recipe.</p>
      <h3>Product use and ingredient information</h3>
      <p>Follow the directions and precautions for the product you purchase. Our <Link href="/botanicals">herb guides</Link> distinguish current product uses from wider ingredient traditions and research. Skin and body research does not establish a face or body application for a powder listed for hair use. Our educational content is not a diagnosis or treatment recommendation.</p>
      <h3>Checkout, delivery and after-order help</h3>
      <p>Your shopping bag continues to Shopify checkout, where the available payment methods, shipping options, discounts and applicable taxes are shown. Review the <Link href="/shipping-returns">Shipping & Returns policy</Link> before ordering. You can <Link href="/track-order">track an order</Link> or <Link href="/contact">contact customer care</Link> with your order reference for help.</p>
      <p>The full terms below explain the purchase agreement, website use, third-party services and your responsibilities. Nothing in this overview removes rights that cannot be excluded under applicable law.</p>
    </PolicyDocument>
  </InformationPage>;
}
