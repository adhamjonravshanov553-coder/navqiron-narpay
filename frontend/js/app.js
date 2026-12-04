/* ============ Umumiy yordamçilar ============ */
const $ = (s, r = document) => r.querySelector(s);
const MN = ["Yanvar","Fevral","Mart","Aprel","May","Iyun","Iyul","Avgust","Sentabr","Oktabr","Noyabr","Dekabr"];
const RUB = ["Siyosat","Jamiyat","Sport","Madaniyat"];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = d => { const [y, m, k] = d.split("-"); return `${+k}-${MN[+m-1]}, ${y}`; };
const shortDate = d => fmt(d).split(",")[0];
const mins = t => Math.max(1, Math.round(String(t).split(/\s+/).length / 170));
const excerpt = t => { const s = String(t).replace(/\s+/g, " ").trim(); return s.length > 150 ? s.slice(0, 150).replace(/\s\S*$/, "") + "…" : s; };
const pic = a => (a.imageUrl ? API.url(a.imageUrl) : "") || "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 600'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${(a.id*47)%360},55%,24%)'/><stop offset='1' stop-color='hsl(${(a.id*47+50)%360},60%,50%)'/></linearGradient></defs><rect width='800' height='600' fill='url(#g)'/><circle cx='640' cy='130' r='90' fill='rgba(255,255,255,.18)'/></svg>`);

function toast(msg, bad) {
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : ""); t.textContent = msg;
  $("#toasts").append(t); setTimeout(() => t.remove(), 3200);
}

/* ============ Holat ============ */
const DEFAULT_ABOUT = "NAVQIRON NARPAY — tumanimiz hayotini haqqoniy va tezkor yoritadigan jamoatçilik gazetasi. Biz jamiyat, siyosat, sport va madaniyat yangiliklarini ōquvçilarimizga yetkazamiz va har bir sonni elektron arxivda saqlaymiz.";
const SOC = {
  instagram: ["Instagram", `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>`],
  telegram: ["Telegram", `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`],
  facebook: ["Facebook", `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>`]
};
const S = { site: {}, issues: [], issue: null, results: [], rubric: "Barçasi", q: "", open: {} };

/* ============ Işga tuşiriş ============ */
async function init() {
  $("#date").textContent = (n => `${n.getDate()}-${MN[n.getMonth()]}, ${n.getFullYear()}`)(new Date());
  $("#yr").textContent = new Date().getFullYear();
  const th = localStorage.getItem("nn_theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = th;
  $("#theme").onclick = () => {
    const d = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = d; localStorage.setItem("nn_theme", d);
  };

  let timer;
  $("#q").oninput = e => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      S.q = e.target.value.trim();
      if (S.q) { try { S.results = await API.articles(S.q); } catch (err) { toast(err.message, true); } }
      render();
    }, 300);
  };

  loadSite();
  checkLive(); setInterval(checkLive, 45000);   // efir yoqilsa/ōçirilsa sahifa yangilanmasdan ōzgaradi
  $("#page").innerHTML = `<div class="grid">${'<div class="sk"></div>'.repeat(3)}</div>`;
  try {
    S.issues = await API.issues();
    if (S.issues.length) await selectIssue(S.issues[0].id, false);
    renderArchive(); render();
    loadTicker();
    handleHash();
  } catch (e) {
    $("#page").innerHTML = `<div class="empty"><h3 class="serif">Serverga ulanib bōlmadi</h3><p>Backend (C# API) işga tuşganini tekşiring:<br><code>${esc((API.base || location.origin) + "/api")}</code></p></div>`;
  }
}

async function selectIssue(id, doRender = true) {
  S.issue = await API.issue(id);
  const [y, m] = S.issue.date.split("-"); S.open["y" + y] = true; S.open["m" + y + m] = true;
  S.rubric = "Barçasi"; S.q = ""; $("#q").value = "";
  if (doRender) { renderArchive(); render(); }
}

async function loadTicker() {
  try {
    const arts = (await API.articles()).slice(0, 8);
    $("#tick").style.display = arts.length ? "" : "none";
    const html = arts.map(a => `<span>${esc(a.title)}</span>`).join("");
    $("#ticker").innerHTML = html + html;
  } catch {}
}

