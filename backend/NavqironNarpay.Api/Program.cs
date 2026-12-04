using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using NavqironNarpay.Api;

var builder = WebApplication.CreateBuilder(args);
var cfg = builder.Configuration;
const long MaxUpload = 50_000_000; // 50 MB

// ---------- Majburiy sozlamalar tekşiruvi ----------
var keyStr = cfg["Jwt:Key"] ?? "";
if (keyStr.Length < 32)
    throw new InvalidOperationException("Jwt:Key sozlanmagan yoki juda qisqa (kamida 32 belgi). Serverda Jwt__Key muhit ōzgaruvçisini bering.");
var jwtKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(keyStr));

// Yuklangan rasm/videolar uçun papka (serverda ilova papkasidan taşqarida bōlgani yaxşi)
var uploadsDir = Path.GetFullPath(string.IsNullOrWhiteSpace(cfg["Storage:UploadsPath"])
    ? Path.Combine(builder.Environment.ContentRootPath, "uploads")
    : cfg["Storage:UploadsPath"]!);
Directory.CreateDirectory(uploadsDir);

// Tokenlarni şifrlaş kalitlari (serverda ilova papkasidan taşqarida saqlang va zaxiralang!)
var keysDir = Path.GetFullPath(string.IsNullOrWhiteSpace(cfg["Storage:KeysPath"])
    ? Path.Combine(builder.Environment.ContentRootPath, "keys")
    : cfg["Storage:KeysPath"]!);
Directory.CreateDirectory(keysDir);

// ---------- Xizmatlar ----------
builder.Services.AddDbContext<AppDb>(o => o.UseSqlite(cfg.GetConnectionString("Default")));

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = false, ValidateAudience = false,
        ValidateLifetime = true, ValidateIssuerSigningKey = true,
        IssuerSigningKey = jwtKey, ClockSkew = TimeSpan.FromMinutes(1)
    });
builder.Services.AddAuthorization();
builder.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(keysDir)).SetApplicationName("NavqironNarpay");
builder.Services.AddHttpClient();
builder.Services.AddSingleton(new UploadsInfo(uploadsDir));
builder.Services.AddScoped<Social>();

// CORS: nginx orqali bir domenda işlaganda kerak emas. Alohida domen bōlsa Cors__Origins__0=https://... bering.
var origins = cfg.GetSection("Cors:Origins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
{
    if (origins.Length > 0) p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod();
    else if (builder.Environment.IsDevelopment()) p.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
}));

// Login uçun: bir IP dan daqiqasiga 8 tadan ortiq uriniş mumkin emas (parol topişdan himoya)
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 8, Window = TimeSpan.FromMinutes(1) }));
});

builder.Services.Configure<ForwardedHeadersOptions>(o =>
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto);
builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = MaxUpload);
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = MaxUpload);
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

// ---------- Baza va boşlanḡiç ma’lumot ----------
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDb>();
    db.Database.EnsureCreated();
    // Eski bazalarda ham "Settings" jadvali bōlişi uçun (EnsureCreated mavjud bazaga yangi jadval qōşmaydi)
    db.Database.ExecuteSqlRaw("CREATE TABLE IF NOT EXISTS \"Settings\" (\"Name\" TEXT NOT NULL PRIMARY KEY, \"Value\" TEXT NOT NULL)");
    if (!db.Admins.Any())
    {
        var pw = cfg["Admin:Password"] ?? "";
        if (!app.Environment.IsDevelopment() && (pw.Length < 8 || pw == "1234"))
            throw new InvalidOperationException("Birinçi işga tuşirişda Admin__Password (kamida 8 belgi, '1234' emas) berilişi şart.");
    }
    Seed.Run(db, cfg);
}

// ---------- Middleware ----------
app.UseForwardedHeaders();
app.Use(async (ctx, next) => { ctx.Response.Headers["X-Content-Type-Options"] = "nosniff"; await next(); });
if (app.Environment.IsDevelopment()) { app.UseSwagger(); app.UseSwaggerUI(); }   // Swagger faqat dasturlaş vaqtida
app.UseCors();
app.UseRateLimiter();
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsDir),
    RequestPath = "/uploads",
    OnPrepareResponse = c => c.Context.Response.Headers["Cache-Control"] = "public,max-age=2592000"
});
app.UseAuthentication();
app.UseAuthorization();

