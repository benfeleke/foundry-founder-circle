import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMyProfile, statusOf } from "@/lib/membership";

export const Route = createFileRoute("/_authenticated/directory")({
  head: () => ({ meta: [{ title: "Directory — Foundry Networks" }, { name: "description", content: "Founder directory." }, { property: "og:title", content: "Directory — Foundry Networks" }, { property: "og:description", content: "Founder directory." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Directory,
});

type Row = { id: string; full_name: string; headline: string | null; city: string | null; country: string | null; is_demo: boolean; companies: { name: string } | null };

function Directory() {
  const [status, setStatus] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    (async () => {
      const me = await getMyProfile();
      setStatus(statusOf(me));
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, headline, city, country, is_demo, companies(name)")
        .neq("id", me?.id ?? "")
        .order("full_name");
      setRows((data as Row[]) ?? []);
    })();
  }, []);

  if (status === null) return <p>Loading…</p>;
  if (status !== "approved") return <p>Your membership is <b>{status}</b>. An administrator must approve it before you can browse the directory.</p>;
  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Founder directory</h1>
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="py-3">
            <Link to="/members/$id" params={{ id: r.id }} className="font-medium underline">{r.full_name || "Unnamed"}</Link>
            {r.is_demo && <span className="ml-2 text-xs text-muted-foreground">DEMO DATA</span>}
            <div className="text-sm text-muted-foreground">
              {[r.headline, r.companies?.name, [r.city, r.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