/* ============ Gazeta sonini PDF qilib yuklab oliş ============ */
const loadScript = src => new Promise((res, rej) => {
  if (document.querySelector(`script[data-s="${src}"]`)) return res();
  const s = document.createElement("script"); s.src = src; s.dataset.s = src; s.onload = res;
  s.onerror = () => rej(new Error("fayl yuklanmadi: " + src)); document.head.append(s);
});
const toB64 = buf => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
async function fetchFont(path) { const r = await fetch(path); if (!r.ok) throw new Error("şrift topilmadi"); return toB64(await r.arrayBuffer()); }
async function toJpeg(url) {                      // rasmni PDF uçun JPEG ga aylantiradi; oçilmasa — ōtkazib yuboradi
  try {
    const r = await fetch(url, { mode: "cors" }); if (!r.ok) return null;
    const bmp = await createImageBitmap(await r.blob());
    const k = Math.min(1, 1100 / bmp.width), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    return { data: c.toDataURL("image/jpeg", 0.82), w: c.width, h: c.height };
  } catch { return null; }
}
async function downloadPdf(btn) {
  const iss = S.issue; if (!iss || !iss.articles.length) return;
  const old = btn.textContent; btn.disabled = true; btn.textContent = "PDF tayyorlanmoqda…";
  try {
    await Promise.all([loadScript("js/vendor/jspdf.umd.min.js"), loadScript("js/pdf.js")]);
    const [regular, bold] = await Promise.all([fetchFont("fonts/LiberationSerif-Regular.ttf"), fetchFont("fonts/LiberationSerif-Bold.ttf")]);
    const images = {};
    await Promise.all(iss.articles.map(async a => { if (a.imageUrl) { const im = await toJpeg(API.url(a.imageUrl)); if (im) images[a.id] = im; } }));
    const logo = await toJpeg("img/logo.png");
    const doc = NNPdf.build(window.jspdf.jsPDF, { issue: iss, fonts: { regular, bold }, logo, images });
    doc.save(`NavqironNarpay-${iss.number}-son-${iss.date}.pdf`);
  } catch (e) { toast("PDF tayyorlab bolmadi: " + e.message, true); }
  finally { btn.disabled = false; btn.textContent = old; }
}

/* ============ Jonli efir (YouTube) ============ */
let liveKey = "";
async function checkLive() {
  try {
    const l = await API.live(), key = l.on ? l.videoId + "|" + l.title : "";
    if (key === liveKey) return;                 // ōzgarmagan bōlsa video qayta yuklanmasin
    liveKey = key; const el = $("#live");
    if (!l.on) { el.hidden = true; el.innerHTML = ""; return; }
    el.innerHTML = `<div class="live-in"><div class="live-hd"><span class="badge"><i></i>JONLI EFIR</span><h2 class="serif">${esc(l.title || "Jonli efir")}</h2></div>
      <div class="live-v"><iframe src="https://www.youtube.com/embed/${encodeURIComponent(l.videoId)}?rel=0" title="Jonli efir" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div></div>`;
    el.hidden = false;
  } catch {}
}

