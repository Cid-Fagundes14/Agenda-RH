import { useState } from "react";
import ResponsiveDialog from "@/components/ui-shared/ResponsiveDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TRAINING_MODALITIES, TRAINING_TYPES } from "@/lib/trainingRequests";
import { todayISO } from "@/lib/dates";

export const SESSION_CRITICALITIES = [
  { value: "baixa", label: "Baixa" },
  { value: "media", label: "Média" },
  { value: "alta", label: "Alta" },
];

export default function TrainingSessionForm({ session, titles, onDismiss, onSave }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const fields = Object.fromEntries([...form].map(([key, value]) => [key, value.trim() || null]));
    fields.training_title = fields.training_title?.replace(/\s+/g, " ");
    if (!fields.training_title) {
      setError("Informe o título do treinamento.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(session?.id, fields);
    } catch {
      setError("Não foi possível salvar a turma. Confira os dados e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  function field(name, label, props = {}) {
    return (
      <div className="min-w-0 space-y-1">
        <Label htmlFor={name}>{label}</Label>
        <Input id={name} name={name} defaultValue={session?.[name] ?? ""} disabled={saving} {...props} />
      </div>
    );
  }

  function select(name, label, options) {
    return (
      <div className="space-y-1">
        <Label htmlFor={name}>{label}</Label>
        <select id={name} name={name} defaultValue={session?.[name] ?? ""} disabled={saving}
          className="h-10 w-full rounded-md border bg-background px-2">
          <option value="">A definir</option>
          {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    );
  }

  return (
    <ResponsiveDialog open title={session ? "Editar turma" : "Nova turma"}
      onOpenChange={(open) => { if (!open && !saving) onDismiss(); }}
      footer={<button type="submit" form="training-session-form" disabled={saving}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">
        {saving ? "Salvando…" : "Salvar turma"}
      </button>}>
      <form id="training-session-form" onSubmit={submit} className="space-y-4">
        {field("training_title", "Treinamento", { required: true, maxLength: 200, list: "session-titles" })}
        <datalist id="session-titles">
          {titles.map(({ id, title }) => <option key={id} value={title} />)}
        </datalist>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("requester", "Solicitante", { maxLength: 160 })}
          <div className="space-y-1">
            <Label htmlFor="criticality">Criticidade</Label>
            <select id="criticality" name="criticality" defaultValue={session?.criticality ?? "media"}
              className="h-10 w-full rounded-md border bg-background px-2" disabled={saving}>
              {SESSION_CRITICALITIES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          {field("requested_on", "Data da solicitação", { type: "date", defaultValue: session ? session.requested_on ?? "" : todayISO() })}
          {field("planned_on", "Data do Agendamento", { type: "date" })}
          {field("start_time", "Horário", { type: "time" })}
          {field("duration_hours", "Carga Horária (h)", { type: "number", min: "0.01", max: "9999999.99", step: "0.01" })}
          {select("training_type", "Tipo de treinamento", TRAINING_TYPES)}
          {select("modality", "Modalidade", TRAINING_MODALITIES)}
          {field("location", "Local", { maxLength: 200 })}
          {field("facilitator", "Facilitador", { maxLength: 160 })}
          {field("provider", "Fornecedor", { maxLength: 160 })}
          {field("total_cost", "Custo total (R$)", { type: "number", min: "0", max: "9999999999.99", step: "0.01" })}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
    </ResponsiveDialog>
  );
}
