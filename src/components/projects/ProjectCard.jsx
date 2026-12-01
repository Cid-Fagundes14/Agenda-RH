import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { PRIORITY_STYLES } from "@/lib/taskConstants";
import { projectEventLabel } from "@/lib/dates";

export default function ProjectCard({ project, doneCount, totalCount }) {
  const priority = PRIORITY_STYLES[project.priority] ?? PRIORITY_STYLES.media;
  const percent = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  return (
    <Link
      to="/projetos/$projectId"
      params={{ projectId: project.id }}
      className="card-surface agenda-panel block border-l-4 p-4 transition hover:border-slate-400 dark:hover:border-input"
      style={{ borderLeftColor: project.color }}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-base font-semibold text-foreground">{project.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{projectEventLabel(project)}</p>
          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">
            <span className="size-2 rounded-full" style={{ backgroundColor: priority.color }} />
            Prioridade {priority.label.toLowerCase()}
          </span>
        </div>
        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-foreground">
            {doneCount} de {totalCount} concluídas
          </span>
          <span className="text-muted-foreground">{percent}%</span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-secondary">
          <div
            className="h-full rounded-full"
            style={{ width: `${percent}%`, backgroundColor: project.color }}
          />
        </div>
      </div>
    </Link>
  );
}
