import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMyProfile, statusOf } from "@/lib/membership";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "My profile — Foundry Networks" }, { name: "description", content: "Edit your profile." }, { property: "og:title", content: "My profile — Foundry Networks" }, { property: "og:description", content: "Edit your profile." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Profile,
});

const FIELDS = ["full_name", "photo_url", "headline", "industry", "city", "country", "linkedin_url"] as const;

function Profile() {
  const [form, setForm] = useState<{ [k: string]: string } & { company?: string; bio?: string; whatsapp?: string; visibility?: string; full_name?: string }>({});
  const [id, setId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const p: any = await getMyProfile();
      if (!p) return;
      setId(p.id);
      setStatus(statusOf(p));
      const { data: priv } = await supabase.from("profile_private").select("whatsapp_number").eq("profile_id", p.id).maybeSingle();
      const f: Record<string, string> = { company: p.companies?.name ?? "", bio: p.bio ?? "", visibility: p.visibility, whatsapp: priv?.whatsapp_number ?? "" };
      FIELDS.forEach((k) => (f[k] = p[k] ?? ""));
      setForm(f);
    })();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!id) return;
    setMsg("");
    let company_id: string | null = null;
    const cname = form.company?.trim();
    if (cname) {
      const { data: existing } = await supabase.from("companies").select("id").eq("name", cname).maybeSingle();
      company_id = existing?.id ?? null;
      if (!company_id) {
        const { data: created, error } = await supabase.from("companies").insert({ name: cname }).select("id").single();
        if (error) return setMsg(error.message);
        company_id = created.id;
      }
    }
    const update: Record<string, string | null> = {};
    FIELDS.forEach((k) => (update[k] = form[k]?.trim() || null));
    const { error } = await supabase
      .from("profiles")
      .update({ ...update, full_name: form.full_name?.trim() ?? "", bio: form.bio?.trim() || null, visibility: form.visibility as "members" | "hidden", company_id })
      .eq("id", id);
    if (error) return setMsg(error.message);
    const { error: e2 } = await supabase.from("profile_private").upsert({ profile_id: id, whatsapp_number: form.whatsapp?.trim() || null });
    setMsg(e2 ? e2.message : "Saved.");
  }

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  if (!id) return <p>Loading…</p>;
  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <h1 className="text-xl font-semibold">My profile</h1>
      <p className="text-sm">Membership: <b>{status}</b></p>
      {FIELDS.map((k) => (
        <label key={k} className="flex flex-col text-sm">{k.replace("_", " ")}
          <input className="border p-2" value={form[k] ?? ""} onChange={set(k)} />
        </label>
      ))}
      <label className="flex flex-col text-sm">company<input className="border p-2" value={form.company ?? ""} onChange={set("company")} /></label>
      <label className="flex flex-col text-sm">bio<textarea className="border p-2" rows={4} value={form.bio ?? ""} onChange={set("bio")} /></label>
      <label className="flex flex-col text-sm">WhatsApp (private, never shown in directory)<input className="border p-2" value={form.whatsapp ?? ""} onChange={set("whatsapp")} /></label>
      <label className="flex flex-col text-sm">visibility
        <select className="border p-2" value={form.visibility} onChange={set("visibility")}>
          <option value="members">Visible to approved members</option>
          <option value="hidden">Hidden</option>
        </select>
      </label>
      <button className="self-start border bg-primary px-3 py-1 text-primary-foreground">Save</button>
      {msg && <p className="text-sm">{msg}</p>}
    </form>
  );
}
