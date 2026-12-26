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
  objectifs: ["Objectifs", "var(--goal)"], moi: ["Moi", "var(--me)"], cours: ["Cours", "#a9c8ff"] };
const MOODS = [["Difficile", "#6b5b95"], ["Bof", "#8e7cc3"], ["Correct", "#c9a0ff"], ["Bien", "#f7b6c2"], ["Génial", "#f5c76b"]];
const WHEEL = ["Santé", "Travail", "Argent", "Amour", "Famille", "Amis", "Loisirs", "Développement perso"];

const EMPTY = { events: [], tasks: [], habits: [], habitLog: {}, mood: {}, wheel: {}, goals: [], repas: {}, lists: {}, energy: {}, sleep: {}, books: [], bookGoal: 24, water: {}, waterGoal: 8, weight: [], meals: {}, dishes: null, nutri: { kcal: 2000, p: 110, g: 230, l: 65 } };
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
  if (S.cours || S.work) work();
  $("#login").hidden = true; $("#app").hidden = false;
  view = location.hash.slice(1) || "dashboard";
  if (location.hash.startsWith("#import=")) { await importCours(); view = location.hash.slice(1) || "dashboard"; }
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
$("#export").onclick = async () => {
  // export complet : tout le planner + les photos (intégrées en base64) dans un seul fichier JSON
  toast("⇩ Préparation de l'export…");
  const ids = new Set(); JSON.stringify(S, (k, v) => { if (k === "photo" && typeof v === "string") ids.add(v); return v; });
  const photos = {};
  for (const id of ids) { try { const b = await (await fetch("/api/photo/" + encodeURIComponent(id))).blob();
    photos[id] = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); } catch (e) {} }
  const data = { app: "Mon année 2027", exportedAt: new Date().toISOString(), compte: $("#me").textContent, state: S, photos };
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
  a.download = `mon-annee-${($("#me").textContent || "export").toLowerCase()}-${today()}.json`; a.click(); toast("✓ Export téléchargé");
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
  ["Santé", [["corps", "♥", "Mon corps"], ["habits", "◉", "Habitudes"], ["defis", "♛", "Défis"], ["sport", "⚡", "Sport"], ["repas", "◐", "Repas"]]],
  ["Vie", [["argent", "€", "Argent"], ["livres", "❏", "Bibliothèque"], ["voyages", "✈", "Voyages"], ["maison", "⌂", "Maison"], ["proches", "♡", "Proches"]]],
];
function buildNav() {
  const nav = [...NAV.slice(0, 1), ["Travail", [["travail", "💼", "Mon travail"]]], ...(S.cours ? [["Études", [["cours", "🎓", "Mes cours"]]]] : []), ...NAV.slice(1)];
  $("#nav").innerHTML = nav.map(([t, items]) => (t ? `<h4>${t}</h4>` : "") +
    items.map(([k, i, l]) => `<a href="#${k}" data-k="${k}"><i>${i}</i>${l}</a>`).join("")).join("");
}
window.addEventListener("hashchange", async () => { if (location.hash.startsWith("#import=")) { if (!$("#app").hidden) { await importCours(); buildNav(); render(); } return; } view = location.hash.slice(1) || "dashboard"; $("#side").classList.remove("open"); render(); });
$("#burger").onclick = () => $("#side").classList.toggle("open");
$("#backdrop").onclick = () => $("#side").classList.remove("open");
const isMobile = () => matchMedia("(max-width:860px)").matches;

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
    <label>Lieu<input id="e-p" value="${esc(ev.place || "")}" placeholder="Facultatif"></label>${ev.note ? `<p class="muted" style="margin:0;font-size:13px">${esc(ev.note)}</p>` : ""}
    <div class="row"><label style="flex:1">Début<input id="e-s" type="time" value="${ev.start}"></label><label style="flex:1">Fin<input id="e-e" type="time" value="${ev.end}"></label></div>
    <label>Catégorie<select id="e-c">${Object.entries(CATS).map(([k, [l]]) => `<option value="${k}" ${k === ev.cat ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <div class="row" style="justify-content:space-between;margin-top:6px">${isNew ? "<span></span>" : '<button class="btn" id="e-del">Supprimer</button>'}
    <div class="row"><button class="btn" id="e-x">Annuler</button><button class="btn primary" id="e-ok">Enregistrer</button></div></div>`;
  $("#modal").hidden = false; $("#e-t").focus();
  $("#e-x").onclick = closeModal;
  $("#e-ok").onclick = () => {
    Object.assign(ev, { title: $("#e-t").value.trim() || "Sans titre", place: $("#e-p").value.trim(), date: $("#e-d").value, start: $("#e-s").value, end: $("#e-e").value, cat: $("#e-c").value });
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
let mDay = null;
function renderWeek() {
  const all7 = [...Array(7)].map((_, i) => addDays(weekStart, i)), t = today();
  if (!mDay || mDay < iso(weekStart) || mDay > iso(all7[6])) mDay = all7.some((d) => iso(d) === t) ? t : iso(weekStart);
  const days = isMobile() ? all7.filter((d) => iso(d) === mDay) : all7;
  const end = addDays(weekStart, 6);
  const range = `${weekStart.getDate()} ${weekStart.getMonth() !== end.getMonth() ? MC[weekStart.getMonth()] + " " : ""}– ${end.getDate()} ${MOIS[end.getMonth()]} ${end.getFullYear()}`;
  $("#main").innerHTML = head("Ma semaine", "Glisse un rendez-vous pour le déplacer, clique pour le modifier",
    `<div class="row"><button class="btn" id="wp">‹</button><button class="btn" id="wt">Aujourd'hui</button><button class="btn" id="wn">›</button><button class="btn" id="wics" title="Importer un emploi du temps (.ics)">⇪ .ics</button><button class="btn primary" id="wa">+ Rendez-vous</button></div>`) +
    quickBar() + `<h2 style="margin:0 0 10px">${range}</h2>
    <div class="cats">${Object.values(CATS).map(([l, c]) => `<span class="pill" style="background:${c}">${l}</span>`).join("")}</div>
    <div class="daystrip">${all7.map((d, i) => `<button data-mday="${iso(d)}" class="${iso(d) === mDay ? "on" : ""} ${iso(d) === t ? "today" : ""}">${JC[i]}<b>${d.getDate()}</b></button>`).join("")}</div>
    <div class="glass week"><div class="wk" style="grid-template-columns:46px repeat(${days.length},minmax(110px,1fr))"><div></div>${days.map((d) => `<div class="dh ${iso(d) === t ? "today" : ""}">${JC[(d.getDay() + 6) % 7]}<b>${d.getDate()}</b></div>`).join("")}
    <div class="hours">${[...Array(H1 - H0)].map((_, i) => `<div class="hour">${H0 + i} h</div>`).join("")}</div>
    ${days.map((d) => `<div class="col ${iso(d) === t ? "today" : ""}" data-date="${iso(d)}" style="height:${(H1 - H0) * PX}px"></div>`).join("")}</div></div>`;
  days.forEach((d) => {
    const col = $(`.col[data-date="${iso(d)}"]`);
    const list = [...S.events.filter((e) => e.date === iso(d)), ...workEvents(iso(d))].sort((a, b) => toMin(a.start) - toMin(b.start));
    // chevauchements : les rendez-vous qui se croisent se partagent la largeur
    let cluster = [], cEnd = -1;
    const flush = () => { const lanes = []; cluster.forEach((e) => { let l = lanes.findIndex((end) => end <= toMin(e.start)); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = toMin(e.end); e._lane = l; });
      cluster.forEach((e) => { e._lanes = lanes.length; }); cluster = []; };
    list.forEach((e) => { if (toMin(e.start) >= cEnd) { flush(); cEnd = -1; } cluster.push(e); cEnd = Math.max(cEnd, toMin(e.end)); }); flush();
    list.forEach((e) => { const el = evEl(e); if (e._lanes > 1) { const w = 100 / e._lanes; el.style.left = `calc(${e._lane * w}% + 3px)`; el.style.right = "auto"; el.style.width = `calc(${w}% - 6px)`; } delete e._lane; delete e._lanes; col.appendChild(el); });
    if (iso(d) === t) { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); if (m >= H0 * 60 && m <= H1 * 60) col.insertAdjacentHTML("beforeend", `<div class="now" style="top:${((m - H0 * 60) / 60) * PX}px"></div>`); }
  });
  document.querySelectorAll("[data-mday]").forEach((b) => (b.onclick = () => { mDay = b.dataset.mday; render(); }));
  const wkEl = $(".week"); let tx = null;
  wkEl.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
  wkEl.addEventListener("touchend", (e) => { if (tx == null || !isMobile()) return; const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) < 60) return; const nd = iso(addDays(parseISO(mDay), dx < 0 ? 1 : -1)); mDay = nd; weekStart = monday(parseISO(nd)); render(); });
  $("#wp").onclick = () => { weekStart = addDays(weekStart, -7); mDay = null; render(); };
  $("#wn").onclick = () => { weekStart = addDays(weekStart, 7); mDay = null; render(); };
  $("#wt").onclick = () => { weekStart = monday(new Date()); mDay = null; render(); };
  $("#wa").onclick = () => editEvent();
  $("#wics").onclick = () => { const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".ics,text/calendar";
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return; const n = mergeEvents(parseICS(await f.text())); toast(`📅 ${n} cours importé(s) ou mis à jour`); commit(); }; inp.click(); };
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
  el.innerHTML = `<b>${esc(e.title)}</b>${e.start} – ${e.end}${e.place ? `<div style="opacity:.75">${esc(e.place)}</div>` : ""}`;
  if (e.note) el.title = e.note;
  if (e.virtual) { el.style.cursor = "pointer"; el.style.opacity = ".92"; el.innerHTML = `<b>💼 ${esc(e.title)}</b>${e.start} – ${e.end}`; el.onclick = () => (location.hash = "#travail"); return el; }
  if (isMobile()) { el.onclick = () => editEvent(e); return el; }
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
  const t = today(), evs = [...S.events.filter((e) => e.date === t), ...workEvents(t)].sort(evSort), open = S.tasks.filter((x) => !x.done);
  const [hd, ht] = habitsToday(), gAvg = S.goals.length ? Math.round(S.goals.reduce((a, g) => a + goalPct(g), 0) / S.goals.length) : 0;
  const d = new Date(), start = new Date(d.getFullYear(), 0, 1), dayN = Math.floor((d - start) / 864e5) + 1;
  const upcoming = S.events.filter((e) => e.date > t).sort(evSort).slice(0, 5);
  $("#main").innerHTML = head(`Bonjour 💜`, `${JOURS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MOIS[d.getMonth()]} · jour ${dayN} de l'année`) + quickBar() +
    `<div class="glass card" style="margin-bottom:16px"><p class="quote">${esc(quote())}</p></div>` +
    `<div class="grid">
     <div class="glass card"><h3>Aujourd'hui</h3>${evs.map((e) => `<div class="item"><span class="pill" style="background:${(CATS[e.cat] || CATS.moi)[1]}">${e.start}</span><div class="grow">${esc(e.title)}</div></div>`).join("") || '<p class="muted">Aucun rendez-vous</p>'}</div>
     <div class="glass card"><h3>Tâches</h3><div class="big">${open.length}</div><p class="muted">à faire</p>${open.slice(0, 3).map((x) => `<div class="muted">• ${esc(x.title)}</div>`).join("")}</div>
     <div class="glass card"><h3>Habitudes du jour</h3><div class="big">${hd}/${ht}</div><div class="bar"><i style="width:${ht ? (hd / ht) * 100 : 0}%"></i></div></div>
     <div class="glass card"><h3>Objectifs</h3><div class="big">${gAvg} %</div><p class="muted">progression moyenne sur ${S.goals.length} objectif(s)</p></div>
     <div class="glass card"><h3>À venir</h3>${upcoming.map((e) => `<div class="item"><span class="muted">${fmtDate(e.date)} ${e.start}</span><div class="grow">${esc(e.title)}</div></div>`).join("") || '<p class="muted">Rien de prévu</p>'}</div>
     <div class="glass card"><h3>Humeur du jour</h3><div class="row">${MOODS.map(([l, c], i) => `<button class="btn small" data-mood="${i + 1}" style="${S.mood[t] == i + 1 ? `background:${c};color:#2a1050` : ""}">${l}</button>`).join("")}</div></div>
     <div class="glass card"><h3>Habitudes · 7 derniers jours</h3>${bars(last7().map((d) => { const [a, b] = habitsToday(iso(d)); return [JC[(d.getDay() + 6) % 7][0], b ? (a / b) * 100 : 0, `${a}/${b}`]; }))}</div>
     <div class="glass card"><h3>Énergie · 7 derniers jours</h3>${bars(last7().map((d) => [JC[(d.getDay() + 6) % 7][0], S.energy[iso(d)] || 0, (S.energy[iso(d)] || 0) + " %"]))}</div>
     ${S.cours ? coursTile() : ""}
     <div class="glass card"><h3>Hydratation</h3><div class="big">${S.water[t] || 0}/${S.waterGoal || 8}</div><div class="bar"><i style="width:${Math.min(100, ((S.water[t] || 0) / (S.waterGoal || 8)) * 100)}%"></i></div><a href="#corps" class="link" style="display:inline-block;margin-top:8px">+ un verre →</a></div>
     <div class="glass card"><h3>Objectifs de l'année</h3>${S.goals.slice(0, 5).map((g) => `<div style="margin-bottom:8px"><div class="row" style="justify-content:space-between"><span>${esc(g.title)}</span><b>${Math.round(goalPct(g))}%</b></div><div class="bar"><i style="width:${goalPct(g)}%"></i></div></div>`).join("") || '<p class="muted">Aucun objectif</p>'}</div>
     </div>`;
  bindQuick();
  $("#main").onclick = (e) => { const b = e.target.closest("[data-mood]"); if (b) { S.mood[t] = +b.dataset.mood; commit(); } };
}

