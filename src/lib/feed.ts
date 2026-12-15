import { XMLParser } from "fast-xml-parser";

export type FeedItem = { title: string; url: string; summary: string; publishedAt: Date | null };

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text" });

const text = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && "#text" in (v as object)) return String((v as Record<string, unknown>)["#text"]);
  return "";
};
const arr = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function cleanText(html: string, max = 500): string {
  return html
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function atomLink(link: unknown): string {
  const links = arr(link as Record<string, string> | Record<string, string>[]);
  const alt = links.find((l) => !l["@_rel"] || l["@_rel"] === "alternate") ?? links[0];
  return alt?.["@_href"] ?? text(alt);
}

/** Parse RSS 2.0 or Atom into items. Returns [] for anything else. */
export function parseFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml);
  const rssItems = arr(doc?.rss?.channel?.item ?? doc?.["rdf:RDF"]?.item);
  const atomEntries = arr(doc?.feed?.entry);
  const out: FeedItem[] = [];
  for (const i of rssItems) {
    const url = text(i.link).trim();
    const title = cleanText(text(i.title), 300);
    if (!url || !title) continue;
    const d = new Date(text(i.pubDate) || text(i["dc:date"]));
    out.push({ title, url, summary: cleanText(text(i.description) || text(i["content:encoded"])), publishedAt: isNaN(+d) ? null : d });
  }
  for (const e of atomEntries) {
    const url = atomLink(e.link).trim();
    const title = cleanText(text(e.title), 300);
    if (!url || !title) continue;
    const d = new Date(text(e.published) || text(e.updated));
    out.push({ title, url, summary: cleanText(text(e.summary) || text(e.content)), publishedAt: isNaN(+d) ? null : d });
  }
  return out.filter((i) => /^https?:\/\//i.test(i.url));
}

export async function fetchFeed(url: string): Promise<FeedItem[]> {
  if (!/^https?:\/\//i.test(url)) throw new Error("Feed URL must be http(s)");
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "user-agent": "fieldnotes-feed/0.1", accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed((await res.text()).slice(0, 2_000_000));
}
