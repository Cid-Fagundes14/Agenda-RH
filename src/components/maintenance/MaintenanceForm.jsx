import { useState } from "react";
import ResponsiveDialog from "@/components/ui-shared/ResponsiveDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAINTENANCE_CRITICALITIES, MAINTENANCE_STATUSES, maintenanceStatus } from "@/lib/maintenanceRequests";

const FORM_ID = "maintenance-request-form";
const TEXT_FIELDS = ["description", "requester", "service_area", "response", "resolution", "maintenance_note_number"];

export default function MaintenanceForm({ request, onDismiss, onSave }) {
  const [status, setStatus] = useState(() => maintenanceStatus(request?.status ?? "pendente"));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(event.currentTarget);
    const title = values.get("title").trim();
    if (!title) {
      setError("Informe o título da solicitação.");
      return;
    }

    const requestedOn = values.get("requested_on") || null;
    const openedOn = values.get("opened_on") || request?.opened_on || null;
    if (requestedOn && openedOn && openedOn < requestedOn) {
      setError("A data da solicitação deve ser igual ou anterior à data de abertura.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const fields = Object.fromEntries(TEXT_FIELDS.map((key) => [key, values.get(key).trim() || null]));
      await onSave(request?.id, {
        ...fields,
        title,
        requested_on: requestedOn,
        opened_on: openedOn,
        criticality: values.get("criticality"),
        status,
      });
    } catch {
      setError("Não foi possível salvar o chamado. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const input = (name, label, props) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={request?.[name] ?? ""} className="min-h-11" {...props} />
    </div>
  );

  const textarea = (name, label) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Textarea id={name} name={name} rows={3} maxLength={4000} defaultValue={request?.[name] ?? ""} />
    </div>
  );

  const select = (name, label, options, defaultValue) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <select
        id={name}
        name={name}
        {...(name === "status"
          ? { value: status, onChange: (event) => setStatus(event.target.value) }
          : { defaultValue: request?.[name] ?? defaultValue })}
        className="min-h-11 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-primary"
      >
        {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
  );

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => { if (!open && !saving) onDismiss(); }}
      title={request ? "Editar chamado" : "Novo chamado"}
      description="Preencha os dados da manutenção e atualize o chamado conforme o atendimento avança."
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" disabled={saving} onClick={onDismiss} className="min-h-11 rounded-md border px-4 text-sm font-medium">
            Cancelar
          </button>
          <button type="submit" form={FORM_ID} disabled={saving} className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {saving ? "Salvando…" : "Salvar chamado"}
          </button>
        </div>
      }
    >
      <form id={FORM_ID} onSubmit={submit} className="space-y-4">
        {input("title", "Solicitação (título)", { maxLength: 200, required: true })}
        {textarea("description", "Descrição")}
        <div className="grid gap-3 sm:grid-cols-2">
          {input("requester", "Solicitante", { maxLength: 160 })}
          {input("service_area", "Área de atendimento", { maxLength: 160 })}
          {select("status", "Status", MAINTENANCE_STATUSES, "pendente")}
          {input("requested_on", "Data da solicitação da nota", { type: "date" })}
          {input("opened_on", "Data de abertura", {
            type: "date",
            required: status === "em_tratativa" || status === "finalizado",
            disabled: status === "pendente" || status === "enviado",
          })}
          {select("criticality", "Criticidade", MAINTENANCE_CRITICALITIES, "media")}
        </div>
        {input("maintenance_note_number", "Nº da nota de manutenção", { maxLength: 100 })}
        {textarea("response", "Retorno")}
        {textarea("resolution", "Tratativa final")}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </form>
    </ResponsiveDialog>
  );
}