function renderToday() {
  const t = today(), evs = [...S.events.filter((e) => e.date === t), ...workEvents(t)].sort(evSort), done = (S.habitLog[t] ||= []);
  const tasks = S.tasks.filter((x) => !x.done && (!x.due || x.due <= t));
  $("#main").innerHTML = head("Aujourd'hui", new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })) + quickBar() +
    `<div class="glass card" style="margin-bottom:16px"><p class="quote">${esc(quote())}</p></div>` +
    `<div class="grid"><div class="glass card"><h3>Agenda</h3>${evs.map((e) => `<div class="item"><span class="pill" style="background:${(CATS[e.cat] || CATS.moi)[1]}">${e.start} – ${e.end}</span><div class="grow">${esc(e.title)}</div></div>`).join("") || '<p class="muted">Journée libre ✨</p>'}</div>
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


/* ───────── emploi du temps : import .ics (ADE, Google Agenda…) ───────── */
function parseICS(txt) {
  const raw = txt.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, ""), out = [];
  const dt = (v) => { const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(v || ""); if (!m) return null;
    return m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0))) : new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); };
  const un = (v) => (v || "").replace(/\\n/g, "\n").replace(/\\([,;\\])/g, "$1");
  for (const blk of raw.split("BEGIN:VEVENT").slice(1)) {
    const f = {}; blk.split("\n").forEach((l) => { const i = l.indexOf(":"); if (i > 0) f[l.slice(0, i).split(";")[0]] = l.slice(i + 1); });
    const a = dt(f.DTSTART), b = dt(f.DTEND) || (a && new Date(a.getTime() + 3600e3)); if (!a) continue;
    const note = un(f.DESCRIPTION).split("\n").map((x) => x.trim()).filter((x) => x && !/Export/.test(x) && x !== "???").join(" · ");
    out.push({ id: "ics-" + (f.UID || f.SUMMARY + f.DTSTART).slice(-40), title: un(f.SUMMARY).replace(/\s+/g, " ").trim() || "Cours", date: iso(a),
      start: `${pad(a.getHours())}:${pad(a.getMinutes())}`, end: `${pad(b.getHours())}:${pad(b.getMinutes())}`, cat: "cours", place: un(f.LOCATION), note });
  }
  return out;
}
function mergeEvents(list) { list.forEach((e) => { const i = S.events.findIndex((x) => x.id === e.id); if (i >= 0) S.events[i] = { ...S.events[i], ...e }; else S.events.push(e); }); return list.length; }

/* ───────── photos : réduites dans le navigateur puis envoyées au compte ───────── */
function pickPhoto() {
  return new Promise((resolve) => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return resolve(null);
      try {
        const bmp = await createImageBitmap(f), max = 640, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
        toast("📷 Envoi de la photo…");
        const r = await fetch("/api/photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: c.toDataURL("image/jpeg", 0.82) }) });
        const d = await r.json(); if (!r.ok) { toast(d.error || "Envoi impossible"); return resolve(null); }
        resolve(d.id);
      } catch (e) { toast("Cette image n'a pas pu être lue"); resolve(null); }
    };
    inp.click();
  });
}
const photoTag = (id, size = 44, round = 12) => `<img src="/api/photo/${encodeURIComponent(id)}" alt="" loading="lazy" style="width:${size}px;height:${size}px;border-radius:${round}px;object-fit:cover;flex:none">`;
const dishVisual = (d, size = 44) => d.photo ? photoTag(d.photo, size) : `<span style="font-size:${Math.round(size * 0.6)}px;width:${size}px;text-align:center;flex:none">${d.emoji || "🍽️"}</span>`;

/* ───────── Repas : apports du jour, journal, plats favoris, menu de la semaine ───────── */
const MOMENTS = [["matin", "Petit-déjeuner", "🌅"], ["midi", "Déjeuner", "☀️"], ["collation", "Collation", "🍎"], ["soir", "Dîner", "🌙"]];
const DISH_SEED = [  // valeurs indicatives par portion, modifiables
  ["🥣", "Porridge avoine & fruits rouges", 380, 14, 60, 9], ["🥚", "Omelette 3 œufs & pain complet", 420, 26, 30, 21], ["🥛", "Yaourt grec, miel & granola", 320, 18, 40, 9],
  ["🥗", "Salade poulet, quinoa & avocat", 560, 38, 42, 24], ["🍝", "Pâtes bolognaise", 650, 32, 80, 20], ["🍣", "Saumon, riz & brocolis", 600, 38, 55, 22],
  ["🥙", "Poké bowl thon", 620, 35, 75, 16], ["🍲", "Soupe de légumes & pain", 250, 8, 40, 5], ["🍗", "Poulet rôti & patates douces", 540, 42, 50, 15],
  ["🌯", "Wrap poulet crudités", 480, 30, 50, 15], ["🍎", "Pomme", 80, 0, 21, 0], ["🍌", "Banane", 105, 1, 27, 0], ["🥜", "Poignée d'amandes (30 g)", 175, 6, 6, 15], ["🍫", "Carré de chocolat noir", 60, 1, 4, 4]];
function dishes() {
  if (!S.dishes) S.dishes = DISH_SEED.map(([emoji, name, kcal, p, g, l]) => ({ id: uid(), emoji, name, kcal, p, g, l }));
  return S.dishes;
}
const sumM = (arr) => arr.reduce((a, m) => ({ kcal: a.kcal + (+m.kcal || 0), p: a.p + (+m.p || 0), g: a.g + (+m.g || 0), l: a.l + (+m.l || 0) }), { kcal: 0, p: 0, g: 0, l: 0 });
let repasDay = null, repasTab = "jour";
function renderRepas() {
  const D = repasDay || today(), meals = (S.meals[D] ||= []), N = S.nutri, tot = sumM(meals), ds = dishes();
  const macro = (k, label, col) => `<div style="flex:1;min-width:110px"><div class="row" style="justify-content:space-between"><span class="muted">${label}</span><b>${Math.round(tot[k])}<span class="muted" style="font-weight:400"> / ${N[k]} g</span></b></div>
    <div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, (tot[k] / (N[k] || 1)) * 100)}%;background:${col}"></i></div></div>`;
  const left = N.kcal - tot.kcal;
  const tabs = `<div class="row" style="margin-bottom:14px">${[["jour", "Aujourd'hui"], ["semaine", "Menu de la semaine"], ["plats", "Mes plats"]].map(([k, l]) => `<button class="btn ${repasTab === k ? "primary" : ""}" data-tab="${k}">${l}</button>`).join("")}</div>`;
  let body = "";
  if (repasTab === "jour") {
    const last7k = last7().map((d) => [JC[(d.getDay() + 6) % 7][0], Math.min(100, (sumM(S.meals[iso(d)] || []).kcal / (N.kcal || 1)) * 100), Math.round(sumM(S.meals[iso(d)] || []).kcal) + " kcal"]);
    body = `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <div class="glass card" style="background:linear-gradient(160deg,rgba(247,182,194,.22),rgba(255,255,255,.06))"><div class="row" style="justify-content:space-between;align-items:flex-start">
        <div><h3>Apports du jour</h3>${meals.filter((m) => m.photo).length ? `<div class="row" style="margin:8px 0">${meals.filter((m) => m.photo).slice(0, 4).map((m) => photoTag(m.photo, 76, 999)).join("")}</div>` : ""}<div class="big" style="font-size:44px">${Math.round(tot.kcal).toLocaleString("fr-FR")}</div><div class="muted">sur ${N.kcal.toLocaleString("fr-FR")} kcal · ${meals.length} repas</div>
        <div style="margin-top:6px">${left >= 0 ? `Il reste <b>${Math.round(left)} kcal</b>` : `<b>${Math.round(-left)} kcal</b> au-dessus de l'objectif`}</div></div>${ring((tot.kcal / (N.kcal || 1)) * 100, 96)}</div>
        <div class="row" style="margin-top:14px;gap:16px">${macro("p", "🥩 Protéines", "#f7b6c2")}${macro("g", "🍞 Glucides", "#f3d9a4")}${macro("l", "🥑 Lipides", "#c8f0d0")}</div>
        <div class="row" style="margin-top:14px;justify-content:space-between"><span class="muted">💧 Hydratation ${S.water[D] || 0}/${S.waterGoal || 8} verres</span><button class="btn small" data-water="1">+ 1 verre</button></div></div>
      <div class="glass card"><h3>Calories · 7 jours</h3>${bars(last7k)}<div class="row" style="margin-top:10px;justify-content:space-between"><span class="muted">Objectifs</span><button class="btn small" data-goals="1">Modifier mes objectifs</button></div></div></div>
      <div class="row" style="margin:16px 0 10px;justify-content:space-between"><h2>${D === today() ? "Les repas d'aujourd'hui" : dayLbl(D)}</h2>
        <div class="row"><button class="btn small" data-dshift="-1">‹</button><button class="btn small" data-dshift="0">Aujourd'hui</button><button class="btn small" data-dshift="1">›</button></div></div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${MOMENTS.map(([k, l, ic]) => { const ms = meals.filter((m) => m.moment === k), st = sumM(ms);
        return `<div class="glass card"><div class="row" style="justify-content:space-between"><h3>${ic} ${l}</h3><span class="muted">${Math.round(st.kcal)} kcal</span></div>
          <div class="list">${ms.map((m) => `<div class="item">${dishVisual(m, 44)}<div class="grow"><b>${esc(m.name)}</b><div class="muted" style="font-size:12px">${Math.round(m.kcal)} kcal · P ${m.p || 0} · G ${m.g || 0} · L ${m.l || 0}</div></div><button class="link" title="Photo" data-mphoto="${m.id}">📷</button><button class="link x" data-mdel="${m.id}">✕</button></div>`).join("") || '<p class="muted" style="margin:0">Rien pour l\'instant</p>'}</div>
          <div class="row" style="margin-top:10px"><select data-quick="${k}" style="flex:1;width:100%;min-width:0;max-width:100%"><option value="">+ Ajouter un plat…</option>${ds.map((d) => `<option value="${d.id}">${d.emoji} ${esc(d.name)} · ${d.kcal} kcal</option>`).join("")}<option value="__new">✎ Autre (saisie libre)</option></select></div></div>`; }).join("")}</div>`;
  } else if (repasTab === "semaine") {
    const days = [...Array(7)].map((_, i) => addDays(weekStart, i)), w = (S.repas[iso(weekStart)] ||= {});
    const kcalOf = (name) => { const d = ds.find((x) => x.name.toLowerCase() === String(name || "").toLowerCase()); return d ? d.kcal : 0; };
    body = `<div class="row" style="margin-bottom:12px;justify-content:space-between"><span>Semaine du <b>${weekStart.getDate()} ${MOIS[weekStart.getMonth()]}</b></span><div class="row"><button class="btn small" id="rp">‹</button><button class="btn small" id="rn">›</button></div></div>
      <datalist id="dishlist">${ds.map((d) => `<option value="${esc(d.name)}">`).join("")}</datalist>
      <div class="glass card" style="overflow:auto"><table class="hab"><tr><th></th><th>Midi</th><th>Soir</th><th>≈ kcal</th><th></th></tr>
      ${days.map((d, i) => { const k = (n) => w[`${i}-${n}`] || ""; const tot2 = kcalOf(k("midi")) + kcalOf(k("soir"));
        return `<tr><td>${JOURS[i]} ${d.getDate()}</td>${["midi", "soir"].map((m) => `<td><input list="dishlist" style="width:100%" data-r="${i}-${m}" value="${esc(k(m))}" placeholder="Choisis ou écris un plat"></td>`).join("")}
          <td class="muted" style="text-align:center">${tot2 || "—"}</td><td><button class="btn small" data-tojournal="${i}" title="Ajouter ces plats au journal de ce jour">→ Journal</button></td></tr>`; }).join("")}</table></div>
      <div class="glass card" style="margin-top:16px"><h3>Liste de courses</h3><p class="muted" style="margin:0 0 8px">Les plats prévus cette semaine (à compléter)</p>
        <div class="list">${[...new Set(Object.values(w).filter(Boolean))].map((n) => `<div class="item"><div class="grow">${esc(n)}</div><span class="muted">× ${Object.values(w).filter((x) => x === n).length}</span></div>`).join("") || '<p class="muted">Remplis le menu pour voir la liste</p>'}</div></div>`;
  } else {
    body = `<div class="glass card"><form class="form" id="dishf"><input name="e" placeholder="🍽️" style="max-width:60px;min-width:50px"><input name="n" placeholder="Nom du plat"><input name="k" type="number" placeholder="kcal" style="max-width:90px"><input name="p" type="number" placeholder="Prot. g" style="max-width:90px"><input name="g" type="number" placeholder="Gluc. g" style="max-width:90px"><input name="l" type="number" placeholder="Lip. g" style="max-width:90px"><button class="btn primary">Ajouter</button></form>
      <p class="muted" style="margin:0 0 10px;font-size:13px">Valeurs indicatives par portion : adapte-les à tes recettes.</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">${ds.map((d) => `<div class="glass" style="padding:0;overflow:hidden;display:flex;flex-direction:column"><div style="height:130px;display:grid;place-items:center;background:rgba(255,255,255,.06)">${d.photo ? `<img src="/api/photo/${encodeURIComponent(d.photo)}" alt="" loading="lazy" style="width:100%;height:130px;object-fit:cover">` : `<span style="font-size:52px">${d.emoji}</span>`}</div>
  <div style="padding:12px"><b>${esc(d.name)}</b><div class="muted" style="font-size:12px">${d.kcal} kcal · P ${d.p} · G ${d.g} · L ${d.l}</div>
  <div class="row" style="margin-top:8px"><button class="btn small" data-dphoto="${d.id}">📷 ${d.photo ? "Changer" : "Photo"}</button><button class="link x" style="margin-left:auto;opacity:.7" data-ddish="${d.id}">Supprimer</button></div></div></div>`).join("")}</div></div>`;
  }
  $("#main").innerHTML = head("Repas", "Tes apports du jour, ton journal, tes plats et ton menu de la semaine") + tabs + body;
  const M = $("#main");
  M.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.tab) { repasTab = d.tab; return render(); }
    if (d.dshift) { repasDay = d.dshift === "0" ? null : iso(addDays(parseISO(D), +d.dshift)); return render(); }
    if (d.water) { S.water[D] = (S.water[D] || 0) + 1; return commit(); }
    if (d.mdel) { S.meals[D] = meals.filter((m) => m.id !== d.mdel); return commit(); }
    if (d.ddish) { S.dishes = ds.filter((x) => x.id !== d.ddish); return commit(); }
    if (d.dphoto) { pickPhoto().then((id) => { if (id) { ds.find((x) => x.id === d.dphoto).photo = id; commit(); } }); return; }
    if (d.mphoto) { pickPhoto().then((id) => { if (id) { meals.find((x) => x.id === d.mphoto).photo = id; commit(); } }); return; }
    if (d.goals) return editNutri();
    if (d.tojournal) { const i = +d.tojournal, w = S.repas[iso(weekStart)] || {}, day = iso(addDays(weekStart, i)); let n = 0;
      [["midi", "midi"], ["soir", "soir"]].forEach(([slot, moment]) => { const name = w[`${i}-${slot}`]; if (!name) return; const dd = ds.find((x) => x.name.toLowerCase() === name.toLowerCase()) || { name, kcal: 0, p: 0, g: 0, l: 0, emoji: "🍽️" };
        (S.meals[day] ||= []).push({ id: uid(), moment, name: dd.name, kcal: dd.kcal, p: dd.p, g: dd.g, l: dd.l, emoji: dd.emoji, photo: dd.photo }); n++; });
      toast(n ? `${n} plat(s) ajouté(s) au journal du ${dayLbl(day)}` : "Rien de prévu ce jour-là"); return commit(); }
    if (b.id === "rp") { weekStart = addDays(weekStart, -7); return render(); }
    if (b.id === "rn") { weekStart = addDays(weekStart, 7); return render(); }
  };
  M.onchange = (e) => {
    const q = e.target.dataset.quick; if (q == null) return; const v = e.target.value; if (!v) return;
    if (v === "__new") return editMeal(D, q);
    const dd = ds.find((x) => x.id === v); meals.push({ id: uid(), moment: q, name: dd.name, kcal: dd.kcal, p: dd.p, g: dd.g, l: dd.l, emoji: dd.emoji, photo: dd.photo }); commit();
  };
  M.oninput = (e) => { if (e.target.dataset.r) { (S.repas[iso(weekStart)] ||= {})[e.target.dataset.r] = e.target.value; save(); } };
  M.onsubmit = (e) => { if (e.target.id !== "dishf") return; e.preventDefault(); const f = new FormData(e.target), n = String(f.get("n")).trim(); if (!n) return;
    ds.push({ id: uid(), emoji: String(f.get("e")).trim() || "🍽️", name: n, kcal: +f.get("k") || 0, p: +f.get("p") || 0, g: +f.get("g") || 0, l: +f.get("l") || 0 }); commit(); };
}
function editMeal(D, moment) {
  $("#modal-card").innerHTML = `<h3>Ajouter un repas</h3><label>Plat<input id="m-n" placeholder="Ex : Croque-monsieur"></label>
    <div class="row"><label style="flex:1">kcal<input id="m-k" type="number"></label><label style="flex:1">Prot. g<input id="m-p" type="number"></label><label style="flex:1">Gluc. g<input id="m-g" type="number"></label><label style="flex:1">Lip. g<input id="m-l" type="number"></label></div>
    <div class="row"><button class="btn small" id="m-ph">📷 Ajouter une photo</button><span id="m-phok" class="muted"></span></div>
    <label class="row muted"><input type="checkbox" id="m-save" checked style="width:auto"> Garder dans mes plats</label>
    <div class="row" style="justify-content:flex-end"><button class="btn" id="m-x">Annuler</button><button class="btn primary" id="m-ok">Ajouter</button></div>`;
  $("#modal").hidden = false; $("#m-n").focus(); $("#m-x").onclick = () => { closeModal(); render(); };
  let ph = null; $("#m-ph").onclick = async () => { ph = await pickPhoto(); if (ph) $("#m-phok").innerHTML = photoTag(ph, 40); };
  $("#m-ok").onclick = () => { const n = $("#m-n").value.trim(); if (!n) return; const it = { name: n, kcal: +$("#m-k").value || 0, p: +$("#m-p").value || 0, g: +$("#m-g").value || 0, l: +$("#m-l").value || 0, emoji: "🍽️", photo: ph };
    (S.meals[D] ||= []).push({ id: uid(), moment, ...it }); if ($("#m-save").checked) dishes().push({ id: uid(), ...it }); closeModal(); commit(); };
}
function editNutri() {
  const N = S.nutri;
  $("#modal-card").innerHTML = `<h3>Mes objectifs du jour</h3><label>Calories (kcal)<input id="n-k" type="number" value="${N.kcal}"></label>
    <div class="row"><label style="flex:1">Protéines g<input id="n-p" type="number" value="${N.p}"></label><label style="flex:1">Glucides g<input id="n-g" type="number" value="${N.g}"></label><label style="flex:1">Lipides g<input id="n-l" type="number" value="${N.l}"></label></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" id="n-x">Annuler</button><button class="btn primary" id="n-ok">Enregistrer</button></div>`;
  $("#modal").hidden = false; $("#n-x").onclick = closeModal;
  $("#n-ok").onclick = () => { S.nutri = { kcal: +$("#n-k").value || 2000, p: +$("#n-p").value || 0, g: +$("#n-g").value || 0, l: +$("#n-l").value || 0 }; closeModal(); commit(); };
}

