const $ = (id) => document.getElementById(id);
async function enter(password) {
  $("error").textContent = "";
  const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) }).catch(() => null);
  if (r?.ok) return location.replace("/");
  $("error").textContent = r ? (await r.json()).error : "Couldn't reach the app. Try again.";
}
$("login").addEventListener("submit", (e) => { e.preventDefault(); enter($("password").value); });
// A link from "npm run phone" carries the password after the #, where only this page can see it.
const given = location.hash.slice(1);
if (given) { history.replaceState(null, "", "/login"); enter(decodeURIComponent(given)); }
