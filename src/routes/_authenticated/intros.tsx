import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMyProfile } from "@/lib/membership";

export const Route = createFileRoute("/_authenticated/intros")({
  head: () => ({ meta: [{ title: "Introductions — Foundry Networks" }, { name: "description", content: "Your introduction requests." }, { property: "og:title", content: "Introductions — Foundry Networks" }, { property: "og:description", content: "Your introduction requests." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Intros,
});

function Intros() {
  const [rows, setRows] = useState<any[]>([]);
  const [myId, setMyId] = useState<string | null>(null);

  async function load() {
    const me = await getMyProfile();
    setMyId(me?.id ?? null);
    const { data } = await supabase
      .from("introduction_requests")
      .select("id, message, status, created_at, requester_id, recipient_id, requester:profiles!introduction_requests_requester_id_fkey(full_name), recipient:profiles!introduction_requests_recipient_id_fkey(full_name)")
      .order("created_at", { ascending: false });
    setRows(data ?? []);
  }
  useEffect(() => { load(); }, []);

  async function respond(id: string, status: "accepted" | "declined") {
    await supabase.from("introduction_requests").update({ status }).eq("id", id);
    load();
  }

  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Introduction requests</h1>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="py-3 text-sm">
            <div>{r.requester?.full_name ?? "—"} → {r.recipient?.full_name ?? "—"} · <b>{r.status}</b></div>
            <div className="text-muted-foreground">{r.message}</div>
            {r.recipient_id === myId && r.status === "pending" && (
              <div className="mt-1 flex gap-3 underline">
                <button onClick={() => respond(r.id, "accepted")}>Accept</button>
                <button onClick={() => respond(r.id, "declined")}>Decline</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
