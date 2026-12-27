// Rings a phone at a time the reader chose, through the push service of their own browser. The message is empty: it only wakes the page.
const HOSTS = /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const url64 = (x) => Buffer.from(x).toString("base64url"), EC = { name: "ECDSA", namedCurve: "P-256" };

/** Only the push services that browsers use, so nobody can point this server at something else. */
export function pushable(endpoint) {
  try { const u = new URL(endpoint); return endpoint.length < 1000 && u.protocol === "https:" && !u.port && HOSTS.test(u.hostname); } catch { return false; }
}

export function createPush({ store, contact }) {
  let ready;
  const keys = () => (ready ??= (async () => {
    if (!store.has("push-key.json")) { const pair = await crypto.subtle.generateKey(EC, true, ["sign"]); store.put("push-key.json", JSON.stringify({ secret: await crypto.subtle.exportKey("jwk", pair.privateKey), known: url64(await crypto.subtle.exportKey("raw", pair.publicKey)) })); }
    const { secret, known } = JSON.parse(store.get("push-key.json").toString("utf8"));
    return { known, secret: await crypto.subtle.importKey("jwk", secret, EC, false, ["sign"]) };
  })());
  return {
    key: async () => (await keys()).known,
    /** True if it got there, "gone" if the browser no longer wants it, false if it may be worth another try. */
    async ring(endpoint) {
      const { known, secret } = await keys(), body = `${url64('{"typ":"JWT","alg":"ES256"}')}.${url64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact }))}`;
      const mark = url64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, secret, Buffer.from(body)));
      const r = await fetch(endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { authorization: `vapid t=${body}.${mark}, k=${known}`, ttl: "3600", urgency: "high" } }).catch(() => null);
      return r?.ok ? true : [404, 410].includes(r?.status) ? "gone" : false;
    },
  };
}
