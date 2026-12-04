using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace NavqironNarpay.Api;

public record UploadsInfo(string Dir);

/// Telegram va Facebook bilan işlaş: ulaş (tekşiriş), uziş, maqolani joylaş.
/// Tokenlar bazada ASP.NET Data Protection bilan şifrlab saqlanadi va frontendga heç qaçon qaytarilmaydi.
public class Social
{
    readonly AppDb _db; readonly IHttpClientFactory _f; readonly IDataProtector _p; readonly string _uploads; readonly string _fb;

    public Social(AppDb db, IHttpClientFactory f, IDataProtectionProvider dp, UploadsInfo up, IConfiguration cfg)
    {
        _db = db; _f = f; _p = dp.CreateProtector("social-tokens.v1"); _uploads = up.Dir;
        _fb = cfg["Social:FacebookApiVersion"] ?? "v23.0";   // Meta versiyalari eskirib turadi — kerak bōlsa appsettings orqali yangilang
    }

    HttpClient Http() { var c = _f.CreateClient(); c.Timeout = TimeSpan.FromSeconds(40); return c; }

    // ---------- Sozlamalarni ōqiş/yoziş ----------
    async Task<Dictionary<string, string>> All() =>
        await _db.Settings.Where(x => x.Name.StartsWith("tg_") || x.Name.StartsWith("fb_")).ToDictionaryAsync(x => x.Name, x => x.Value);

    async Task Put(string k, string? v)
    {
        var row = await _db.Settings.FindAsync(k);
        if (v is null) { if (row != null) _db.Settings.Remove(row); return; }
        if (row is null) _db.Settings.Add(new Setting { Name = k, Value = v }); else row.Value = v;
    }

    string? Secret(Dictionary<string, string> s, string k)
    {
        try { return s.TryGetValue(k, out var v) ? _p.Unprotect(v) : null; } catch { return null; }
    }

    public async Task<object> Status()
    {
        var s = await All();
        return new
        {
            telegram = new { connected = Secret(s, "tg_token") != null && s.ContainsKey("tg_chat"), chat = s.GetValueOrDefault("tg_chat"), name = s.GetValueOrDefault("tg_name") },
            facebook = new { connected = Secret(s, "fb_token") != null && s.ContainsKey("fb_page"), pageId = s.GetValueOrDefault("fb_page"), name = s.GetValueOrDefault("fb_name") }
        };
    }

    public async Task Disconnect(string net)
    {
        var keys = net == "telegram" ? new[] { "tg_token", "tg_chat", "tg_name" } : new[] { "fb_token", "fb_page", "fb_name" };
        foreach (var k in keys) await Put(k, null);
        await _db.SaveChangesAsync();
    }

    // ---------- Telegram: ulaş ----------
    static (bool ok, JsonElement r, string err) Parse(string body)
    {
        try
        {
            var d = JsonDocument.Parse(body).RootElement.Clone();
            var ok = d.TryGetProperty("ok", out var o) && o.ValueKind == JsonValueKind.True;
            return (ok, d.TryGetProperty("result", out var r) ? r : default, d.TryGetProperty("description", out var ds) ? ds.GetString() ?? "" : "");
        }
        catch { return (false, default, "Notōḡri javob."); }
    }

    async Task<(bool ok, JsonElement r, string err)> Tg(string token, string method, params (string k, string v)[] q)
    {
        try
        {
            var url = $"https://api.telegram.org/bot{token}/{method}" + (q.Length > 0 ? "?" + string.Join("&", q.Select(x => $"{x.k}={Uri.EscapeDataString(x.v)}")) : "");
            using var resp = await Http().GetAsync(url);
            return Parse(await resp.Content.ReadAsStringAsync());
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return (false, default, "Telegram serveriga ulanib bōlmadi."); }
    }

