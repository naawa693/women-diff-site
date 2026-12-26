/* Mon année 2027 : planner privé. Tout l'état est un document JSON sauvegardé dans /api/data/state. */
(() => {
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monday = (d) => addDays(d, -((d.getDay() + 6) % 7));
const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JC = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const today = () => iso(new Date());
const CATS = { travail: ["Travail", "var(--work)"], famille: ["Famille", "var(--fam)"], sport: ["Sport", "var(--sport)"],
  objectifs: ["Objectifs", "var(--goal)"], moi: ["Moi", "var(--me)"] };
const MOODS = [["Difficile", "#6b5b95"], ["Bof", "#8e7cc3"], ["Correct", "#c9a0ff"], ["Bien", "#f7b6c2"], ["Génial", "#f5c76b"]];
const WHEEL = ["Santé", "Travail", "Argent", "Amour", "Famille", "Amis", "Loisirs", "Développement perso"];

const EMPTY = { events: [], tasks: [], habits: [], habitLog: {}, mood: {}, wheel: {}, goals: [], repas: {}, lists: {}, energy: {}, sleep: {}, books: [], bookGoal: 24, water: {}, waterGoal: 8, weight: [] };
let S = structuredClone(EMPTY), weekStart = monday(new Date()), view = "dashboard";

/* ───────── sauvegarde ───────── */
let saveT = null;
const sync = (cls) => { const el = $("#sync"); el.className = "sync " + (cls || ""); el.title = cls === "err" ? "Erreur de sauvegarde" : cls ? "Sauvegarde…" : "Sauvegardé"; };
function save() {
  try { localStorage.setItem("planner", JSON.stringify(S)); } catch (e) {}
  sync("busy"); clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try {
      const r = await fetch("/api/data/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: S }) });
      if (r.status === 401) return showLogin("login");
      sync(r.ok ? "" : "err");
    } catch (e) { sync("err"); }
  }, 700);
}
const commit = () => { save(); render(); };

/* ───────── connexion ───────── */
let mode = "login";      // login | setup | invite
const inviteTk = new URLSearchParams(location.search).get("invitation");
async function boot() {
  const st = await fetch("/api/auth/status").then((r) => r.json()).catch(() => ({}));
  if (inviteTk && !st.logged) return showInvite();
  if (!st.logged) return showLogin(st.setup ? "login" : "setup");
  if (inviteTk) history.replaceState(null, "", "/" + location.hash);
  const d = await fetch("/api/data/state").then((r) => r.json());
  S = Object.assign(structuredClone(EMPTY), d.state || {});
  $("#me").textContent = st.name || "";
  $("#login").hidden = true; $("#app").hidden = false;
  view = location.hash.slice(1) || "dashboard";
  buildNav(); render();
}
function showLogin(m, name) {
  mode = m;
  $("#app").hidden = true; $("#login").hidden = false;
  $("#pw2").hidden = m === "login"; $("#nm").hidden = m === "invite";
  $("#nm").required = m !== "invite";
  $("#login-hint").textContent = m === "setup" ? "Crée le premier compte : ton prénom et un mot de passe (8 caractères minimum)"
    : m === "invite" ? `Bienvenue ${name} 💜 Choisis ton mot de passe (8 caractères minimum)` : "Connecte-toi avec ton prénom et ton mot de passe";
  $("#login-btn").textContent = m === "login" ? "Entrer" : "Créer mon planner";
  $("#pw").autocomplete = m === "login" ? "current-password" : "new-password";
}
async function showInvite() {
  const r = await fetch("/api/auth/invite?t=" + encodeURIComponent(inviteTk)), d = await r.json().catch(() => ({}));
  if (!r.ok) { history.replaceState(null, "", "/"); showLogin("login"); $("#login-err").textContent = d.error || "Invitation invalide"; return; }
  showLogin("invite", d.name);
}
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = $("#pw").value, err = $("#login-err");
  if (mode !== "login" && pw !== $("#pw2").value) return (err.textContent = "Les deux mots de passe sont différents");
  const url = { login: "/api/auth/login", setup: "/api/auth/setup", invite: "/api/auth/accept" }[mode];
  const body = mode === "invite" ? { invite: inviteTk, password: pw } : { name: $("#nm").value.trim(), password: pw };
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return (err.textContent = d.error || "Erreur");
  err.textContent = ""; $("#pw").value = $("#pw2").value = "";
  if (mode === "invite") history.replaceState(null, "", "/");
  boot();
});
$("#invite").onclick = () => {
  $("#modal-card").innerHTML = `<h3>Inviter quelqu'un</h3><p class="muted" style="margin:0">Crée un compte séparé : la personne aura son propre planner et choisira son mot de passe en ouvrant le lien.</p>
    <label>Prénom<input id="iv-n" placeholder="Ex : Marie"></label><div id="iv-r"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" id="iv-x">Fermer</button><button class="btn primary" id="iv-ok">Créer le lien</button></div>`;
  $("#modal").hidden = false; $("#iv-n").focus();
  $("#iv-x").onclick = closeModal;
  $("#iv-ok").onclick = async () => {
    const r = await fetch("/api/auth/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: $("#iv-n").value }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return ($("#iv-r").innerHTML = `<p class="err">${esc(d.error || "Erreur")}</p>`);
    $("#iv-r").innerHTML = `<label>Lien à lui envoyer (valable une seule fois)<input id="iv-l" readonly value="${esc(d.link)}"></label><button class="btn small" id="iv-c">Copier le lien</button>`;
    $("#iv-c").onclick = async () => { try { await navigator.clipboard.writeText(d.link); $("#iv-c").textContent = "Copié ✓"; } catch (e) { $("#iv-l").select(); } };
  };
};
$("#logout").onclick = async () => { await fetch("/api/auth/logout", { method: "POST" }); location.reload(); };


/* ───────── petits graphiques ───────── */
function ring(pct, size = 54) {
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="5"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#f5c76b" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(c * pct) / 100} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" fill="#fff" font-size="12" font-weight="600">${Math.round(pct)}%</text></svg>`;
}
const bars = (vals) => `<div class="bars">${vals.map(([l, v, t]) => `<div title="${esc(t || "")}"><b style="height:${Math.max(4, v)}%"></b>${l}</div>`).join("")}</div>`;
const last7 = () => [...Array(7)].map((_, i) => addDays(new Date(), i - 6));
const goalPct = (g) => (g.steps && g.steps.length ? (g.steps.filter((x) => x.done).length / g.steps.length) * 100 : +g.progress || 0);
const QUOTES = ["Aujourd'hui, je choisis de vivre, pas seulement de réussir.", "Petit à petit, l'oiseau fait son nid.", "Trois choses, bien faites.",
  "Je fais de mon mieux, et c'est suffisant.", "Le progrès, pas la perfection.", "Chaque jour est une page blanche."];
const quote = () => QUOTES[Math.floor(Date.now() / 864e5) % QUOTES.length];
const sleepHours = (d) => { const s = S.sleep[d]; if (!s || !s.bed || !s.wake) return null; let m = toMin(s.wake) - toMin(s.bed); if (m < 0) m += 1440; return m / 60; };

/* ───────── navigation ───────── */
const NAV = [
  ["", [["dashboard", "▦", "Tableau de bord"], ["today", "☀", "Aujourd'hui"], ["week", "▤", "Ma semaine"], ["tasks", "☰", "Tâches"]]],
  ["Organisation", [["routines", "↻", "Routines"], ["projets", "▢", "Projets"], ["notes", "✎", "Notes"]]],
  ["Vision", [["year", "▥", "Ton année"], ["wheel", "◎", "Roue de la vie"], ["goals", "⚑", "Objectifs"], ["bucket", "✦", "Bucket list"]]],
  ["Études", [["cours", "🎓", "Mes cours"]]],
  ["Santé", [["corps", "♥", "Mon corps"], ["habits", "◉", "Habitudes"], ["defis", "♛", "Défis"], ["sport", "⚡", "Sport"], ["repas", "◐", "Repas"]]],
  ["Vie", [["argent", "€", "Argent"], ["livres", "❏", "Bibliothèque"], ["voyages", "✈", "Voyages"], ["maison", "⌂", "Maison"], ["proches", "♡", "Proches"]]],
];
function buildNav() {
  $("#nav").innerHTML = NAV.map(([t, items]) => (t ? `<h4>${t}</h4>` : "") +
    items.map(([k, i, l]) => `<a href="#${k}" data-k="${k}"><i>${i}</i>${l}</a>`).join("")).join("");
}
window.addEventListener("hashchange", () => { view = location.hash.slice(1) || "dashboard"; $("#side").classList.remove("open"); render(); });
$("#burger").onclick = () => $("#side").classList.toggle("open");

/* ───────── listes génériques ───────── */
const LISTS = {
  routines: { title: "Routines", sub: "Tes rituels du matin, du soir, de la semaine", fields: [["title", "Routine"], ["moment", "Moment", ["Matin", "Midi", "Soir", "Semaine"]], ["steps", "Étapes"]], done: false },
  projets: { title: "Projets", sub: "Ce que tu construis cette année", fields: [["title", "Projet"], ["status", "Statut", ["Idée", "En cours", "En pause", "Terminé"]], ["next", "Prochaine étape"]] },
  bucket: { title: "Bucket list", sub: "Les choses à vivre au moins une fois", fields: [["title", "Envie"]], done: true },
  defis: { title: "Défis", sub: "Un défi, un nombre de jours, une case par jour", fields: [["title", "Défi"], ["days", "Jours", "number"]], challenge: true },
  sport: { title: "Sport", sub: "Ton journal de séances", fields: [["date", "Date", "date"], ["type", "Séance"], ["duree", "Durée (min)", "number"]], sortDate: true },
  argent: { title: "Argent", sub: "Entrées et dépenses (montant négatif = dépense)", fields: [["date", "Date", "date"], ["label", "Libellé"], ["amount", "Montant €", "number"], ["cat", "Catégorie", ["Salaire", "Courses", "Logement", "Loisirs", "Transport", "Épargne", "Autre"]]], money: true, sortDate: true },
  voyages: { title: "Voyages", sub: "Les destinations rêvées et prévues", fields: [["dest", "Destination"], ["when", "Quand"], ["status", "Statut", ["Rêve", "Prévu", "Réservé", "Fait"]]] },
  maison: { title: "Maison", sub: "Entretien, achats, projets déco", fields: [["title", "À faire"], ["zone", "Pièce"]], done: true },
  proches: { title: "Proches", sub: "Anniversaires et petites attentions", fields: [["name", "Prénom"], ["birthday", "Anniversaire", "date"], ["idea", "Idée cadeau / note"]] },
  notes: { title: "Notes", sub: "Tout ce qui te passe par la tête", fields: [["title", "Titre"], ["body", "Note", "textarea"]] },
};
function fieldInput([k, label, type]) {
  if (Array.isArray(type)) return `<select name="${k}">${type.map((o) => `<option>${esc(o)}</option>`).join("")}</select>`;
  if (type === "textarea") return `<textarea name="${k}" placeholder="${esc(label)}"></textarea>`;
  return `<input name="${k}" type="${type || "text"}" placeholder="${esc(label)}"${type === "number" ? ' step="any"' : ""}>`;
}
function renderList(key) {
  const cfg = LISTS[key]; let items = (S.lists[key] ||= []);
  if (cfg.sortDate) items = [...items].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  let extra = "";
  if (cfg.money) {
    const ym = today().slice(0, 7), m = items.filter((i) => (i.date || "").startsWith(ym));
    const inn = m.filter((i) => +i.amount > 0).reduce((a, i) => a + +i.amount, 0), out = m.filter((i) => +i.amount < 0).reduce((a, i) => a + +i.amount, 0);
    extra = `<div class="grid" style="margin-bottom:16px">${[["Entrées du mois", inn], ["Dépenses du mois", out], ["Solde du mois", inn + out]].map(([l, v]) =>
      `<div class="glass card"><div class="muted">${l}</div><div class="big">${v.toFixed(2)} €</div></div>`).join("")}</div>`;
  }
  const line = (it) => {
    const main = esc(it[cfg.fields[0][0]] || "");
    const rest = cfg.fields.slice(1).map(([k, , t]) => it[k] ? (k === "amount" ? `<b style="color:${+it[k] < 0 ? "#ff9aa8" : "#9ff0b8"}">${(+it[k]).toFixed(2)} €</b>` : `<span class="muted">${esc(t === "date" ? fmtDate(it[k]) : it[k])}</span>`) : "").filter(Boolean).join(" · ");
    let chal = "";
    if (cfg.challenge) {
      const n = Math.max(1, Math.min(366, +it.days || 30)), got = (it.log || []).length;
      chal = `<div class="row" style="margin-top:6px"><div class="bar" style="flex:1"><i style="width:${(got / n) * 100}%"></i></div><span class="muted">${got}/${n}</span>
        <button class="btn small" data-act="tick" data-id="${it.id}">${(it.log || []).includes(today()) ? "✓ Fait aujourd'hui" : "Cocher aujourd'hui"}</button></div>`;
    }
    return `<div class="item ${it.done ? "done" : ""}">${cfg.done ? `<button class="chk ${it.done ? "on" : ""}" data-act="done" data-id="${it.id}">${it.done ? "✓" : ""}</button>` : ""}
      <div class="grow"><div><b>${main}</b>${rest ? " · " + rest : ""}</div>${it.body ? `<div class="muted" style="white-space:pre-wrap">${esc(it.body)}</div>` : ""}${chal}</div>
      <button class="link x" data-act="del" data-id="${it.id}">✕</button></div>`;
  };
  $("#main").innerHTML = head(cfg.title, cfg.sub) + extra +
    `<div class="glass card"><form class="form" id="lf">${cfg.fields.map(fieldInput).join("")}<button class="btn primary">Ajouter</button></form>
     <div class="list">${items.map(line).join("") || '<p class="muted">Rien pour l\'instant.</p>'}</div></div>`;
  $("#lf").onsubmit = (e) => {
    e.preventDefault(); const f = new FormData(e.target), it = { id: uid() };
    cfg.fields.forEach(([k]) => (it[k] = (f.get(k) || "").toString().trim()));
    if (!it[cfg.fields[0][0]]) return;
    S.lists[key].unshift(it); commit();
  };
  $("#main").onclick = (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const arr = S.lists[key], it = arr.find((x) => x.id === b.dataset.id);
    if (b.dataset.act === "del") S.lists[key] = arr.filter((x) => x !== it);
    if (b.dataset.act === "done") it.done = !it.done;
    if (b.dataset.act === "tick") { it.log ||= []; it.log = it.log.includes(today()) ? it.log.filter((d) => d !== today()) : [...it.log, today()]; }
    commit();
  };
}
const fmtDate = (s) => { if (!s) return ""; const d = parseISO(s); return `${d.getDate()} ${MC[d.getMonth()]}`; };
const head = (t, sub, right = "") => `<div class="head"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${right}</div>`;

/* ───────── vide ta tête : « dentiste mardi 16h, sport lundi et mercredi 8h, acheter des fleurs » ───────── */
function guessCat(t) {
  t = t.toLowerCase();
  if (/sport|salle|course|yoga|muscu|piscine|running|footing/.test(t)) return "sport";
  if (/travail|réunion|reunion|call|client|boulot|appel|rdv pro|tournage/.test(t)) return "travail";
  if (/maman|papa|famille|soeur|sœur|frère|frere|mamie|papi|enfant/.test(t)) return "famille";
  if (/objectif|projet|étudier|apprendre/.test(t)) return "objectifs";
  return "moi";
}
function quickAdd(text) {
  let nE = 0, nT = 0; quickAdd.first = null;
  for (let seg of text.split(/[,;\n]+/)) {
    seg = seg.trim(); if (!seg) continue;
    const low = seg.toLowerCase();
    const times = [...low.matchAll(/(\d{1,2})\s*h\s*(\d{2})?/g)].map((m) => +m[1] * 60 + +(m[2] || 0));
    let days = [];
    JOURS.forEach((j, i) => { if (new RegExp(`\\b${j}\\b`).test(low)) days.push(iso(addDays(monday(new Date()), i < (new Date().getDay() + 6) % 7 ? i + 7 : i))); });
    if (/\baujourd'?hui\b/.test(low)) days.push(today());
    if (/\bdemain\b/.test(low)) days.push(iso(addDays(new Date(), 1)));
    const title = seg.replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|aujourd'?hui|demain|et|à|a|le|de)\b/gi, " ")
      .replace(/\d{1,2}\s*h\s*(\d{2})?/gi, " ").replace(/\s*-\s*/g, " ").replace(/\s+/g, " ").trim() || seg;
    if (days.length && times.length) {
      const start = times[0], end = times[1] && times[1] > start ? times[1] : start + 60;
      quickAdd.first = quickAdd.first && quickAdd.first < days[0] ? quickAdd.first : days[0];
      days.forEach((d) => S.events.push({ id: uid(), title: cap(title), date: d, start: fromMin(start), end: fromMin(Math.min(end, 1439)), cat: guessCat(seg) }));
      nE += days.length;
    } else { S.tasks.unshift({ id: uid(), title: cap(title), done: false, due: days[0] || "" }); nT++; }
  }
  if (view === "week" && quickAdd.first) weekStart = monday(parseISO(quickAdd.first));
  commit();
  return `${nE} rendez-vous, ${nT} tâche(s) ajoutés`;
}
function toast(msg) {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.className = "show"; clearTimeout(t._h); t._h = setTimeout(() => (t.className = ""), 3500);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const quickBar = () => `<form class="glass quick" id="qf"><span style="color:var(--gold)">✦</span><input id="qi" placeholder="Vide ta tête… ex : dentiste mardi 16h, sport lundi et mercredi 8h, acheter des fleurs"><button class="btn small">Ajouter</button></form>`;
function bindQuick() {
  const f = $("#qf"); if (!f) return;
  f.onsubmit = (e) => { e.preventDefault(); const v = $("#qi").value.trim(); if (v) toast("✦ " + quickAdd(v)); };
}

/* ───────── modale rendez-vous ───────── */
function editEvent(ev) {
  const isNew = !ev; ev = ev || { id: uid(), title: "", date: iso(weekStart), start: "10:00", end: "11:00", cat: "moi" };
  $("#modal-card").innerHTML = `<h3>${isNew ? "Nouveau rendez-vous" : "Rendez-vous"}</h3>
    <label>Titre<input id="e-t" value="${esc(ev.title)}"></label>
    <label>Date<input id="e-d" type="date" value="${ev.date}"></label>
    <div class="row"><label style="flex:1">Début<input id="e-s" type="time" value="${ev.start}"></label><label style="flex:1">Fin<input id="e-e" type="time" value="${ev.end}"></label></div>
    <label>Catégorie<select id="e-c">${Object.entries(CATS).map(([k, [l]]) => `<option value="${k}" ${k === ev.cat ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <div class="row" style="justify-content:space-between;margin-top:6px">${isNew ? "<span></span>" : '<button class="btn" id="e-del">Supprimer</button>'}
    <div class="row"><button class="btn" id="e-x">Annuler</button><button class="btn primary" id="e-ok">Enregistrer</button></div></div>`;
  $("#modal").hidden = false; $("#e-t").focus();
  $("#e-x").onclick = closeModal;
  $("#e-ok").onclick = () => {
    Object.assign(ev, { title: $("#e-t").value.trim() || "Sans titre", date: $("#e-d").value, start: $("#e-s").value, end: $("#e-e").value, cat: $("#e-c").value });
    if (toMin(ev.end) <= toMin(ev.start)) ev.end = fromMin(Math.min(toMin(ev.start) + 60, 1439));
    if (isNew) S.events.push(ev); closeModal(); commit();
  };
  if (!isNew) $("#e-del").onclick = () => { S.events = S.events.filter((x) => x !== ev); closeModal(); commit(); };
}
const closeModal = () => ($("#modal").hidden = true);
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

/* ───────── vues ───────── */
const H0 = 7, H1 = 23, PX = 48;
function renderWeek() {
  const days = [...Array(7)].map((_, i) => addDays(weekStart, i)), t = today();
  const end = addDays(weekStart, 6);
  const range = `${weekStart.getDate()} ${weekStart.getMonth() !== end.getMonth() ? MC[weekStart.getMonth()] + " " : ""}– ${end.getDate()} ${MOIS[end.getMonth()]} ${end.getFullYear()}`;
  $("#main").innerHTML = head("Ma semaine", "Glisse un rendez-vous pour le déplacer, clique pour le modifier",
    `<div class="row"><button class="btn" id="wp">‹</button><button class="btn" id="wt">Aujourd'hui</button><button class="btn" id="wn">›</button><button class="btn primary" id="wa">+ Rendez-vous</button></div>`) +
    quickBar() + `<h2 style="margin:0 0 10px">${range}</h2>
    <div class="cats">${Object.values(CATS).map(([l, c]) => `<span class="pill" style="background:${c}">${l}</span>`).join("")}</div>
    <div class="glass week"><div class="wk"><div></div>${days.map((d, i) => `<div class="dh ${iso(d) === t ? "today" : ""}">${JC[i]}<b>${d.getDate()}</b></div>`).join("")}
    <div class="hours">${[...Array(H1 - H0)].map((_, i) => `<div class="hour">${H0 + i} h</div>`).join("")}</div>
    ${days.map((d) => `<div class="col ${iso(d) === t ? "today" : ""}" data-date="${iso(d)}" style="height:${(H1 - H0) * PX}px"></div>`).join("")}</div></div>`;
  days.forEach((d) => {
    const col = $(`.col[data-date="${iso(d)}"]`);
    S.events.filter((e) => e.date === iso(d)).forEach((e) => col.appendChild(evEl(e)));
    if (iso(d) === t) { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); if (m >= H0 * 60 && m <= H1 * 60) col.insertAdjacentHTML("beforeend", `<div class="now" style="top:${((m - H0 * 60) / 60) * PX}px"></div>`); }
  });
  $("#wp").onclick = () => { weekStart = addDays(weekStart, -7); render(); };
  $("#wn").onclick = () => { weekStart = addDays(weekStart, 7); render(); };
  $("#wt").onclick = () => { weekStart = monday(new Date()); render(); };
  $("#wa").onclick = () => editEvent();
  $(".wk").addEventListener("dblclick", (e) => {
    const col = e.target.closest(".col"); if (!col || e.target.closest(".ev")) return;
    const y = e.clientY - col.getBoundingClientRect().top, m = Math.round(((y / PX) * 60) / 15) * 15 + H0 * 60;
    editEvent({ id: uid(), title: "", date: col.dataset.date, start: fromMin(m), end: fromMin(m + 60), cat: "moi", _new: true });
  });
  bindQuick();
}
function evEl(e) {
  const el = document.createElement("div"), s = toMin(e.start), en = toMin(e.end);
  el.className = "ev"; el.style.top = `${((s - H0 * 60) / 60) * PX}px`; el.style.height = `${Math.max(22, ((en - s) / 60) * PX - 2)}px`;
  el.style.background = (CATS[e.cat] || CATS.moi)[1];
  el.innerHTML = `<b>${esc(e.title)}</b>${e.start} – ${e.end}`;
  let sx, sy, moved = false, origTop;
  el.addEventListener("pointerdown", (p) => { sx = p.clientX; sy = p.clientY; moved = false; origTop = parseFloat(el.style.top); el.setPointerCapture(p.pointerId); });
  el.addEventListener("pointermove", (p) => {
    if (sx == null) return; const dx = p.clientX - sx, dy = p.clientY - sy;
    if (!moved && Math.hypot(dx, dy) < 5) return; moved = true; el.classList.add("drag");
    el.style.top = `${origTop + Math.round(dy / (PX / 4)) * (PX / 4)}px`; el.style.transform = `translateX(${dx}px)`;
  });
  el.addEventListener("pointerup", (p) => {
    if (sx == null) return; sx = null; el.classList.remove("drag"); el.style.transform = "";
    if (!moved) return editEvent(e);
    el.style.pointerEvents = "none"; const under = document.elementFromPoint(p.clientX, p.clientY); el.style.pointerEvents = "";
    const col = under && under.closest(".col"); const dur = toMin(e.end) - toMin(e.start);
    let start = Math.round(((parseFloat(el.style.top) / PX) * 60) / 15) * 15 + H0 * 60;
    start = Math.max(0, Math.min(start, 1439 - dur));
    if (col) e.date = col.dataset.date; e.start = fromMin(start); e.end = fromMin(start + dur); commit();
  });
  return el;
}
const evSort = (a, b) => (a.date + a.start).localeCompare(b.date + b.start);
function habitsToday(d = today()) { const done = S.habitLog[d] || []; return [S.habits.filter((h) => done.includes(h.id)).length, S.habits.length]; }

function renderDashboard() {
  const t = today(), evs = S.events.filter((e) => e.date === t).sort(evSort), open = S.tasks.filter((x) => !x.done);
  const [hd, ht] = habitsToday(), gAvg = S.goals.length ? Math.round(S.goals.reduce((a, g) => a + goalPct(g), 0) / S.goals.length) : 0;
  const d = new Date(), start = new Date(d.getFullYear(), 0, 1), dayN = Math.floor((d - start) / 864e5) + 1;
  const upcoming = S.events.filter((e) => e.date > t).sort(evSort).slice(0, 5);
  $("#main").innerHTML = head(`Bonjour 💜`, `${JOURS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MOIS[d.getMonth()]} · jour ${dayN} de l'année`) + quickBar() +
    `<div class="glass card" style="margin-bottom:16px"><p class="quote">${esc(quote())}</p></div>` +
    `<div class="grid">
     <div class="glass card"><h3>Aujourd'hui</h3>${evs.map((e) => `<div class="item"><span class="pill" style="background:${CATS[e.cat][1]}">${e.start}</span><div class="grow">${esc(e.title)}</div></div>`).join("") || '<p class="muted">Aucun rendez-vous</p>'}</div>
     <div class="glass card"><h3>Tâches</h3><div class="big">${open.length}</div><p class="muted">à faire</p>${open.slice(0, 3).map((x) => `<div class="muted">• ${esc(x.title)}</div>`).join("")}</div>
     <div class="glass card"><h3>Habitudes du jour</h3><div class="big">${hd}/${ht}</div><div class="bar"><i style="width:${ht ? (hd / ht) * 100 : 0}%"></i></div></div>
     <div class="glass card"><h3>Objectifs</h3><div class="big">${gAvg} %</div><p class="muted">progression moyenne sur ${S.goals.length} objectif(s)</p></div>
     <div class="glass card"><h3>À venir</h3>${upcoming.map((e) => `<div class="item"><span class="muted">${fmtDate(e.date)} ${e.start}</span><div class="grow">${esc(e.title)}</div></div>`).join("") || '<p class="muted">Rien de prévu</p>'}</div>
     <div class="glass card"><h3>Humeur du jour</h3><div class="row">${MOODS.map(([l, c], i) => `<button class="btn small" data-mood="${i + 1}" style="${S.mood[t] == i + 1 ? `background:${c};color:#2a1050` : ""}">${l}</button>`).join("")}</div></div>
     <div class="glass card"><h3>Habitudes · 7 derniers jours</h3>${bars(last7().map((d) => { const [a, b] = habitsToday(iso(d)); return [JC[(d.getDay() + 6) % 7][0], b ? (a / b) * 100 : 0, `${a}/${b}`]; }))}</div>
     <div class="glass card"><h3>Énergie · 7 derniers jours</h3>${bars(last7().map((d) => [JC[(d.getDay() + 6) % 7][0], S.energy[iso(d)] || 0, (S.energy[iso(d)] || 0) + " %"]))}</div>
     <div class="glass card"><h3>Mes cours</h3><p class="muted" style="margin:0 0 10px">Tableau de bord officine</p><a class="btn small" href="${COURS_URL}" target="_blank" rel="noopener" style="text-decoration:none">Ouvrir ↗</a></div>
     <div class="glass card"><h3>Hydratation</h3><div class="big">${S.water[t] || 0}/${S.waterGoal || 8}</div><div class="bar"><i style="width:${Math.min(100, ((S.water[t] || 0) / (S.waterGoal || 8)) * 100)}%"></i></div><a href="#corps" class="link" style="display:inline-block;margin-top:8px">+ un verre →</a></div>
     <div class="glass card"><h3>Objectifs de l'année</h3>${S.goals.slice(0, 5).map((g) => `<div style="margin-bottom:8px"><div class="row" style="justify-content:space-between"><span>${esc(g.title)}</span><b>${Math.round(goalPct(g))}%</b></div><div class="bar"><i style="width:${goalPct(g)}%"></i></div></div>`).join("") || '<p class="muted">Aucun objectif</p>'}</div>
     </div>`;
  bindQuick();
  $("#main").onclick = (e) => { const b = e.target.closest("[data-mood]"); if (b) { S.mood[t] = +b.dataset.mood; commit(); } };
}

function renderToday() {
  const t = today(), evs = S.events.filter((e) => e.date === t).sort(evSort), done = (S.habitLog[t] ||= []);
  const tasks = S.tasks.filter((x) => !x.done && (!x.due || x.due <= t));
  $("#main").innerHTML = head("Aujourd'hui", new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })) + quickBar() +
    `<div class="glass card" style="margin-bottom:16px"><p class="quote">${esc(quote())}</p></div>` +
    `<div class="grid"><div class="glass card"><h3>Agenda</h3>${evs.map((e) => `<div class="item"><span class="pill" style="background:${CATS[e.cat][1]}">${e.start} – ${e.end}</span><div class="grow">${esc(e.title)}</div></div>`).join("") || '<p class="muted">Journée libre ✨</p>'}</div>
     <div class="glass card"><h3>À faire</h3>${tasks.map((x) => `<div class="item"><button class="chk" data-task="${x.id}"></button><div class="grow">${esc(x.title)}</div></div>`).join("") || '<p class="muted">Tout est fait 🎉</p>'}</div>
     <div class="glass card"><h3>Habitudes</h3>${S.habits.map((h) => `<div class="item ${done.includes(h.id) ? "done" : ""}"><button class="chk ${done.includes(h.id) ? "on" : ""}" data-hab="${h.id}">${done.includes(h.id) ? "✓" : ""}</button><div class="grow">${esc(h.name)}</div></div>`).join("") || '<p class="muted">Ajoute tes habitudes dans Santé → Habitudes</p>'}</div>
     <div class="glass card"><h3>Humeur</h3><div class="row">${MOODS.map(([l, c], i) => `<button class="btn small" data-mood="${i + 1}" style="${S.mood[t] == i + 1 ? `background:${c};color:#2a1050` : ""}">${l}</button>`).join("")}</div></div>
     <div class="glass card"><h3>Énergie</h3><p class="muted" style="margin:0 0 8px">Combien t'en as aujourd'hui ?</p><input class="energy" type="range" min="0" max="100" step="5" id="en" value="${S.energy[t] || 50}"><div class="big" id="env">${S.energy[t] || 50} %</div></div>
     <div class="glass card"><h3>Sommeil</h3><div class="row"><label class="muted">Couchée <input type="time" id="sb" value="${(S.sleep[t] || {}).bed || ""}"></label><label class="muted">Levée <input type="time" id="sw" value="${(S.sleep[t] || {}).wake || ""}"></label></div>
       <div class="big" style="margin-top:8px">${sleepHours(t) != null ? sleepHours(t).toFixed(1).replace(".", ",") + " h" : "—"}</div><p class="muted" style="margin:0">Objectif : 7 à 9 h</p></div>
     <div class="glass card" style="text-align:center"><h3>Respirer</h3><p class="muted" style="margin:0">Trois respirations lentes, 30 secondes</p><div class="breath" id="br"></div><button class="btn" id="brb">Commencer</button></div></div>`;
  bindQuick();
  $("#main").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.task) { S.tasks.find((x) => x.id === b.dataset.task).done = true; commit(); }
    if (b.dataset.hab) { const id = b.dataset.hab; S.habitLog[t] = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]; commit(); }
    if (b.dataset.mood) { S.mood[t] = +b.dataset.mood; commit(); }
    if (b.id === "brb") {
      const br = $("#br"); let n = 0; b.disabled = true; b.textContent = "Inspire…";
      const step = () => { if (n >= 6) { b.disabled = false; b.textContent = "Recommencer"; br.classList.remove("in"); return; }
        br.classList.toggle("in", n % 2 === 0); b.textContent = n % 2 === 0 ? "Inspire…" : "Expire…"; n++; setTimeout(step, 5000); };
      step();
    }
  };
  $("#main").oninput = (e) => { if (e.target.id === "en") { S.energy[t] = +e.target.value; $("#env").textContent = e.target.value + " %"; save(); } };
  $("#main").onchange = (e) => { if (e.target.id === "sb" || e.target.id === "sw") { S.sleep[t] = { bed: $("#sb").value, wake: $("#sw").value }; commit(); } };
}

