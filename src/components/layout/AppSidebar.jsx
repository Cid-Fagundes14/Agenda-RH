import { Link } from "@tanstack/react-router";
import { CalendarDays, CheckSquare, ClipboardList, FolderKanban, GraduationCap, LogOut, Settings, StickyNote, Sun, Wrench } from "lucide-react";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { to: "/", label: "Hoje", icon: Sun },
  { to: "/tarefas", label: "Tarefas", icon: CheckSquare },
  { to: "/projetos", label: "Projetos", icon: FolderKanban },
  { to: "/solicitacoes", label: "Solicitações", icon: ClipboardList },
  { to: "/calendario", label: "Calendário", icon: CalendarDays },
  { to: "/anotacoes", label: "Anotações", icon: StickyNote },
];

export const REQUEST_SECTIONS = [
  { to: "/solicitacoes", label: "Treinamentos", icon: GraduationCap },
  { to: "/solicitacoes/manutencao", label: "Notas de Manutenção", icon: Wrench },
];

export default function AppSidebar({ user, onLogout }) {
  const initials = (user?.full_name || user?.email || "RH")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar text-sidebar-foreground lg:flex">
      <div className="flex h-16 items-center justify-between gap-1 border-b border-sidebar-border px-3">
        <Link to="/" className="inline-flex items-center gap-2 whitespace-nowrap font-display text-base font-extrabold tracking-tight text-sidebar-foreground">
          <img
            src="/icons/agenda-rh-mark-96.png"
            alt=""
            width={32}
            height={32}
            className="size-8 shrink-0 object-contain"
          />
          <span>Agenda de RH</span>
        </Link>
        <ThemeToggle />
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto py-4 pl-3">
        {NAV_ITEMS.map((item) => item.to === "/solicitacoes" ? (
          <div key={item.to} role="group" aria-label={item.label}>
            <div className="flex min-h-11 items-center gap-3 px-3 text-sm font-medium">
              <item.icon className="size-[18px]" aria-hidden="true" />
              {item.label}
            </div>
            {REQUEST_SECTIONS.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: true }}
                className="agenda-nav-link ml-5 flex min-h-10 items-center gap-2 rounded-l-lg px-3 text-[13px] font-medium"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        ) : (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.to === "/" }}
            className="agenda-nav-link flex min-h-11 items-center gap-3 rounded-l-lg px-3 text-sm font-medium"
          >
            <item.icon className="h-[18px] w-[18px]" />
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="border-t border-sidebar-border py-3 pl-3">
        <Link
          to="/conta"
          className="agenda-nav-link flex items-center gap-3 rounded-l-lg py-2 pl-2 pr-3"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              {user?.full_name || "Minha conta"}
            </span>
            <span className="block truncate text-xs">{user?.email}</span>
          </span>
          <Settings className="h-4 w-4 shrink-0" />
        </Link>
        <button
          type="button"
          onClick={onLogout}
          className="agenda-nav-link mt-1 flex min-h-11 w-full items-center gap-3 rounded-l-lg px-3 text-sm font-medium"
        >
          <LogOut className="h-[18px] w-[18px]" />
          Sair
        </button>
      </div>
    </aside>
  );
}

export function navItemClass() {
  return cn("flex min-h-11 items-center gap-3 rounded-md px-3");
}
