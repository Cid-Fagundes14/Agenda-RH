import { useState } from "react";
import ResponsiveDialog from "@/components/ui-shared/ResponsiveDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const FORM_ID = "note-form";

export default function NoteDialog({ note, onDismiss, onSave, onDelete }) {
  const [operation, setOperation] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const busy = Boolean(operation);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const title = data.get("title").trim();
    if (!title) {
      setError("Informe o título da anotação.");
      return;
    }
    setOperation("save");
    setError("");
    try {
      await onSave({ title, body: data.get("body") });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar a anotação. Tente novamente.");
    } finally {
      setOperation("");
    }
  }

  async function remove(event) {
    event.preventDefault();
    if (busy) return;
    setOperation("delete");
    setError("");
    try {
      await onDelete();
    } catch (failure) {
      setConfirm(false);
      setError(failure instanceof Error ? failure.message : "Não foi possível excluir a anotação. Tente novamente.");
    } finally {
      setOperation("");
    }
  }

  const footer = (
    <div className="flex flex-wrap justify-end gap-2">
      {note && (
        <button type="button" disabled={busy} onClick={() => setConfirm(true)}
          className="agenda-danger-text mr-auto min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary">
          Excluir anotação
        </button>
      )}
      <button type="button" disabled={busy} onClick={onDismiss}
        className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary">Cancelar</button>
      <button type="submit" form={FORM_ID} disabled={busy}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
        {operation === "save" ? "Salvando…" : "Salvar"}
      </button>
    </div>
  );

  return (
    <>
      <ResponsiveDialog open title={note ? "Editar anotação" : "Nova Anotação"} footer={footer}
        onOpenChange={(open) => { if (!open && !busy && !confirm) onDismiss(); }}>
        <form id={FORM_ID} onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="note-title">Título da anotação</Label>
            <Input id="note-title" name="title" defaultValue={note?.title} required maxLength={200} disabled={busy} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="note-body">Anotação</Label>
            <Textarea id="note-body" name="body" defaultValue={note?.body} maxLength={20000} rows={9} disabled={busy} />
          </div>
          {error && <p role="alert" className="agenda-danger-text text-sm">{error}</p>}
        </form>
      </ResponsiveDialog>
      {note && (
        <AlertDialog open={confirm} onOpenChange={(open) => { if (!busy) setConfirm(open); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir esta anotação?</AlertDialogTitle>
              <AlertDialogDescription>“{note.title}” será excluída permanentemente.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={remove} disabled={busy}
                className="bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-90">
                {operation === "delete" ? "Excluindo…" : "Confirmar exclusão"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
