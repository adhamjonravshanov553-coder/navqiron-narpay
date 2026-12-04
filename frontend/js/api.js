// Backend bilan aloqa qatlami — barça sōrovlar şu yerdan ōtadi
const API = {
  base: (window.API_BASE ?? "").replace(/\/$/, ""),
  url(u) { return u && u.startsWith("/") ? this.base + u : u; },   // "/uploads/..." → tōliq manzil
  get token() { return localStorage.getItem("nn_token"); },

  async req(path, opt = {}) {
    const headers = { ...(opt.headers || {}) };
    if (this.token) headers.Authorization = "Bearer " + this.token;
    let body = opt.body;
    if (body && !(body instanceof FormData)) { headers["Content-Type"] = "application/json"; body = JSON.stringify(body); }
    const r = await fetch(this.base + path, { ...opt, headers, body });
    if (r.status === 401 && this.token) localStorage.removeItem("nn_token");
    if (r.status === 429) throw new Error("Juda kōp uriniş. Bir daqiqadan sōng qayta urining.");
    if (!r.ok) {
      let msg = "Xatolik (" + r.status + ")";
      try { const j = await r.json(); msg = j.error || j.title || msg; } catch {}
      throw new Error(msg);
    }
    return r.status === 204 ? null : r.json();
  },

  issues()            { return this.req("/api/issues"); },
  issue(id)           { return this.req("/api/issues/" + id); },
  articles(q = "")    { return this.req("/api/articles" + (q ? "?q=" + encodeURIComponent(q) : "")); },
  article(id)         { return this.req("/api/articles/" + id); },
  social()            { return this.req("/api/social"); },
  connectTelegram(token, chat)  { return this.req("/api/social/telegram", { method: "PUT", body: { token, chat } }); },
  connectFacebook(pageId, token){ return this.req("/api/social/facebook", { method: "PUT", body: { pageId, token } }); },
  disconnectSocial(net)         { return this.req("/api/social/" + net, { method: "DELETE" }); },
  share(id, targets)  { return this.req("/api/articles/" + id + "/share", { method: "POST", body: { targets } }); },
  live()              { return this.req("/api/live"); },
  saveLive(on, url, title) { return this.req("/api/live", { method: "PUT", body: { on, url, title } }); },
  site()              { return this.req("/api/site"); },
  saveSite(b)         { return this.req("/api/site", { method: "PUT", body: b }); },
  me()                { return this.req("/api/auth/me"); },
  changePassword(o, n){ return this.req("/api/auth/change-password", { method: "POST", body: { oldPassword: o, newPassword: n } }); },
  login(username, password) { return this.req("/api/auth/login", { method: "POST", body: { username, password } }); },
  createIssue(b)      { return this.req("/api/issues", { method: "POST", body: b }); },
  deleteIssue(id)     { return this.req("/api/issues/" + id, { method: "DELETE" }); },
  createArticle(b)    { return this.req("/api/articles", { method: "POST", body: b }); },
  updateArticle(id, b){ return this.req("/api/articles/" + id, { method: "PUT", body: b }); },
  deleteArticle(id)   { return this.req("/api/articles/" + id, { method: "DELETE" }); },
  upload(file)        { const f = new FormData(); f.append("file", file); return this.req("/api/upload", { method: "POST", body: f }); }
};
