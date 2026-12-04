/* ===== Admin sahifasi: saytning /admin manzilida oçiladi ===== */
const $ = (s, r = document) => r.querySelector(s);
const MN = ["Yanvar","Fevral","Mart","Aprel","May","Iyun","Iyul","Avgust","Sentabr","Oktabr","Noyabr","Dekabr"];
const RUB = ["Siyosat","Jamiyat","Sport","Madaniyat"];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = d => { const [y, m, k] = d.split("-"); return `${+k}-${MN[+m-1]}, ${y}`; };
const ytId = u => (String(u).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/) || [])[1];
function toast(msg, bad) {
  const t = document.createElement("div"); t.className = "toast" + (bad ? " bad" : ""); t.textContent = msg;
  $("#toasts").append(t); setTimeout(() => t.remove(), bad ? 9000 : 3200);
}

const EMPTY = () => ({ title: "", rubric: "Jamiyat", content: "", imageUrl: "", videoUrl: "" });
const NETS = { telegram: "Telegram", facebook: "Facebook" };
const A = { live: { on: false, videoId: "", title: "" }, social: { telegram: {}, facebook: {} }, share: { telegram: true, facebook: true }, site: {}, issues: [], issueId: null, detail: null, edit: null, draft: EMPTY(), user: "" };

