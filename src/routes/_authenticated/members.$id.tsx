import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMyProfile } from "@/lib/membership";

export const Route = createFileRoute("/_authenticated/members/$id")({
  head: () => ({ meta: [{ title: "Member — Foundry Networks" }, { name: "description", content: "Member profile." }, { property: "og:title", content: "Member — Foundry Networks" }, { property: "og:description", content: "Member profile." }, { property: "og:type", content: "profile" }, { name: "twitter:card", content: "summary" }] }),
  component: Member,
});

function Member() {
  const { id } = Route.useParams();
  const [p, setP] = useState<any>(undefined);
  const [myId, setMyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getMyProfile().then((m) => setMyId(m?.id ?? null));
    supabase
      .from("profiles")
      .select("id, full_name, photo_url, headline, industry, city, country, linkedin_url, bio, is_demo, updated_at, companies(name), profile_skills(skills(name))")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => setP(data));
  }, [id]);

  async function requestIntro(e: React.FormEvent) {
    e.preventDefault();
    if (!myId) return;
    const { error } = await supabase.from("introduction_requests").insert({ requester_id: myId, recipient_id: id, message: message.trim() });
    setMsg(error ? error.message : "Introduction request sent.");
    if (!error) setMessage("");
  }

  if (p === undefined) return <p>Loading…</p>;
  if (!p) return <p>Profile not found or not visible to you.</p>;
  return (
    <div className="space-y-2">
      {p.photo_url && <img src={p.photo_url} alt={p.full_name} className="h-24 w-24 object-cover" />}
      <h1 className="text-xl font-semibold">{p.full_name} {p.is_demo && <span className="text-xs text-muted-foreground">DEMO DATA</span>}</h1>
      <p>{p.headline}</p>
      <p className="text-sm text-muted-foreground">{[p.companies?.name, p.industry, [p.city, p.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
      {p.linkedin_url && <p className="text-sm"><a className="underline" href={p.linkedin_url} target="_blank" rel="noreferrer">LinkedIn</a></p>}
      {p.profile_skills?.length > 0 && <p className="text-sm">Skills: {p.profile_skills.map((s: any) => s.skills?.name).join(", ")}</p>}
      <p className="whitespace-pre-wrap">{p.bio}</p>
      <p className="text-xs text-muted-foreground">Updated {new Date(p.updated_at).toLocaleDateString()}</p>
      {myId && myId !== p.id && (
        <form onSubmit={requestIntro} className="mt-6 flex flex-col gap-2 border-t pt-4">
          <label className="text-sm font-medium">Request an introduction</label>
          <textarea className="border p-2" rows={3} maxLength={2000} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Why would you like to connect?" />
          <button className="self-start border bg-primary px-3 py-1 text-primary-foreground">Send request</button>
          {msg && <p className="text-sm">{msg}</p>}
        </form>
      )}
    </div>
  );
}
