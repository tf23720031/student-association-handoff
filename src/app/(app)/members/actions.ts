"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("請先登入");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") throw new Error("只有管理者可以管理本屆成員");
  return supabase;
}

function field(formData: FormData, key: string) { return String(formData.get(key) ?? "").trim(); }

export async function createMember(formData: FormData) {
  const supabase = await requireAdmin();
  const { data: term } = await supabase.from("terms").select("id").eq("is_current", true).single();
  if (!term) throw new Error("請先設定目前屆別");
  const name = field(formData, "name");
  if (!name) throw new Error("請輸入成員姓名");
  const { error } = await supabase.from("members").insert({
    term_id: term.id, name,
    department_role: field(formData, "departmentRole") || null,
    profile_id: field(formData, "profileId") || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/members"); revalidatePath("/activities");
}

export async function updateMember(formData: FormData) {
  const supabase = await requireAdmin();
  const { data: term } = await supabase.from("terms").select("id").eq("is_current", true).single();
  if (!term) throw new Error("請先設定目前屆別");
  const name = field(formData, "name");
  if (!name) throw new Error("請輸入成員姓名");
  const { error } = await supabase.from("members").update({
    name,
    department_role: field(formData, "departmentRole") || null,
    profile_id: field(formData, "profileId") || null,
    is_active: field(formData, "isActive") === "true",
  }).eq("id", field(formData, "memberId")).eq("term_id", term.id);
  if (error) throw new Error(error.message);
  revalidatePath("/members"); revalidatePath("/activities"); revalidatePath("/history");
}
