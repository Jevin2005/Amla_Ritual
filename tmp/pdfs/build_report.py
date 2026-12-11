"""Reproducible, source-reviewed NatureMist interview report. No app changes."""
import sys, json, re, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / 'python-deps'))
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, Color, white
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/pdf'
OUT.mkdir(parents=True, exist_ok=True)
PDF = OUT / 'NatureMist_Website_Technology_and_Interview_Report.pdf'
FONT = Path('C:/Windows/Fonts')
for name, fn in [('Body','segoeui.ttf'),('Bold','segoeuib.ttf'),('Italic','segoeuii.ttf'),('Display','georgia.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(FONT/fn)))
pdfmetrics.registerFontFamily('Body',normal='Body',bold='Bold',italic='Italic',boldItalic='Bold')
W,H = 595.276,841.89
M=44; CW=W-2*M
INK=HexColor('#193f34'); TEXT=HexColor('#293b35'); MUTED=HexColor('#62726b')
PAPER=HexColor('#fbfaf5'); LINE=HexColor('#dce3d9'); GREEN=HexColor('#eaf0e3'); LIME=HexColor('#c7d88b')
AMBER=HexColor('#fcf0dd'); BLUE=HexColor('#eaf0f5')
c=canvas.Canvas(str(PDF),pagesize=(W,H),pageCompression=1)
c.setTitle('NatureMist | Website Technology, Systems and Interview Guide')
c.setAuthor('Project code review | Amla_Ritual')
c.setSubject('Source-based architecture, functionality, engineering decisions and interview preparation')
page=0; y=0; sources=''; headings=[]; bottoms=[]
styles={
    'body':ParagraphStyle('body',fontName='Body',fontSize=10,leading=15,textColor=TEXT,spaceAfter=8),
    'small':ParagraphStyle('small',fontName='Body',fontSize=8.5,leading=12,textColor=MUTED),
    'table':ParagraphStyle('table',fontName='Body',fontSize=9,leading=12.7,textColor=TEXT),
    'white':ParagraphStyle('white',fontName='Body',fontSize=10,leading=15,textColor=white),
    'node':ParagraphStyle('node',fontName='Body',fontSize=9,leading=12.5,textColor=TEXT,alignment=1),
}

def para(text,x,top,width,style='body'):
    p=Paragraph(text,styles[style]); _,h=p.wrap(width,1000); p.drawOn(c,x,top-h); return h

def end():
    global y
    if not page:return
    bottoms.append((page,round(y,1)))
    if y<85:raise ValueError(f'Page {page} overlaps footer, y={y}')
    c.setStrokeColor(LINE);c.line(M,51,W-M,51)
    c.setFont('Body',7.2);c.setFillColor(MUTED)
    c.drawString(M,36,'NATUREMIST  /  ENGINEERING & INTERVIEW GUIDE')
    c.drawRightString(W-M,36,f'{page:02d}  /  33')
    if sources: para('Source evidence: '+sources,M,72,CW,'small')
    c.showPage()

def new(title,kicker,src=''):
    global page,y,sources
    end();page+=1;sources=src;headings.append((page,title))
    c.setFillColor(PAPER);c.rect(0,0,W,H,fill=1,stroke=0)
    c.setFillColor(INK);c.rect(0,H-11,W,11,fill=1,stroke=0)
    c.bookmarkPage(f'p{page}');c.addOutlineEntry(title,f'p{page}',level=0)
    c.setFont('Bold',9);c.setFillColor(MUTED);c.drawString(M,H-48,kicker.upper())
    p=Paragraph(title,ParagraphStyle('title',fontName='Display',fontSize=29,leading=34,textColor=INK))
    _,th=p.wrap(CW,100);p.drawOn(c,M,H-66-th);y=H-82-th

def p(text,style='body'):
    global y
    y-=para(text,M,y,CW,style)+9

def h(text):
    global y
    y-=7;c.setFont('Bold',12);c.setFillColor(INK);c.drawString(M,y-13,text);y-=27

def bullet(title,text):p(f'<b>{title}</b> {text}')

def box(title,text,bg=GREEN):
    global y
    ps=Paragraph(text,styles['body']);_,ph=ps.wrap(CW-30,1000);ht=ph+49
    c.setFillColor(bg);c.roundRect(M,y-ht,CW,ht,10,fill=1,stroke=0)
    c.setFont('Bold',10.5);c.setFillColor(INK);c.drawString(M+15,y-20,title)
    ps.drawOn(c,M+15,y-35-ph);y-=ht+13

def table(headers,rows,widths=None):
    global y
    widths=[CW/len(headers)]*len(headers) if widths is None else [CW*v/sum(widths) for v in widths]
    for ri,row in enumerate([headers]+rows):
        pars=[Paragraph(str(t),styles['table']) for t in row]
        hs=[pa.wrap(w-18,1000)[1] for pa,w in zip(pars,widths)]
        rh=max(hs)+17
        c.setFillColor(GREEN if ri==0 else (white if ri%2 else HexColor('#f0f3ed')))
        c.rect(M,y-rh,CW,rh,fill=1,stroke=0)
        x=M
        for pa,w,ph in zip(pars,widths,hs):pa.drawOn(c,x+9,y-8-ph);x+=w
        c.setStrokeColor(LINE);c.line(M,y-rh,W-M,y-rh);y-=rh
    y-=14

def arrow(x1,y1,x2,y2,color=INK):
    c.setStrokeColor(color);c.setFillColor(color);c.setLineWidth(1.5);c.line(x1,y1,x2,y2)
    a=math.atan2(y2-y1,x2-x1);sz=5
    path=c.beginPath();path.moveTo(x2,y2);path.lineTo(x2-sz*math.cos(a-.5),y2-sz*math.sin(a-.5));path.lineTo(x2-sz*math.cos(a+.5),y2-sz*math.sin(a+.5));path.close();c.drawPath(path,fill=1,stroke=0)

def node(x,top,w,ht,title,body,bg=GREEN):
    c.setFillColor(bg);c.setStrokeColor(LINE);c.roundRect(x,top-ht,w,ht,8,fill=1,stroke=1)
    para(f'<b>{title}</b><br/>{body}',x+10,top-12,w-20,'node')

def flow(steps):
    global y
    for i,(title,body) in enumerate(steps):
        ht=55
        node(M,y,CW,ht,f'{i+1:02d}  {title}',body)
        y-=ht
        if i<len(steps)-1:arrow(W/2,y-3,W/2,y-17);y-=22
    y-=14

def shot(path,height,caption,crop=None):
    global y
    im=Image.open(ROOT/path).convert('RGB')
    if crop:im=im.crop(crop)
    scale=min(CW/im.width,height/im.height);iw,ih=im.width*scale,im.height*scale
    c.drawImage(ImageReader(im),M+(CW-iw)/2,y-ih,iw,ih)
    y-=ih+7;p(caption,'small')

def qa(q,a):
    h(q);p(a)

# 01
new('NatureMist','Website technology & interview report','Working tree inspected 05 December 2026; see reference map on p. 33.')
p('Amla_Ritual project  |  A visual guide to the website, its code and its systems')
shot('frontend/public/og-image.jpg',270,'Brand artwork already present in the repository. It is not a screenshot of a live deployment.')
c.setFont('Display',25);c.setFillColor(INK);c.drawString(M,y-30,'Understand it. Explain it. Defend it.');y-=54
p('A source-based guide to the custom botanical commerce experience: React, Next.js, Shopify, product discovery, cart, hosted checkout, reviews, analytics, visual effects and deployment.')
box('What this report gives you','Clear explanations, architecture and process diagrams, exact module references, implementation limits, interview answers and a practical demonstration plan.')
p('<b>Review date:</b> 05 December 2026<br/><b>Scope:</b> current local working tree, including existing uncommitted changes.<br/><b>Verification:</b> 624 tests passed; lint and TypeScript checks passed. Production deployment, payment completion and live service settings were not tested.','small')

# 02
new('How to use this guide','Reading map')
p('Read the architecture first, then trace one complete customer journey. You will understand the project better by following data through the code than by memorizing library names.')
table(['Pages','What you will learn'],[
('3-5','Project identity, exact technology stack and essential concepts'),
('6-11','Architecture, source structure, routes, data models, caching and Shopify content'),
('12-19','Search, product pages, state, cart, checkout, quiz, reviews and support'),
('20-25','Analytics, visual effects, accessibility, SEO, security and deployment'),
('26-27','Verified checks, limitations and a prioritized improvement plan'),
('28-31','Project pitch, resume wording, interview questions and demo practice'),
('32-33','Glossary and source reference map')],[1,4])
h('Evidence labels used in this report')
bullet('Implemented:', 'the behavior is present in the source. This does not by itself prove it is configured or working in production.')
bullet('Conditional:', 'the implementation depends on credentials, published Shopify data, an app, browser capability or a configuration switch.')
bullet('Preview or retired:', 'a local demonstration, integration placeholder or deliberately disabled old endpoint.')
bullet('Suggested improvement:', 'engineering work to consider; it is not an existing feature or a change made for this report.')
box('Interview rule','Use first-person claims only for work you actually performed and can explain. The repository proves the implementation exists; it does not prove who wrote each part or establish revenue, traffic or performance results.')

# 03
new('What the project actually is','01 / Project overview','S01, S02, S03, S09, S12')
p('<b>NatureMist is a headless Shopify storefront.</b> Customers use a custom Next.js interface to discover botanical products. Shopify supplies commerce data and the hosted checkout. The application also contains its own server endpoints for cart access, tracking, reviews and integration support.')
box('Explain “headless” in simple words','The customer-facing website is built separately from the commerce administration system. React controls the browsing experience; Shopify controls the underlying catalog and commerce operations.')
table(['System','Current evidence'],[
('Storefront','Custom React/TypeScript components; Next.js App Router; responsive styling.'),
('Commerce backend','Shopify Storefront GraphQL for catalog/cart; Admin API access for tracking and buyer checks.'),
('Application backend','Next.js route handlers inside frontend/src/app/api; no separate backend directory found.'),
('Data storage','Shopify-managed records, browser storage and cookies. No app-owned SQL/NoSQL database implementation found.'),
('Personalization','Adaptive deterministic quiz. No trained model, LLM request or machine-learning inference in the quiz.'),
('Deployment','Standard Next.js build plus a Vinext/Vite/Cloudflare Worker build path.')],[1.3,3.7])
h('What is custom engineering here?')
p('The presentation, product mapping, search rules, recommendation branches, cart adapter, checkout validation, analytics bridge and content interpretation are application code. Shopify and Judge.me provide external capabilities that the code integrates.')
box('A strong one-sentence description','“A custom botanical ecommerce storefront built with Next.js, React and TypeScript, integrated with Shopify for catalog, cart and hosted checkout.”',BLUE)

# 04
new('The technology stack','02 / Technologies and their jobs','S01; resolved package versions inspected locally.')
table(['Technology','Version / evidence','Job in this project'],[
('Next.js','16.3.0','Routes, server rendering, metadata, caching and server endpoints.'),
('React / React DOM','19.2.8','Reusable UI components, state, effects, context and hydration.'),
('TypeScript','5.9.3 installed; ^5 declared','Types for products, cart responses, quiz answers and component props; strict mode enabled.'),
('Tailwind CSS','4.3.3 installed; ^4 declared','Utility styling, alongside CSS modules and global design tokens.'),
('Shopify Hydrogen SDK','2026.10.2','Request context, Storefront client, consent proxy and analytics helpers inside Next.js.'),
('Shopify Storefront API','2026-07 default in code','GraphQL catalog and cart operations. Configurable by environment.'),
('Judge.me','External service','Review data, widgets, badges and review submission integration.'),
('Lenis','1.3.27','Smooth scrolling with lifecycle and motion-preference handling.'),
('model-viewer / Three.js','4.2.0 / 0.182.0 declared','Optional 3D product media and WebGL-related effects.'),
('Shery.js','1.0.0-beta.0.1.8','Poster/background effects; vendor build also prepares GSAP and ControlKit.'),
('sanitize-html / htmlparser2','^2.17.7 / 12.0.0 declared','Product HTML sanitization and featured-review markup parsing.'),
('Vinext / Vite / Wrangler','1.0.0-beta.6 / 8.2.1 / 4.124.0','Alternative build and Cloudflare Worker deployment tooling.'),
('ESLint / Node test runner','^9 declared / node --test','Static code checks and existing automated tests.')],[1.4,1.35,2.65])
p('Node >=22 and npm 11.17.0 are declared. Versions describe this checkout, not a claim about the newest public release. Hydrogen is used as an SDK here; Next.js remains the application framework.','small')

# 05
new('The concepts behind the code','03 / Learn the fundamentals','S02, S03, S06; local Next.js docs and official reading links on p. 33.')
table(['Concept','Plain explanation','Concrete example here'],[
('Component','A reusable piece of UI with inputs called props.','ProductCard, CartDrawer and SiteHeader.'),
('State','Values that change while the customer interacts.','Selected variant, cart contents, open dialog and quiz answers.'),
('Context','A way to share values across many components.','StoreProvider exposes products, cart, wishlist and actions.'),
('Server Component','Runs in the server rendering environment and can read server-side data.','Root layout loads getStorefront(); product page loads product details.'),
('Client Component','Enables event handlers, effects and browser APIs.','StoreProvider, HomePage, search dialog and quiz UI.'),
('Hydration','React attaches interactive behavior to the initial rendered UI.','Saved browser state is restored after mount.'),
('Route handler','A server function handling an HTTP request.','POST /api/cart translates a validated action into Shopify GraphQL.'),
('GraphQL','A query language that requests named fields and mutations.','Catalog queries read products; cartLinesAdd changes cart lines.'),
('Type safety','Compile-time checking of expected data shapes.','ProductVariant includes price, currency, availability and options.')],[1.2,2.05,2.15])
box('Nuance interviewers often check','“use client” does not mean a component can only produce HTML in the browser. Next.js can prerender its initial UI; its JavaScript then enables interaction. TypeScript also does not validate arbitrary incoming JSON at runtime, so the API needs explicit input checks.')
p('The source includes a relatively broad client HomePage and global StoreProvider, as well as server-rendered routes. Describe the actual split rather than claiming every static section is a Server Component.')

# 06
new('The complete system map','04 / Architecture','S02, S03, S06, S07, S10, S11, S13')
p('A browser UI sits above an application server layer. Commerce and review services remain external. The Worker is an alternative hosting runtime for the same application.')
top=y
node(M,top,CW,74,'CUSTOMER BROWSER','React UI | filters | quiz | wishlist | cart drawer<br/>Local storage: wishlist, preview cart and local review entries',GREEN)
arrow(W/2,top-78,W/2,top-101)
node(M,top-105,CW,88,'NEXT.JS APPLICATION / BACKEND FOR FRONTEND','App Router pages + server components + route handlers<br/>Typed mapping | caching | input validation | secure cart cookie',BLUE)
for x in [M+77,W/2,W-M-77]:arrow(x,top-198,x,top-223)
gap=12;ww=(CW-2*gap)/3
node(M,top-228,ww,103,'SHOPIFY','Storefront GraphQL<br/>Catalog + cart<br/>Admin API<br/>Tracking / buyer checks')
node(M+ww+gap,top-228,ww,103,'JUDGE.ME','Review APIs<br/>Widgets + badges<br/>Featured reviews<br/>Pagination')
node(M+2*(ww+gap),top-228,ww,103,'ANALYTICS','Shopify analytics<br/>Optional GA4<br/>Consent and host gates<br/>Browser destinations')
node(M,top-355,CW,64,'SHOPIFY HOSTED CHECKOUT','Browser follows a validated checkout URL; payment entry and order completion happen there.',AMBER)
y=top-438
h('Three boundaries to remember')
bullet('UI boundary:', 'components render the experience; pure domain functions decide filtering, recommendation and billing presentation.')
bullet('Trust boundary:', 'browser requests are untrusted. The server validates inputs, protects private credentials and maps external responses.')
bullet('Ownership boundary:', 'Shopify is authoritative for live prices, discounts, inventory and checkout. The local preview is isolated from real purchasing.')

# 07
new('Where the systems live','05 / Repository map','S01, S02; source tree inspected directly.')
table(['Folder or file','Responsibility'],[
('frontend/src/app/','Page routes, layout, API handlers, SEO files, loading and error states.'),
('frontend/src/widgets/','Homepage sections and site-wide header/footer composition.'),
('frontend/src/features/','User capabilities: catalog, cart, checkout, rituals, reviews, search, analytics, support and wishlist.'),
('frontend/src/domain/','Product types, catalog transformations, quiz-adjacent rules, combo definitions and billing calculations.'),
('frontend/src/lib/','Shopify and Judge.me adapters, product HTML sanitization, policy parsing and site URL handling.'),
('frontend/src/shared/','Reusable hooks, media delivery, focus handling, scrolling and common UI.'),
('frontend/public/','Images, fonts, brand assets and prepared effect scripts.'),
('frontend/tests/','56 Node test files covering behavior and source-level regressions.'),
('frontend/worker/ + build/','Worker request entry point and Sites/Vite build adapter.'),
('docs/ + scripts/','Setup guides, audits, merchant schemas and maintenance/export scripts.')],[1.65,3.35])
box('Intended dependency direction','Routes compose widgets; widgets combine features; features use domain functions and shared utilities. External service details are concentrated in lib adapters. This keeps a UI change from needing to rewrite commerce integration logic.')
p('<b>Documentation drift:</b> the root workspace lists “backend”, but no backend directory is present. Older architecture prose describes a root-level single package. The current application actually lives under <b>frontend/</b>. Use the source tree in an interview, not the stale folder diagram.','small')

# 08
new('Pages and customer journeys','06 / Website route inventory','S02, S08, S14')
table(['Route','What the visitor does'],[
('/','Explore product heroes, care categories, collection, ritual finder, ingredient content, reviews, FAQs and combos.'),
('/shop','Browse the unified catalog; filter singles/combos, search, sort and check availability.'),
('/shop/[slug]','Open a product with variants, media, directions, purchase actions and reviews.'),
('/botanicals and /botanicals/[topic]','Explore hair, skin, body and colour education. Wider ingredient research is distinguished from product-use directions.'),
('/combos','Redirect to /shop?type=combos.'),
('/rituals','Permanent redirect configured to /shop; the finder exists in the current experience.'),
('/wishlist and /checkout','View browser-saved products; review bag and continue to hosted checkout.'),
('/reviews and /faqs','Browse review content and common questions.'),
('/track-order and /contact','Look up an order reference; open support contact options or an email draft.'),
('/our-story','Brand and ingredient philosophy.'),
('/shipping-returns, /privacy, /terms','Display policy documents, using Shopify policy data where available.')],[1.65,3.35])
h('Primary journey')
p('<b>Discover → filter or take quiz → product → choose variant → add to bag → review totals → Shopify checkout.</b> Supporting journeys include saving a wishlist, reading education, reviewing products and tracking fulfillment.')
p('Shared layout provides navigation, cart/search overlays and footer. Error, loading and not-found files provide route-level fallback states. Unknown products use notFound(). A web manifest is present; this alone does not establish offline/PWA functionality.','small')

# 09
new('Data models and ownership','07 / The information system','S03, S04, S06, S10')
table(['Entity','Important fields','Owner / use'],[
('Product','ID, slug, Shopify handle, botanical facts, media, collections, hero settings','Shopify data mapped into a typed application model; separate preview objects.'),
('ProductVariant','Variant ID, selected options, SKU, pricePaise, compare-at price, stock','The purchasable choice. Product ID and variant ID serve different purposes.'),
('Cart / CartItem','Line ID, variant, quantity, line costs, discounts, currency, checkout URL','Shopify-confirmed live snapshot; browser consumes normalized fields.'),
('Content / metaobject','Hero controls, posters, motion settings, menus, combo entries, reviews','Structured merchant content interpreted by the storefront.'),
('Review','Author, rating, body, product identity, media, verification indicator','Judge.me, merchant content or device-local submission path; provenance matters.'),
('QuizAnswers / outcome','Question IDs → selected options; candidate / conditional / pause / research / no-match','Transient rule-engine inputs and results; not a trained user profile.')],[1.15,2.05,2.2])
h('How the records connect')
flow([('Product → variants','A product can have multiple purchasable variants.'),('Cart → lines → variants','Each line identifies a variant and quantity, not just a product title.')])
p('Collections group products. Combos can reference products or a real combo listing. A wishlist stores product slugs in the browser. Currency values are converted to integer paise for this INR-oriented implementation; broader currencies need a minor-unit review.','small')

# 10
new('Catalog loading and caching','08 / Data flow and resilience','S03, S07; Next.js fetch documentation on p. 33.')
flow([('Read configuration','Store domain + public/private Storefront token determine whether Shopify is configured.'),('Load independent data','Promise.allSettled runs catalog, collections, site content and shop/policy loads concurrently.'),('Page through Shopify results','Cursor pagination loads the catalog; product details also load variant and media pages.'),('Normalize → render','Map API data into typed Product objects, sort collection order and pass props to the UI.')])
table(['Mechanism','Observed behavior'],[
('React cache()','Memoizes getStorefront and getStorefrontProduct calls within server rendering context; separate from persistent fetch caching.'),
('Timed fetch caching','Catalog/collections/shop typically revalidate after 300 seconds; site content/review metaobjects use 120 seconds.'),
('Webhook invalidation','Signed webhook immediately expires the shopify-storefront tag.'),
('Unconfigured preview','Built-in preview catalog is returned when domain/token configuration is absent.'),
('Connected failure','Non-strict mode can return an empty live catalog; it does not silently sell preview products. Strict runtime mode throws on failures/missing policies.')],[1.35,3.65])
p('Strict validation is relaxed during production build. A successful build therefore does not prove live services are healthy. Judge.me uses separate cache tags; the Shopify webhook shown does not invalidate those tags.','small')

# 11
new('Shopify as commerce and CMS','09 / Merchant-controlled content','S03, S04, S15')
p('Shopify is used for more than checkout. The code treats it as a structured source for product information and selected editorial settings. The frontend controls how those fields become layouts and interactions.')
table(['Merchant-managed data','Website effect'],[
('Products and variants','Titles, handles, prices, options, availability, images and product media.'),
('Product metafields','Botanical information, benefits, directions, FAQ content, sorting and hero configuration.'),
('Files / media references','Hero posters, backgrounds and optional GLB model assets.'),
('storefront_content/main','Site content settings including posters, announcement and visual controls.'),
('Combo metaobjects','Curated combinations, product references, display content and enabled state.'),
('Navigation and policies','Mapped website menu destinations and customer policy text.'),
('Review metaobjects','Merchant-authored review/video content in addition to the Judge.me integration.')],[1.6,3.4])
h('Metafield versus metaobject')
p('In this code, a metafield adds a named piece of information to an existing resource such as a product. A metaobject groups several named fields into a reusable content record, such as a whole combo or site-content configuration.')
box('Good interview example','“The merchant can change product facts and selected homepage settings in Shopify. My frontend adapter maps those values into typed data, and the components render a controlled design.”')
p('<b>Limits:</b> not every string is merchant-controlled. Static FAQ/editorial copy and explicit product-ID mappings remain in the repository. New product types can require schema and code updates. Setup scripts and schema files are maintenance utilities, not customer-facing admin screens.','small')

# 12
new('Search and product discovery','10 / Catalog functionality','S04, S05, S08')
p('The project has two related discovery paths: a global search dialog and a filterable unified collection. Their matching logic differs, so avoid calling the whole system a full-text search engine.')
table(['Path','How it works'],[
('Global product search','GET /api/search/catalog returns a compact current catalog. Text is normalized for accents, punctuation and color/colour spelling.'),
('Matching and ranking','Every query token must appear in the product search terms. Exact/prefix/name matches get higher scores; original order breaks ties.'),
('Collection filters','Filter all/individual/combos, ritual goal, step, collection, combo size and availability. Sort curated order, price or name.'),
('Mixed catalog assembly','Deduplicate product IDs/slugs and combo IDs, then interleave two singles with one combo while retaining overflow.'),
('Combo correctness','A goal/step/collection filter must describe the same member product. Pricing checks preserve known currencies and distinguish unavailable totals.')],[1.4,3.6])
box('Example you can explain','For a query such as “amla powder”, both normalized words must be present. A product whose name exactly matches scores above a product that matches only descriptive metadata. The algorithm is deterministic and runs over loaded product records.')
h('Tradeoff and scaling')
p('Local filtering is simple and responsive for a modest catalog. The global search scans records and sorts matches; a substantially larger catalog would benefit from indexed or server-side search. There is no evidence of Algolia, Elasticsearch, vector search or semantic AI search.')
p('The search route sends Cache-Control: no-store and loads products independently of the layout. Upstream catalog caching is still its own concern; no-store on a response is not proof that every underlying source is uncached.','small')

# 13
new('Product pages and merchandising','11 / Product-detail experience','S04, S08, S10, S14')
p('The dynamic product route loads current detail data for a handle/slug and returns a branded 404 when no product resolves. It combines product information, merchant media, variant selection and review data.')
table(['Capability','Implementation explanation'],[
('Identity and description','Product name, botanical facts and merchant-authored HTML; HTML passes through sanitizeProductDescription before rendering.'),
('Gallery and optional model','Product images and optional 3D media are chosen from that product’s own records.'),
('Variant-aware purchase','The selected variant supplies price, stock, image and options. Quantity is constrained in the UI.'),
('Actions','Add to bag, buy-now path through checkout, and browser-local wishlist.'),
('Education','Directions, use guidance, safety information, FAQs and related product discovery.'),
('Review integration','Judge.me summary/widget data plus merchant review content and a custom review UI.'),
('Metadata','Product title/description, canonical URL and Product JSON-LD, including offer/review information where the code supplies it.')],[1.4,3.6])
h('Combos are not automatically discounts')
p('A visual pairing can resolve to several real products or a Shopify combo listing. The website can present totals, but live discount eligibility and final checkout pricing remain Shopify responsibilities. Do not claim every displayed bundle is a backend subscription or a special pricing engine.')
box('A useful engineering distinction','A product ID identifies the catalog item. A variant ID identifies the purchasable choice. A cart line ID identifies one line already inside a cart. Using the wrong identifier causes incorrect updates even when product names look right.')

# 14
new('State, persistence and hydration','12 / StoreProvider','S06, S10')
table(['State category','Location','Lifetime / purpose'],[
('Product/content props','Server → StoreProvider','Initial shared data used by UI components.'),
('Cart snapshot','React state + refs','Current totals, items, warnings and busy state.'),
('Live cart identity','HTTP-only cookie','naturemist_shopify_cart; 14-day configured max age; secure in production.'),
('Preview cart','localStorage','naturemist-cart-v1; local demonstration data only.'),
('Wishlist','localStorage','naturemist-wishlist-v1; device/browser-specific saved slugs.'),
('Dialogs / announcements','React state','Cart/search open state, errors and accessible status feedback.'),
('Quiz answers','Feature state','Current adaptive questionnaire; no account profile integration.'),
('Local reviews','localStorage','Separate per-product/all-review keys in custom submission flow.')],[1.35,1.35,2.3])
h('Why state is restored after mount')
p('The server cannot read localStorage. Reading it during server rendering would fail or create different initial UI between server and browser. The provider begins with predictable state, then restores saved data and fetches the live cart in an effect.')
h('How overlapping updates are controlled')
p('beginOperation uses a ref as an immediate busy lock and increments a mutation revision. A second mutation is rejected while an operation is active. Committed server snapshots update the UI. This is a serialized, guarded mutation pattern, not a queue that accepts every click.')
box('Context tradeoff','Context avoids passing cart and wishlist props through every layer. As the shared provider grows, separating domains or subscribing to smaller slices can reduce unnecessary rerenders. Redux is not required by this implementation.')

# 15
new('Add to bag: end-to-end','13 / Cart sequence','S06, S07')
flow([('Customer clicks Add','Product/variant and quantity reach StoreProvider; a busy guard prevents overlapping operations.'),('Browser → POST /api/cart','Send an action and merchandise lines; /api/cart re-exports the Shopify cart handler.'),('Server validates the request','Check JSON shape, line IDs, quantities and payload size; read cart identity from the cookie.'),('Server → Shopify mutation','Create a cart if needed, or add/update/remove lines, apply discounts or update buyer identity.'),('Normalize and respond','Return authoritative items, totals, warnings and user errors; refresh the secure cookie.'),('UI confirms the result','Commit the response, announce success/errors and track confirmed changes when analytics is permitted.')])
p('<b>Important limits:</b> cart body limit is 64 KiB, at most 100 lines per mutation request, and server quantity validation allows up to 250. The customer UI/checkout normally caps a line at 12 or available stock. Those are distinct layers of validation.','small')
p('Cart responses use private, no-store headers. The complete cart ID stays in the HTTP-only cookie; analytics gets a stripped public identifier without its key. User errors and warnings are preserved instead of treating every HTTP success as a successful mutation.','small')

# 16
new('Billing and secure checkout','14 / Money and payment boundary','S06, S07, S09')
p('The app presents a bag summary and then transfers the buyer to Shopify. It does not collect card details or process a payment through an active Razorpay endpoint.')
table(['Stage','What the source does'],[
('Represent money','Convert Shopify decimal amounts to integer paise. Format using Intl.NumberFormat with the cart currency.'),
('Calculate visible savings','Use selected-variant compare-at values, line totals and discount allocations; avoid borrowing another variant’s price.'),
('Refresh before leaving','Retrieve the latest cart and reject empty, unavailable or invalid-quantity items.'),
('Detect changed conditions','Compare line identity, quantity, availability, prices, discounts, currency and cart totals with the previous snapshot.'),
('Validate destination','Require HTTPS, an allowed hostname and checkout/cart path. Reject embedded credentials, explicit ports and unexpected destinations.'),
('Handoff','Keep Shopify URL tokens/query parameters intact and navigate using window.location.assign.')],[1.35,3.65])
box('Illustrative arithmetic - not current catalog pricing','Two units at INR 200 each produce a merchandise subtotal of INR 400. If their compare-at value is INR 250 each, sale savings are INR 100. A separate INR 40 applicable discount makes merchandise payable INR 360. Shipping/final checkout adjustments remain a separate concern.')
h('Failure behavior')
p('A changed cart asks the customer to review it before continuing. Preview mode blocks checkout. Duplicate submissions are guarded. Old /api/order, /api/shopify/order and Razorpay create/verify routes return HTTP 410 through retiredCheckoutResponse.')
p('The billing helper assumes tax-inclusive merchandise pricing and two-decimal minor units. Treat that as a documented business assumption to validate when expanding markets.','small')

# 17
new('The adaptive ritual finder','15 / Rules, not machine learning','S12')
p('The active finder imports guided-quiz.ts. The older two-question recommendRitual helper still exists, but it is not a complete description of the current adaptive flow.')
flow([('Choose a goal','Hair cleansing, hair packs, scalp care, botanical colour, skin/body research or combined interests.'),('Ask only relevant questions','Branch into current condition, ingredient reactions, hair history, routine size or colour-method checks.'),('Return an explicit outcome','Candidate, conditional, review, guidance, pause, no-match or research.'),('Resolve against the current catalog','Match approved product identity, ingredient text, directions and purchasable availability; do not replace a missing role with an arbitrary product.')])
h('A branch you can explain')
p('An ordinary cleansing path can choose Reetha for oil/buildup or Shikakai for a traditional wash. A floral hair-pack preference can lead to Hibiscus. The colour path can return no-match for lighter/blonde or copper goals; it has separate history and method checks.')
p('setQuizAnswer validates selected option values, handles exclusive answers and clears downstream answers when an earlier choice changes. That prevents answers from an old branch contaminating a new result.')
box('The engineering achievement','“I used an explicit decision flow with typed outcomes and catalog validation. It is testable and explainable. A result is a cosmetic product-discovery suggestion, not a diagnosis or an AI prediction.”')
p('Live candidate resolution uses a fixed verified product-ID map. That improves identity control but makes merchant migrations and new candidate products require maintenance.','small')

# 18
new('Reviews and social proof','16 / Judge.me integration','S10; existing working-tree review changes included.')
table(['Surface','Implementation'],[
('Product reviews','Server-side Judge.me review summaries and widget content; custom review display and pagination helpers.'),
('All reviews','/api/reviews/all validates page/type, loads the external review page and returns errors when unavailable.'),
('Homepage featured reviews','Read selected carousel IDs, resolve them against published review pages in small batches, preserve selection order and return at most eight.'),
('Loading behavior','Homepage passes a server-rendered reviews section through Suspense to HomePage. The feature can load independently.'),
('Media','Photo/video review UI, modal viewers and merchant video-review content.'),
('Custom submission','Buyer check, attempted direct Judge.me POST, then a locally created review and localStorage persistence.')],[1.4,3.6])
h('Important implementation limits')
p('The custom submission does not check response.ok on the Judge.me POST before creating a local success record. Its local photos/video are not included in that text-review POST. Local success therefore does not prove publication or durable media upload.')
p('Buyer verification contains unconditional QA email exceptions and checks only a limited order page. It does not prove ownership of the submitted email. These are concrete hardening needs; do not describe this as strong verified-buyer authentication.')
box('How to describe it honestly','“I integrated review retrieval, widgets, featured selection and custom review UI. The local submission path still needs stronger verification and confirmed external persistence.”',AMBER)
p('Review-generation scripts and CSV files are also present. Their generated records do not establish real customers, sales or genuine purchase verification. The provenance of externally published reviews was not audited for this report.','small')

# 19
new('Tracking, support and forms','17 / Customer support systems','S11, S13')
table(['Feature','Actual behavior','Boundary'],[
('Order tracking','POST /api/track-order aliases the Shopify handler; numeric reference is used for direct Admin order lookup.','Requires server credentials. This is implemented, despite older README wording.'),
('Tracking display','Returns order items, totals, status, fulfillment milestones and a carrier link.','Milestones are derived from Shopify order/fulfillment data, not a live courier event feed.'),
('Contact form','Builds a mailto link and opens the visitor’s email client.','Opening a draft is not confirmed email delivery or a ticket-system integration.'),
('Newsletter','Validates a minimal email shape, clears it and shows a preview message.','No subscription backend or email-provider delivery exists in that form.'),
('Customer accounts','No implemented account/login/order-history flow found.','A wishlist is browser-local, not account-synchronized.')],[1.15,2.1,2.15])
h('Order access and authentication')
p('admin-auth.ts can obtain and cache a client-credentials Admin token or use a configured token. Renewal occurs before expiry. Store domain validation constrains the Admin host. These are server integration credentials, not authentication for the customer visiting the tracking page.')
box('Specific tracking concern','The handler accepts 10-16 digit references even though its message describes a 13-digit Tracking ID. It does not require an ownership check. A long numeric order ID is not a replacement for authorization; add a signed tracking link or customer verification plus rate limiting.',AMBER)
p('Both tracking and buyer verification hard-code Admin REST API version 2024-01. That pin is separate from the Storefront 2026-07 setting and should be reviewed and tested during API maintenance.','small')

# 20
new('Analytics and consent','18 / Measuring the journey','S13')
flow([('Configuration gate','Master enable switch, valid allowed hosts, live Shopify source and optional destination settings.'),('Consent gate','Shopify customerPrivacy state determines whether analytics processing is allowed.'),('Sanitize and normalize','Construct approved item fields; clean URLs/search inputs; exclude buyer identity and cart secrets.'),('Deliver per destination','Shopify analytics bus and optional GA4 receive permitted events; delivery state helps avoid duplicates.')])
table(['Event group','Examples and meaning'],[
('Discovery','page_view, view_item_list, view_item, select_item and search.'),
('Cart','add_to_cart and remove_from_cart based on confirmed changes; view_cart for drawer/checkout views.'),
('Checkout boundary','checkout_handoff records leaving for checkout. It is not a purchase or proof the checkout opened successfully.'),
('Completion ownership','Code/docs assign checkout and purchase reporting to the Shopify Google & YouTube integration. Installation and event receipt were not verified.')],[1.35,3.65])
p('The old custom checkout pixel in docs/analytics is explicitly marked superseded and not installed. Do not present it as a second active purchase tracker. Analytics failures are caught so measurement does not break shopping.','small')
box('Interview explanation','“Consent and destination readiness are independent. The implementation tracks delivery per destination so one successful GA4 send does not hide a Shopify destination that becomes ready later.”')

# 21
new('Animation, media and performance','19 / Visual engineering','S16, S02, S03')
table(['System','Technique','Why it matters'],[
('Product hero','Merchant settings, product-owned media, slide/pointer/scroll behavior and CSS modules.','A distinctive product experience with configurable content.'),
('3D products','Lazy import of model-viewer, WebGL capability checks and poster fallbacks.','A 3D library is not loaded simply because a static card exists.'),
('Shery effects','Prepared original vendor files and bundled poster/background runtimes; isolated frame documents.','Keeps effect dependencies and lifecycle behavior localized.'),
('Smooth scrolling','Lenis plus central scrolling helpers and requestAnimationFrame management.','Coordinates navigation, modal locking and reduced motion.'),
('Viewport scheduling','IntersectionObserver, page visibility and deferred-media hooks.','Limits work for off-screen or inactive content.'),
('Image delivery','next/image wrapper, Shopify CDN restrictions, responsive image behavior and Worker optimization path.','Controls transfer size and loading behavior.'),
('Payload discipline','Global provider keeps a small media/variant subset; details load separately.','Reduces duplicated catalog detail sent to every route.')],[1.2,2.05,2.15])
box('Performance is a measurement, not a library name','These are performance techniques observed in code. No fresh Lighthouse, Web Vitals, bundle-size or field-performance numbers were measured for this report. Avoid claiming a 90+ score or a percentage improvement without a reproducible measurement.')
p('Shery prepares a vendor Three.js distribution from its own dependency tree as well as the top-level Three.js package. Do not assume every visual effect runs the same Three.js build. Prepared GSAP files are an effect dependency, not proof GSAP drives every animation.','small')

# 22
new('Responsive design and access','20 / User experience','S16, S17; archived image evidence listed on p. 33.')
top=y
im=Image.open(ROOT/'output/unified-collection/filters-viewport-390.png').convert('RGB')
iw=155;ih=iw*im.height/im.width
c.drawImage(ImageReader(im),M,top-ih,iw,ih)
rx=M+174;rw=CW-174
texts=[
('<b>Responsive layouts</b>','Tailwind breakpoints and CSS modules adapt cards, navigation, filters and purchase controls. The code uses several breakpoints, not one universal mobile width.'),
('<b>Keyboard interaction</b>','Focus-management hooks support dialogs; Escape, focus restoration, scroll locking and visible focus styling are part of the implementation.'),
('<b>Semantic feedback</b>','Labels, headings, live regions, disabled/busy controls and accessible action names communicate state changes.'),
('<b>Motion preferences</b>','Reduced-motion hooks/styles and visibility checks provide alternatives to continuous animation.')]
yy=top
for title,body in texts:yy-=para(title+'<br/>'+body,rx,yy,rw)+17
y=min(top-ih,yy)-13
p('Archived mobile collection screenshot from output/unified-collection. It illustrates responsive design work already in the repository; it is not a screenshot captured from the current deployment.','small')
box('What still needs practical validation','Implementation hooks are not a formal accessibility certification. Demonstrate keyboard-only navigation, zoom/reflow, screen-reader announcements, touch targets and real device behavior before claiming conformance.')
p('A visually polished product also needs failure and empty states. Catalog loading, empty search, unavailable stock, cart errors, and reduced-capability media fallbacks are part of the user experience, not merely backend concerns.')

# 23
new('SEO and content discoverability','21 / Metadata system','S02, S08, S14')
table(['Layer','What is present'],[
('Global metadata','Brand title template, description, metadata base, Open Graph and Twitter image metadata.'),
('Product metadata','Dynamic product title/description and canonical product URL.'),
('Structured data','Organization and WebSite schema in layout; Product schema with Offer and conditional rating/review content on product pages.'),
('Sitemap','Static marketing/education routes plus catalog-derived product URLs and product image references.'),
('Robots rules','Disallow checkout, wishlist, tracking and API paths; allow public storefront content.'),
('Supporting assets','Manifest, icons, favicon and social preview images.'),
('Policy rendering','Shopify policy records feed dedicated policy-document components; local presentation handles structure and fallback content.')],[1.45,3.55])
h('What server rendering contributes')
p('Product and page information can be included in the server-rendered response, making the initial document useful before all interactive JavaScript finishes loading. Metadata and structured data make the content easier for consumers to interpret; they do not guarantee ranking or search rich results.')
box('Correct an outdated claim','The README says product structured data omits offers and ratings. Current product-page code includes an Offer and conditionally adds review data. Validate the actual output and its data provenance rather than repeating the earlier description.',AMBER)
p('Robots rules control crawler preferences; they are not access control. Private data must be protected by server authorization. A canonical link also does not automatically solve every possible duplicate URL or legacy-handle issue.')

# 24
new('Security: protections and gaps','22 / Trust boundaries','S07, S09, S10, S11, S13, S14')
table(['Observed protection','What it addresses'],[
('HTTP-only cart cookie','Keeps the complete cart identifier out of JavaScript-accessible localStorage; Secure in production and SameSite=Lax.'),
('Input and body limits','Cart JSON/quantity/ID validation and 64 KiB cap; webhook body cap of 2 MiB.'),
('Signed webhooks','HMAC-SHA256 over the raw body and byte comparison before cache invalidation.'),
('Checkout URL allowlist','Rejects unexpected hosts/schemes/paths before leaving the storefront.'),
('HTML sanitization','Restricts merchant description markup, attributes, schemes and style values.'),
('Response headers','nosniff, frame DENY, referrer policy and restrictive permissions policy.'),
('Consent proxy','Rejects cross-site requests, strips sensitive auth headers and uses a tokenless public client.')],[1.55,3.45])
h('Gaps grounded in this review')
p('Tracking lacks customer ownership verification. Buyer verification trusts entered email and contains test-account bypasses. The review submission can show local success after a failed external response. No application-level rate limiter was found in those handlers.')
p('The cart handler does not show the explicit origin check used by the consent proxy. Validate CSRF protections in the complete hosting/browser configuration. Private credential handling also depends on trusted ingress overwriting forwarded headers; the code comments explicitly assume this.')
box('How to discuss security','Explain which threat each control addresses and acknowledge its limit. An HTTP-only cookie is one control, not proof that the entire application is secure. This was a code review, not a penetration test.',AMBER)

# 25
new('Build, deploy and operate','23 / Runtime architecture','S01, S15, S18')
table(['Path','Commands from repository root','Output / role'],[
('Development','npm.cmd run dev','Next.js development server; predev prepares Shery assets.'),
('Native production','npm.cmd run build<br/>npm.cmd run start','Next.js build and server runtime.'),
('Sites/Worker build','npm.cmd run build:site<br/>npm.cmd run preview:site','Vinext compiles the application for the alternative runtime.'),
('Compatibility gate','npm.cmd run check:site --workspace=frontend','Vinext check plus Sites build; no matching root script exists.'),
('Full repository gate','npm.cmd run check','Lint, types, native build and Sites compatibility/build through frontend.')],[1.2,2.15,2.05])
h('How the Worker handles a request')
p('frontend/worker/index.ts intercepts /_vinext/image for image transformation using ASSETS and IMAGES bindings. Other requests go to the Vinext App Router handler. The Vite configuration includes the Cloudflare plugin and nodejs_compat.')
h('Configuration groups')
p('<b>Commerce:</b> Shopify domain, Storefront token/version, market context, strict mode and checkout host.<br/><b>Server integrations:</b> webhook secret and Admin credentials.<br/><b>Public integration switches:</b> Judge.me settings, analytics flags, allowed hosts and optional GA4 ID.<br/><b>Site identity:</b> SITE_URL for canonical metadata.')
box('Do not invent infrastructure','D1 and R2 bindings are null in the checked frontend hosting configuration. No application database, Redis, message queue, Docker stack or Kubernetes setup was found. The Worker is a hosting entry point, not evidence of a separate microservice architecture.')
p('Actual deployed host, secrets, webhook subscriptions, merchant app settings and CI/CD automation were not verified. The native build and Worker build require separate validation; passing TypeScript does not prove runtime compatibility.','small')

# 26
new('What was actually verified','24 / Quality evidence','S19; local command logs generated during this report.')
table(['Check','Result','Meaning'],[
('Node test suite','624 passed / 0 failed<br/>56 test files','Executed: node --test tests/*.test.mjs from frontend.'),
('ESLint','Passed','Executed npm.cmd run lint from root; no reported lint findings.'),
('TypeScript / route types','Passed','Executed npm.cmd run typecheck; Next route type generation and tsc --noEmit completed.'),
('Production builds','Not executed in this review','No fresh native/Sites build success claim.'),
('Live transaction and integrations','Not executed','No checkout payment, order, tracking-owner verification or analytics event receipt was tested.'),
('Visual report quality','Rendered and inspected separately','The report pages are visually checked before delivery; archived app screenshots are identified as such.')],[1.5,1.3,2.6])
h('What the tests cover')
p('Examples include catalog mapping, live/preview separation, variant pricing, cart normalization, checkout URL checks, quiz branches, review pagination, search matching, consent/analytics behavior and motion/layout source constraints.')
p('The suite mixes pure-function tests, mocked integration behavior and source-structure assertions. Passing 624 tests is meaningful regression evidence, but it is not equivalent to 624 browser journeys or a percentage of code coverage.')
box('Use this exact validation wording','“In the reviewed checkout, the existing 624-test suite, lint and TypeScript checks passed. I would separately demonstrate the full browser checkout path and external service receipt before calling the release fully verified.”')
p('Historical output/ and artifacts/ folders contain earlier browser checks and images. Their existence is not evidence that the current deployment was retested on the review date.','small')

# 27
new('Limitations and next steps','25 / Engineering maturity','S01, S03, S10, S11, S12, S13, S18')
table(['Priority','Observed limitation','Suggested next step'],[
('1 / Access control','Order tracking uses an ID without an ownership check; review verification has QA bypasses.','Use signed/authenticated access, remove production test bypasses, add throttling and abuse monitoring.'),
('1 / Review integrity','External submission result is not confirmed before local success; media remains local.','Check provider responses and persist uploads; show pending/error states until confirmation.'),
('2 / API maintenance','Admin REST 2024-01 pin differs from modern Storefront integration.','Plan and test an appropriate Admin API migration and permissions review.'),
('2 / Buyer coverage','Verification examines only one limited order page and accepts client-provided product descriptors.','Use authoritative product identity and a complete, bounded lookup with verified customer ownership.'),
('2 / Release confidence','No fresh production build or live end-to-end transaction in this review.','Run both build paths and a controlled checkout, webhook, tracking and analytics test.'),
('3 / Maintainability','Large provider/adapter modules and fixed quiz product-ID mappings.','Separate cohesive responsibilities and version merchant configuration carefully.'),
('3 / Incomplete functions','Newsletter is a preview; accounts are absent; contact opens email drafts.','Connect real services only when product scope requires them.'),
('3 / Documentation','README/architecture disagree with current code on paths, tests, quiz, tracking and analytics.','Refresh the project overview and define a repeatable release checklist.')],[.8,2.1,2.5])
box('Turn a limitation into a thoughtful answer','State the existing behavior, why it can fail, the impact and the next design step. Avoid presenting a proposed improvement as something already implemented.')

# 28
new('Your interview introduction','26 / Pitch and resume','All examples are templates; personalize ownership and outcomes.')
h('A 30-second introduction')
box('Project pitch','“NatureMist is a custom ecommerce storefront for botanical care products. It uses Next.js, React and TypeScript, with Shopify for product data, cart and hosted checkout. It includes catalog filtering, variant-aware purchase controls, an adaptive rule-based ritual finder, reviews and consent-aware analytics. The architecture separates UI features, domain rules and external service adapters.”')
h('A two-minute explanation structure')
bullet('Problem:', 'customers need a clear way to discover botanicals, understand use guidance and purchase the correct variant.')
bullet('Design:', 'a custom frontend provides the visual experience while Shopify supplies commerce records and checkout. This avoids building a payment/order platform from scratch.')
bullet('Technical depth:', 'explain catalog normalization, variant IDs, secure cart persistence, authoritative cart totals and validation before checkout.')
bullet('Distinctive feature:', 'demonstrate the adaptive quiz, including how changing an answer resets later branches and unavailable products are excluded.')
bullet('Verification and limits:', 'mention the passing checks, then explain one concrete next improvement such as stronger tracking authorization.')
h('Resume bullet templates')
p('• Developed a responsive Next.js/React storefront integrated with Shopify Storefront GraphQL for catalog, cart and hosted checkout.<br/><br/>• Implemented typed catalog filtering and an adaptive, rule-based product finder with explicit outcome and availability checks.<br/><br/>• Built variant-aware cart interactions, guarded checkout handoff and consent-aware ecommerce analytics integration.')
p('Only retain bullets matching your personal contribution. Do not add fabricated sales, conversion increases, user counts, performance percentages or responsibility for vendor-owned payment processing.','small')

# 29
new('Interview questions: foundations','27 / Practice clear explanations','S01-S09')
qa('1. Why Next.js instead of only React?','React provides the component model. This project uses Next.js for route structure, server-side data loading, route handlers, metadata and caching. Those needs would require additional choices in a browser-only React application.')
qa('2. Is this a frontend or full-stack project?','It has a custom frontend and server-side integration endpoints, so there is full-stack application work. Core commerce persistence and checkout are outsourced to Shopify; it is not a custom-built order database and payment processor.')
qa('3. Why Shopify?','It supplies catalog administration, variants, inventory, cart pricing and hosted checkout. The tradeoff is dependence on its APIs, data model, permissions and availability. The custom storefront retains UI freedom.')
qa('4. Where is the database?','There is no app-owned database implementation in the inspected source. Shopify stores commerce records; browser localStorage holds device-level state. A cookie carries the live cart identity, not the full commerce database.')
qa('5. How does state management work?','StoreProvider shares catalog, cart, wishlist and actions through React context. Effects restore browser data after hydration. Refs guard in-flight cart operations and help avoid stale-response problems.')
qa('6. How do you prevent incorrect prices?','Live amounts come from Shopify. The application maps decimal amounts to paise, keeps variant-specific price data, displays confirmed cart totals and refreshes the cart before checkout. It does not trust a browser-submitted price as the source of truth.')
qa('7. Is the recommendation feature AI?','No. It is an explicit branching rule engine with typed answers and outcomes. Its strengths are transparency and testability; its limitation is the need to maintain rules and product mappings manually.')

# 30
new('Interview questions: deeper systems','28 / Defend the implementation','S03, S07, S09, S10, S13, S16')
qa('8. What happens when Shopify is unavailable?','Without configuration, the project uses its local preview. When a configured live catalog fails, non-strict mode returns an empty live catalog rather than preview products; strict runtime mode throws. Other content loads can succeed independently through Promise.allSettled.')
qa('9. How is stale catalog data refreshed?','Timed fetch revalidation provides a bounded cache lifetime. A signed Shopify webhook expires the shared catalog tag. React cache() separately deduplicates loader work within rendering. Cart responses are private and uncached.')
qa('10. How are race conditions handled in the cart?','A ref-based lock blocks overlapping mutations and a revision marker helps distinguish changes. Server-confirmed snapshots are committed to the UI. Before checkout, the latest snapshot is compared with the customer’s reviewed cart.')
qa('11. Why not send every click to analytics?','Measurement is gated by live mode, allowed host, enable flags and consent. Cart events are derived from confirmed changes. Delivery tracking per destination helps prevent duplicates while allowing late-ready destinations.')
qa('12. What was the hardest engineering tradeoff?','A defensible example is rich visual presentation versus loading cost: use poster fallbacks, lazy model imports, visibility checks and reduced-motion support. Explain the actual code and any measurements you personally made; do not invent a historical result.')
qa('13. What would you improve first?','Strengthen tracking and review authorization, remove QA verification bypasses, and only report review submission success after provider confirmation. Then validate both deployment paths and the live purchase/analytics journey.')
qa('14. What would change at a much larger scale?','Measure catalog payload and search latency, consider server/index-backed search, split broad shared state, add operational monitoring and improve integration resilience. Those are proposed scaling steps, not infrastructure currently present.')

# 31
new('A demonstration you can rehearse','29 / Interview practice plan','S05-S13; archived ritual screenshot from output/ritual-redesign.')
table(['Time','Show','Explain'],[
('0:00-0:45','Home and shop','Separate the custom experience from Shopify’s commerce responsibility.'),
('0:45-1:30','Filter and search','Explain deterministic matching, singles/combos and empty-result behavior.'),
('1:30-2:15','A product and variant','Identify product ID, variant ID, stock and selected price.'),
('2:15-3:15','Add/update bag','Trace browser → /api/cart → Shopify → normalized response.'),
('3:15-4:00','Checkout summary','Describe refresh, changed-cart check and allowed checkout URL; stop before a real payment unless planned.'),
('4:00-5:00','Ritual finder','Change an earlier answer, show branching and explain rules instead of AI.')],[.8,1.4,3.2])
h('A focused learning sequence')
p('<b>Session 1:</b> explain React state/props/context and draw p. 6 from memory.<br/><b>Session 2:</b> trace one product through storefront.ts and ProductDetailActions.<br/><b>Session 3:</b> trace cart creation, a quantity update and checkout refresh.<br/><b>Session 4:</b> walk three quiz branches and one review failure path.<br/><b>Session 5:</b> run the checks, rehearse the demo and answer p. 29-30 aloud.')
shot('output/ritual-redesign/result-1440.png',110,'Archived quiz-result design from the repository. Current question wording can differ; use the active code for behavioral explanations.')
box('Before the interview','Know the exact files for three claims on your resume. Prepare one decision, one failure case and one improvement for each. If you cannot explain a claim without reading a script, revise or narrow it.')

# 32
new('A glossary for quick revision','30 / The vocabulary you need')
table(['Term','Meaning in this project'],[
('API / endpoint','A programmatic interface; an endpoint is a URL such as /api/cart.'),
('Query / mutation','GraphQL read operation / operation that changes data.'),
('BFF','Backend for frontend: server code tailored to the storefront’s needs.'),
('SSR / RSC','Server-rendered HTML / React Server Components. Related mechanisms, not identical terms.'),
('Hydration','Attaching client-side interactivity to initial rendered content.'),
('Cursor pagination','Load successive result pages using the last page’s cursor.'),
('Revalidation','Refresh cached data after an interval or an explicit invalidation event.'),
('Webhook','An external service calls your endpoint when an event occurs.'),
('HMAC','A keyed signature used here to verify webhook payload authenticity.'),
('Variant / SKU','A purchasable product option / a merchant inventory identifier.'),
('Metafield / metaobject','Extra resource data / a structured content record with multiple fields.'),
('HTTP-only / Secure','Cookie flags restricting script access / requiring HTTPS transmission.'),
('localStorage','Browser storage on the current origin/device; not an account database.'),
('JSON-LD','Structured data placed in the page for machine-readable content semantics.'),
('WebGL / GLB','Browser graphics API / a binary 3D asset format.'),
('LCP / CLS / INP','User-experience metrics for main content loading, layout stability and interaction responsiveness.'),
('Authentication / authorization','Proving identity / checking permission to access a specific resource.')],[1.45,3.55])
p('Connect every term to one concrete file and a customer-facing behavior. That demonstrates understanding better than listing technologies alone.','small')

# 33
new('Source map and further reading','31 / Verify the explanations')
p('Paths below are relative to E:/jevin/Amla_Ritual. Where a group names a folder, its related files were inspected. The report prioritizes executable code over older README claims.','small')
refs=[
('S01','package.json; frontend/package.json; frontend/tsconfig.json'),
('S02','frontend/src/app/layout.tsx, page.tsx; widgets/home/home-page.tsx; widgets/site-chrome/site-chrome.tsx (under src/)'),
('S03','frontend/src/lib/shopify/storefront.ts'),
('S04','frontend/src/domain/catalog/products.ts; domain/collection-catalog.ts; domain/botanical-combos.ts; domain/combo-catalog.ts'),
('S05','frontend/src/domain/catalog/search.ts; features/search/search-dialog.tsx; app/api/search/catalog/route.ts'),
('S06','frontend/src/features/store/store-provider.tsx; domain/cart/billing.ts'),
('S07','frontend/src/app/api/shopify/cart/route.ts; lib/shopify/cart-session.ts; app/api/shopify/webhooks/route.ts'),
('S08','frontend/src/app/shop/[slug]/page.tsx; app/combos/page.tsx; app/botanicals/; features/catalog/'),
('S09','frontend/src/features/checkout/; lib/shopify/retired-checkout.ts; app/api/razorpay/'),
('S10','frontend/src/lib/judgeme/; features/reviews/write-review-modal.tsx; app/api/reviews/; scripts/generate_amla_1000_reviews.js'),
('S11','frontend/src/app/api/shopify/track-order/route.ts; lib/shopify/admin-auth.ts; features/contact/; features/newsletter/'),
('S12','frontend/src/features/rituals/guided-quiz.ts, ritual-finder.tsx, recommendation.ts'),
('S13','frontend/src/features/analytics/; lib/shopify/consent-proxy.ts; docs/analytics/shopify-checkout-pixel.js'),
('S14','frontend/next.config.ts; src/app/sitemap.ts, robots.ts; src/lib/shopify/product-description.ts'),
('S15','frontend/.env.example; docs/shopify-setup.md; docs/homepage-hero-admin.md; docs/botanical-combos-admin.md'),
('S16','frontend/src/shared/ui/; shared/hooks/; features/catalog/product-model.tsx; features/background/; scripts/prepare-shery.mjs'),
('S17','output/unified-collection/filters-viewport-390.png; output/ritual-redesign/result-1440.png; frontend/public/og-image.jpg'),
('S18','frontend/vite.config.ts; frontend/worker/index.ts; frontend/build/; frontend/.openai/hosting.json'),
('S19','frontend/tests/*.test.mjs; tmp/pdfs/test-results.txt, lint-results.txt, typecheck-results.txt'),
]
for key,val in refs:
    y-=para(f'<b>{key}</b>  {val}',M,y,CW,'small')+5
h('Official conceptual references')
p('<link href="https://nextjs.org/docs/app/getting-started/server-and-client-components" color="#245d63">Next.js: Server and Client Components</link> • <link href="https://shopify.dev/docs/api/storefront/2026-04/objects/Cart" color="#245d63">Shopify: Cart and checkoutUrl</link><br/>Installed Next.js 16.3 guides: node_modules/next/dist/docs/ (server/client components, route handlers and fetch). The web Cart reference supports the general handoff concept; project API pins are reported from local code.','small')
p('Prepared 05 December 2026. No application source was changed to produce this report. Existing working-tree changes were preserved. Source review and passing local checks do not establish live configuration, authorship or commercial results.','small')
end()
assert page==33,page
c.save()
(ROOT/'tmp/pdfs/report-layout.json').write_text(json.dumps({'pages':page,'headings':headings,'bottoms':bottoms,'pdf':str(PDF)},indent=2),encoding='utf-8')
print(json.dumps({'pdf':str(PDF),'pages':page,'lowest_body_y':min(v for _,v in bottoms)}))