/* ============ Maqola havolasi: domen.uz/#maqola-15 ============ */
async function handleHash() {
  const m = location.hash.match(/^#maqola-(\d+)$/); if (!m) return;
  try {
    const a = await API.article(m[1]);
    await selectIssue(a.issueId);
    const card = document.querySelector(`.card[data-id="${a.id}"]`);
    if (card) { card.scrollIntoView({ block: "center" }); openArticle(card, S.issue.articles.find(x => x.id === a.id) || a); }
  } catch {}
}

/* ============ Biz haqimizda / Aloqa ============ */
async function loadSite() {
  try { S.site = await API.site(); } catch { S.site = {}; }
  const s = S.site, safe = u => /^https?:\/\//i.test(u || "");
  $("#abText").innerHTML = String(s.about || DEFAULT_ABOUT).split(/\n\s*\n/).map(p => esc(p)).join("</p><p>");
  const rows = [];
  if (s.phone) rows.push(`<a class="crow" href="tel:${esc(s.phone.replace(/[^\d+]/g, ""))}"><i>📞</i><span>${esc(s.phone)}</span></a>`);
  if (s.email) rows.push(`<a class="crow" href="mailto:${esc(s.email)}"><i>✉️</i><span>${esc(s.email)}</span></a>`);
  if (s.address) rows.push(`<div class="crow"><i>📍</i><span>${esc(s.address)}</span></div>`);
  const soc = Object.keys(SOC).filter(k => safe(s[k])).map(k =>
    `<a class="soc" href="${esc(s[k])}" target="_blank" rel="noopener noreferrer">${SOC[k][1]}<span>${SOC[k][0]}</span></a>`);
  $("#abList").innerHTML = rows.join("") || (soc.length ? "" : `<p class="ab-empty">Aloqa ma’lumotlari tez orada qōşiladi.</p>`);
  $("#abSocial").innerHTML = soc.join("");
}

/* ============ Asosiy sahifa ============ */
function card(a, i, feat) {
  return `<article class="card ${feat ? "feat" : ""}" data-id="${a.id}" style="animation-delay:${i * 70}ms">
    <div class="im"><img src="${esc(pic(a))}" alt="" loading="lazy"></div>
    <div class="tx"><span class="pill">${esc(a.rubric)}</span><h3>${esc(a.title)}</h3><p>${esc(excerpt(a.content))}</p>
    <div class="meta"><span>${a.videoUrl ? "▶ Video · " : ""}${mins(a.content)} daqiqalik ōqiş</span><span>№ ${a.issueNumber}</span></div></div></article>`;
}

function render() {
  const iss = S.issue, searching = !!S.q;
  const base = searching ? S.results : (iss ? iss.articles : []);
  const list = searching || S.rubric === "Barçasi" ? base : base.filter(a => a.rubric === S.rubric);

  $("#rub").innerHTML = ["Barçasi", ...RUB].map(r => {
    const n = r === "Barçasi" ? base.length : base.filter(a => a.rubric === r).length;
    return `<button class="chip ${S.rubric === r && !searching ? "on" : ""}" data-r="${r}">${r}<b>${n}</b></button>`;
  }).join("");

  let html = "";
  if (searching) html += `<div class="banner"><div><small>Qidiruv natijalari</small><h2 class="serif">“${esc(S.q)}”</h2></div><div class="stat"><div><b>${list.length}</b><span>maqola</span></div></div></div>`;
  else if (iss) html += `<div class="banner"><div><small>Gazeta soni</small><h2 class="serif">№ ${iss.number}</h2><p>${fmt(iss.date)}</p></div>
      <div class="stat"><div><b>${base.length}</b><span>maqola</span></div><div><b>${new Set(base.map(a => a.rubric)).size}</b><span>rukn</span></div>${base.length ? `<button class="btn pdf" id="pdfBtn">⬇ PDF yuklab oliş</button>` : ""}</div></div>`;
  html += list.length
    ? `<div class="grid">${list.map((a, i) => card(a, i, i === 0 && !searching && S.rubric === "Barçasi" && list.length > 1)).join("")}</div>`
    : `<div class="empty"><h3 class="serif">${iss || searching ? "Maqolalar topilmadi" : "Hozirça gazeta sonlari yuklanmagan"}</h3><p>${iss || searching ? "Boşqa rukn yoki sonni tanlab kōring." : "Tez orada yangi son çiqadi."}</p></div>`;
  $("#page").innerHTML = html;
}

$("#rub").onclick = e => { const b = e.target.closest(".chip"); if (b) { S.rubric = b.dataset.r; S.q = ""; $("#q").value = ""; render(); } };

/* ============ Arxiv (Yil → Oy → Son) ============ */
function renderArchive() {
  const by = {};
  S.issues.forEach(i => { const [y, m] = i.date.split("-"); ((by[y] ??= {})[m] ??= []).push(i); });
  const years = Object.keys(by).sort().reverse();
  $("#archive").innerHTML = `<h2>Gazeta Arxivi</h2><p>Yil → oy → son bōyiça qidiring</p>` + (years.map(y => {
    const oy = S.open["y" + y];
    return `<button class="acc y ${oy ? "o" : ""}" data-k="y${y}">${y}<i>▸</i></button>` + (oy ? Object.keys(by[y]).sort().reverse().map(m => {
      const om = S.open["m" + y + m];
      return `<button class="acc m ${om ? "o" : ""}" data-k="m${y}${m}">${MN[+m - 1]}<i>▸</i></button>` +
        (om ? by[y][m].map(i => `<button class="iss ${S.issue?.id === i.id && !S.q ? "on" : ""}" data-i="${i.id}"><span>№ ${i.number} (${shortDate(i.date)})</span><em>${i.articleCount} ta</em></button>`).join("") : "");
    }).join("") : "");
  }).join("") || "<p>Arxiv hozirça bōş.</p>");
}
$("#archive").onclick = async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.k) { S.open[b.dataset.k] = !S.open[b.dataset.k]; renderArchive(); }
  else if (b.dataset.i) { try { await selectIssue(+b.dataset.i); scrollTo({ top: 0, behavior: "smooth" }); } catch (err) { toast(err.message, true); } }
};

