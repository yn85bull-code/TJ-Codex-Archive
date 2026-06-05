import { getCurrentUserProfile, roleLabel } from "@/lib/permissions";
import { signInWithEmail, signOut } from "./actions";

export default async function LoginPage({
  searchParams
}: {
  searchParams?: { error?: string };
}) {
  const profile = await getCurrentUserProfile();
  const error = searchParams?.error;

  return (
    <div className="auth-wrap">
      <section className="auth-card">
        <div>
          <h1>TJOS ログイン</h1>
          <p className="muted">権限に応じて、車両進捗・CSV取込・納車申請・人事系メニューを出し分けます。</p>
        </div>

        {profile ? (
          <div className="grid">
            <div className="panel">
              <h2 style={{ marginTop: 0 }}>ログイン中</h2>
              <div className="field-list">
                <div className="field">
                  <strong>氏名</strong>
                  <span>{profile.full_name}</span>
                </div>
                <div className="field">
                  <strong>メール</strong>
                  <span>{profile.email}</span>
                </div>
                <div className="field">
                  <strong>権限</strong>
                  <span>{roleLabel(profile.role)}</span>
                </div>
              </div>
            </div>
            <form action={signOut}>
              <button className="secondary" type="submit">ログアウト</button>
            </form>
          </div>
        ) : (
          <form action={signInWithEmail} className="grid">
            {error ? (
              <div className="panel auth-error">
                {error === "missing" ? "メールとパスワードを入力してください。" : decodeURIComponent(error)}
              </div>
            ) : null}
            <div>
              <label>メールアドレス</label>
              <input name="email" type="email" autoComplete="email" required />
            </div>
            <div>
              <label>パスワード</label>
              <input name="password" type="password" autoComplete="current-password" required />
            </div>
            <button type="submit">ログイン</button>
            <p className="muted">
              まだユーザーを作っていない場合は、Supabase Authでユーザー作成後、usersテーブルに権限を登録します。
            </p>
          </form>
        )}
      </section>
    </div>
  );
}