function renderTasks() {
  const col = (x) => (x.done ? "done" : x.col || "todo");
  const COLS = [["todo", "À faire"], ["later", "Plus tard"], ["done", "Fait"]];
  const card = (x) => `<div class="item ${x.done ? "done" : ""}"><button class="chk ${x.done ? "on" : ""}" data-t="${x.id}">${x.done ? "✓" : ""}</button>
    <div class="grow">${esc(x.title)}${x.due ? ` <span class="muted">· ${fmtDate(x.due)}</span>` : ""}</div>
    ${col(x) === "todo" ? `<button class="link" title="Plus tard" data-mv="${x.id}" data-to="later">→</button>` : col(x) === "later" ? `<button class="link" title="À faire" data-mv="${x.id}" data-to="todo">←</button>` : ""}
    <button class="link x" data-del="${x.id}">✕</button></div>`;
  $("#main").innerHTML = head("Mes tâches", `${S.tasks.filter((x) => !x.done).length} à faire`) + quickBar() +
    `<div class="glass card" style="margin-bottom:16px"><form class="form" id="tf" style="margin:0"><input name="t" placeholder="Nouvelle tâche"><input name="d" type="date"><button class="btn primary">Ajouter</button></form></div>
     <div class="kan">${COLS.map(([k, l]) => { const xs = S.tasks.filter((x) => col(x) === k); return `<div class="glass col3"><h3>${l} <span class="muted">${xs.length}</span></h3><div class="list">${(k === "done" ? xs.slice(0, 40) : xs).map(card).join("") || '<p class="muted">—</p>'}</div>
       ${k === "done" && xs.length ? '<button class="link" id="clr" style="margin-top:10px">Vider</button>' : ""}</div>`; }).join("")}</div>`;
  bindQuick();
  $("#tf").onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); const t = f.get("t").trim(); if (t) { S.tasks.unshift({ id: uid(), title: t, due: f.get("d"), done: false, col: "todo" }); commit(); } };
  $("#main").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.t) { const x = S.tasks.find((y) => y.id === b.dataset.t); x.done = !x.done; commit(); }
    if (b.dataset.mv) { S.tasks.find((y) => y.id === b.dataset.mv).col = b.dataset.to; commit(); }
    if (b.dataset.del) { S.tasks = S.tasks.filter((y) => y.id !== b.dataset.del); commit(); }
    if (b.id === "clr") { S.tasks = S.tasks.filter((y) => !y.done); commit(); }
  };
}

