import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { listProjectObservations, saveProjectObservation } from "@/api/projectObservations";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/AuthContext";
import { formatBR, todayISO } from "@/lib/dates";

export default function ProjectObservations({ projectId }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["project-observations", user?.id, projectId];
  const history = useQuery({ queryKey, queryFn: () => listProjectObservations(projectId), enabled: !!user });
  const [editor, setEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function openEditor(entry) {
    setError("");
    setEditor({ entry });
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const description = data.get("description").trim();
    if (!description) {
      setError("Escreva uma observação.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const saved = await saveProjectObservation(projectId, editor.entry, {
        occurred_on: data.get("occurred_on"),
        description,
      });
      if (!saved) {
        setError("A observação mudou em outra tela. Copie seu texto e reabra a versão atual.");
        await queryClient.invalidateQueries({ queryKey });
        return;
      }
      setEditor(null);
      toast.success("Observação salva.");
      await queryClient.invalidateQueries({ queryKey });
    } catch {
      setError("Não foi possível salvar a observação. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="project-observations-title" className="card-surface mt-6 space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="project-observations-title" className="font-heading text-lg font-semibold">Observações gerais</h2>
        {!editor && (
          <button type="button" disabled={!history.data || history.isError} onClick={() => openEditor(null)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-50">
            <Plus className="size-4" aria-hidden="true" /> Adicionar observação
          </button>
        )}
      </div>
      {editor && (
        <form onSubmit={submit} className="space-y-3 rounded-md border p-3">
          <div className="max-w-xs space-y-1">
            <Label htmlFor="project-observation-date">Data da observação</Label>
            <Input id="project-observation-date" name="occurred_on" type="date" required disabled={saving}
              defaultValue={editor.entry?.occurred_on ?? todayISO()} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="project-observation-description">Observação</Label>
            <Textarea id="project-observation-description" name="description" rows={4} required maxLength={4000}
              defaultValue={editor.entry?.description ?? ""} disabled={saving} />
          </div>
          {error && <p role="alert" className="text-sm agenda-danger-text">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={saving} onClick={() => setEditor(null)}
              className="min-h-11 rounded-md border px-3 text-sm font-medium">Cancelar</button>
            <button type="submit" disabled={saving}
              className="min-h-11 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {saving ? "Salvando…" : "Salvar observação"}
            </button>
          </div>
        </form>
      )}
      {history.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando observações…</p>}
      {history.isError && (
        <div role="alert" className="text-sm">
          <p>Não foi possível carregar as observações.</p>
          <button type="button" onClick={() => history.refetch()} className="min-h-11 font-medium underline">Tentar novamente</button>
        </div>
      )}
      {history.data?.length === 0 && !editor && <p className="text-sm text-muted-foreground">Nenhuma observação registrada.</p>}
      {!!history.data?.length && (
        <ol className="space-y-2">
          {history.data.map((entry) => (
            <li key={entry.id} className="rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <time dateTime={entry.occurred_on} className="text-sm font-semibold">{formatBR(entry.occurred_on)}</time>
                <button type="button" onClick={() => openEditor(entry)} disabled={!!editor}
                  aria-label={`Editar observação de ${formatBR(entry.occurred_on)}`}
                  className="min-h-11 rounded-md px-2 text-sm font-medium hover:bg-secondary disabled:opacity-50">Editar</button>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{entry.description}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