// ---------- Tekşiruv funksiyalari ----------
string[] Rubrics = ["Siyosat", "Jamiyat", "Sport", "Madaniyat"];
bool OkUrl(string? u) => string.IsNullOrWhiteSpace(u) || u.Length <= 1000 &&
    (u.StartsWith("/uploads/") || u.StartsWith("https://") || u.StartsWith("http://"));
string? Validate(ArticleInput a)
{
    if (string.IsNullOrWhiteSpace(a.Title) || a.Title.Length > 200) return "Sarlavha majburiy (200 belgigaça).";
    if (string.IsNullOrWhiteSpace(a.Content) || a.Content.Length > 60000) return "Matn majburiy (60 000 belgigaça).";
    if (!Rubrics.Contains(a.Rubric)) return "Rukn notōḡri.";
    if (!OkUrl(a.ImageUrl) || !OkUrl(a.VideoUrl)) return "Rasm/video havolasi notōḡri.";
    return null;
}
static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

// ---------- AUTH ----------
app.MapPost("/api/auth/login", async (LoginDto d, AppDb db) =>
{
    var u = await db.Admins.FirstOrDefaultAsync(x => x.Username == d.Username);
    if (u is null || !BCrypt.Net.BCrypt.Verify(d.Password, u.PasswordHash))
        return Results.Json(new { error = "Login yoki parol notōḡri" }, statusCode: 401);

    var token = new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
        claims: [new Claim(ClaimTypes.Name, u.Username)],
        expires: DateTime.UtcNow.AddHours(8),
        signingCredentials: new SigningCredentials(jwtKey, SecurityAlgorithms.HmacSha256)));
    return Results.Ok(new { token, username = u.Username });
}).RequireRateLimiting("login");

app.MapGet("/api/auth/me", (ClaimsPrincipal user) => Results.Ok(new { username = user.Identity?.Name }))
   .RequireAuthorization();

app.MapPost("/api/auth/change-password", async (ChangePasswordDto d, ClaimsPrincipal user, AppDb db) =>
{
    var name = user.Identity?.Name;
    var u = await db.Admins.FirstOrDefaultAsync(x => x.Username == name);
    if (u is null || !BCrypt.Net.BCrypt.Verify(d.OldPassword, u.PasswordHash))
        return Results.BadRequest(new { error = "Joriy parol notōḡri" });
    if (string.IsNullOrEmpty(d.NewPassword) || d.NewPassword.Length < 8)
        return Results.BadRequest(new { error = "Yangi parol kamida 8 belgidan iborat bōlsin" });
    u.PasswordHash = BCrypt.Net.BCrypt.HashPassword(d.NewPassword);
    await db.SaveChangesAsync();
    return Results.Ok(new { ok = true });
}).RequireAuthorization().RequireRateLimiting("login");

// ---------- SONLAR (arxiv) ----------
app.MapGet("/api/issues", async (AppDb db) =>
    await db.Issues.OrderByDescending(i => i.Date).ThenByDescending(i => i.Number)
        .Select(i => new IssueDto(i.Id, i.Number, i.Date, i.Articles.Count)).ToListAsync());

app.MapGet("/api/issues/{id:int}", async (int id, AppDb db) =>
{
    var i = await db.Issues.FindAsync(id);
    if (i is null) return Results.NotFound(new { error = "Son topilmadi" });
    var arts = await db.Articles.Where(a => a.IssueId == id).OrderBy(a => a.Id)
        .Select(a => new ArticleDto(a.Id, a.IssueId, i.Number, i.Date, a.Title, a.Rubric, a.Content, a.ImageUrl, a.VideoUrl))
        .ToListAsync();
    return Results.Ok(new IssueDetailDto(i.Id, i.Number, i.Date, arts));
});

