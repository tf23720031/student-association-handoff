import { AppHeader } from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("display_name, role").eq("id", user.id).single()
    : { data: null };

  return (
    <div className="app-shell">
      <div className="app-page-card">
        <AppHeader name={profile?.display_name ?? user?.email?.split("@")[0] ?? "瀏覽訪客"} role={profile?.role ?? "member"} authenticated={Boolean(user)} />
        <div className="app-ambient" aria-hidden="true"><i>✦</i><i>♡</i><i>✧</i><i>·</i><i>✦</i></div>
        {children}
        <footer className="app-footer"><small>NCUE IM Student Association · 2026</small></footer>
      </div>
    </div>
  );
}
