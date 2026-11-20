import type { Metadata } from "next";
import Link from "next/link";
import { getStorefront } from "@/lib/shopify/storefront";
import { InformationPage } from "@/shared/ui/information-page";
import { PolicyDocument } from "@/shared/ui/policy-document";
import { SupportContactLinks } from "@/shared/ui/support-contact-links";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How NatureMist handles personal information, orders, cookies, saved preferences and privacy requests. Read our privacy policy and website-specific details.",
  alternates: { canonical: "/privacy" },
};

export default async function PrivacyPage() {
  const { policies } = await getStorefront();
  return <InformationPage current="privacy" title="Privacy policy" description="Understand the information used when you browse, shop and contact us, and the choices available to you.">
    <PolicyDocument title="Privacy policy" body={policies.privacy?.body} policyUrl="https://checkout.naturemist.shop/policies/privacy-policy" detailsTitle="Privacy on this website" summary={<ul>
      <li><strong>Orders and support.</strong> Information you provide helps us process purchases, arrange delivery and respond to your questions.</li>
      <li><strong>Your preferences.</strong> Your bag, saved products and cookie choices use browser storage and shopping services.</li>
      <li><strong>Your choices.</strong> You can manage cookie preferences and contact us about access, corrections or deletion, subject to applicable requirements.</li>
    </ul>}>
      <h3>Shopping bag, wishlist and routine finder</h3>
      <p>Your shopping bag is connected to Shopify through a cart cookie. Wishlist selections are saved in this browser; clearing site data removes those saved selections. Routine-finder answers are used during the current session to show suggestions and are not saved as a customer profile by the finder.</p>
      <h3>Cookies and analytics</h3>
      <p>Essential storage supports shopping and remembers preferences. Where enabled, Google and Shopify analytics help us understand store activity according to your consent choices. Use <a href="#footer-cookie-settings">Cookie settings in the footer</a> to review available preferences. Disabling optional analytics does not remove the storage needed for your shopping bag.</p>
      <h3>Messages, reviews and third-party services</h3>
      <p>The <Link href="/contact">contact form</Link> prepares a draft in your email app. You choose whether to send it; completing the form alone does not send a message. Reviews submitted through our review service may be processed by Judge.me, and your review text, display name and any media you submit for publication may be visible to other visitors.</p>
      <p>Checkout, review tools and embedded media involve third-party services. Their privacy notices also explain their handling of information. You can read <a href="https://www.shopify.com/legal/privacy/consumers">Shopify’s Consumer Privacy Policy</a> for Shopify’s own processing.</p>
      <h3>Privacy questions and requests</h3>
      <p>To ask about your information or request a correction or deletion, contact <SupportContactLinks />. Describe the request and the email address associated with it. We may need to verify your identity, and some records may need to be kept for order, accounting or legal requirements.</p>
    </PolicyDocument>
  </InformationPage>;
}