/* ───────── Mes cours (tableau de bord officine de Justine, importé dans son compte) ───────── */
const COURS_URL = "https://claude.ai/artifact/6etdr9LFJD4UMC2sQ4pyGY";
const parseH = (s) => { let t = 0; for (const m of String(s).matchAll(/(\d{1,2})h(\d{2})?\s*-\s*(\d{1,2})h(\d{2})?/g)) t += Math.max(0, (+m[3] + (+m[4] || 0) / 60) - (+m[1] + (+m[2] || 0) / 60)); return t; };
const fmtHd = (h) => (Math.round(h * 100) / 100).toString().replace(".", ",") + " h";
const daysTo = (d) => Math.round((parseISO(d) - parseISO(today())) / 864e5);
const dayLbl = (d) => { const x = parseISO(d); return `${JC[(x.getDay() + 6) % 7]} ${x.getDate()} ${MC[x.getMonth()]}`; };
function badge(n) {
  if (n < 0) return `<span class="pill" style="background:#ff9aa8">passé</span>`;
  if (n === 0) return `<span class="pill" style="background:var(--gold)">aujourd'hui</span>`;
  return `<span class="pill" style="background:${n <= 7 ? "var(--gold)" : "var(--me)"}">${n === 1 ? "demain" : "dans " + n + " j"}</span>`;
}
function coursTile() {
  const C = S.cours, next = C.echeances.filter((e) => !e.done && daysTo(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
  const qz = C.quiz.filter((q) => q.quiz.length && !q.done && !q.archived).length;
  return `<div class="glass card"><h3>Mes cours</h3>${next ? `<div><b>${esc(next.label)}</b></div><div class="muted">${esc(next.dateLabel)}</div>` : '<p class="muted">Aucune échéance à venir</p>'}
    <div class="row" style="margin-top:10px"><a class="btn small" href="#cours" style="text-decoration:none">Ouvrir</a>${qz ? `<span class="pill" style="background:var(--sport)">${qz} quiz à faire</span>` : ""}</div></div>`;
}
let qOpen = null, qSel = {};
function renderCours() {
  const C = S.cours, t = today();
  if (!C) { $("#main").innerHTML = head("Mes cours", "") + '<div class="glass card"><p class="muted">Rien ici pour l\'instant.</p></div>'; return; }
  C.jobs ||= []; C.dauph ||= []; C.cp ||= { matieres: [], cours: [] };
  const open = (id, def) => { const o = (S.ui ||= {}).fold || {}; return id in o ? o[id] : def; };
  const card = (id, title, count, body, def = true) => `<details class="glass card cc" data-fold="${id}" ${open(id, def) ? "open" : ""}><summary><h3 style="display:inline">${title}</h3><span class="muted" style="float:right">${count}</span></summary><div style="margin-top:12px">${body}</div></details>`;
  const chk = (on, attrs) => `<button class="chk ${on ? "on" : ""}" ${attrs}>${on ? "✓" : ""}</button>`;
  // échéances
  const ech = [...C.echeances].sort((a, b) => a.date.localeCompare(b.date));
  const echUp = ech.filter((e) => !(e.done && daysTo(e.date) < 0)), echPast = ech.filter((e) => e.done && daysTo(e.date) < 0);
  const echItem = (e) => `<div class="item ${e.done ? "done" : ""}">${chk(e.done, `data-ech="${e.id}"`)}<div class="grow"><div><span class="pill" style="background:${/Examen|Oral/.test(e.tag) ? "#ffb3bd" : "var(--goal)"}">${esc(e.tag)}</span> ${esc(e.label)}</div><div class="muted">${esc(e.dateLabel)} ${e.done ? "" : badge(daysTo(e.date))}</div></div><button class="link x" data-echdel="${e.id}">✕</button></div>`;
  const echBody = `<form class="form" id="echf"><input name="l" placeholder="Nouvelle échéance"><input name="t" placeholder="Thème (ex : Examen)"><input name="d" type="date"><button class="btn primary">Ajouter</button></form>
    <div class="list">${echUp.map(echItem).join("") || '<p class="muted">Rien à venir</p>'}</div>${echPast.length ? `<details style="margin-top:10px"><summary class="muted">${echPast.length} échéance(s) passée(s), cochée(s)</summary><div class="list" style="margin-top:8px">${echPast.map(echItem).join("")}</div></details>` : ""}`;
  // planning
  const plan = [...C.plan].sort((a, b) => (a.day + a.id).localeCompare(b.day + b.id)), days = [...new Set(plan.map((p) => p.day))];
  const planBody = `<form class="form" id="plf"><input name="l" placeholder="Créneau (ex : QCM cardiologie)"><input name="u" placeholder="Matière"><input name="d" type="date" value="${t}"><input name="h" type="number" step="0.5" placeholder="Heures" style="max-width:90px"><button class="btn primary">Ajouter</button></form>` +
    (days.map((d) => { const its = plan.filter((p) => p.day === d), done = its.every((p) => p.done);
      if (d < t && done) return ""; return `<h4 style="margin:12px 0 6px;color:${d === t ? "var(--gold)" : "var(--mut)"}">${dayLbl(d)}${d === t ? " · aujourd'hui" : ""}<span class="muted" style="float:right;font-weight:400">≈ ${fmtHd(its.reduce((a, p) => a + (+p.h || 0), 0))}</span></h4>
      <div class="list">${its.map((p) => `<div class="item ${p.done ? "done" : ""}">${chk(p.done, `data-plan="${p.id}"`)}<div class="grow">${esc(p.label)}<div class="muted">${esc(p.type || "")} · ${esc(p.ue || "")}${p.h ? " · ≈ " + fmtHd(+p.h) : ""}</div></div>
        <button class="link" title="Un jour plus tôt" data-pmv="${p.id}" data-by="-1">‹</button><button class="link" title="Un jour plus tard" data-pmv="${p.id}" data-by="1">›</button><button class="link x" data-pdel="${p.id}">✕</button></div>`).join("")}</div>`; }).join("") || '<p class="muted">Aucun créneau à venir</p>');
  // quiz du lendemain
  const qs = C.quiz.filter((q) => q.quiz.length || q.exercice);
  const qTodo = qs.filter((q) => !q.done && !q.archived);
  const qRow = (q) => { const isOpen = qOpen && qOpen.id === q.id;
    return `<div class="item" style="flex-wrap:wrap"><div class="grow"><b>${esc(q.label)}</b> ${q.done ? '<span class="pill" style="background:var(--me)">fait</span>' : q.archived ? '<span class="muted">rangé</span>' : '<span class="pill" style="background:var(--gold)">à faire</span>'}
      <div class="muted">${esc(q.matiere || "")}${q.createdAt ? " · préparé le " + fmtDate(q.createdAt.slice(0, 10)) : ""}${q.score != null ? ` · ${q.score}/${q.quiz.length}` : ""}</div></div>
      ${q.quiz.length ? `<button class="btn small" data-qopen="${q.id}" data-mode="quiz">${q.done ? "Revoir" : "Faire le quiz"}</button>` : ""}${q.exercice ? `<button class="btn small" data-qopen="${q.id}" data-mode="exo">Exercice</button>` : ""}
      ${!q.done && !q.archived ? `<button class="link" data-qarch="${q.id}">Ranger</button>` : ""}</div>${isOpen ? quizPlayer(q) : ""}`; };
  const qDone = qs.filter((q) => (q.done || q.archived) && !(qOpen && qOpen.id === q.id));
  const qBody = `<div class="list">${qs.filter((q) => !qDone.includes(q)).map(qRow).join("") || '<p class="muted">Tout est fait ✨</p>'}</div>${qDone.length ? `<details style="margin-top:10px"><summary class="muted">${qDone.length} quiz fait(s) ou rangé(s)</summary><div class="list" style="margin-top:8px">${qDone.map(qRow).join("")}</div></details>` : ""}
    <p class="muted" style="margin:10px 0 0">Les nouveaux quiz sont préparés par Claude dans <a href="${COURS_URL}" target="_blank" rel="noopener">ton tableau de bord Claude ↗</a>.</p>`;
  // à revoir (cours cochés depuis plus de 3 semaines)
  const ago = (iso) => iso ? Math.round((parseISO(t) - parseISO(iso.slice(0, 10))) / 864e5) : null;
  const rev = [...C.cours.map((c) => ({ ...c, k: "cours" })), ...C.rattrapage.map((c) => ({ ...c, k: "ratt" }))].filter((c) => c.done && c.doneAt && ago(c.doneAt) >= 21 && c.doneAt.slice(0, 10) !== "2026-12-15").sort((a, b) => ago(b.doneAt) - ago(a.doneAt));
  const revBody = rev.length ? `<div class="list">${rev.map((c) => `<div class="item"><div class="grow">${esc(c.label)} <span class="muted">· ${esc(c.ue)} · vu il y a ${ago(c.doneAt)} j</span></div><button class="btn small" data-relu="${c.k}:${c.id}">Relu aujourd'hui</button></div>`).join("")}</div>` : '<p class="muted">Rien à revoir pour l\'instant.</p>';
  // cours automne
  const ues = [...new Set(C.cours.map((c) => c.ue))];
  const coursBody = ues.map((u) => `<h4 style="margin:12px 0 6px;color:var(--mut)">${esc(u)}</h4><div class="list">${C.cours.filter((c) => c.ue === u).map((c) => `<div class="item ${c.done ? "done" : ""}">${chk(c.done, `data-cours="${c.id}"`)}<div class="grow">${esc(c.label)}</div></div>`).join("")}</div>`).join("");
  // cours printemps
  const cpBody = `<form class="form" id="cpm"><input name="m" placeholder="Nouvelle matière…"><button class="btn primary">+ Matière</button></form>` +
    (C.cp.matieres.map((m) => `<h4 style="margin:12px 0 6px;color:var(--mut)">${esc(m.label)} <button class="link x" style="opacity:.6" data-cpmdel="${m.id}">✕</button></h4><div class="list">${C.cp.cours.filter((c) => c.matiereId === m.id).map((c) => `<div class="item ${c.roneo && c.fiche ? "done" : ""}"><div class="grow">${esc(c.label)}</div>
      <label class="row muted">${chk(c.roneo, `data-cpr="${c.id}"`)} Ronéo</label><label class="row muted">${chk(c.fiche, `data-cpf="${c.id}"`)} Fiche</label><button class="link x" data-cpdel="${c.id}">✕</button></div>`).join("")}
      <form class="row" data-cpadd="${m.id}"><input name="c" placeholder="Nouveau cours…" style="flex:1"><button class="btn small">+ Cours</button></form></div>`).join("") || '<p class="muted">Ajoute ta première matière pour suivre le semestre.</p>');
  // rattrapage
  const weeks = [...new Set(C.rattrapage.map((r) => r.week))].sort();
  const rattBody = weeks.map((w) => { const its = C.rattrapage.filter((r) => r.week === w); return `<h4 style="margin:12px 0 6px;color:var(--mut)">${esc(its[0].weekLabel)}</h4><div class="list">${its.map((r) => `<div class="item ${r.done ? "done" : ""}">${chk(r.done, `data-ratt="${r.id}"`)}<div class="grow">${esc(r.label)} <span class="muted">· ${esc(r.ue)}</span></div></div>`).join("")}</div>`; }).join("");
  // intérim
  const jobs = [...C.jobs].sort((a, b) => a.date.localeCompare(b.date)), jUp = jobs.filter((j) => j.date >= t), jPast = jobs.filter((j) => j.date < t);
  const jobItem = (j) => `<div class="item"><div class="grow">Mission intérim en officine<div class="muted">${dayLbl(j.date)}, ${esc(j.horaires)} · ${fmtHd(parseH(j.horaires))} ${j.date >= t ? badge(daysTo(j.date)) : ""}</div></div><button class="link x" data-jdel="${j.id}">✕</button></div>`;
  const jobBody = `<form class="form" id="jf"><input name="d" type="date"><input name="h" placeholder="horaires, ex : 8h30-12h00 + 14h30-19h00"><button class="btn primary">+ Mission</button></form>
    <div class="list">${jUp.map(jobItem).join("") || '<p class="muted">Aucune mission à venir</p>'}</div>${jPast.length ? `<details style="margin-top:10px"><summary class="muted">${jPast.length} mission(s) passée(s)</summary><div class="list" style="margin-top:8px">${jPast.map(jobItem).join("")}</div></details>` : ""}`;
  // pharmacie
  const dp = [...C.dauph].sort((a, b) => a.date.localeCompare(b.date)), months = [];
  for (let k = 0; k < 3; k++) { const d = new Date(new Date().getFullYear(), new Date().getMonth() + k, 1), ym = iso(d).slice(0, 7);
    const its = dp.filter((x) => x.date.startsWith(ym)), tot = its.reduce((a, x) => a + (+x.h || parseH(x.horaires)), 0), dn = its.filter((x) => x.date < t).reduce((a, x) => a + (+x.h || parseH(x.horaires)), 0);
    months.push(`<div class="glass card" style="padding:12px"><div class="muted">${MOIS[d.getMonth()]} ${d.getFullYear()}</div><div class="big">${fmtHd(tot)}</div><div class="muted" style="font-size:12px">${its.length} jour(s)${dn ? " · déjà faites : " + fmtHd(dn) : ""}</div></div>`); }
  const dItem = (x) => `<div class="item"><div class="grow">${dayLbl(x.date)}, ${esc(x.horaires)} <span class="muted">· ${fmtHd(+x.h || parseH(x.horaires))}</span>${x.note ? `<div class="muted" style="font-size:12px">${esc(x.note)}</div>` : ""}</div>${x.date >= t ? badge(daysTo(x.date)) : ""}<button class="link x" data-ddel="${x.id}">✕</button></div>`;
  const dBody = `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:12px">${months.join("")}</div>
    <form class="form" id="df"><input name="d" type="date"><input name="h" placeholder="horaires, ex : 8h30-12h30 + 14h30-19h"><button class="btn primary">+ Jour</button></form>
    <details><summary class="muted">Jours à venir (${dp.filter((x) => x.date >= t).length}) et passés</summary><div class="list" style="margin-top:8px">${dp.filter((x) => x.date >= t).map(dItem).join("")}</div>
    <details style="margin-top:8px"><summary class="muted">${dp.filter((x) => x.date < t).length} jour(s) passé(s)</summary><div class="list" style="margin-top:8px">${dp.filter((x) => x.date < t).map(dItem).join("")}</div></details></details>`;
  // thèse
  const eDone = C.etapes.filter((e) => e.done).length, pct = C.etapes.length ? (eDone / C.etapes.length) * 100 : 0;
  const tBody = `<p style="margin:0 0 10px"><b>Sujet :</b> ${esc(C.these)}</p><div class="row" style="margin-bottom:10px">${ring(pct, 70)}<span class="muted">${eDone} / ${C.etapes.length} étapes cochées</span></div>
    <div class="list">${C.etapes.map((e) => `<div class="item ${e.done ? "done" : ""}">${chk(e.done, `data-etape="${e.id}"`)}<div class="grow">${esc(e.label)} <span class="muted">· ${esc(e.kind)}</span></div></div>`).join("")}</div>`;
  // entraînement
  const lBody = `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${C.links.map((g) => `<div class="glass card" style="padding:14px"><b>${esc(g.t)}</b><div class="row" style="margin-top:8px">${g.items.map((l) => `<a class="btn small" href="${esc(l.h)}" target="_blank" rel="noopener" style="text-decoration:none">${esc(l.t)} ↗</a>`).join("")}</div></div>`).join("")}</div>`;
  const cnt = (arr) => `${arr.filter((x) => x.done).length} / ${arr.length}`;
  const nextE = ech.filter((e) => !e.done && daysTo(e.date) >= 0);
  $("#main").innerHTML = head("Mes cours", "Officine · 5e année : cours, planning, quiz, missions et thèse") +
    `<div class="grid" style="margin-bottom:16px">${[["Échéances", cnt(C.echeances)], ["Quiz à faire", qTodo.length], ["À revoir", rev.length], ["Cours automne", cnt(C.cours)], ["Rattrapage 4A", cnt(C.rattrapage)], ["Thèse", Math.round(pct) + " %"]].map(([l, v]) => `<div class="glass card" style="padding:14px"><div class="muted">${l}</div><div class="big" style="font-size:26px">${v}</div></div>`).join("")}</div>
    <div class="list" style="gap:14px">
    ${card("plan", "Planning des prochains jours", cnt(C.plan), planBody)}
    ${card("ech", "Échéances", nextE.length + " à venir", echBody)}
    ${card("quiz", "Quiz du lendemain", qTodo.length ? qTodo.length + " à faire" : "à jour", qBody)}
    ${card("revoir", "À revoir", rev.length, revBody, rev.length > 0)}
    ${card("cp", "Cours semestre de printemps 5A", `${C.cp.cours.filter((c) => c.roneo && c.fiche).length} / ${C.cp.cours.length}`, cpBody)}
    ${card("cours", "Cours semestre automne 5A", cnt(C.cours), coursBody, false)}
    ${card("ratt", "Rattrapage UE 4A", cnt(C.rattrapage), rattBody, false)}
    <div class="glass card"><div class="row" style="justify-content:space-between"><span>💼 Tes heures à la pharmacie et tes missions d'intérim sont dans <b>Mon travail</b>.</span><a class="btn small" href="#travail" style="text-decoration:none">Ouvrir</a></div></div>
    ${card("these", "Suivi de thèse", `${eDone} / ${C.etapes.length}`, tBody, false)}
    ${card("train", "Entraînement", "banques · ateliers", lBody, false)}</div>`;
  const M = $("#main");
  if (!M._fold) M._fold = true, M.addEventListener("toggle", (e) => { const f = e.target.dataset && e.target.dataset.fold; if (f) { ((S.ui ||= {}).fold ||= {})[f] = e.target.open; save(); } }, true);
  const find = (arr, id) => arr.find((x) => x.id === id);
  const flip = (it) => { it.done = !it.done; if ("doneAt" in it || it.done) it.doneAt = it.done ? new Date().toISOString() : null; };
  M.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.ech) { const x = find(C.echeances, d.ech); x.done = !x.done; }
    else if (d.echdel) { if (!confirm("Supprimer cette échéance ?")) return; C.echeances = C.echeances.filter((x) => x.id !== d.echdel); }
    else if (d.plan) { const x = find(C.plan, d.plan); x.done = !x.done; }
    else if (d.pmv) { const x = find(C.plan, d.pmv); x.day = iso(addDays(parseISO(x.day), +d.by)); }
    else if (d.pdel) C.plan = C.plan.filter((x) => x.id !== d.pdel);
    else if (d.cours) flip(find(C.cours, d.cours));
    else if (d.ratt) flip(find(C.rattrapage, d.ratt));
    else if (d.relu) { const [k, id] = d.relu.split(":"); const x = find(k === "cours" ? C.cours : C.rattrapage, id); x.doneAt = new Date().toISOString(); }
    else if (d.etape) { const x = find(C.etapes, d.etape); x.done = !x.done; }
    else if (d.cpr) { const x = find(C.cp.cours, d.cpr); x.roneo = !x.roneo; }
    else if (d.cpf) { const x = find(C.cp.cours, d.cpf); x.fiche = !x.fiche; }
    else if (d.cpdel) C.cp.cours = C.cp.cours.filter((x) => x.id !== d.cpdel);
    else if (d.cpmdel) { if (!confirm("Supprimer cette matière et ses cours ?")) return; C.cp.matieres = C.cp.matieres.filter((x) => x.id !== d.cpmdel); C.cp.cours = C.cp.cours.filter((x) => x.matiereId !== d.cpmdel); }
    else if (d.jdel) C.jobs = C.jobs.filter((x) => x.id !== d.jdel);
    else if (d.ddel) C.dauph = C.dauph.filter((x) => x.id !== d.ddel);
    else if (d.qopen) { qOpen = qOpen && qOpen.id === d.qopen && qOpen.mode === d.mode ? null : { id: d.qopen, mode: d.mode }; qSel = {}; return renderCours(); }
    else if (d.qarch) find(C.quiz, d.qarch).archived = true;
    else if (d.qfix) { const q = find(C.quiz, d.qfix); q.score = q.quiz.filter((x, i) => sameSet(qSel[i], x.correct)).length; q.wrong = q.quiz.map((x, i) => (sameSet(qSel[i], x.correct) ? -1 : i)).filter((i) => i >= 0); q.done = true; q.answers = qSel; }
    else if (d.qagain) { const q = find(C.quiz, d.qagain); delete q.answers; q.done = false; qSel = {}; }
    else if (d.qexo) { find(C.quiz, d.qexo).exoShown = true; }
    else if (d.qclose) qOpen = null;
    else return;
    commit();
  };
  M.onchange = (e) => { const c = e.target; if (c.dataset.qq != null) { const qi = +c.dataset.qq, ci = +c.dataset.qc; const s = new Set(qSel[qi] || []); c.checked ? s.add(ci) : s.delete(ci); qSel[qi] = [...s]; } };
  M.onsubmit = (e) => {
    e.preventDefault(); const f = new FormData(e.target), id = e.target.id, g = (k) => String(f.get(k) || "").trim();
    if (id === "echf" && g("l") && g("d")) C.echeances.push({ id: uid(), label: g("l"), tag: g("t") || "Échéance", date: g("d"), dateLabel: dayLbl(g("d")), done: false });
    else if (id === "plf" && g("l") && g("d")) C.plan.push({ id: uid(), label: g("l"), ue: g("u"), day: g("d"), type: "Créneau", h: +g("h") || 0, done: false });
    else if (id === "cpm" && g("m")) C.cp.matieres.push({ id: uid(), label: g("m") });
    else if (e.target.dataset.cpadd && g("c")) C.cp.cours.push({ id: uid(), matiereId: e.target.dataset.cpadd, label: g("c"), roneo: false, fiche: false });
    else if (id === "jf" && g("d") && g("h")) C.jobs.push({ id: uid(), date: g("d"), horaires: g("h") });
    else if (id === "df" && g("d") && g("h")) C.dauph.push({ id: uid(), date: g("d"), horaires: g("h"), h: parseH(g("h")) });
    else return;
    commit();
  };
}
const sameSet = (a, b) => { a = [...(a || [])].sort(); b = [...(b || [])].sort(); return a.length === b.length && a.every((x, i) => x === b[i]); };
function quizPlayer(q) {
  if (qOpen.mode === "exo") { const x = q.exercice || {};
    return `<div class="glass card" style="width:100%;margin-top:8px">${x.titre ? `<h3>${esc(x.titre)}</h3>` : ""}<div style="white-space:pre-wrap">${esc(x.enonce || "")}</div>${(x.questions || []).length ? `<div style="white-space:pre-wrap;margin-top:8px">${esc(x.questions.join("\n"))}</div>` : ""}
      ${q.exoShown ? `<h4 style="margin:12px 0 4px">Correction</h4><div style="white-space:pre-wrap" class="muted">${esc(x.correction || "")}</div>` : `<button class="btn primary small" style="margin-top:10px" data-qexo="${q.id}">Afficher la correction</button>`}</div>`; }
  const ans = q.done ? q.answers || {} : qSel, fixed = q.done && q.answers;
  return `<div class="glass card" style="width:100%;margin-top:8px;display:flex;flex-direction:column;gap:14px">${q.quiz.map((x, qi) => { const ok = fixed && sameSet(ans[qi], x.correct);
    return `<div><b>${qi + 1}. ${esc(x.q)}</b>${(x.choices || []).map((c, ci) => { const sel = (ans[qi] || []).includes(ci), good = (x.correct || []).includes(ci);
      const bg = fixed ? (good && sel ? "rgba(126,227,160,.25)" : good ? "rgba(126,227,160,.1)" : sel ? "rgba(255,138,154,.25)" : "") : "";
      return `<label class="row" style="padding:6px 8px;border-radius:8px;margin-top:4px;background:${bg};cursor:pointer"><input type="checkbox" data-qq="${qi}" data-qc="${ci}" ${sel ? "checked" : ""} ${fixed ? "disabled" : ""}> ${"ABCDEFGH"[ci]}. ${esc(c)}</label>`; }).join("")}
      ${fixed ? `<div class="muted" style="margin-top:4px"><b style="color:${ok ? "#9ff0b8" : "#ff9aa8"}">${ok ? "Juste." : "Raté."}</b> ${esc(x.explication || "")}</div>` : ""}</div>`; }).join("")}
    <div class="row">${fixed ? `<b>${q.score} / ${q.quiz.length} justes</b><button class="btn small" data-qagain="${q.id}">Recommencer</button><button class="btn small" data-qclose="1">Fermer</button>` : `<button class="btn primary" data-qfix="${q.id}">Corriger</button>`}</div></div>`;
}

