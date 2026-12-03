import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

function PostingControl({ field, label, value, onUpdate, locked }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function save(nextValue) {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      await onUpdate(field, nextValue);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-1 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p id={field} className="text-sm font-medium">{label}</p>
        {value == null ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby={field}>
            <span className="text-xs text-muted-foreground">Não informado</span>
            {[true, false].map((option) => (
              <button key={String(option)} type="button" disabled={saving || locked} onClick={() => save(option)}
                className="min-h-10 rounded-md border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-60">
                {option ? "Sim" : "Não"}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span aria-live="polite" className="text-sm font-medium">{value ? "Sim" : "Não"}</span>
            <Switch checked={value} disabled={saving || locked} aria-labelledby={field} onCheckedChange={save} />
          </div>
        )}
      </div>
      {saving && <p role="status" className="text-xs text-muted-foreground">Salvando…</p>}
      {error && <p role="alert" className="text-xs agenda-danger-text">Não foi possível salvar. Tente novamente.</p>}
    </div>
  );
}

function PostingNotes({ value, onUpdate }) {
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState("");
  const text = draft ?? value ?? "";
  const saving = status === "saving";

  async function submit(event) {
    event.preventDefault();
    const note = text.trim() || null;
    if (saving || note === (value ?? null)) return;
    setStatus("saving");
    try {
      await onUpdate("posting_notes", note);
      setDraft(null);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-2">
      <Label htmlFor="training-posting-notes">Observações:</Label>
      <Textarea id="training-posting-notes" value={text} maxLength={4000} rows={3} disabled={saving}
        onChange={(event) => { setDraft(event.target.value); setStatus(""); }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div aria-live="polite" className="text-xs text-muted-foreground">
          {status === "saved" && "Observações salvas."}
          {status === "error" && <span className="agenda-danger-text">Não foi possível salvar. Tente novamente.</span>}
        </div>
        <button type="submit" disabled={saving || (text.trim() || null) === (value ?? null)}
          className="min-h-10 rounded-md border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-60">
          {saving ? "Salvando…" : "Salvar observações"}
        </button>
      </div>
    </form>
  );
}

export default function TrainingSessionPosting({ session, onUpdate, children }) {
  return (
    <section aria-label="Registros da turma" className="card-surface mb-4 space-y-3 p-4">
      <h2 className="text-sm font-semibold">Registros da turma</h2>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-2">
          <PostingControl field="posted_in_system" label="Lançado no sistema"
            value={session.posted_in_system} locked={!!session.closed_at} onUpdate={onUpdate} />
          <PostingControl field="posted_in_official_sheet" label="Lançado na planilha oficial"
            value={session.posted_in_official_sheet} locked={!!session.closed_at} onUpdate={onUpdate} />
        </div>
        <PostingNotes value={session.posting_notes} onUpdate={onUpdate} />
      </div>
      {children}
    </section>
  );
}