function renderYear() {
  const Y = +(localStorage.getItem("yearView") || (new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear()));
  let cells = "";
  for (let m = 0; m < 12; m++) {
    cells += `<div class="m">${MOIS[m].slice(0, 3)}</div>`;
    const nd = new Date(Y, m + 1, 0).getDate();
    for (let d = 1; d <= 31; d++) {
      const k = `${Y}-${pad(m + 1)}-${pad(d)}`, v = S.mood[k];
      cells += d > nd ? '<div class="d no"></div>' : `<div class="d ${k === today() ? "t" : ""}" data-k="${k}" title="${d} ${MOIS[m]}${v ? " · " + MOODS[v - 1][0] : ""}" style="${v ? `background:${MOODS[v - 1][1]}` : ""}"></div>`;
    }
  }
  const counts = MOODS.map((_, i) => Object.entries(S.mood).filter(([k, v]) => k.startsWith(Y) && v === i + 1).length);
  $("#main").innerHTML = head("Ton année", "Une case par jour : clique pour choisir ton humeur",
    `<div class="row"><button class="btn" id="yp">‹</button><b style="font:600 22px Fraunces">${Y}</b><button class="btn" id="yn">›</button></div>`) +
    `<div class="glass"><div class="year">${cells}</div></div><div class="legend" style="margin-top:12px">${MOODS.map(([l, c], i) => `<span><i style="background:${c}"></i>${l} (${counts[i]})</span>`).join("")}</div>`;
  $("#yp").onclick = () => { try { localStorage.setItem("yearView", Y - 1); } catch (e) {} render(); };
  $("#yn").onclick = () => { try { localStorage.setItem("yearView", Y + 1); } catch (e) {} render(); };
  $("#main").onclick = (e) => { const c = e.target.closest(".d[data-k]"); if (!c) return; const k = c.dataset.k; S.mood[k] = ((S.mood[k] || 0) % 6) + 1; if (S.mood[k] > 5) delete S.mood[k]; commit(); };
}

