import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

// Fetching a client's public website to draft a brand profile. A person typed the address, so it is treated as untrusted:
// the server must never be turned into a way to reach the machine's own network. Every address the name resolves to is checked
// at the moment of connecting (not before, so a name that changes its answer cannot slip through), redirects are followed by hand
// and checked at each step, and the response is limited in size, time and type. Nothing about the person or their account is
// sent: the request carries a generic client name only.

export class FetchRefused extends Error {}

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const USER_AGENT = "SignalBrandReader/1.0";

// Addresses a public website never has: loopback, private ranges, link-local (including the cloud metadata address), carrier-grade
// NAT, multicast and reserved space, for both IPv4 and IPv6.
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    const first = parseInt(v.split(":")[0] || "0", 16);
    return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00 || v.startsWith("64:ff9b:");
  }
  return true;
}

// What the person typed, made into one https or http address, or null. Credentials in the address, odd ports and bare IPs are refused.
export function normaliseWebsite(input: string): URL | null {
  const raw = input.trim();
  if (!raw || raw.length > 300) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost") || net.isIP(host.replace(/^\[|\]$/g, "")) !== 0) return null;
  url.hash = "";
  return url;
}

// A lookup that only ever hands back public addresses.
function safeLookup(hostname: string, options: dns.LookupOptions, callback: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = (addresses as dns.LookupAddress[]).filter((a) => !isPrivateAddress(a.address));
    if (list.length === 0 || list.length !== (addresses as dns.LookupAddress[]).length) return callback(new FetchRefused("That address is not a public website."), "", 0);
    if (options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

type Fetched = { url: string; contentType: string; body: string };

function once(url: URL): Promise<{ status: number; location: string | null; contentType: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    // Node does not look up an address that is already an IP, so the lookup guard below would never run for one: refuse it here.
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) !== 0) return reject(new FetchRefused("That address is not a public website."));
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(url, { method: "GET", lookup: safeLookup as never, headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain;q=0.9", "Accept-Encoding": "identity" }, timeout: TIMEOUT_MS }, (res) => {
      const type = String(res.headers["content-type"] ?? "");
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        return resolve({ status, location: String(res.headers.location ?? "") || null, contentType: type, body: Buffer.alloc(0) });
      }
      if (!/^text\/(html|plain)|application\/xhtml/i.test(type)) {
        res.resume();
        return reject(new FetchRefused("That address didn't return a web page."));
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) {
          req.destroy(new FetchRefused("That page is too large to read."));
          return;
        }
        chunks.push(c);
      });
      res.on("end", () => resolve({ status, location: null, contentType: type, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new FetchRefused("That site took too long to answer.")));
    req.on("error", (e) => reject(e instanceof FetchRefused ? e : (e as { cause?: unknown }).cause instanceof FetchRefused ? (e as { cause: FetchRefused }).cause : e));
    req.end();
  });
}

// A public page's HTML, or a refusal with a plain reason. Never follows a redirect to a private address (the lookup refuses it).
export async function fetchPublicPage(start: URL): Promise<Fetched> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const r = await once(url);
    if (r.status >= 300 && r.status < 400) {
      if (!r.location) throw new FetchRefused("That address redirected nowhere.");
      const next = normaliseWebsite(new URL(r.location, url).toString());
      if (!next) throw new FetchRefused("That address redirected somewhere that can't be read.");
      url = next;
      continue;
    }
    if (r.status < 200 || r.status >= 300) throw new FetchRefused(`That site answered with an error (${r.status}).`);
    return { url: url.toString(), contentType: r.contentType, body: r.body.toString("utf8") };
  }
  throw new FetchRefused("That address redirected too many times.");
}

// Does the site ask not to be read? Checked for the one page we want. A missing or unreadable robots file means no restriction.
export async function allowedByRobots(url: URL): Promise<boolean> {
  try {
    const robots = await fetchPublicPage(new URL("/robots.txt", url));
    let applies = false;
    for (const line of robots.body.split(/\r?\n/)) {
      const [k, ...rest] = line.split("#")[0].split(":");
      const key = k.trim().toLowerCase();
      const val = rest.join(":").trim();
      if (key === "user-agent") applies = val === "*" || val.toLowerCase().includes("signalbrandreader");
      else if (applies && key === "disallow" && val && (val === "/" || url.pathname.startsWith(val))) return false;
    }
    return true;
  } catch {
    return true;
  }
}
