import { supabase } from "@/integrations/supabase/client";

export async function getMyProfile() {
  const { data: auth } = await supabase.auth.getUser();
  const { data } = await supabase
    .from("profiles")
    .select("*, memberships(status), companies(name)")
    .eq("user_id", auth.user!.id)
    .single();
  return data;
}

export function statusOf(p: { memberships: { status: string } | { status: string }[] | null } | null) {
  const m = p?.memberships;
  return (Array.isArray(m) ? m[0]?.status : m?.status) ?? "pending";
}