function renderWheel() {
  const N = WHEEL.length, R = 130, cx = 170, cy = 170;
  const pt = (i, r) => [cx + r * Math.sin((2 * Math.PI * i) / N), cy - r * Math.cos((2 * Math.PI * i) / N)];
  const poly = WHEEL.map((w, i) => pt(i, (R * (S.wheel[w] || 0)) / 10).join(",")).join(" ");
  const rings = [2, 4, 6, 8, 10].map((v) => `<polygon points="${WHEEL.map((_, i) => pt(i, (R * v) / 10).join(",")).join(" ")}" fill="none" stroke="rgba(255,255,255,.12)"/>`).join("");
  const labels = WHEEL.map((w, i) => { const [x, y] = pt(i, R + 22); return `<text x="${x}" y="${y}" fill="#bfb0d9" font-size="11" text-anchor="middle" dominant-baseline="middle">${w}</text>`; }).join("");
  $("#main").innerHTML = head("Roue de la vie", "Note chaque domaine de 0 à 10 pour voir où mettre ton énergie") +
    `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))"><div class="glass card" style="display:grid;place-items:center">
     <svg viewBox="-20 -10 380 360" width="100%" style="max-width:420px">${rings}<polygon points="${poly}" fill="rgba(201,160,255,.35)" stroke="#c9a0ff" stroke-width="2"/>${labels}</svg></div>
     <div class="glass card">${WHEEL.map((w) => `<label class="row" style="justify-content:space-between;margin-bottom:8px"><span>${w}</span><span class="row"><input type="range" min="0" max="10" value="${S.wheel[w] || 0}" data-w="${w}"><b style="width:22px;text-align:right">${S.wheel[w] || 0}</b></span></label>`).join("")}</div></div>`;
  $("#main").oninput = (e) => { if (e.target.dataset.w) { S.wheel[e.target.dataset.w] = +e.target.value; save(); renderWheel(); } };
}

