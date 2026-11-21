import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: Layout,
});

function Layout() {
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  return (
    <div className="mx-auto max-w-3xl p-6">
      <nav className="mb-6 flex flex-wrap gap-4 border-b pb-3 text-sm">
        <Link to="/directory">Directory</Link>
        <Link to="/profile">My profile</Link>
        <Link to="/intros">Introductions</Link>
        <Link to="/admin">Admin</Link>
        <span className="ml-auto text-muted-foreground">{user.email}</span>
        <button
          onClick={async () => {
            await supabase.auth.signOut();
            navigate({ to: "/auth", replace: true });
          }}
        >
          Sign out
        </button>
      </nav>
      <Outlet />
    </div>
  );
}
