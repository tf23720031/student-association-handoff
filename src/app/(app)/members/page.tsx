import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createMember, setProfileRole, updateMember } from "./actions";

const departments = ["會長", "副會長", "執秘", "總務", "體育股", "美宣股", "器材股", "活動股", "資訊股"];
type Member = { id: string; name: string; department_role: string | null; profile_id: string | null; is_active: boolean };
type Profile = { id: string; display_name: string; department_role: string | null; role: "member" | "admin" };

export default async function MembersPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ data: profile }, { data: term }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("terms").select("id, name, ordinal").eq("is_current", true).maybeSingle(),
  ]);
  if (profile?.role !== "admin") return <main className="page-wrap"><section className="notice error">只有管理者可以管理成員。</section></main>;
  if (!term) return <main className="page-wrap"><section className="notice error">請先設定目前屆別，再新增成員。</section></main>;

  const [{ data: members }, { data: profiles }] = await Promise.all([
    supabase.from("members").select("id, name, department_role, profile_id, is_active").eq("term_id", term.id).order("department_role").order("name"),
    supabase.from("profiles").select("id, display_name, department_role, role").order("display_name"),
  ]);
  const accountOptions = (profiles ?? []) as Profile[];
  const memberRows = (members ?? []) as Member[];
  const memberGroups = [
    ...departments.filter((department) => memberRows.some((member) => member.department_role === department)),
    ...Array.from(new Set(memberRows.map((member) => member.department_role || "未分類"))).filter((department) => !departments.includes(department)),
  ];
  return <main className="page-wrap members-page">
    <section className="page-title-center"><h1>Members</h1></section>
    <section className="detail-hero"><h2>第 {term.ordinal} 屆成員</h2></section>
    <form action={createMember} className="admin-form member-create-form">
      <label>姓名<input name="name" required maxLength={80} /></label>
      <label>股別／職位<select name="departmentRole"><option value="">尚未設定</option>{departments.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>登入帳號<select name="profileId"><option value="">尚未連結</option>{accountOptions.map((item) => <option key={item.id} value={item.id}>{item.display_name}{item.department_role ? ` · ${item.department_role}` : ""}</option>)}</select></label>
      <button className="button primary" type="submit">新增成員</button>
    </form>
    <section className="member-department-groups" aria-label="依股別分類的成員">
      {memberGroups.map((department) => <section className="member-department-group" key={department}>
        <h2>{department}</h2>
        <div className="phase-stack">{memberRows.filter((member) => (member.department_role || "未分類") === department).map((member) => <details className="phase-block" key={member.id}>
          <summary><span>{member.is_active ? "在任" : "停用"}</span><div><h3>{member.name}</h3></div><b>編輯</b></summary>
          <form action={updateMember} className="admin-form member-edit-form">
            <input type="hidden" name="memberId" value={member.id} />
            <label>姓名<input name="name" defaultValue={member.name} required maxLength={80} /></label>
            <label>股別／職位<select name="departmentRole" defaultValue={member.department_role ?? ""}><option value="">尚未設定</option>{departments.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>登入帳號<select name="profileId" defaultValue={member.profile_id ?? ""}><option value="">尚未連結</option>{accountOptions.map((item) => <option key={item.id} value={item.id}>{item.display_name}{item.department_role ? ` · ${item.department_role}` : ""}</option>)}</select></label>
            <label>成員狀態<select name="isActive" defaultValue={String(member.is_active)}><option value="true">在任</option><option value="false">停用</option></select></label>
            <button className="button" type="submit">儲存成員資料</button>
          </form>
        </details>)}</div>
      </section>)}
      {!memberRows.length && <p className="empty-inline">目前屆別還沒有成員，使用上方表單新增。</p>}
    </section>
    <section className="member-role-management">
      <div className="detail-hero"><h2>帳號權限</h2></div>
      <div className="member-access-list">{accountOptions.map((account) => <form action={setProfileRole} className="member-access-row" key={account.id}>
        <input type="hidden" name="profileId" value={account.id} />
        <div><strong>{account.display_name}</strong><small>{account.department_role || "尚未設定職位"} · {account.role === "admin" ? "管理員" : "一般成員"}</small></div>
        <select name="role" defaultValue={account.role} aria-label={account.display_name + "的網站權限"}><option value="member">一般成員</option><option value="admin">管理員</option></select>
        <button className="button" type="submit">儲存權限</button>
      </form>)}</div>
    </section>
  </main>;
}
