namespace NavqironNarpay.Api;

/// Birinchi ishga tushirishda faqat admin foydalanuvchisi yaratiladi. Namuna maqolalar yōq — sayt bōsh boshlanadi.
public static class Seed
{
    public static void Run(AppDb db, IConfiguration cfg)
    {
        if (!db.Admins.Any())
            db.Admins.Add(new AdminUser
            {
                Username = cfg["Admin:Username"] ?? "admin",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(cfg["Admin:Password"] ?? "1234")
            });
        db.SaveChanges();
    }
}