function renderGoals() {
  const Y = new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  $("#main").innerHTML = head(`Objectifs ${Y}`, "Découpe chaque objectif en petites étapes : la progression se calcule toute seule") +
    `<div class="glass card" style="margin-bottom:16px"><form class="form" id="gf" style="margin:0"><input name="t" placeholder="Objectif (ex : lire 24 livres)"><select name="a">${WHEEL.map((w) => `<option>${w}</option>`).join("")}</select><button class="btn primary">Ajouter</button></form></div>
     <div class="goals">${S.goals.map((g) => `<div class="glass goal"><div class="top"><div><span class="tag">${esc(g.area)}</span><h3 style="margin-top:6px">${esc(g.title)}</h3></div>${ring(goalPct(g))}</div>
       ${(g.steps || []).map((st, k) => `<div class="step ${st.done ? "done" : ""}"><button class="chk ${st.done ? "on" : ""}" data-g="${g.id}" data-s="${k}">${st.done ? "✓" : ""}</button><span style="flex:1">${esc(st.t)}</span><button class="link x" data-g="${g.id}" data-sdel="${k}">✕</button></div>`).join("")}
       <form class="row" data-add="${g.id}"><input name="s" placeholder="+ une étape" style="flex:1"></form>
       ${!(g.steps || []).length ? `<div class="row"><input type="range" min="0" max="100" step="5" value="${g.progress || 0}" data-gp="${g.id}" style="flex:1"><span class="muted">manuel</span></div>` : ""}
       <button class="link" data-del="${g.id}" style="align-self:flex-end;font-size:12px">Supprimer l'objectif</button></div>`).join("") || '<p class="muted">Ajoute ton premier objectif</p>'}</div>`;
  $("#gf").onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); const t = f.get("t").trim(); if (t) { S.goals.push({ id: uid(), title: t, area: f.get("a"), progress: 0, steps: [] }); commit(); } };
  $("#main").onsubmit = (e) => { const g = e.target.dataset.add; if (!g) return; e.preventDefault(); const v = new FormData(e.target).get("s").trim(); if (v) { const x = S.goals.find((y) => y.id === g); (x.steps ||= []).push({ t: v, done: false }); commit(); } };
  $("#main").oninput = (e) => { const id = e.target.dataset.gp; if (id) { S.goals.find((g) => g.id === id).progress = +e.target.value; save(); } };
  $("#main").onchange = (e) => { if (e.target.dataset.gp) render(); };
  $("#main").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return; const g = S.goals.find((y) => y.id === b.dataset.g || y.id === b.dataset.del);
    if (b.dataset.s != null && b.dataset.g) { g.steps[+b.dataset.s].done = !g.steps[+b.dataset.s].done; commit(); }
    if (b.dataset.sdel != null) { g.steps.splice(+b.dataset.sdel, 1); commit(); }
    if (b.dataset.del) { S.goals = S.goals.filter((y) => y.id !== b.dataset.del); commit(); }
  };
}

