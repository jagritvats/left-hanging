const $ = (id) => document.getElementById(id);
$("login").addEventListener("submit", async (e) => {
  e.preventDefault(); $("error").textContent = "";
  const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: $("password").value }) }).catch(() => null);
  if (r?.ok) return location.replace("/");
  $("error").textContent = r ? (await r.json()).error : "Couldn't reach the app. Try again.";
});