/* import chiffré : lien womendiff.fr/#import=<clé> (la clé n'est jamais envoyée au serveur) */
async function importCours() {
  const m = location.hash.match(/^#import=([\w-]+)(?:&f=(\w+))?/); if (!m) return false;
  const file = m[2] === "edt" ? "edt" : "cours";
  try {
    const b64 = (await (await fetch(`/assets/${file}.enc`, { cache: "no-store" })).text()).trim();
    const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const kb = Uint8Array.from(atob(m[1].replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (m[1].length % 4)) % 4)), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", kb, "AES-GCM", false, ["decrypt"]);
    const data = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, key, raw.slice(12))));
    if (data.events) { const n = mergeEvents(data.events); save(); weekStart = monday(parseISO(data.events[0].date)); history.replaceState(null, "", "/#week"); view = "week"; toast(`📅 ${n} cours ajoutés à ton agenda`); return true; }
    if (S.cours && !confirm("Tes cours sont déjà importés. Les remplacer par la version de ton tableau Claude ?")) { history.replaceState(null, "", "/#cours"); return true; }
    S.cours = data; if (!S.work) work(); save(); history.replaceState(null, "", "/#cours"); view = "cours";
    toast("🎓 Tes cours ont été importés"); return true;
  } catch (e) { history.replaceState(null, "", "/"); toast("Lien d'import invalide"); return false; }
}