function renderBooks() {
  const Y = new Date().getFullYear();
  const cur = S.books.filter((b) => b.status === "En cours"), read = S.books.filter((b) => b.status === "Lu"), todo = S.books.filter((b) => b.status === "À lire");
  const readY = read.filter((b) => (b.doneAt || "").startsWith(String(Y)) || (!b.doneAt));
  const COL = ["#f7b6c2", "#b9e3f2", "#f3d9a4", "#c8f0d0", "#d9c3ff", "#f5c76b", "#ffb38a", "#a8e6cf"];
  $("#main").innerHTML = head("Ma bibliothèque", `${readY.length} livre(s) lu(s) sur ${S.bookGoal} prévus en ${Y}`,
    `<label class="row muted">Objectif <input type="number" id="bg" value="${S.bookGoal}" style="width:70px"> livres</label>`) +
    `<div class="glass card" style="margin-bottom:16px"><form class="form" id="bf" style="margin:0"><input name="t" placeholder="Titre"><input name="a" placeholder="Auteur"><input name="p" type="number" placeholder="Pages"><select name="s"><option>À lire</option><option>En cours</option><option>Lu</option></select><button class="btn primary">Ajouter</button></form></div>
     <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
     ${cur.map((b) => `<div class="glass card"><div class="muted" style="font-size:12px">En ce moment</div><div class="row" style="align-items:flex-start;margin-top:8px"><div class="cover">${esc(b.title)}</div>
       <div style="flex:1"><h3>${esc(b.title)}</h3><div class="muted">${esc(b.author || "")}</div><div class="big">${b.read || 0}<span class="muted" style="font-size:13px"> / ${b.pages || "?"} pages</span></div>
       <div class="bar"><i style="width:${b.pages ? Math.min(100, ((b.read || 0) / b.pages) * 100) : 0}%"></i></div>
       <div class="row" style="margin-top:10px"><button class="btn small" data-plus="${b.id}">+ 10 pages</button><button class="btn small" data-fin="${b.id}">J'ai fini</button></div></div></div></div>`).join("")}
     <div class="glass card"><h3>À lire ensuite</h3>${todo.map((b, i) => `<div class="item"><span class="muted">${i + 1}.</span><div class="grow">${esc(b.title)} <span class="muted">${esc(b.author || "")}</span></div><button class="btn small" data-start="${b.id}">Commencer</button><button class="link x" data-del="${b.id}">✕</button></div>`).join("") || '<p class="muted">Ta pile à lire est vide</p>'}</div></div>
     <div class="glass card" style="margin-top:16px"><h3>Lus en ${Y} <span class="muted">${readY.length} sur ${S.bookGoal}</span></h3>
     <div class="shelf">${readY.map((b, i) => `<div class="spine" title="${esc(b.title)}" data-del="${b.id}" style="background:${COL[i % COL.length]};height:${100 + ((b.title.length * 7) % 40)}px">${esc(b.title)}</div>`).join("") || '<p class="muted">Tes livres terminés viendront se ranger ici</p>'}</div></div>`;
  $("#bf").onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); const t = f.get("t").trim(); if (!t) return;
    S.books.push({ id: uid(), title: t, author: f.get("a").trim(), pages: +f.get("p") || 0, read: 0, status: f.get("s"), doneAt: f.get("s") === "Lu" ? today() : "" }); commit(); };
  $("#bg").onchange = (e) => { S.bookGoal = Math.max(1, +e.target.value || 24); commit(); };
  $("#main").onclick = (e) => {
    const b = e.target.closest("[data-plus],[data-fin],[data-start],[data-del]"); if (!b) return;
    const bk = S.books.find((x) => x.id === (b.dataset.plus || b.dataset.fin || b.dataset.start || b.dataset.del));
    if (b.dataset.plus) bk.read = Math.min(bk.pages || Infinity, (bk.read || 0) + 10);
    if (b.dataset.fin) { bk.status = "Lu"; bk.read = bk.pages; bk.doneAt = today(); }
    if (b.dataset.start) bk.status = "En cours";
    if (b.dataset.del) { if (b.classList.contains("spine") && !confirm(`Retirer « ${bk.title} » de l'étagère ?`)) return; S.books = S.books.filter((x) => x !== bk); }
    commit();
  };
}

