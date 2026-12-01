import { useState } from "react";
import { toast } from "sonner";
import AttachmentList from "@/components/attachments/AttachmentList";
import TaskFollowups from "@/components/tasks/TaskFollowups";
import { useAttachments } from "@/hooks/useAttachments";
import { deleteTask } from "@/api/agenda";
import ResponsiveDialog from "@/components/ui-shared/ResponsiveDialog";
import { PRIORITY_STYLES, STAGE_STYLES } from "@/lib/taskConstants";
import { taskScheduleLabel } from "@/lib/dates";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function TaskDetailsDialog({ open, onOpenChange, task, project, onEdit, onToggle, onDeleted }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const attachments = useAttachments("task", task?.id, open);

  if (!task) return null;

  const priority = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.media;
  const stage = STAGE_STYLES[task.stage] || STAGE_STYLES.para_iniciar;
  const done = task.stage === "finalizado";

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteTask(task.id);
      toast.success("Tarefa excluída.");
      setConfirmOpen(false);
      onOpenChange(false);
      onDeleted?.(task);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir a exclusão. Confira os anexos restantes e tente novamente.");
      await attachments.refetch();
    } finally {
      setDeleting(false);
    }
  };

  const footer = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onToggle?.(task)}
        className="min-h-11 rounded-md border border-border px-4 text-sm font-medium text-foreground transition hover:bg-secondary"
      >
        {done ? "Reabrir" : "Concluir"}
      </button>
      <button
        type="button"
        onClick={() => onEdit?.(task)}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-[var(--agenda-button-hover)]"
      >
        Editar
      </button>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        disabled={!attachments.data || attachments.isError || deleting}
        className="ml-auto min-h-11 rounded-md px-3 text-sm font-medium agenda-danger-text transition hover:bg-secondary"
      >
        Excluir
      </button>
    </div>
  );

  return (
    <>
      <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Detalhes da tarefa" footer={footer}>
        <h3 className="font-heading text-xl font-semibold leading-snug text-foreground">{task.title}</h3>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="agenda-stage-badge rounded-full px-2 py-1 font-medium" data-stage={stage.value}>
            {stage.label}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2 py-1 font-medium text-foreground">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: priority.color }} />
            {priority.label}
          </span>
          <span className="rounded-full bg-secondary px-2 py-1 font-medium text-foreground">{taskScheduleLabel(task)}</span>
        </div>

        <dl className="mt-5 space-y-3 text-sm">
          <div>
            <dt className="meta-label">Projeto</dt>
            <dd className="mt-0.5 flex items-center gap-2 text-foreground">
              {project ? (
                <>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: project.color }} />
                  {project.name}
                </>
              ) : (
                <span className="text-muted-foreground">Tarefa avulsa</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="meta-label">Solicitante</dt>
            <dd className="mt-0.5 text-foreground">{task.requester || <span className="text-muted-foreground">Não informado</span>}</dd>
          </div>
          <div>
            <dt className="meta-label">Anotações</dt>
            <dd className="mt-0.5 whitespace-pre-line text-foreground">
              {task.notes || <span className="text-muted-foreground">Sem anotações</span>}
            </dd>
          </div>
        </dl>
        {open && <TaskFollowups key={task.id} taskId={task.id} disabled={deleting || confirmOpen} />}
        <section className="mt-5 space-y-2 border-t pt-4">
          <h4 className="text-sm font-semibold">Anexos</h4>
          <AttachmentList query={attachments} disabled={deleting} />
        </section>
      </ResponsiveDialog>

      <AlertDialog open={confirmOpen} onOpenChange={(value) => { if (!deleting) setConfirmOpen(value); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta tarefa?</AlertDialogTitle>
            <AlertDialogDescription>
              “{task.title}” será removida de todas as telas e do checklist do projeto.
              {attachments.data?.length ? ` Anexos a excluir permanentemente: ${attachments.data.length}.` : ""}
              {" "}Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                remove();
              }}
              disabled={deleting}
              className="min-h-11 bg-destructive text-destructive-foreground hover:brightness-90"
            >
              {deleting ? "Excluindo..." : "Excluir tarefa"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