/* ───────── Mon travail : lieux de travail, jours et heures ───────── */
function work() {
  if (!S.work) {
    S.work = { places: [], days: [] };
    if (S.cours && (S.cours.dauph || []).length) { S.work.places.push({ id: "dauph", name: "Pharmacie du Dauphiné" });
      S.cours.dauph.forEach((x) => S.work.days.push({ id: x.id, placeId: "dauph", date: x.date, horaires: x.horaires, note: x.note || "" })); }
    if (S.cours && (S.cours.jobs || []).length) { S.work.places.push({ id: "interim", name: "Missions d'intérim" });
      S.cours.jobs.forEach((x) => S.work.days.push({ id: x.id, placeId: "interim", date: x.date, horaires: x.horaires, note: "" })); }
  }
  return S.work;
}
const segs = (h) => [...String(h).matchAll(/(\d{1,2})h(\d{2})?\s*-\s*(\d{1,2})h(\d{2})?/g)].map((m) => [`${pad(+m[1])}:${m[2] || "00"}`, `${pad(+m[3])}:${m[4] || "00"}`]);
function workEvents(d) {
  if (!S.work) return [];
  return S.work.days.filter((x) => x.date === d).flatMap((x) => { const pl = S.work.places.find((p) => p.id === x.placeId);
    return segs(x.horaires).map(([a, b], i) => ({ id: `w-${x.id}-${i}`, title: pl ? pl.name : "Travail", date: d, start: a, end: b, cat: "travail", virtual: true })); });
}
let workEdit = null;
function renderTravail() {
  const W = work(), t = today(), ym = t.slice(0, 7);
  const hoursOf = (x) => parseH(x.horaires);
  const monthTot = W.days.filter((x) => x.date.startsWith(ym)).reduce((a, x) => a + hoursOf(x), 0);
  const next = W.days.filter((x) => x.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0];
  const placeCard = (pl) => {
    const ds = W.days.filter((x) => x.placeId === pl.id).sort((a, b) => a.date.localeCompare(b.date)), up = ds.filter((x) => x.date >= t), past = ds.filter((x) => x.date < t);
    const months = [0, 1, 2].map((k) => { const d = new Date(new Date().getFullYear(), new Date().getMonth() + k, 1), key = iso(d).slice(0, 7), its = ds.filter((x) => x.date.startsWith(key));
      const tot = its.reduce((a, x) => a + hoursOf(x), 0), dn = its.filter((x) => x.date < t).reduce((a, x) => a + hoursOf(x), 0);
      return `<div class="glass card" style="padding:12px"><div class="muted">${MOIS[d.getMonth()]} ${d.getFullYear()}</div><div class="big">${fmtHd(tot)}</div><div class="muted" style="font-size:12px">${its.length} jour(s)${dn ? " · déjà faites : " + fmtHd(dn) : ""}</div></div>`; }).join("");
    const item = (x) => `<div class="item"><div class="grow"><b>${dayLbl(x.date)}</b> · ${esc(x.horaires)} <span class="muted">· ${fmtHd(hoursOf(x))}</span>${x.note ? `<div class="muted" style="font-size:12px">${esc(x.note)}</div>` : ""}</div>
      ${x.date >= t ? badge(daysTo(x.date)) : ""}<button class="link" title="Modifier" data-wedit="${x.id}">✎</button><button class="link x" data-wdel="${x.id}">✕</button></div>`;
    return `<details class="glass card cc" data-fold="w-${pl.id}" ${(((S.ui || {}).fold || {})["w-" + pl.id] ?? true) ? "open" : ""}><summary><h3 style="display:inline">${esc(pl.name)}</h3><span class="muted" style="float:right">${fmtHd(ds.reduce((a, x) => a + hoursOf(x), 0))} au total</span></summary>
      <div style="margin-top:12px"><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:12px">${months}</div>
      <form class="form" data-wadd="${pl.id}"><input name="d" type="date" value="${t}"><input name="h" placeholder="Horaires, ex : 8h30-12h30 + 14h30-19h"><input name="n" placeholder="Note (facultatif)"><button class="btn primary">+ Jour</button></form>
      <div class="list">${up.slice(0, 8).map(item).join("") || '<p class="muted">Aucun jour à venir</p>'}</div>
      ${up.length > 8 ? `<details style="margin-top:8px"><summary class="muted">${up.length - 8} autre(s) jour(s) à venir</summary><div class="list" style="margin-top:8px">${up.slice(8).map(item).join("")}</div></details>` : ""}
      ${past.length ? `<details style="margin-top:8px"><summary class="muted">${past.length} jour(s) passé(s)</summary><div class="list" style="margin-top:8px">${past.reverse().map(item).join("")}</div></details>` : ""}
      <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="link" data-wren="${pl.id}">Renommer</button><button class="link" style="color:#ff9aa8" data-wpdel="${pl.id}">Supprimer ce lieu</button></div></div></details>`;
  };
  $("#main").innerHTML = head("Mon travail", "Tes lieux de travail, tes jours et tes heures") +
    `<div class="grid" style="margin-bottom:14px"><div class="glass card"><div class="muted">Heures ce mois-ci</div><div class="big">${fmtHd(monthTot)}</div></div>
     <div class="glass card"><div class="muted">Prochain jour</div>${next ? `<div class="big" style="font-size:22px">${dayLbl(next.date)}</div><div class="muted">${esc((W.places.find((p) => p.id === next.placeId) || {}).name || "")} · ${esc(next.horaires)}</div>` : '<div class="muted">Rien de prévu</div>'}</div></div>
     <div class="list" style="gap:14px">${W.places.map(placeCard).join("")}
     <form class="glass card form" id="wpf" style="margin:0"><input name="p" placeholder="Nouveau lieu de travail (ex : Pharmacie du centre)"><button class="btn primary">+ Lieu</button></form></div>
     <p class="muted" style="font-size:13px">Les jours de travail apparaissent aussi dans Ma semaine et Aujourd'hui.</p>`;
  const M = $("#main");
  if (!M._fold) M._fold = true, M.addEventListener("toggle", (e) => { const f = e.target.dataset && e.target.dataset.fold; if (f) { ((S.ui ||= {}).fold ||= {})[f] = e.target.open; save(); } }, true);
  M.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.wdel) { W.days = W.days.filter((x) => x.id !== d.wdel); return commit(); }
    if (d.wpdel) { if (!confirm("Supprimer ce lieu et tous ses jours ?")) return; W.places = W.places.filter((x) => x.id !== d.wpdel); W.days = W.days.filter((x) => x.placeId !== d.wpdel); return commit(); }
    if (d.wren) { const pl = W.places.find((x) => x.id === d.wren), n = prompt("Nouveau nom", pl.name); if (n && n.trim()) { pl.name = n.trim(); commit(); } return; }
    if (d.wedit) { const x = W.days.find((y) => y.id === d.wedit);
      $("#modal-card").innerHTML = `<h3>Modifier le jour</h3><label>Date<input id="wd-d" type="date" value="${x.date}"></label><label>Horaires<input id="wd-h" value="${esc(x.horaires)}"></label><label>Note<input id="wd-n" value="${esc(x.note || "")}"></label>
        <div class="row" style="justify-content:flex-end"><button class="btn" id="wd-x">Annuler</button><button class="btn primary" id="wd-ok">Enregistrer</button></div>`;
      $("#modal").hidden = false; $("#wd-x").onclick = closeModal;
      $("#wd-ok").onclick = () => { x.date = $("#wd-d").value; x.horaires = $("#wd-h").value.trim(); x.note = $("#wd-n").value.trim(); closeModal(); commit(); }; } };
  M.onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target), g = (k) => String(f.get(k) || "").trim();
    if (e.target.id === "wpf" && g("p")) { W.places.push({ id: uid(), name: g("p") }); return commit(); }
    const pid = e.target.dataset.wadd; if (pid && g("d") && g("h")) { if (!parseH(g("h"))) return toast("Horaires non compris : écris par ex. 8h30-12h30 + 14h-19h");
      W.days.push({ id: uid(), placeId: pid, date: g("d"), horaires: g("h"), note: g("n") }); commit(); } };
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
  document.querySelectorAll("#nav a, #tabbar a").forEach((a) => a.classList.toggle("on", a.dataset.k === view));
  const views = { dashboard: renderDashboard, today: renderToday, week: renderWeek, tasks: renderTasks, year: renderYear, wheel: renderWheel, goals: renderGoals, habits: renderHabits, repas: renderRepas, livres: renderBooks, cours: renderCours, corps: renderCorps, travail: renderTravail };
  if (views[view]) views[view](); else if (LISTS[view]) renderList(view); else { view = "dashboard"; renderDashboard(); }
  if (render.last !== view) window.scrollTo(0, 0);
  render.last = view;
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