function renderHabits() {
  const days = [...Array(7)].map((_, i) => addDays(monday(new Date()), i));
  const streak = (h) => { let n = 0, d = new Date(); if (!(S.habitLog[iso(d)] || []).includes(h.id)) d = addDays(d, -1); while ((S.habitLog[iso(d)] || []).includes(h.id)) { n++; d = addDays(d, -1); } return n; };
  $("#main").innerHTML = head("Habitudes", "Coche chaque jour ce que tu as fait cette semaine") +
    `<div class="glass card"><form class="form" id="hf"><input name="n" placeholder="Nouvelle habitude (ex : boire 2 L d'eau)"><button class="btn primary">Ajouter</button></form>
     ${S.habits.length ? `<div style="overflow:auto"><table class="hab"><tr><th></th>${days.map((d, i) => `<th>${JC[i]}<br>${d.getDate()}</th>`).join("")}<th>Série</th><th></th></tr>
     ${S.habits.map((h) => `<tr><td>${esc(h.name)}</td>${days.map((d) => { const on = (S.habitLog[iso(d)] || []).includes(h.id); return `<td style="text-align:center"><button class="chk ${on ? "on" : ""}" data-h="${h.id}" data-d="${iso(d)}" style="margin:auto">${on ? "✓" : ""}</button></td>`; }).join("")}
     <td style="text-align:center">🔥 ${streak(h)}</td><td><button class="link" data-del="${h.id}">✕</button></td></tr>`).join("")}</table></div>` : '<p class="muted">Ajoute ta première habitude</p>'}</div>`;
  $("#hf").onsubmit = (e) => { e.preventDefault(); const n = new FormData(e.target).get("n").trim(); if (n) { S.habits.push({ id: uid(), name: n }); commit(); } };
  $("#main").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.h) { const l = (S.habitLog[b.dataset.d] ||= []); S.habitLog[b.dataset.d] = l.includes(b.dataset.h) ? l.filter((x) => x !== b.dataset.h) : [...l, b.dataset.h]; commit(); }
    if (b.dataset.del) { S.habits = S.habits.filter((h) => h.id !== b.dataset.del); commit(); }
  };
}

function renderRepas() {
  const days = [...Array(7)].map((_, i) => addDays(weekStart, i)), k = iso(weekStart);
  const w = (S.repas[k] ||= {});
  $("#main").innerHTML = head("Repas", "Ton menu de la semaine", `<div class="row"><button class="btn" id="rp">‹</button><span>Semaine du ${weekStart.getDate()} ${MOIS[weekStart.getMonth()]}</span><button class="btn" id="rn">›</button></div>`) +
    `<div class="glass card" style="overflow:auto"><table class="hab"><tr><th></th><th>Midi</th><th>Soir</th></tr>
     ${days.map((d, i) => `<tr><td>${JOURS[i]} ${d.getDate()}</td>${["midi", "soir"].map((m) => `<td><input style="width:100%" data-r="${i}-${m}" value="${esc(w[`${i}-${m}`] || "")}"></td>`).join("")}</tr>`).join("")}</table></div>`;
  $("#rp").onclick = () => { weekStart = addDays(weekStart, -7); render(); };
  $("#rn").onclick = () => { weekStart = addDays(weekStart, 7); render(); };
  $("#main").oninput = (e) => { if (e.target.dataset.r) { w[e.target.dataset.r] = e.target.value; save(); } };
}

