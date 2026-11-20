import sanitizeHtml from "sanitize-html";

export type PolicyHeading = { id: string; title: string };

function headingText(html: string) {
  const entities: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
      if (!code.startsWith("#")) return entities[code.toLowerCase()] ?? entity;
      const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    }).replace(/\s+/g, " ").trim();
}

/** Preserve the published wording while adding safe, unique section anchors. */
export function preparePolicyDocument(body: string): { html: string; headings: PolicyHeading[] } {
  const headings: PolicyHeading[] = [];
  const clean = sanitizeHtml(body, {
    allowedTags: ["p", "br", "h1", "h2", "h3", "h4", "ul", "ol", "li", "strong", "b", "em", "i", "blockquote", "a"],
    allowedAttributes: { a: ["href", "rel"] },
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowProtocolRelative: false,
    transformTags: {
      h1: "h2",
      a: (_tagName, attributes) => ({ tagName: "a", attribs: { href: attributes.href || "", rel: "noopener noreferrer" } }),
    },
  });
  const html = clean.replace(/<h2>([\s\S]*?)<\/h2>/g, (_match, content: string) => {
    const title = headingText(content);
    if (!title) return "";
    const id = `policy-section-${headings.length + 1}`;
    headings.push({ id, title });
    return `<h2 id="${id}">${content}</h2>`;
  });
  return { html, headings };
}
