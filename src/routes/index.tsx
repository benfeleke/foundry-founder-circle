import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Foundry Networks" },
      { name: "description", content: "Private founder community directory and introductions." },
      { property: "og:title", content: "Foundry Networks" },
      { property: "og:description", content: "Private founder community directory and introductions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="mx-auto max-w-xl p-10">
      <h1 className="text-2xl font-semibold">Foundry Networks</h1>
      <p className="mt-2 text-muted-foreground">Private founder community.</p>
      <div className="mt-6 flex gap-4 underline">
        <Link to="/auth">Sign in / Sign up</Link>
        <Link to="/directory">Directory</Link>
      </div>
    </main>
  );
}
