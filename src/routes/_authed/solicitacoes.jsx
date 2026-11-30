import { Link, Outlet, createFileRoute } from "@tanstack/react-router";
import { REQUEST_SECTIONS } from "@/components/layout/AppSidebar";

export const Route = createFileRoute("/_authed/solicitacoes")({
  component: RequestsLayout,
});

function RequestsLayout() {
  return (
    <>
      <nav aria-label="Tipos de solicitação" className="mb-5 flex flex-wrap gap-1 rounded-lg border bg-muted p-1 lg:hidden">
        {REQUEST_SECTIONS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true }}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-2 text-center text-xs font-semibold text-muted-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