/* ============ Interaktiv ōqiş rejimi (kartadan kattalaşiş va qaytiş) ============ */
let R = null;
const ytId = u => (String(u).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/) || [])[1];
const mediaHtml = v => !v ? "" : ytId(v)
  ? `<iframe src="https://www.youtube.com/embed/${ytId(v)}" allow="fullscreen" allowfullscreen></iframe>`
  : `<video controls src="${esc(API.url(v))}"></video>`;
const target = () => { const w = Math.min(940, innerWidth * .96); return { top: "2vh", left: (innerWidth - w) / 2 + "px", width: w + "px", height: "96vh", borderRadius: "20px" }; };
const rectOf = el => { const r = el.getBoundingClientRect(); return { top: r.top + "px", left: r.left + "px", width: r.width + "px", height: r.height + "px", borderRadius: "20px" }; };

$("#page").onclick = e => {
  const pb = e.target.closest("#pdfBtn"); if (pb) { downloadPdf(pb); return; }
  const c = e.target.closest(".card"); if (!c || R) return;
  const pool = S.q ? S.results : (S.issue?.articles || []);
  const a = pool.find(x => x.id === +c.dataset.id); if (a) openArticle(c, a);
};

function openArticle(card, a) {
  const o = document.createElement("div"), s = document.createElement("div");
  o.className = "reader"; s.className = "scrim";
  o.innerHTML = `<div class="prog"></div><button class="btn x sm">✕ Yopiş</button>
    <div class="rb"><div class="hero"><img src="${esc(pic(a))}" alt=""></div>
    <div class="rt"><span class="pill">${esc(a.rubric)}</span><h2>${esc(a.title)}</h2>
    <div class="by">№ ${a.issueNumber} · ${fmt(a.issueDate)} · ${mins(a.content)} daqiqalik ōqiş</div>
    ${String(a.content).split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join("")}${mediaHtml(a.videoUrl)}</div></div>`;
  Object.assign(o.style, rectOf(card));
  document.body.append(s, o);
  card.style.visibility = "hidden"; document.body.style.overflow = "hidden";
  R = { o, s, card };
  history.replaceState(null, "", "#maqola-" + a.id);
  const rb = o.querySelector(".rb"), pg = o.querySelector(".prog");
  rb.onscroll = () => pg.style.width = (rb.scrollTop / Math.max(1, rb.scrollHeight - rb.clientHeight) * 100) + "%";
  void o.offsetWidth;
  requestAnimationFrame(() => { s.classList.add("on"); Object.assign(o.style, target()); });
  // Maqola ustiga yana bir marta bosilsa — yopiladi (matn belgilanayotgan yoki video bosilgan bōlsa — yopilmaydi)
  o.onclick = ev => { if (ev.target.closest("video,iframe")) return; if (String(getSelection()).length) return; closeArticle(); };
  s.onclick = closeArticle;
}

function closeArticle() {
  if (!R) return;
  const { o, s, card } = R; R = null;
  if (location.hash.startsWith("#maqola-")) history.replaceState(null, "", location.pathname + location.search);
  s.classList.remove("on");
  Object.assign(o.style, rectOf(card));
  o.querySelector(".rb").style.overflow = "hidden";
  setTimeout(() => { o.remove(); s.remove(); card.style.visibility = ""; document.body.style.overflow = ""; }, 520);
}
addEventListener("keydown", e => { if (e.key === "Escape") closeArticle(); });
addEventListener("resize", () => { if (R) Object.assign(R.o.style, target()); });

document.addEventListener("DOMContentLoaded", init);