async function boot() {
  document.documentElement.dataset.theme = localStorage.getItem("nn_theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  if (!API.token) return loginView();
  try { A.user = (await API.me()).username; await refresh(); await loadSite(); dashView(); }
  catch { localStorage.removeItem("nn_token"); loginView(); }
}

async function loadSite() {
  try { A.site = await API.site(); } catch { A.site = {}; }
  try { A.live = await API.live(); } catch { A.live = { on: false, videoId: "", title: "" }; }
  try { A.social = await API.social(); } catch { A.social = { telegram: {}, facebook: {} }; }
}
function reportShare(res) {
  for (const [k, v] of Object.entries(res || {}))
    v === "ok" ? toast(`${NETS[k] || k}: joylandi ✓`) : toast(`${NETS[k] || k}: ${v}`, true);
}

async function refresh(keepId) {
  A.issues = await API.issues();
  let id = keepId ?? A.issueId;
  if (id !== "new" && !A.issues.find(i => i.id === id)) id = A.issues[0]?.id ?? "new";
  A.issueId = id;
  A.detail = id === "new" ? null : await API.issue(id);
}

function fail(e) {                       // token muddati tugagan bōlsa — qayta kiriş
  if (!API.token) return loginView("Sessiya tugadi. Qayta kiring.");
  const er = $("#er"); if (er) er.textContent = e.message; else toast(e.message, true);
}

/* ---------- Kiriş ---------- */
function loginView(msg = "") {
  $("#app").innerHTML = `<div class="center"><div class="dlg">
    <div style="text-align:center;margin-bottom:10px"><img class="logo" style="width:84px;height:84px" src="../img/logo.png" alt=""></div>
    <h2 class="serif" style="text-align:center">Admin kiriş</h2>
    <p class="mut" style="text-align:center">NAVQIRON NARPAY boşqaruv paneli</p>
    <label class="f">Login<input id="lg" autocomplete="username"></label>
    <label class="f">Parol<input id="pw" type="password" autocomplete="current-password"></label>
    <div class="err" id="er">${esc(msg)}</div>
    <button class="btn wide" id="go">Kiriş</button>
    <p class="mut" style="text-align:center;margin:14px 0 0"><a href="../">← Saytga qaytiş</a></p></div></div>`;
  const go = async () => {
    $("#er").textContent = "";
    try { const r = await API.login($("#lg").value.trim(), $("#pw").value); localStorage.setItem("nn_token", r.token); A.user = r.username; await refresh(); await loadSite(); dashView(); }
    catch (e) { $("#er").textContent = e.message; }
  };
  $("#go").onclick = go;
  $("#app").onkeydown = e => { if (e.key === "Enter") go(); };
  $("#lg").focus();
}

/* ---------- Boşqaruv paneli ---------- */
function collectDraft() {
  if (!$("#ti")) return;
  if ($("#sh_telegram")) A.share.telegram = $("#sh_telegram").checked;
  if ($("#sh_facebook")) A.share.facebook = $("#sh_facebook").checked;
  A.draft = { title: $("#ti").value, rubric: $("#ru").value, content: $("#tx").value, imageUrl: $("#iu").value, videoUrl: $("#vu").value };
}

function dashView() {
  const d = A.draft, det = A.detail;
  const connected = Object.keys(NETS).filter(k => A.social[k]?.connected);
  $("#app").innerHTML = `
  <header class="adm-top">
    <a class="brand" href="../"><img class="logo" src="../img/logo.png" alt=""><span class="bt"><b>NAVQIRON NARPAY</b><small>Admin panel</small></span></a>
    <div class="adm-act"><span class="mut" style="margin:0">👤 ${esc(A.user)}</span>
      <a class="btn ghost sm" href="../">Saytni kōriş</a>
      <button class="btn ghost sm" id="pwb">Parolni ōzgartiriş</button>
      <button class="btn red sm" id="out">Çiqiş</button></div>
  </header>
  <div class="adm-grid">
    <section class="c2">
      <h2 class="serif">${A.edit ? "Maqolani tahrirlaş" : "Yangi maqola qōşiş"}</h2>
      <label class="f">Gazeta soni
        <select id="is">${A.issues.map(i => `<option value="${i.id}" ${i.id === A.issueId ? "selected" : ""}>№ ${i.number} — ${fmt(i.date)}</option>`).join("")}<option value="new" ${A.issueId === "new" ? "selected" : ""}>＋ Yangi son yaratiş</option></select></label>
      ${A.issueId === "new"
        ? `<div class="two"><label class="f">Son raqami<input id="no" type="number" min="1"></label><label class="f">Çiqqan sana<input id="dt" type="date"></label></div>`
        : `<div style="margin:-4px 0 12px"><button class="btn red sm" id="di">Şu sonni ōçiriş</button></div>`}
      <label class="f">Sarlavha<input id="ti" maxlength="200" value="${esc(d.title)}"></label>
      <label class="f">Rukn<select id="ru">${RUB.map(r => `<option ${r === d.rubric ? "selected" : ""}>${r}</option>`).join("")}</select></label>
      <label class="f">Matn (abzaslar bōş qator bilan ajratiladi)<textarea id="tx" rows="9">${esc(d.content)}</textarea></label>
      <div class="dz" id="dz">Rasm yoki videoni şu yerga taşlang yoki <u id="pick">fayl tanlang</u>
        <input id="fi" type="file" accept="image/*,video/*" hidden>
        ${d.imageUrl ? `<div><img src="${esc(API.url(d.imageUrl))}" alt=""></div>` : ""}
        ${d.videoUrl && !ytId(d.videoUrl) ? `<div><video src="${esc(API.url(d.videoUrl))}" muted></video></div>` : ""}</div>
      <div class="two"><label class="f">Rasm havolasi<input id="iu" placeholder="https://…" value="${esc(d.imageUrl)}"></label>
        <label class="f">Video (YouTube yoki fayl havolasi)<input id="vu" placeholder="https://youtu.be/…" value="${esc(d.videoUrl)}"></label></div>
      ${connected.length ? `<div class="shr"><b>Saqlagaç ham joylaş:</b>${connected.map(k => `<label class="chk"><input type="checkbox" id="sh_${k}" ${A.share[k] ? "checked" : ""}>${NETS[k]}ga joylaş</label>`).join("")}</div>`
        : `<p class="mut">Telegram/Facebook ulanmagan — maqola avtomatik joylanmaydi. Pastdagi "Ijtimoiy tarmoqlarni ulaş" bōlimidan ulang.</p>`}
      <div class="err" id="er"></div>
      <div class="rowbtn"><button class="btn" id="sv">${A.edit ? "Ōzgarişni saqlaş" : "Maqolani saqlaş"}</button>
        ${A.edit ? `<button class="btn ghost" id="rs">Bekor qiliş</button>` : ""}</div>
    </section>
    <section class="c2">
      <h2 class="serif">${det ? `№ ${det.number} — maqolalar` : "Yangi son"}</h2>
      <p class="mut">${det ? fmt(det.date) + " · " + det.articles.length + " ta maqola" : "Son yaratilgaç maqolalar şu yerda kōrinadi."}</p>
      <div id="ls">${det ? (det.articles.map(a => `<div class="li"><span><b>${esc(a.title)}</b><br><small>${esc(a.rubric)}</small></span>
        <span class="rowbtn">${connected.length ? `<button class="btn ghost sm" data-s="${a.id}">↗ Ulaşiş</button>` : ""}<button class="btn ghost sm" data-e="${a.id}">Tahrir</button><button class="btn red sm" data-d="${a.id}">Ōçir</button></span></div>`).join("") || "<p class='mut'>Bu sonda maqola yōq.</p>") : ""}</div>
    </section>
    <section class="c2" style="grid-column:1/-1">
      <h2 class="serif">Jonli efir</h2>
      <p class="${A.live.on ? "okb" : "mut"}">${A.live.on ? "🔴 Efir saytda kōrsatilmoqda" : "Efir hozir ōçiq — saytda kōrinmaydi."}</p>
      <div class="two"><label class="f">YouTube efir havolasi<input id="lv_url" placeholder="https://youtube.com/live/… yoki https://youtu.be/…" value="${esc(A.live.videoId ? "https://youtu.be/" + A.live.videoId : "")}"></label>
        <label class="f">Efir sarlavhasi<input id="lv_title" maxlength="150" placeholder="Masalan: Hokim bilan uçraşuv" value="${esc(A.live.title)}"></label></div>
      <div class="rowbtn"><button class="btn" id="liveOn">${A.live.on ? "Yangilaş" : "Efirni yoqiş"}</button>${A.live.on ? `<button class="btn red" id="liveOff">Efirni ōçiriş</button>` : ""}</div>
      <details><summary>Qanday işlaydi?</summary><ol class="how"><li>YouTube'da jonli efir yarating (kompyuterdan OBS yoki telefondan). Kōrinişni <b>"Rōyxatga kiritilmagan" (Unlisted)</b> qiling va <b>"Boşqa saytlarga joylaşga ruxsat"</b> ni yoqing.</li><li>Efir havolasini nusxalab şu yerga qōying, sarlavha yozing va <b>"Efirni yoqiş"</b> ni bosing.</li><li>Efir tugagaç <b>"Efirni ōçiriş"</b> ni bosing. Saytda efir bloki avtomatik yōqoladi.</li></ol></details>
    </section>
    <section class="c2" style="grid-column:1/-1">
      <h2 class="serif">Ijtimoiy tarmoqlarni ulaş</h2>
      <p class="mut">Ulangaç, yangi maqola saqlanganda u avtomatik Telegram kanalga va Facebook sahifaga joylanadi. Tokenlar serverda şifrlab saqlanadi va bu yerda qayta kōrsatilmaydi.</p>
      <div class="net">
        <div class="netbox"><h3 class="serif">Telegram</h3>
          ${A.social.telegram?.connected ? `<p class="okb">✅ Ulangan: ${esc(A.social.telegram.name)} (${esc(A.social.telegram.chat)})</p><button class="btn red sm" id="tgx">Uziş</button>`
          : `<label class="f">Bot tokeni<input id="tg_token" type="password" autocomplete="off" placeholder="123456:ABC-DEF…"></label>
             <label class="f">Kanal nomi<input id="tg_chat" autocomplete="off" placeholder="@kanalnomi"></label>
             <button class="btn" id="tgc">Ulaş</button>
             <details><summary>Qanday olinadi?</summary><ol class="how"><li>Telegramda <b>@BotFather</b> ga kiring → <code>/newbot</code> → bot yarating, u bot tokenini beradi.</li><li>Kanalingiz oçiq (public) bōlsin, nomi <code>@kanalnomi</code> kōrinişida.</li><li>Kanal → Administratorlar → botni administrator qilib qōşing ("Xabar joylaş" huquqi bilan).</li></ol></details>`}
        </div>
        <div class="netbox"><h3 class="serif">Facebook sahifa</h3>
          ${A.social.facebook?.connected ? `<p class="okb">✅ Ulangan: ${esc(A.social.facebook.name)}</p><button class="btn red sm" id="fbx">Uziş</button>`
          : `<label class="f">Sahifa ID (raqam)<input id="fb_page" autocomplete="off" placeholder="1234567890"></label>
             <label class="f">Sahifa tokeni (Page access token)<input id="fb_token" type="password" autocomplete="off"></label>
             <button class="btn" id="fbc">Ulaş</button>
             <details><summary>Qanday olinadi?</summary><ol class="how"><li>Facebook <b>sahifa</b>ning (Page) administratori bōling.</li><li><b>developers.facebook.com</b> da ilova yarating, <b>Graph API Explorer</b> da <code>pages_show_list</code>, <code>pages_manage_posts</code>, <code>pages_read_engagement</code> ruxsatlari bilan token oling.</li><li><code>me/accounts</code> sōrovi sahifangizning <b>id</b> va <b>access_token</b> qiymatini beradi — şularni şu yerga kiriting.</li></ol></details>`}
        </div>
      </div>
    </section>
    <section class="c2" style="grid-column:1/-1">
      <h2 class="serif">Biz haqimizda va Aloqa</h2>
      <p class="mut">Bu ma’lumotlar saytning pastki qismidagi "Biz haqimizda" bōlimida kōrinadi. Bōş qoldirilgan maydon kōrsatilmaydi.</p>
      <label class="f">Gazeta haqida matn (abzaslar bōş qator bilan)<textarea id="s_about" rows="5">${esc(A.site.about)}</textarea></label>
      <div class="two"><label class="f">Telefon<input id="s_phone" placeholder="+998 90 123 45 67" value="${esc(A.site.phone)}"></label>
        <label class="f">Elektron poçta<input id="s_email" placeholder="info@navqironnarpay.uz" value="${esc(A.site.email)}"></label></div>
      <label class="f">Manzil<input id="s_address" placeholder="Navqiron tumani, …" value="${esc(A.site.address)}"></label>
      <div class="two"><label class="f">Instagram havolasi<input id="s_instagram" placeholder="https://instagram.com/…" value="${esc(A.site.instagram)}"></label>
        <label class="f">Telegram havolasi<input id="s_telegram" placeholder="https://t.me/… yoki @kanal" value="${esc(A.site.telegram)}"></label></div>
      <label class="f">Facebook havolasi<input id="s_facebook" placeholder="https://facebook.com/…" value="${esc(A.site.facebook)}"></label>
      <button class="btn" id="sitesv">Ma’lumotlarni saqlaş</button>
    </section>
  </div>`;

  const setLive = async on => {
    try { A.live = await API.saveLive(on, $("#lv_url").value.trim(), $("#lv_title").value.trim()); dashView(); toast(on ? "Efir yoqildi ✓ (sayt 45 soniya içida yangilanadi)" : "Efir ōçirildi"); }
    catch (e) { if (!API.token) return loginView("Sessiya tugadi. Qayta kiring."); toast(e.message, true); }
  };
  $("#liveOn").onclick = () => setLive(true);
  $("#liveOff")?.addEventListener("click", () => setLive(false));

  const connect = async (btnId, fn, okMsg) => {
    const b = $(btnId); b.disabled = true; b.textContent = "Tekşirilmoqda…";
    try { A.social = await fn(); dashView(); toast(okMsg); }
    catch (e) { if (!API.token) return loginView("Sessiya tugadi. Qayta kiring."); b.disabled = false; b.textContent = "Ulaş"; toast(e.message, true); }
  };
  $("#tgc")?.addEventListener("click", () => connect("#tgc", () => API.connectTelegram($("#tg_token").value, $("#tg_chat").value), "Telegram ulandi ✓"));
  $("#fbc")?.addEventListener("click", () => connect("#fbc", () => API.connectFacebook($("#fb_page").value, $("#fb_token").value), "Facebook ulandi ✓"));
  for (const [id, net] of [["#tgx", "telegram"], ["#fbx", "facebook"]])
    $(id)?.addEventListener("click", async () => {
      if (!confirm(`${NETS[net]} uziladi: yangi maqolalar u yerga joylanmaydi. Davom etasizmi?`)) return;
      try { A.social = await API.disconnectSocial(net); dashView(); toast("Uzildi"); } catch (e) { toast(e.message, true); }
    });

  $("#sitesv").onclick = async () => {
    const g = id => $("#s_" + id).value.trim();
    try { A.site = await API.saveSite({ about: g("about"), phone: g("phone"), email: g("email"), address: g("address"), instagram: g("instagram"), telegram: g("telegram"), facebook: g("facebook") }); dashView(); toast("Saqlandi ✓"); }
    catch (e) { if (!API.token) return loginView("Sessiya tugadi. Qayta kiring."); toast(e.message, true); }
  };
  $("#out").onclick = () => { localStorage.removeItem("nn_token"); loginView(); };
  $("#pwb").onclick = pwModal;
  $("#is").onchange = async e => {
    collectDraft();
    try { await refresh(e.target.value === "new" ? "new" : +e.target.value); dashView(); } catch (x) { fail(x); }
  };
  $("#di")?.addEventListener("click", async () => {
    if (!confirm("Son va uning barça maqolalari ōçiriladi. Davom etasizmi?")) return;
    try { await API.deleteIssue(A.issueId); A.issueId = null; await refresh(); dashView(); toast("Son ōçirildi"); } catch (x) { fail(x); }
  });

  // Fayl yuklaş (drag & drop yoki tanlaş)
  const upload = async f => {
    if (!f) return; $("#er").textContent = "Yuklanmoqda…";
    try { const r = await API.upload(f); collectDraft(); if (r.kind === "video") A.draft.videoUrl = r.url; else A.draft.imageUrl = r.url; dashView(); }
    catch (x) { fail(x); }
  };
  const dz = $("#dz");
  $("#pick").onclick = () => $("#fi").click();
  $("#fi").onchange = e => upload(e.target.files[0]);
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("h"); };
  dz.ondragleave = () => dz.classList.remove("h");
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove("h"); upload(e.dataTransfer.files[0]); };

  $("#rs")?.addEventListener("click", () => { A.edit = null; A.draft = EMPTY(); dashView(); });

  $("#ls").onclick = async e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.s) {
      if (!confirm("Maqola ulangan tarmoqlarga (Telegram/Facebook) yuboriladi. Davom etasizmi?")) return;
      b.disabled = true; b.textContent = "Yuborilmoqda…";
      try { reportShare(await API.share(+b.dataset.s)); } catch (x) { toast(x.message, true); }
      b.disabled = false; b.textContent = "↗ Ulaşiş"; return;
    }
    if (b.dataset.d) {
      if (!confirm("Maqola ōçirilsinmi?")) return;
      try { await API.deleteArticle(+b.dataset.d); await refresh(A.issueId); dashView(); toast("Maqola ōçirildi"); } catch (x) { fail(x); }
    } else if (b.dataset.e) {
      const a = det.articles.find(x => x.id === +b.dataset.e);
      A.share = { telegram: false, facebook: false };
      A.edit = a.id; A.draft = { title: a.title, rubric: a.rubric, content: a.content, imageUrl: a.imageUrl || "", videoUrl: a.videoUrl || "" };
      dashView(); scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  $("#sv").onclick = async () => {
    collectDraft(); const x = A.draft; let id = $("#is").value; const er = $("#er");
    if (!x.title.trim() || !x.content.trim()) return er.textContent = "Sarlavha va matn majburiy.";
    try {
      if (id === "new") {
        const no = +$("#no").value, dt = $("#dt").value;
        if (!no || !dt) return er.textContent = "Son raqami va sanasini kiriting.";
        id = (await API.createIssue({ number: no, date: dt })).id;
      }
      const body = { issueId: +id, title: x.title.trim(), rubric: x.rubric, content: x.content.trim(), imageUrl: x.imageUrl.trim() || null, videoUrl: x.videoUrl.trim() || null,
        postTo: Object.keys(NETS).filter(k => A.social[k]?.connected && A.share[k]) };
      const wasEdit = !!A.edit;
      if (body.postTo.length) $("#sv").textContent = "Saqlanmoqda va joylanmoqda…";
      const r = wasEdit ? await API.updateArticle(A.edit, body) : await API.createArticle(body);
      A.edit = null; A.draft = EMPTY(); A.share = { telegram: true, facebook: true };
      await refresh(+id); dashView(); toast("Saqlandi ✓"); reportShare(r?.social);
    } catch (e) { fail(e); }
  };
}

/* ---------- Parolni ōzgartiriş ---------- */
function pwModal() {
  const o = document.createElement("div"); o.className = "ov";
  o.innerHTML = `<div class="dlg"><h2 class="serif">Parolni ōzgartiriş</h2><p class="mut">Yangi parol kamida 8 belgidan iborat bōlsin.</p>
    <label class="f">Joriy parol<input id="p0" type="password" autocomplete="current-password"></label>
    <label class="f">Yangi parol<input id="p1" type="password" autocomplete="new-password"></label>
    <div class="err" id="pe"></div>
    <div class="rowbtn"><button class="btn" id="ps">Saqlaş</button><button class="btn ghost" id="pc">Bekor qiliş</button></div></div>`;
  document.body.append(o);
  o.onmousedown = e => { if (e.target === o) o.remove(); };
  $("#pc").onclick = () => o.remove();
  $("#ps").onclick = async () => {
    try { await API.changePassword($("#p0").value, $("#p1").value); o.remove(); toast("Parol ōzgartirildi ✓"); }
    catch (e) { $("#pe").textContent = e.message; }
  };
  $("#p0").focus();
}

boot();
