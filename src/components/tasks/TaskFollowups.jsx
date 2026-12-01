import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addTaskFollowup, listTaskFollowups } from "@/api/taskFollowups";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/AuthContext";
import { formatBR, todayISO } from "@/lib/dates";

export default function TaskFollowups({ taskId, disabled }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["task-followups", user?.id, taskId];
  const history = useQuery({ queryKey, queryFn: () => listTaskFollowups(taskId), enabled: !!user });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (saving || disabled) return;
    const fields = new FormData(event.currentTarget);
    const description = fields.get("description").trim();
    if (!description) {
      setError("Descreva a tratativa.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      await addTaskFollowup(taskId, { occurred_on: fields.get("occurred_on"), description });
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey });
    } catch {
      setError("Não foi possível salvar a tratativa. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-5 space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Histórico de tratativas</h4>
        {!editing && (
          <button type="button" disabled={disabled || !history.data || history.isError}
            onClick={() => { setError(""); setEditing(true); }}
            className="min-h-11 rounded-md border px-3 text-sm font-medium disabled:opacity-50">
            + Nova tratativa
          </button>
        )}
      </div>
      {editing && (
        <form onSubmit={submit} className="space-y-2 rounded-md border p-3">
          <Label htmlFor="followup-date">Data da tratativa</Label>
          <Input id="followup-date" name="occurred_on" type="date" defaultValue={todayISO()} required disabled={saving || disabled} />
          <Label htmlFor="followup-description">Descrição</Label>
          <Textarea id="followup-description" name="description" maxLength={4000} required disabled={saving || disabled} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} disabled={saving}
              className="min-h-11 rounded-md border px-3 text-sm font-medium">Cancelar</button>
            <button type="submit" disabled={disabled || saving}
              className="min-h-11 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground">
              {saving ? "Salvando…" : "Salvar tratativa"}
            </button>
          </div>
        </form>
      )}
      {history.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando tratativas…</p>}
      {history.isError && (
        <div role="alert" className="text-sm">
          <p>Não foi possível carregar as tratativas.</p>
          <button type="button" onClick={() => history.refetch()} className="min-h-11 font-medium">Tentar novamente</button>
        </div>
      )}
      {history.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma tratativa registrada.</p>}
      {!!history.data?.length && (
        <ol className="space-y-2">
          {history.data.map((entry, index) => (
            <li key={entry.id} className="rounded-md border p-3 text-sm">
              <p className="font-medium">Tratativa {index + 1} · {formatBR(entry.occurred_on)}</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{entry.description}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
