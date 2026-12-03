import { useState } from "react";
import AttachmentList from "@/components/attachments/AttachmentList";
import { useAttachments } from "@/hooks/useAttachments";
import ResponsiveDialog from "@/components/ui-shared/ResponsiveDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatBR } from "@/lib/dates";
import { ATTENDANCE_OPTIONS, canTransferTrainingEnrollment } from "@/lib/trainingConvocations";

const FORM_ID = "training-convocations-form";
const newAttempt = () => ({ invited_on: "", training_on: "", attendance: "waiting", note: "" });

export default function TrainingConvocationsDialog({ request, destinations, openTransfer = false, onDismiss, onSave, onTransfer }) {
  const saved = request.convocations ?? [];
  const [attempts, setAttempts] = useState(() => saved.length ? saved : [newAttempt()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [targetId, setTargetId] = useState("");
  const [choosingDestination, setChoosingDestination] = useState(openTransfer);
  const transferred = !!request.transferred_to_request_id;
  const certificates = useAttachments("certificate", request.id, transferred);
  const unchanged = JSON.stringify(attempts) === JSON.stringify(saved);
  const canTransfer = canTransferTrainingEnrollment(request) && unchanged;

  function update(index, values) {
    setAttempts((current) => current.map((attempt, position) =>
      position === index ? { ...attempt, ...values } : attempt));
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || transferred) return;
    setSaving(true);
    setError("");
    try {
      const updated = await onSave(request.id, saved, attempts.map((attempt) => ({
        ...attempt,
        note: attempt.attendance === "absent" ? attempt.note.trim() : "",
      })));
      if (updated) setAttempts(updated.convocations);
    } catch {
      setError("Não foi possível salvar as convocações. Confira as datas e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function transfer(event) {
    event.preventDefault();
    if (saving || !canTransfer || !targetId) return;
    setSaving(true);
    setError("");
    try {
      await onTransfer(request.id, targetId);
    } catch (failure) {
      setError(failure?.code === "23505"
        ? "O colaborador já tem uma inscrição na turma selecionada."
        : failure?.message || "Não foi possível transferir. Atualize a lista e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const footer = (
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" onClick={onDismiss} disabled={saving} className="min-h-11 rounded-md border px-4 text-sm font-medium">
        {transferred ? "Fechar" : "Cancelar"}
      </button>
      {!transferred && <button type="submit" form={FORM_ID} disabled={saving || choosingDestination} className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
        {saving && !choosingDestination ? "Salvando..." : "Salvar convocações"}
      </button>}
    </div>
  );

  return (
    <ResponsiveDialog open onOpenChange={(open) => { if (!open && !saving) onDismiss(); }}
      title={choosingDestination ? "Transferir para outra turma" : "Convocações"} description={`${request.employee_name} · ${request.training_title}`} footer={footer}>
      {transferred && <p className="mb-3 text-sm font-medium">Inscrição transferida. Convocações da turma original.</p>}
      <form id={FORM_ID} onSubmit={submit} hidden={choosingDestination} className="space-y-4">
        {attempts.map((attempt, index) => {
          const field = `convocation-${index + 1}`;
          return (
            <fieldset key={field} disabled={saving || transferred || choosingDestination} className="min-w-0 space-y-3 rounded-md border p-3">
              <legend className="px-1 text-sm font-semibold">{index + 1}ª convocação</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1">
                  <Label htmlFor={`${field}-invited`}>Data da convocação</Label>
                  <Input id={`${field}-invited`} className="min-h-11 min-w-0" type="date" required
                    value={attempt.invited_on} onChange={(event) => update(index, { invited_on: event.target.value })} />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label htmlFor={`${field}-training`}>Data prevista do treinamento</Label>
                  <Input id={`${field}-training`} className="min-h-11 min-w-0" type="date" required
                    min={attempt.invited_on || undefined} value={attempt.training_on}
                    onChange={(event) => update(index, { training_on: event.target.value })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${field}-attendance`}>Comparecimento</Label>
                <select id={`${field}-attendance`}
                  className="min-h-11 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-ring disabled:opacity-70"
                  disabled={index >= saved.length || (index === 0 && attempts.length === 2)}
                  value={attempt.attendance}
                  onChange={(event) => update(index, { attendance: event.target.value })}>
                  {ATTENDANCE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              {attempt.attendance === "absent" ? (
                <div className="space-y-1">
                  <Label htmlFor={`${field}-note`}>Observação sobre a falta (opcional)</Label>
                  <Textarea id={`${field}-note`} value={attempt.note} maxLength={1000}
                    onChange={(event) => update(index, { note: event.target.value })} />
                </div>
              ) : null}
              {index === 1 && saved.length === 1 ? (
                <button type="button" className="agenda-link min-h-11 text-sm font-medium"
                  onClick={() => setAttempts((current) => current.slice(0, 1))}>Cancelar 2ª convocação</button>
              ) : null}
            </fieldset>
          );
        })}
        {!transferred && !choosingDestination && attempts.length === 1 && attempts[0].attendance === "absent" ? (
          <button type="button" disabled={saving} onClick={() => setAttempts((current) => [...current, newAttempt()])}
            className="min-h-11 rounded-md border bg-card px-3 text-sm font-medium hover:bg-secondary">
            Registrar 2ª convocação
          </button>
        ) : null}
      </form>
      {transferred && (
        <section className="mt-4 space-y-2 border-t pt-3">
          {request.notes && <p className="whitespace-pre-wrap break-words text-sm">{request.notes}</p>}
          <h3 className="text-sm font-semibold">Certificado da inscrição original</h3>
          <AttachmentList query={certificates} readOnly emptyMessage="Nenhum certificado anexado." />
        </section>
      )}
      {canTransfer && !choosingDestination && (
        <button type="button" disabled={saving} onClick={() => { setError(""); setChoosingDestination(true); }}
          className="mt-3 min-h-11 rounded-md bg-destructive px-3 text-sm font-semibold text-destructive-foreground hover:brightness-90">
          Transferir para outra turma
        </button>
      )}
      {canTransfer && choosingDestination && (
        <form onSubmit={transfer} className="mt-4 space-y-2 border-t pt-3">
          {destinations.length > 0 ? (
            <>
              <Label htmlFor="training-transfer-destination">Turma de destino</Label>
              <select id="training-transfer-destination" value={targetId} onChange={(event) => setTargetId(event.target.value)}
                disabled={saving} required className="min-h-11 w-full rounded-md border bg-card px-3 text-sm">
                <option value="">Selecione outra turma</option>
                {destinations.map((session) => (
                  <option key={session.id} value={session.id}>
                    {[formatBR(session.planned_on) || "Sem agendamento", session.start_time?.slice(0, 5),
                      session.provider, session.requested_on && `Solicitação em ${formatBR(session.requested_on)}`].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </select>
              <button type="submit" disabled={saving || !targetId} className="min-h-11 rounded-md bg-destructive px-3 text-sm font-medium text-destructive-foreground hover:brightness-90 disabled:opacity-60">
                {saving ? "Transferindo…" : "Confirmar transferência"}
              </button>
            </>
          ) : <p className="text-sm text-muted-foreground">Nenhuma outra turma disponível. Crie outra turma deste treinamento para transferir.</p>}
          <button type="button" disabled={saving} onClick={() => { setChoosingDestination(false); setTargetId(""); setError(""); }}
            className="ml-2 min-h-11 px-2 text-sm font-medium">Voltar</button>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm agenda-danger-text">{error}</p>}
    </ResponsiveDialog>
  );
}
