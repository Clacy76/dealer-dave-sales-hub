import { websiteUrl, publicAddress } from "./website";
import ipaddr from "ipaddr.js";

export const MAX_WEBSITE_BYTES = 512 * 1024;
type Page = { status: number; location?: string | undefined; type: string; html: string };
export type WebsiteTransport = { resolve(host: string, signal: AbortSignal): Promise<string[]>; get(url: URL, address: string, signal: AbortSignal): Promise<Page> };

/** Every hop is resolved and connected to a numeric public IP, never fetched by hostname.
 * A runtime without verified peer-IP/TLS support fails closed; no ordinary fetch fallback. */
export async function fetchWebsite(input: string, transport: WebsiteTransport, signal = AbortSignal.timeout(12_000)) {
  let url = websiteUrl(input);
  for (let hop = 0; hop <= 3; hop++) {
    signal.throwIfAborted();
    const addresses = await transport.resolve(url.hostname, signal);
    if (!addresses.length || addresses.some(a => !publicAddress(a))) throw new Error("This website resolves to a non-public or unsupported address.");
    const address = addresses[0];
    if (!address) throw new Error("Website address not found.");
    const page = await transport.get(url, address, signal);
    if (page.status >= 300 && page.status < 400) {
      if (!page.location || hop === 3) throw new Error("Website redirected too many times or without a destination.");
      const next = websiteUrl(new URL(page.location, url).href);
      if (url.protocol === "https:" && next.protocol !== "https:") throw new Error("Website redirected to an insecure connection.");
      url = next; continue;
    }
    if (page.status !== 200 || !/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(page.type)) throw new Error("Website could not provide a public HTML page. Enter details manually.");
    if (new TextEncoder().encode(page.html).length > MAX_WEBSITE_BYTES) throw new Error("Website page is too large. Enter details manually.");
    return { html: page.html, source: url.href };
  }
  throw new Error("Website unavailable.");
}

export const pinnedTransport: WebsiteTransport = {
  async resolve(host, signal) {
    const hostWithoutBrackets = host.replace(/^\[|\]$/g, "");
    if (publicAddress(hostWithoutBrackets)) return [hostWithoutBrackets];
    // Fixed resolver endpoint only, with no user credentials, cookies or redirects.
    const answers = await Promise.all(["A", "AAAA"].map(async type => {
      const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { accept: "application/dns-json" }, redirect: "manual", signal });
      if (!response.ok) throw new Error("Website address lookup failed.");
      if (!response.body) throw new Error("Website address lookup failed.");
      const reader = response.body.getReader(); const parts: Uint8Array[] = []; let size = 0;
      for (;;) {
        const chunk = await reader.read(); if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 16384) { await reader.cancel(); throw new Error("Website address lookup failed."); }
        parts.push(chunk.value);
      }
      const raw = Buffer.concat(parts).toString("utf8");
      const data = JSON.parse(raw) as { Status?: number; Answer?: { type: number; data: string }[] };
      if (data.Status !== 0) throw new Error("Website address not found.");
      return (data.Answer ?? []).filter(a => a.type === 1 || a.type === 28).map(a => a.data);
    }));
    return answers.flat();
  },
  async get(url, address, signal) {
    const [http, https, net, tls] = await Promise.all([import("node:http"), import("node:https"), import("node:net"), import("node:tls")]);
    return new Promise<Page>((resolve, reject) => {
      const secure = url.protocol === "https:";
      const socket = secure ? tls.connect({ host: address, port: 443, servername: url.hostname, rejectUnauthorized: true, ALPNProtocols: ["http/1.1"] }) : net.connect({ host: address, port: 80 });
      const agent = secure ? new https.Agent({ keepAlive: false }) : new http.Agent({ keepAlive: false });
      agent.createConnection = () => socket;
      let settled = false;
      const finish = (error?: Error, page?: Page) => {
        if (settled) return; settled = true;
        signal.removeEventListener("abort", abort); socket.destroy(); agent.destroy();
        if (error) reject(error); else if (page) resolve(page);
      };
      const abort = () => finish(new Error("Website request timed out. Try again or enter details manually."));
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) { abort(); return; }
      socket.on("error", () => finish(new Error("Secure website connection unavailable. Enter details manually.")));
      socket.setTimeout(12_000, abort);
      socket.once(secure ? "secureConnect" : "connect", () => {
        // Inspect the real peer before sending ANY HTTP request. Unsupported runtimes fail closed.
        const peer = socket.remoteAddress;
        if (!peer || !publicAddress(peer) || ipCanonical(peer) !== ipCanonical(address) || (secure && !(socket as import("node:tls").TLSSocket).authorized)) { finish(new Error("Protected website retrieval is unavailable in this environment. Enter details manually.")); return; }
        const request = (secure ? https.request : http.request)({ hostname: url.hostname, port: secure ? 443 : 80, path: url.pathname, method: "GET", agent, headers: { Host: url.host, Accept: "text/html, application/xhtml+xml", "Accept-Encoding": "identity", "User-Agent": "DealerIQ-Website-Review/1.0", Connection: "close" } }, response => {
          const chunks: Uint8Array[] = []; let size = 0;
          if (response.headers["content-encoding"] && response.headers["content-encoding"] !== "identity") { response.destroy(); finish(new Error("Website uses unsupported compression. Enter details manually.")); return; }
          response.on("data", (chunk: Uint8Array) => { size += chunk.byteLength; if (size > MAX_WEBSITE_BYTES) { response.destroy(); finish(new Error("Website page is too large. Enter details manually.")); } else chunks.push(chunk); });
          response.on("error", () => finish(new Error("Website download interrupted.")));
          response.on("end", () => finish(undefined, { status: response.statusCode ?? 0, location: response.headers.location, type: response.headers["content-type"] ?? "", html: Buffer.concat(chunks).toString("utf8") }));
        });
        request.on("error", () => finish(new Error("Website unavailable. Enter details manually.")));
        request.end();
      });
    });
  },
};

function ipCanonical(value: string) { return ipaddr.process(value).toNormalizedString(); }