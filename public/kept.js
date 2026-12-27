// The sentences the reader has finished, on the first page. The server only sends an ending once it was asked for and answered.
const box = document.getElementById("kept"), make = (tag, props, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const FEW = 3;

const line = (k) => make("li", { lang: k.lang === "hi" ? "hi" : "en" }, `${k.cut ? "… " : ""}${k.stem} `, make("b", { textContent: k.ending }), make("small", { textContent: [k.title || "Your book", k.page && `page ${k.page}`].filter(Boolean).join(", ") }));

document.addEventListener("home", async () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, r = await fetch(`/api/kept?zone=${encodeURIComponent(zone)}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  box.hidden = !r?.kept.length; if (box.hidden) return;
  const list = make("ul", {}, ...r.kept.slice(0, FEW).map(line)), rest = r.kept.slice(FEW), parts = [make("h2", { textContent: "What you’ve kept" }), list];
  if (rest.length) parts.push(make("button", { className: "link", textContent: `Show all ${r.kept.length}`, onclick(e) { list.append(...rest.map(line)); e.target.remove(); } }));
  if (r.nights > 1) parts.push(make("p", { className: "note", textContent: `${r.nights} nights in a row.` }));
  box.replaceChildren(...parts);
});