const COURS_URL = "https://claude.ai/artifact/6etdr9LFJD4UMC2sQ4pyGY";
function renderCours() {
  $("#main").innerHTML = head("Mes cours", "Ton tableau de bord officine : échéances, planning, cours cochés, quiz, thèse, intérim") +
    `<div class="glass card" style="display:flex;flex-direction:column;gap:14px;align-items:flex-start">
      <h3>Tableau de bord officine · 5e année</h3>
      <p class="muted" style="margin:0">Il reste sur Claude, là où ses quiz du lendemain sont préparés et où tout est déjà enregistré. Il s'ouvre dans un nouvel onglet.</p>
      <a class="btn primary" href="${COURS_URL}" target="_blank" rel="noopener" style="text-decoration:none">Ouvrir mon tableau de bord ↗</a></div>`;
}

function renderCorps() {
  const t = today(), w = S.water[t] || 0, goal = S.waterGoal || 8;
  const ws = [...S.weight].sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
  let spark = '<p class="muted">Ajoute une première pesée</p>';
  if (ws.length > 1) {
    const vs = ws.map((x) => +x.kg), lo = Math.min(...vs) - 0.5, hi = Math.max(...vs) + 0.5;
    const pts = vs.map((v, i) => `${(i / (vs.length - 1)) * 300},${90 - ((v - lo) / (hi - lo)) * 80}`).join(" ");
    spark = `<svg viewBox="0 -5 300 100" width="100%" height="110"><polyline points="${pts}" fill="none" stroke="#f5c76b" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
  }
  const last = ws.length ? ws[ws.length - 1] : null, first = ws.length ? ws[0] : null;
  const wkStart = iso(monday(new Date())), sessions = (S.lists.sport || []).filter((x) => x.date >= wkStart);
  const sleeps = last7().map((d) => [JC[(d.getDay() + 6) % 7][0], Math.min(100, ((sleepHours(iso(d)) || 0) / 9) * 100), (sleepHours(iso(d)) || 0).toFixed(1) + " h"]);
  const avgE = last7().map((d) => S.energy[iso(d)]).filter((v) => v != null);
  $("#main").innerHTML = head("Mon corps", "Eau, sommeil, énergie, poids et sport en un coup d'œil") +
    `<div class="grid">
     <div class="glass card"><h3>Hydratation</h3><div class="row" style="justify-content:space-between">${ring((w / goal) * 100, 80)}
       <div style="text-align:right"><div class="big">${w}/${goal}</div><div class="muted">verres aujourd'hui</div></div></div>
       <div class="row" style="margin-top:10px"><button class="btn small" id="wminus" ${w ? "" : "disabled"}>−</button><button class="btn primary small" id="wplus">+ 1 verre</button>
       <label class="muted row" style="margin-left:auto">Objectif <input type="number" id="wg" value="${goal}" style="width:56px"></label></div></div>
     <div class="glass card"><h3>Sommeil · 7 nuits</h3>${bars(sleeps)}<p class="muted" style="margin:6px 0 0">À remplir dans Aujourd'hui (coucher / lever)</p></div>
     <div class="glass card"><h3>Énergie</h3><div class="big">${avgE.length ? Math.round(avgE.reduce((a, b) => a + b, 0) / avgE.length) : "—"} %</div><p class="muted" style="margin:0">en moyenne sur 7 jours</p>
       ${bars(last7().map((d) => [JC[(d.getDay() + 6) % 7][0], S.energy[iso(d)] || 0, (S.energy[iso(d)] || 0) + " %"]))}</div>
     <div class="glass card"><h3>Sport cette semaine</h3><div class="big">${sessions.length}</div><p class="muted" style="margin:0">séance(s) · ${sessions.reduce((a, x) => a + (+x.duree || 0), 0)} min</p>
       ${sessions.slice(0, 4).map((x) => `<div class="muted">• ${esc(x.type || "Séance")} ${x.duree ? "· " + esc(x.duree) + " min" : ""}</div>`).join("")}<a href="#sport" class="link" style="display:inline-block;margin-top:8px">Ajouter une séance →</a></div>
     <div class="glass card" style="grid-column:span 2;min-width:0"><h3>Poids</h3>
       <div class="row" style="justify-content:space-between;align-items:flex-end"><div><div class="big">${last ? (+last.kg).toFixed(1).replace(".", ",") + " kg" : "—"}</div>
       ${first && last && first !== last ? `<div class="muted">${(last.kg - first.kg >= 0 ? "+" : "") + (last.kg - first.kg).toFixed(1).replace(".", ",")} kg depuis le ${fmtDate(first.date)}</div>` : ""}</div>
       <form class="row" id="kgf"><input type="number" step="0.1" name="kg" placeholder="kg" style="width:90px"><input type="date" name="d" value="${t}"><button class="btn small">Ajouter</button></form></div>${spark}</div>
     </div>`;
  $("#wplus").onclick = () => { S.water[t] = w + 1; commit(); };
  $("#wminus").onclick = () => { S.water[t] = Math.max(0, w - 1); commit(); };
  $("#wg").onchange = (e) => { S.waterGoal = Math.max(1, +e.target.value || 8); commit(); };
  $("#kgf").onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target), kg = parseFloat(String(f.get("kg")).replace(",", "."));
    if (kg > 0) { S.weight = S.weight.filter((x) => x.date !== f.get("d")); S.weight.push({ date: f.get("d"), kg }); commit(); } };
}

function render() {
  $("#main").onclick = $("#main").oninput = $("#main").onchange = $("#main").onsubmit = null;
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.k === view));
  const views = { dashboard: renderDashboard, today: renderToday, week: renderWeek, tasks: renderTasks, year: renderYear, wheel: renderWheel, goals: renderGoals, habits: renderHabits, repas: renderRepas, livres: renderBooks, cours: renderCours, corps: renderCorps };
  if (views[view]) views[view](); else if (LISTS[view]) renderList(view); else { view = "dashboard"; renderDashboard(); }
  window.scrollTo(0, 0);
}

(function bokeh() {
  const b = document.createElement("div"); b.className = "bokeh";
  for (let i = 0; i < 22; i++) { const s = 6 + Math.random() * 26, el = document.createElement("i");
    el.style.cssText = `width:${s}px;height:${s}px;left:${Math.random() * 100}%;top:${100 + Math.random() * 20}%;opacity:${0.25 + Math.random() * 0.5};animation-duration:${25 + Math.random() * 35}s;animation-delay:-${Math.random() * 60}s`;
    b.appendChild(el); }
  document.body.prepend(b);
})();
boot();
})();