    public async Task<(bool ok, string msg)> ConnectTelegram(string token, string chat)
    {
        token = (token ?? "").Trim(); chat = (chat ?? "").Trim();
        if (token.Length < 20 || !token.Contains(':')) return (false, "Bot tokeni notōḡri kōrinadi (masalan: 123456:ABC-DEF...).");
        chat = Regex.Replace(chat, @"^(https?://)?(t\.me/|telegram\.me/)", "");
        if (chat.Length == 0) return (false, "Kanal nomini kiriting (masalan: @kanalnomi).");
        if (!chat.StartsWith("@") && !chat.StartsWith("-")) chat = "@" + chat;

        var me = await Tg(token, "getMe");
        if (!me.ok) return (false, "Bot tokeni notōḡri yoki Telegram bilan ulanib bōlmadi.");
        var botId = me.r.GetProperty("id").GetInt64();

        var ch = await Tg(token, "getChat", ("chat_id", chat));
        if (!ch.ok) return (false, "Kanal topilmadi. Kanal oçiq (public) ekanini va nomi tōḡri yozilganini tekşiring.");
        var title = ch.r.TryGetProperty("title", out var t) ? t.GetString() ?? chat : chat;

        var cm = await Tg(token, "getChatMember", ("chat_id", chat), ("user_id", botId.ToString()));
        if (!cm.ok) return (false, "Bot kanalga qōşilmagan. Botni kanalga administrator qilib qōşing.");
        var st = cm.r.TryGetProperty("status", out var sv) ? sv.GetString() : "";
        var canPost = st == "creator" || (st == "administrator" && !(cm.r.TryGetProperty("can_post_messages", out var cp) && cp.ValueKind == JsonValueKind.False));
        if (!canPost) return (false, "Bot kanalda administrator emas yoki unga \"Xabar joylaş\" huquqi berilmagan.");

        await Put("tg_token", _p.Protect(token)); await Put("tg_chat", chat); await Put("tg_name", title);
        await _db.SaveChangesAsync();
        return (true, "ok");
    }

    // ---------- Facebook: ulaş ----------
    static string? FbError(string body)
    {
        try
        {
            var d = JsonDocument.Parse(body).RootElement;
            if (d.TryGetProperty("error", out var e)) return e.TryGetProperty("message", out var m) ? m.GetString() : "Noma’lum xato";
            return d.TryGetProperty("id", out _) || d.TryGetProperty("post_id", out _) ? null : "Notōḡri javob";
        }
        catch { return "Notōḡri javob"; }
    }

    public async Task<(bool ok, string msg)> ConnectFacebook(string pageId, string token)
    {
        pageId = (pageId ?? "").Trim(); token = (token ?? "").Trim();
        if (!Regex.IsMatch(pageId, @"^\d{5,25}$")) return (false, "Sahifa ID faqat raqamlardan iborat bōlişi kerak.");
        if (token.Length < 20) return (false, "Sahifa tokeni notōḡri kōrinadi.");
        try
        {
            using var resp = await Http().GetAsync($"https://graph.facebook.com/{_fb}/{pageId}?fields=name&access_token={Uri.EscapeDataString(token)}");
            var body = await resp.Content.ReadAsStringAsync();
            var err = FbError(body);
            if (err != null && !body.Contains("\"name\"")) return (false, "Facebook: " + err);
            var name = JsonDocument.Parse(body).RootElement.GetProperty("name").GetString() ?? pageId;
            await Put("fb_page", pageId); await Put("fb_token", _p.Protect(token)); await Put("fb_name", name);
            await _db.SaveChangesAsync();
            return (true, "ok");
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException)
        { return (false, "Facebook bilan ulanib bōlmadi yoki javob notōḡri."); }
    }

    // ---------- Rasm yordamçilari ----------
    string? LocalImage(string img)
    {
        if (!img.StartsWith("/uploads/")) return null;
        var name = Path.GetFileName(img);
        if (Path.GetExtension(name).ToLowerInvariant() is not (".jpg" or ".jpeg" or ".png" or ".webp" or ".gif")) return null;
        var p = Path.Combine(_uploads, name);
        return File.Exists(p) ? p : null;
    }

    bool AddImage(MultipartFormDataContent form, string img, string fileField, string urlField, List<Stream> open)
    {
        var local = LocalImage(img);
        if (local != null) { var fs = File.OpenRead(local); open.Add(fs); form.Add(new StreamContent(fs), fileField, Path.GetFileName(local)); return true; }
        if (img.StartsWith("http://") || img.StartsWith("https://")) { form.Add(new StringContent(img), urlField); return true; }
        return false;
    }

