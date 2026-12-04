using Microsoft.EntityFrameworkCore;

namespace NavqironNarpay.Api;

// ---------- Ma’lumotlar bazasi modellari ----------
public class Issue
{
    public int Id { get; set; }
    public int Number { get; set; }          // Gazeta soni raqami (№ 14)
    public DateOnly Date { get; set; }       // Çiqqan sana
    public List<Article> Articles { get; set; } = new();
}

public class Article
{
    public int Id { get; set; }
    public int IssueId { get; set; }
    public Issue? Issue { get; set; }
    public string Title { get; set; } = "";
    public string Rubric { get; set; } = "Jamiyat";   // Siyosat, Jamiyat, Sport, Madaniyat
    public string Content { get; set; } = "";         // Abzaslar bōş qator bilan ajratiladi
    public string? ImageUrl { get; set; }
    public string? VideoUrl { get; set; }             // YouTube havolasi yoki yuklangan video
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class AdminUser
{
    public int Id { get; set; }
    public string Username { get; set; } = "";
    public string PasswordHash { get; set; } = "";
}

public class Setting
{
    public string Name { get; set; } = "";
    public string Value { get; set; } = "";
}

public class AppDb(DbContextOptions<AppDb> options) : DbContext(options)
{
    public DbSet<Issue> Issues => Set<Issue>();
    public DbSet<Article> Articles => Set<Article>();
    public DbSet<AdminUser> Admins => Set<AdminUser>();
    public DbSet<Setting> Settings => Set<Setting>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Setting>().HasKey(x => x.Name);
        b.Entity<AdminUser>().HasIndex(x => x.Username).IsUnique();
        b.Entity<Issue>().HasMany(i => i.Articles).WithOne(a => a.Issue!).HasForeignKey(a => a.IssueId).OnDelete(DeleteBehavior.Cascade);
    }
}

// ---------- DTO (API orqali almaşinadigan ma’lumotlar) ----------
public record LoginDto(string Username, string Password);
public record IssueInput(int Number, DateOnly Date);
public record IssueDto(int Id, int Number, DateOnly Date, int ArticleCount);
public record ArticleInput(int IssueId, string Title, string Rubric, string Content, string? ImageUrl, string? VideoUrl, string[]? PostTo = null);
public record ArticleDto(int Id, int IssueId, int IssueNumber, DateOnly IssueDate, string Title, string Rubric, string Content, string? ImageUrl, string? VideoUrl);
public record IssueDetailDto(int Id, int Number, DateOnly Date, List<ArticleDto> Articles);
public record ChangePasswordDto(string OldPassword, string NewPassword);
public record SiteInfo(string? About, string? Phone, string? Email, string? Address, string? Instagram, string? Telegram, string? Facebook);
public record SaveResult(ArticleDto Article, Dictionary<string, string>? Social);
public record ShareInput(string[]? Targets);
public record TgConnect(string Token, string Chat);
public record FbConnect(string PageId, string Token);
public record LiveInput(bool On, string? Url, string? Title);
