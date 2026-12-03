"use strict";
const app = document.getElementById("app");
const ROUNDS = 5;
let meta = {}, game = null;

const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rnd = n => Math.floor(Math.random() * n);
const pickOne = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const num = n => Number(n).toLocaleString("et-EE");

/* ---------- data (SQLite) ---------- */
const api = p => fetch("/api/" + p).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

/* ---------- questions ---------- */
const distinct = (key, c) => {
  const vals = (meta[key] || []).filter(v => v !== c[key]);
  return vals.length ? pickOne(vals) : null;
};
function offsetNum(v, factors) {
  let w = Math.round(v * pickOne(factors));
  if (w === v) w = v + 2;
  return Math.max(0, w);
}
function questions(c) {
  const q = [];
  if (c.year) q.push({ text: `Mis aastal ${c.name} asutati?`, right: c.year, wrong: c.year + pickOne([-1, 1]) * (2 + rnd(5)), fmt: String });
  if (c.form && distinct("form", c)) q.push({ text: `Mis on ${c.name} õiguslik vorm?`, right: c.form, wrong: distinct("form", c), fmt: String });
  if (c.county && distinct("county", c)) q.push({ text: `Mis maakonnas ${c.name} asub?`, right: c.county, wrong: distinct("county", c), fmt: String });
  if (c.emp > 0) q.push({ text: `Mitu töötajat oli ${c.name} viimase majandusaasta aruande järgi?`, right: c.emp, wrong: offsetNum(c.emp, [.5, .7, 1.4, 2]), fmt: num });
  if (c.activity && distinct("activity", c)) q.push({ text: `Mis on ${c.name} põhitegevusala?`, right: c.activity, wrong: distinct("activity", c), fmt: String });
  if (c.capital > 0) q.push({ text: `Kui suur on ${c.name} kapital?`, right: c.capital, wrong: offsetNum(c.capital, [.25, .5, 2, 4]), fmt: v => num(v) + " €" });
  if (c.reports > 1) q.push({ text: `Mitu majandusaasta aruannet on ${c.name} esitanud?`, right: c.reports, wrong: c.reports + 2 + rnd(4), fmt: num });
  return shuffle(q).slice(0, ROUNDS).map(x => ({
    text: x.text, right: x.fmt(x.right),
    options: shuffle([x.fmt(x.right), x.fmt(x.wrong)])
  }));
}

/* ---------- screens ---------- */
function showError(message) {
  app.innerHTML = `<h1>Majandusmäng</h1><div class="drop"><p>${esc(message)}</p></div>`;
}

async function showPicker() {
  let choices;
  try { choices = await api("choices"); } catch (e) { return showError("Ettevõtete laadimine ebaõnnestus (" + e.message + "). Vaata terminali."); }
  if (!choices.length) return showError("Andmebaas on tühi. Käivita: python build_db.py data.json");
  app.innerHTML = `<h1>Majandusmäng</h1>
    <p>Vali ettevõte. Iga küsimuse juures on kaks varianti ja ainult üks on õige.</p>
    <div class="grid">${choices.map((c, i) =>
      `<button class="pick" data-i="${i}"><b>${esc(c.name)}</b><span>Registrikood ${c.code}</span></button>`).join("")}</div>
    <button class="btn ghost" id="more">Näita teisi ettevõtteid</button>`;
  app.querySelectorAll(".pick").forEach(b => b.addEventListener("click", () => startQuiz(choices[+b.dataset.i])));
  document.getElementById("more").addEventListener("click", showPicker);
}

function startQuiz(c) {
  game = { c, qs: questions(c), i: 0, score: 0 };
  game.qs.length ? showQuestion() : (app.innerHTML = `<p>Selle ettevõtte kohta pole piisavalt andmeid.</p><button class="btn" id="back">Vali teine</button>`,
    document.getElementById("back").addEventListener("click", showPicker));
}

function showQuestion() {
  const { c, qs, i, score } = game, q = qs[i];
  app.innerHTML = `<div class="bar"><span>Küsimus ${i + 1} / ${qs.length}</span><span>Punkte ${score}</span></div>
    <div class="card"><b>${esc(c.name)}</b><span>${esc(c.form || "")} · registrikood ${c.code}</span></div>
    <h2>${esc(q.text)}</h2>
    <div class="plates">${q.options.map((o, k) => `<button class="plate" data-k="${k}">${esc(o)}</button>`).join("")}</div>
    <div class="verdict" id="verdict"></div>`;
  app.querySelectorAll(".plate").forEach(b => b.addEventListener("click", () => answer(b)));
}

function answer(btn) {
  const q = game.qs[game.i], ok = q.options[+btn.dataset.k] === q.right;
  app.querySelectorAll(".plate").forEach(b => {
    b.disabled = true;
    if (q.options[+b.dataset.k] === q.right) b.classList.add("right");
  });
  if (!ok) btn.classList.add("wrong"); else game.score++;
  const last = game.i === game.qs.length - 1;
  document.getElementById("verdict").innerHTML =
    `${ok ? "Õige." : "Vale. Õige vastus: " + esc(q.right)}<br><br>
     <button class="btn" id="next">${last ? "Vaata tulemust" : "Järgmine küsimus"}</button>`;
  const next = document.getElementById("next");
  next.addEventListener("click", () => { game.i++; last ? showResult() : showQuestion(); });
  next.focus();
}

function showResult() {
  const { c, qs, score } = game;
  app.innerHTML = `<h1>Tulemus</h1><p class="muted">${esc(c.name)}</p>
    <div class="score">${score} / ${qs.length}</div>
    <div class="row"><button class="btn" id="again">Vali uus ettevõte</button>
    <button class="btn ghost" id="retry">Mängi sama ettevõtet uuesti</button></div>`;
  document.getElementById("again").addEventListener("click", showPicker);
  document.getElementById("retry").addEventListener("click", () => startQuiz(c));
}

/* ---------- boot ---------- */
app.innerHTML = `<h1>Majandusmäng</h1><p class="muted">Laen andmeid…</p>`;
if (location.protocol === "file:") {
  showError("Mäng tuleb avada serveri kaudu. Käivita server.py ja ava brauseris http://localhost:8000");
} else {
  api("meta").then(m => { meta = m; showPicker(); })
    .catch(e => showError("Server andis vea (" + e.message + "). Vaata terminali, seal on täpne põhjus."));
}