    // ---------- Joylaş ----------
    async Task<string?> PostTelegram(string token, string chat, string html, string? img)
    {
        var http = Http();
        if (!string.IsNullOrEmpty(img))
        {
            var open = new List<Stream>();
            try
            {
                using var form = new MultipartFormDataContent();
                form.Add(new StringContent(chat), "chat_id"); form.Add(new StringContent(html), "caption"); form.Add(new StringContent("HTML"), "parse_mode");
                if (AddImage(form, img, "photo", "photo", open))
                {
                    using var resp = await http.PostAsync($"https://api.telegram.org/bot{token}/sendPhoto", form);
                    if (Parse(await resp.Content.ReadAsStringAsync()).ok) return null;
                }
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException) { }
            finally { foreach (var s in open) s.Dispose(); }
        }
        try   // rasm yōq yoki yuborilmadi — oddiy matn sifatida
        {
            using var resp2 = await http.PostAsync($"https://api.telegram.org/bot{token}/sendMessage",
                new FormUrlEncodedContent(new Dictionary<string, string> { ["chat_id"] = chat, ["text"] = html, ["parse_mode"] = "HTML" }));
            var (ok, _, err) = Parse(await resp2.Content.ReadAsStringAsync());
            return ok ? null : "Telegram: " + err;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return "Telegram serveriga ulanib bōlmadi."; }
    }

    async Task<string?> PostFacebook(string page, string token, string message, string link, string? img)
    {
        var http = Http(); var url = $"https://graph.facebook.com/{_fb}/{page}";
        if (!string.IsNullOrEmpty(img))
        {
            var open = new List<Stream>();
            try
            {
                using var form = new MultipartFormDataContent();
                form.Add(new StringContent(token), "access_token"); form.Add(new StringContent(message + "\n\n" + link), "caption");
                if (AddImage(form, img, "source", "url", open))
                {
                    using var resp = await http.PostAsync(url + "/photos", form);
                    if (FbError(await resp.Content.ReadAsStringAsync()) is null) return null;
                }
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException) { }
            finally { foreach (var s in open) s.Dispose(); }
        }
        try
        {
            using var resp2 = await http.PostAsync(url + "/feed", new FormUrlEncodedContent(new Dictionary<string, string>
                { ["access_token"] = token, ["message"] = message, ["link"] = link }));
            var err = FbError(await resp2.Content.ReadAsStringAsync());
            return err is null ? null : "Facebook: " + err;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return "Facebook serveriga ulanib bōlmadi."; }
    }

    static string Excerpt(string c, int n)
    {
        var s = Regex.Replace(c, @"\s+", " ").Trim();
        return s.Length > n ? s[..n].TrimEnd() + "…" : s;
    }

    static async Task Run(ConcurrentDictionary<string, string> res, string key, Task<string?> t) => res[key] = await t ?? "ok";

    /// Maqolani tanlangan (va ulangan) tarmoqlarga yuboradi. Xato bōlsa — istisno emas, natijada xabar qaytadi.
    public async Task<Dictionary<string, string>> Share(Article a, string baseUrl, IEnumerable<string> targets)
    {
        var s = await All();
        var res = new ConcurrentDictionary<string, string>();
        var tasks = new List<Task>();
        var link = $"{baseUrl}/#maqola-{a.Id}";
        var excerpt = Excerpt(a.Content, 500);

        foreach (var t in targets.Distinct())
        {
            if (t == "telegram")
            {
                var tok = Secret(s, "tg_token"); var chat = s.GetValueOrDefault("tg_chat");
                if (tok is null || chat is null) { res[t] = "Ulanmagan"; continue; }
                var html = $"<b>{WebUtility.HtmlEncode(a.Title)}</b>\n\n{WebUtility.HtmlEncode(excerpt)}\n\n<a href=\"{WebUtility.HtmlEncode(link)}\">Tōliq ōqiş →</a>";
                tasks.Add(Run(res, t, PostTelegram(tok, chat, html, a.ImageUrl)));
            }
            else if (t == "facebook")
            {
                var tok = Secret(s, "fb_token"); var page = s.GetValueOrDefault("fb_page");
                if (tok is null || page is null) { res[t] = "Ulanmagan"; continue; }
                tasks.Add(Run(res, t, PostFacebook(page, tok, $"{a.Title}\n\n{excerpt}", link, a.ImageUrl)));
            }
        }
        await Task.WhenAll(tasks);
        return res.ToDictionary(k => k.Key, k => k.Value);
    }
}
