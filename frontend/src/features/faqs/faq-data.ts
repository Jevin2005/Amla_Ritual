export const faqCategories = [
  { id: "all", label: "All questions" },
  { id: "botanicals", label: "Our botanicals" },
  { id: "care-areas", label: "Choosing your care" },
  { id: "preparation", label: "Preparation & storage" },
  { id: "orders", label: "Orders & delivery" },
  { id: "privacy", label: "Privacy & support" },
] as const;

export type FaqCategory = (typeof faqCategories)[number]["id"];
export type FaqItem = {
  id: string;
  category: Exclude<FaqCategory, "all">;
  question: string;
  answer: string;
  links?: { label: string; href: string }[];
};

export const faqItems: FaqItem[] = [
  {
    id: "current-collection", category: "botanicals",
    question: "Which botanicals does NatureMist offer?",
    answer: "Our collection includes Amla, Reetha, Shikakai, Hibiscus, Bhringraj and Indigo powders, together with sets of these jars. Each botanical has a different role. The individual product page shows its ingredient, pack details, price and current availability.",
    links: [{ label: "Explore the current collection", href: "/shop" }],
  },
  {
    id: "botanical-sets", category: "botanicals",
    question: "What is included in a botanical set?",
    answer: "A set brings together the individual jars listed on its product page. Check that listing for the exact products, quantities and pack sizes. Buying a set does not mean all of its powders should be mixed together; follow the directions for each product.",
    links: [{ label: "Browse botanical sets", href: "/combos" }],
  },
  {
    id: "ingredient-information", category: "botanicals",
    question: "Where can I check ingredients, sourcing or testing information?",
    answer: "Start with the product listing and the label on your jar. For a specific sourcing, batch or testing question, contact our care team with the product name and any batch details shown on the pack. Certification or testing information should be checked for the particular product you are buying.",
    links: [{ label: "Ask about a product", href: "/contact" }],
  },
  {
    id: "choose-product", category: "care-areas",
    question: "How do I choose between a hair wash, a hair pack and botanical colour?",
    answer: "Reetha and Shikakai are listed for herbal hair washing. Amla, Hibiscus and Bhringraj are listed for hair packs, while Indigo is listed for hair colouring. Use the herb guide to understand these roles, then check the exact product directions before choosing your routine.",
    links: [{ label: "Read the hair care guide", href: "/botanicals/hair" }, { label: "Explore botanical colour", href: "/botanicals/colour" }],
  },
  {
    id: "skin-body-use", category: "care-areas",
    question: "Can I use these powders on my face or body?",
    answer: "The current product listings describe hair uses. Our skin and body guides explain wider ingredient traditions and research, including studies of extracts and formulated products. Those studies do not establish face or body directions for the raw powders sold here. Check the intended use on your product label or ask our care team before using it in a different way.",
    links: [{ label: "Skin ingredient guide", href: "/botanicals/skin" }, { label: "Body ingredient guide", href: "/botanicals/body" }],
  },
  {
    id: "heritage-and-claims", category: "care-areas",
    question: "What does Ayurvedic heritage mean for these products?",
    answer: "It describes the botanical traditions behind the ingredients and our educational guides. Heritage alone does not establish a medical benefit. The store does not diagnose or treat hair, scalp or skin conditions; our product information explains intended cosmetic uses and preparation.",
    links: [{ label: "Meet the botanicals", href: "/botanicals" }],
  },
  {
    id: "powder-preparation", category: "preparation",
    question: "How should I prepare my botanical powder?",
    answer: "Follow the directions for the exact product and its intended application. A cleansing powder, a hair pack and a colour powder may use different amounts, mixers and application times. Follow any patch or strand testing instructions on the label. If a direction is missing or unclear, contact us before using the product.",
    links: [{ label: "Get product support", href: "/contact" }],
  },
  {
    id: "mixing-powders", category: "preparation",
    question: "Can I combine powders or add kitchen ingredients?",
    answer: "Use a combination only when the directions for those products support it. There is no single ratio, mixer or application time that applies to every botanical. A collection of jars or an ingredient research article is not a preparation recipe.",
  },
  {
    id: "storage-expiry", category: "preparation",
    question: "How do I store an opened jar and check its expiry?",
    answer: "Follow the storage instructions and date information printed on the pack. Keep dry powder sealed away from moisture and use a clean, dry spoon. Prepare only the amount needed and follow the product directions for any wet preparation. Contact us if the date or label is unreadable.",
  },
  {
    id: "checkout-payments", category: "orders",
    question: "Which payment methods can I use?",
    answer: "Your shopping bag continues to Shopify checkout. The payment methods available for your order are shown there, along with the final total, delivery charges, applicable taxes and any accepted discounts. Check those details before completing payment.",
    links: [{ label: "Read the store terms", href: "/terms" }],
  },
  {
    id: "delivery-cost-time", category: "orders",
    question: "How much is delivery, and when will my order arrive?",
    answer: "Available delivery options and charges are shown at checkout for your address. Read our Shipping & Returns page for the store's shipping information, and use your order updates for shipment details. Delivery arrangements can depend on the destination and the chosen service.",
    links: [{ label: "Shipping & returns", href: "/shipping-returns" }],
  },
  {
    id: "track-order", category: "orders",
    question: "How can I track my order?",
    answer: "Open Track an order and enter your order number, such as #9999. Select Verify email with Shopify and use your checkout email. You will return here to see your order. Older tracking links still work. Contact our care team if you need help.",
    links: [{ label: "Track an order", href: "/track-order" }],
  },
  {
    id: "change-order", category: "orders",
    question: "Can I change my address or cancel an order?",
    answer: "Contact us as soon as possible with your order reference and the change you need. We will check the order's status and the options available under the store policy. Sending a request does not by itself confirm a change or cancellation.",
    links: [{ label: "Contact the care team", href: "/contact" }],
  },
  {
    id: "returns-order-issues", category: "orders",
    question: "What if an item is damaged, incorrect or needs to be returned?",
    answer: "Contact the care team with your order reference, the item involved and a description of the issue. Photos of the item and packaging can help us understand what happened. Return eligibility, the process and any refund conditions are set out on our Shipping & Returns page.",
    links: [{ label: "Read the return information", href: "/shipping-returns" }, { label: "Get order support", href: "/contact" }],
  },
  {
    id: "cookie-preferences", category: "privacy",
    question: "Where can I change my cookie preferences?",
    answer: "Use Cookie settings in the website footer to reopen the privacy controls. Our Privacy Policy explains how information is used and how to contact us about it. If the preference controls do not load, refresh the page and try again.",
    links: [{ label: "Read the privacy policy", href: "/privacy" }],
  },
  {
    id: "wishlist-browser", category: "privacy",
    question: "Will my saved products appear on another device?",
    answer: "The wishlist is saved in this browser. It is not an account-based list that automatically follows you to another device or browser. Clearing your browser's site data may remove saved items.",
    links: [{ label: "View your wishlist", href: "/wishlist" }],
  },
  {
    id: "contact-team", category: "privacy",
    question: "How do I contact NatureMist?",
    answer: "Use the email or phone details on our Contact page for product and order support. The contact form prepares an email draft in your email app; you must send that draft yourself. For an order question, include the order reference. Never send card details, banking passwords or a one-time password.",
    links: [{ label: "Contact NatureMist", href: "/contact" }],
  },
];

export function filterFaqs(query: string, category: FaqCategory) {
  const search = query.trim().replace(/\s+/g, " ").toLowerCase();
  return faqItems.filter((faq) =>
    (category === "all" || faq.category === category) &&
    (!search || `${faq.question} ${faq.answer}`.toLowerCase().includes(search)),
  );
}
