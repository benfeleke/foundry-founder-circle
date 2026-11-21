import { createFileRoute } from "@tanstack/react-router";
import { Directory } from "@/features/foundry/Directory";
export const Route = createFileRoute("/_authenticated/directory")({
  head: () => ({ meta: [{ title: "Foundry Networks" }] }),
  component: Directory,
});
