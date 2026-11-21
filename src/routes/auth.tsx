import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Foundry Networks" },
      { name: "description", content: "Sign in or create a Foundry Networks account." },
      { property: "og:title", content: "Sign in — Foundry Networks" },
      { property: "og:description", content: "Sign in or create a Foundry Networks account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return setMsg(error.message);
      navigate({ to: "/directory" });
    } else {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin, data: { full_name: name } },
      });
      setMsg(error ? error.message : "Check your email to confirm your account.");
    }
  }

  return (
    <main className="mx-auto max-w-sm p-10">
      <h1 className="mb-4 text-xl font-semibold">{mode === "in" ? "Sign in" : "Create account"}</h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {mode === "up" && (
          <input className="border p-2" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        )}
        <input className="border p-2" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="border p-2" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        <button className="border bg-primary p-2 text-primary-foreground">{mode === "in" ? "Sign in" : "Sign up"}</button>
      </form>
      {msg && <p className="mt-3 text-sm">{msg}</p>}
      <button className="mt-4 text-sm underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "Need an account? Sign up" : "Have an account? Sign in"}
      </button>
    </main>
  );
}
