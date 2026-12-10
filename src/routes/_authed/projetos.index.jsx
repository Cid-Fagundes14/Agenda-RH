import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Folder, FolderKanban, Loader2, Plus } from "lucide-react";
import ProjectCard from "@/components/projects/ProjectCard";
import ProjectFormDialog from "@/components/projects/ProjectFormDialog";
import { comparePriority } from "@/lib/taskConstants";
import { formatBR, projectRange, taskDueDate, todayISO } from "@/lib/dates";
import { useAgendaData } from "@/hooks/useAgendaData";

export const Route = createFileRoute("/_authed/projetos/")({
  head: () => ({ meta: [{ title: "Projetos · Agenda de RH" }] }),
  validateSearch: (search) => search.finalizados === true ? { finalizados: true } : {},
  component: ProjetosPage,
});

function ProjetosPage() {
  const { tasks, projects, loading, error, refresh } = useAgendaData();
  const [formOpen, setFormOpen] = useState(false);
  const { finalizados } = Route.useSearch();
  const finishedProjects = projects.filter((project) => project.finished_on);
  const visibleProjects = finalizados
    ? finishedProjects.sort((a, b) => b.finished_on.localeCompare(a.finished_on))
    : projects.filter((project) => !project.finished_on);

  const progress = useMemo(() => {
    const map = {};
    const today = todayISO();
    projects.forEach((project) => {
      const items = tasks.filter((task) => task.project_id === project.id);
      const event = projectRange(project);
      const eventDate = event && event.end >= today ? (event.start < today ? today : event.start) : null;
      const deadlines = items.filter((task) => task.stage !== "finalizado").map(taskDueDate);
      map[project.id] = {
        nextDate: [eventDate, ...deadlines].filter(Boolean).sort()[0] ?? "9999-12-31",
        total: items.length,
        done: items.filter((task) => task.stage === "finalizado").length,
      };
    });
    return map;
  }, [tasks, projects]);

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="meta-label">Treinamentos e ações</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-[2.25rem] sm:leading-tight">
            {finalizados ? "Projetos Finalizados" : "Projetos"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/projetos" search={finalizados ? {} : { finalizados: true }}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-secondary">
            <Folder className="size-4" aria-hidden="true" />
            {finalizados ? "Voltar para projetos ativos" : `Projetos Finalizados (${finishedProjects.length})`}
          </Link>
          {!finalizados && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-[var(--agenda-button-hover)]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span className="hidden sm:inline">Novo projeto</span>
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando projetos...
        </div>
      ) : error ? (
        <div className="card-surface p-5">
          <p className="text-sm font-medium">Não foi possível carregar os projetos.</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-3 min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            Tentar novamente
          </button>
        </div>
      ) : visibleProjects.length === 0 && finalizados ? (
        <p className="card-surface p-5 text-sm text-muted-foreground">Nenhum projeto finalizado.</p>
      ) : visibleProjects.length === 0 ? (
        <div className="card-surface agenda-panel flex flex-col items-center gap-3 px-6 py-14 text-center">
          <FolderKanban className="h-8 w-8 text-muted-foreground" />
          <p className="font-heading text-base font-semibold text-foreground">Nenhum projeto ainda</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Crie um projeto para agrupar o checklist de um treinamento ou ação de desenvolvimento.
          </p>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="mt-1 min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            Novo projeto
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(finalizados ? visibleProjects : visibleProjects.sort((a, b) => comparePriority(a, b)
            || progress[a.id].nextDate.localeCompare(progress[b.id].nextDate))).map((project) => (
            <div key={project.id} className="min-w-0">
              <ProjectCard project={project} doneCount={progress[project.id]?.done ?? 0}
                totalCount={progress[project.id]?.total ?? 0} />
              {project.finished_on && (
                <p className="mt-1 px-1 text-xs text-muted-foreground">Finalizado em {formatBR(project.finished_on)}</p>
              )}
            </div>
          ))}
        </div>
      )}

      <ProjectFormDialog open={formOpen} onOpenChange={setFormOpen} onSaved={refresh} />
    </div>
  );
}
