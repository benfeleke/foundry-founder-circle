import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — Foundry Networks" }, { name: "description", content: "Approve memberships." }, { property: "og:title", content: "Admin — Foundry Networks" }, { property: "og:description", content: "Approve memberships." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Admin,
});

function Admin() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [rows, setRows] = useState<any[]>([]);

  async function load() {
    const { data: u } = await supabase.auth.getUser();
    const { data: ok } = await supabase.rpc("has_role", { _user_id: u.user!.id, _role: "admin" });
    setIsAdmin(!!ok);
    if (!ok) return;
    const { data } = await supabase.from("memberships").select("profile_id, status, profiles(full_name, is_demo)").order("created_at");
    setRows(data ?? []);
  }
  useEffect(() => { load(); }, []);

  async function setStatus(profileId: string, status: "approved" | "rejected" | "pending") {
    const { error } = await supabase.rpc("set_membership_status", { _profile_id: profileId, _status: status });
    if (error) alert(error.message);
    load();
  }

  if (isAdmin === null) return <p>Loading…</p>;
  if (!isAdmin) return <p>Admins only.</p>;
  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Memberships</h1>
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.profile_id} className="flex items-center gap-3 py-2 text-sm">
            <span className="flex-1">{r.profiles?.full_name || "Unnamed"} {r.profiles?.is_demo && "(demo)"}</span>
            <b>{r.status}</b>
            <button className="underline" onClick={() => setStatus(r.profile_id, "approved")}>Approve</button>
            <button className="underline" onClick={() => setStatus(r.profile_id, "rejected")}>Reject</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