app.MapPost("/api/issues", async (IssueInput d, AppDb db) =>
{
    if (d.Number <= 0) return Results.BadRequest(new { error = "Son raqami notōḡri." });
    var i = new Issue { Number = d.Number, Date = d.Date };
    db.Issues.Add(i);
    await db.SaveChangesAsync();
    return Results.Created($"/api/issues/{i.Id}", new IssueDto(i.Id, i.Number, i.Date, 0));
}).RequireAuthorization();

app.MapPut("/api/issues/{id:int}", async (int id, IssueInput d, AppDb db) =>
{
    var i = await db.Issues.FindAsync(id);
    if (i is null) return Results.NotFound(new { error = "Son topilmadi" });
    if (d.Number <= 0) return Results.BadRequest(new { error = "Son raqami notōḡri." });
    i.Number = d.Number; i.Date = d.Date;
    await db.SaveChangesAsync();
    return Results.Ok(new IssueDto(i.Id, i.Number, i.Date, await db.Articles.CountAsync(a => a.IssueId == id)));
}).RequireAuthorization();

app.MapDelete("/api/issues/{id:int}", async (int id, AppDb db) =>
{
    var i = await db.Issues.FindAsync(id);
    if (i is null) return Results.NotFound(new { error = "Son topilmadi" });
    db.Issues.Remove(i);                    // maqolalari ham ōçadi (cascade)
    await db.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization();

// ---------- MAQOLALAR ----------
app.MapGet("/api/articles", async (string? q, string? rubric, AppDb db) =>
{
    var query = db.Articles.AsQueryable();
    if (!string.IsNullOrWhiteSpace(rubric)) query = query.Where(a => a.Rubric == rubric);
    if (!string.IsNullOrWhiteSpace(q))
    {
        var like = $"%{q.Trim()}%";
        query = query.Where(a => EF.Functions.Like(a.Title, like) || EF.Functions.Like(a.Content, like));
    }
    return await query.OrderByDescending(a => a.Issue!.Date).ThenBy(a => a.Id)
        .Select(a => new ArticleDto(a.Id, a.IssueId, a.Issue!.Number, a.Issue.Date, a.Title, a.Rubric, a.Content, a.ImageUrl, a.VideoUrl))
        .ToListAsync();
});

app.MapGet("/api/articles/{id:int}", async (int id, AppDb db) =>
{
    var a = await db.Articles.Include(x => x.Issue).FirstOrDefaultAsync(x => x.Id == id);
    return a is null ? Results.NotFound(new { error = "Maqola topilmadi" })
        : Results.Ok(new ArticleDto(a.Id, a.IssueId, a.Issue!.Number, a.Issue.Date, a.Title, a.Rubric, a.Content, a.ImageUrl, a.VideoUrl));
});

app.MapPost("/api/articles", async (ArticleInput d, AppDb db, Social social, HttpRequest req) =>
{
    if (Validate(d) is { } err) return Results.BadRequest(new { error = err });
    var issue = await db.Issues.FindAsync(d.IssueId);
    if (issue is null) return Results.BadRequest(new { error = "Gazeta soni topilmadi." });
    var a = new Article
    {
        IssueId = d.IssueId, Title = d.Title.Trim(), Rubric = d.Rubric, Content = d.Content.Trim(),
        ImageUrl = Clean(d.ImageUrl), VideoUrl = Clean(d.VideoUrl)
    };
    db.Articles.Add(a);
    await db.SaveChangesAsync();
    var dto = new ArticleDto(a.Id, a.IssueId, issue.Number, issue.Date, a.Title, a.Rubric, a.Content, a.ImageUrl, a.VideoUrl);
    var shared = d.PostTo is { Length: > 0 } ? await social.Share(a, BaseUrl(req), d.PostTo) : null;
    return Results.Created($"/api/articles/{a.Id}", new SaveResult(dto, shared));
}).RequireAuthorization();

app.MapPut("/api/articles/{id:int}", async (int id, ArticleInput d, AppDb db, Social social, HttpRequest req) =>
{
    if (Validate(d) is { } err) return Results.BadRequest(new { error = err });
    var a = await db.Articles.FindAsync(id);
    if (a is null) return Results.NotFound(new { error = "Maqola topilmadi" });
    var issue = await db.Issues.FindAsync(d.IssueId);
    if (issue is null) return Results.BadRequest(new { error = "Gazeta soni topilmadi." });
    a.IssueId = d.IssueId; a.Title = d.Title.Trim(); a.Rubric = d.Rubric; a.Content = d.Content.Trim();
    a.ImageUrl = Clean(d.ImageUrl); a.VideoUrl = Clean(d.VideoUrl);
    await db.SaveChangesAsync();
    var dto = new ArticleDto(a.Id, a.IssueId, issue.Number, issue.Date, a.Title, a.Rubric, a.Content, a.ImageUrl, a.VideoUrl);
    var shared = d.PostTo is { Length: > 0 } ? await social.Share(a, BaseUrl(req), d.PostTo) : null;
    return Results.Ok(new SaveResult(dto, shared));
}).RequireAuthorization();

// Mavjud maqolani qayta/keyinroq ulangan tarmoqlarga yuboriş
app.MapPost("/api/articles/{id:int}/share", async (int id, ShareInput d, AppDb db, Social social, HttpRequest req) =>
{
    var a = await db.Articles.FindAsync(id);
    if (a is null) return Results.NotFound(new { error = "Maqola topilmadi" });
    return Results.Ok(await social.Share(a, BaseUrl(req), d.Targets is { Length: > 0 } ? d.Targets : new[] { "telegram", "facebook" }));
}).RequireAuthorization();

app.MapDelete("/api/articles/{id:int}", async (int id, AppDb db) =>
{
    var a = await db.Articles.FindAsync(id);
    if (a is null) return Results.NotFound(new { error = "Maqola topilmadi" });
    db.Articles.Remove(a);
    await db.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization();

// ---------- JONLI EFIR (YouTube havolasi saytga joylanadi) ----------
static string? ParseYt(string? u)
{
    u = (u ?? "").Trim();
    if (u == "") return null;
    if (Regex.IsMatch(u, @"^[\w-]{11}$")) return u;
    var m = Regex.Match(u, @"(?:youtu\.be/|v=|embed/|shorts/|live/)([\w-]{11})");
    return m.Success ? m.Groups[1].Value : null;
}
static async Task SetKey(AppDb db, string k, string v)
{
    var row = await db.Settings.FindAsync(k);
    if (row is null) db.Settings.Add(new Setting { Name = k, Value = v }); else row.Value = v;
}

app.MapGet("/api/live", async (AppDb db) =>
{
    var d = await db.Settings.Where(x => x.Name.StartsWith("live_")).ToDictionaryAsync(x => x.Name, x => x.Value);
    var id = d.GetValueOrDefault("live_id") ?? "";
    return new { on = d.GetValueOrDefault("live_on") == "1" && id != "", videoId = id, title = d.GetValueOrDefault("live_title") ?? "" };
});

app.MapPut("/api/live", async (LiveInput d, AppDb db) =>
{
    var title = (d.Title ?? "").Trim();
    if (title.Length > 150) return Results.BadRequest(new { error = "Sarlavha juda uzun (150 belgigaça)." });
    var id = ParseYt(d.Url);
    if (!string.IsNullOrWhiteSpace(d.Url) && id is null)
        return Results.BadRequest(new { error = "YouTube havolasi notōḡri. Efir havolasini tōliq nusxalab qōying." });
    if (id != null) await SetKey(db, "live_id", id);
    var cur = (await db.Settings.FindAsync("live_id"))?.Value ?? "";
    if (d.On && cur == "") return Results.BadRequest(new { error = "Efirni yoqiş uçun YouTube havolasini kiriting." });
    await SetKey(db, "live_on", d.On ? "1" : "0");
    await SetKey(db, "live_title", title);
    await db.SaveChangesAsync();
    return Results.Ok(new { on = d.On, videoId = cur, title });
}).RequireAuthorization();

// ---------- TELEGRAM / FACEBOOK ULAŞ (admin paneldan) ----------
static string BaseUrl(HttpRequest r) => $"{r.Scheme}://{r.Host}";

app.MapGet("/api/social", async (Social s) => await s.Status()).RequireAuthorization();

app.MapPut("/api/social/telegram", async (TgConnect d, Social s) =>
{
    var r = await s.ConnectTelegram(d.Token, d.Chat);
    return r.ok ? Results.Ok(await s.Status()) : Results.BadRequest(new { error = r.msg });
}).RequireAuthorization().RequireRateLimiting("login");

app.MapPut("/api/social/facebook", async (FbConnect d, Social s) =>
{
    var r = await s.ConnectFacebook(d.PageId, d.Token);
    return r.ok ? Results.Ok(await s.Status()) : Results.BadRequest(new { error = r.msg });
}).RequireAuthorization().RequireRateLimiting("login");

app.MapDelete("/api/social/{net}", async (string net, Social s) =>
{
    if (net is not ("telegram" or "facebook")) return Results.NotFound();
    await s.Disconnect(net);
    return Results.Ok(await s.Status());
}).RequireAuthorization();

// ---------- SAYT MA’LUMOTLARI (Biz haqimizda / Aloqa) ----------
static bool OkLink(string? u) => string.IsNullOrWhiteSpace(u) || u.Length <= 300 && (u.StartsWith("https://") || u.StartsWith("http://"));
static string NormTelegram(string? t) { t = (t ?? "").Trim(); return t.StartsWith("@") ? "https://t.me/" + t[1..] : t; }
async Task<SiteInfo> ReadSite(AppDb db)
{
    var d = await db.Settings.ToDictionaryAsync(x => x.Name, x => x.Value);
    string? G(string k) => d.TryGetValue(k, out var v) && v != "" ? v : null;
    return new SiteInfo(G("about"), G("phone"), G("email"), G("address"), G("instagram"), G("telegram"), G("facebook"));
}

app.MapGet("/api/site", async (AppDb db) => await ReadSite(db));

app.MapPut("/api/site", async (SiteInfo d, AppDb db) =>
{
    var tg = NormTelegram(d.Telegram);
    if (!OkLink(d.Instagram) || !OkLink(tg) || !OkLink(d.Facebook))
        return Results.BadRequest(new { error = "Ijtimoiy tarmoq havolasi https:// bilan boşlanişi kerak." });
    if ((d.About?.Length ?? 0) > 3000 || (d.Phone?.Length ?? 0) > 60 || (d.Email?.Length ?? 0) > 120 || (d.Address?.Length ?? 0) > 200)
        return Results.BadRequest(new { error = "Matn juda uzun." });
    var map = new Dictionary<string, string?>
    {
        ["about"] = d.About, ["phone"] = d.Phone, ["email"] = d.Email, ["address"] = d.Address,
        ["instagram"] = d.Instagram, ["telegram"] = tg, ["facebook"] = d.Facebook
    };
    foreach (var (k, v) in map)
    {
        var row = await db.Settings.FindAsync(k);
        var val = (v ?? "").Trim();
        if (row is null) db.Settings.Add(new Setting { Name = k, Value = val }); else row.Value = val;
    }
    await db.SaveChangesAsync();
    return Results.Ok(await ReadSite(db));
}).RequireAuthorization();

// ---------- FAYL YUKLAŞ (rasm / video) ----------
app.MapPost("/api/upload", async (IFormFile file) =>
{
    string[] allowed = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".mp4", ".webm", ".mov"];
    var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
    if (!allowed.Contains(ext)) return Results.BadRequest(new { error = "Fayl turi ruxsat etilmagan." });
    if (file.Length is 0 or > MaxUpload) return Results.BadRequest(new { error = "Fayl hajmi notōḡri (maks. 50 MB)." });

    var name = $"{Guid.NewGuid():N}{ext}";
    await using (var fs = File.Create(Path.Combine(uploadsDir, name)))
        await file.CopyToAsync(fs);

    var isVideo = ext is ".mp4" or ".webm" or ".mov";
    return Results.Ok(new { url = $"/uploads/{name}", kind = isVideo ? "video" : "image" });  // nisbiy yōl: domen ōzgarsa ham işlaydi
}).RequireAuthorization().DisableAntiforgery();

app.Run();
