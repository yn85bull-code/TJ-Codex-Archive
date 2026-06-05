import "./globals.css";
import {
  canUseNavItem,
  getCurrentUserProfile,
  navItems,
  roleLabel,
} from "@/lib/permissions";

export const metadata = {
  title: "TJOS",
  description: "Tauros Japan Operation System",
};

const criticalCss = `
:root{--bg:#f4f4f5;--panel:#fff;--text:#101010;--muted:#666;--line:#d7d7d7;--black:#0b0b0b;--red:#c90016;--green:#15803d;--blue:#1d4ed8;--yellow:#f59e0b}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font-family:"Noto Sans JP","Yu Gothic","Meiryo",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
a{color:inherit;text-decoration:none}
button,input,select,textarea{font:inherit}
.shell{min-height:100vh;display:grid;grid-template-columns:248px minmax(0,1fr)}
.sidebar{background:var(--black);color:#fff;padding:18px;min-height:100vh;display:flex;flex-direction:column}
.brand{font-size:24px;font-weight:950;margin-bottom:4px}
.brand-sub{color:#bbb;font-size:12px;margin-bottom:22px}
.nav{display:grid;gap:7px}
.nav a{padding:11px 12px;border-radius:6px;color:#eee;font-weight:800}
.nav a:hover{background:var(--red)}
.sidebar-user{margin-top:auto;display:grid;gap:4px;background:#1f2937;border-radius:6px;padding:12px;font-size:12px}
.sidebar-user span{color:#d1d5db}
.sidebar-user a{color:#fff;font-weight:800;text-decoration:underline;text-underline-offset:3px}
.main{min-width:0}
.topbar{min-height:62px;background:#fff;border-bottom:3px solid var(--red);display:flex;align-items:center;justify-content:space-between;padding:12px 18px}
.content{padding:18px}
.page-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:14px}
.page-title{margin:0;font-size:24px;font-weight:950}
.muted{color:var(--muted);font-size:13px}
.panel{background:var(--panel);border:2px solid var(--black);border-radius:6px;padding:14px}
.module-card{min-height:132px;display:grid;align-content:start;gap:8px}
.module-card h2{margin:0}
.grid{display:grid;gap:12px}
.grid-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.toolbar{display:grid;grid-template-columns:minmax(220px,1fr) 160px 160px 160px auto;gap:10px;align-items:end}
label{display:block;margin-bottom:5px;color:var(--muted);font-size:12px;font-weight:800}
input,select,textarea{width:100%;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--text);padding:10px}
button,.button{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:var(--red);color:#fff;padding:10px 13px;font-weight:850;cursor:pointer}
.button.secondary,button.secondary{background:var(--black)}
.table-wrap{overflow:auto}
.table{width:100%;border-collapse:collapse;background:var(--panel);border:2px solid var(--black)}
.table th,.table td{padding:10px;border-bottom:1px solid var(--line);text-align:left;font-size:14px;white-space:nowrap}
.table th{color:var(--black);background:#f8f8f8;font-size:12px;font-weight:950}
.badge{display:inline-flex;align-items:center;min-height:24px;border-radius:999px;padding:2px 9px;color:#fff;background:var(--blue);font-size:12px;font-weight:850}
.badge.red{background:var(--red)}.badge.green{background:var(--green)}.badge.yellow{background:var(--yellow);color:#111}.badge.gray{background:#777}
.field-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
.field{border-bottom:1px solid var(--line);padding:9px 0}
.field strong{display:block;color:var(--muted);font-size:12px;margin-bottom:4px}
.auth-wrap{min-height:calc(100vh - 98px);display:grid;place-items:center}
.auth-card{width:min(520px,100%);background:#fff;border:3px solid var(--black);border-top:6px solid var(--red);border-radius:8px;padding:24px}
.auth-card h1{margin:0 0 8px;font-size:28px}
.auth-error{border-color:var(--red);background:#fff5f5;color:var(--red);font-weight:800}
@media(max-width:480px){.shell{grid-template-columns:1fr}.sidebar{position:sticky;top:0;z-index:20;min-height:auto;padding:12px}.nav{display:flex;overflow-x:auto}.nav a{white-space:nowrap}.sidebar-user{margin-top:10px;grid-template-columns:auto auto auto;align-items:center}.toolbar,.grid-3{grid-template-columns:1fr}.content{padding:12px}}
`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentUserProfile();
  const visibleNavItems = navItems.filter((item) => canUseNavItem(profile, item));

  return (
    <html lang="ja">
      <head>
        <style dangerouslySetInnerHTML={{ __html: criticalCss }} />
      </head>
      <body>
        <div className="shell">
          <aside className="sidebar">
            <div className="brand">TJOS</div>
            <div className="brand-sub">Operation System</div>

            <nav className="nav" aria-label="メインメニュー">
              {visibleNavItems.map((item) => (
                <a key={item.href} href={item.href}>
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="sidebar-user">
              <strong>{profile?.full_name || "ゲスト"}</strong>
              <span>{roleLabel(profile?.role)}</span>
              <a href="/login">{profile ? "アカウント" : "ログイン"}</a>
            </div>
          </aside>

          <main className="main">
            <div className="topbar">
              <strong>TJOS 業務ツール</strong>
              <span className="muted">Next.js + Supabase</span>
            </div>
            <div className="content">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
