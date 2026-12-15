import { useState } from "react";
import { applyTrainingBatch } from "@/api/trainingSessions";
import ResponsiveDialog from "@/components/ui-shared/ResponsiveDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { todayISO } from "@/lib/dates";
import { ATTENDANCE_OPTIONS, canApplyTrainingBatch } from "@/lib/trainingConvocations";
import { trainingSearchKey } from "@/lib/trainingRequests";

const ACTIONS = [
  ["invite", "Convocar"],
  ["attendance", "Registrar presença"],
  ["certificate", "Certificados"],
];
const BUTTON = "min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50";
const SELECT = "min-h-11 rounded-md border bg-card px-3 text-sm";

export default function TrainingBatchDialog({ session, requests, initialAction, initialAttempt, onDismiss, onUpdated, onCloseSession }) {
  const [action, setAction] = useState(initialAction);
  const [attempt, setAttempt] = useState(initialAttempt);
  const [selected, setSelected] = useState(new Set());
  const [search, setSearch] = useState("");
  const [onlyEligible, setOnlyEligible] = useState(true);
  const [invitedOn, setInvitedOn] = useState(todayISO);
  const [trainingOn, setTrainingOn] = useState(session.planned_on ?? "");
  const [attendance, setAttendance] = useState("attended");
  const [certificate, setCertificate] = useState("yes");
  const [review, setReview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const closingRoll = action === "attendance" && attendance === "roll";
  const term = trainingSearchKey(search);
  const eligible = requests.filter((request) => canApplyTrainingBatch(request, action, attempt));
  const eligibleIds = new Set(eligible.map(({ id }) => id));
  const visible = requests.filter((request) =>
    (!onlyEligible || eligibleIds.has(request.id)) &&
    [request.employee_name, request.registration].some((value) => trainingSearchKey(value).includes(term)))
    .sort((a, b) => a.employee_name.localeCompare(b.employee_name, "pt-BR"));
  const selectable = visible.filter(({ id }) => eligibleIds.has(id));
  const chosen = eligible.filter(({ id }) => selected.has(id));
  const allVisibleSelected = selectable.length > 0 && selectable.every(({ id }) => selected.has(id));
  const affected = closingRoll ? eligible : chosen;

  function setVisibleSelection() {
    setSelected((current) => {
      const next = new Set(current);
      for (const { id } of selectable) {
        if (allVisibleSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function prepare(event) {
    event.preventDefault();
    const batchRows = affected.map((request) => ({
      id: request.id,
      convocations: request.convocations ?? [],
      ...(action === "attendance" && {
        attendance: closingRoll ? (selected.has(request.id) ? "attended" : "absent") : attendance,
      }),
    }));
    const present = batchRows.filter((row) => row.attendance === "attended").length;
    const participants = batchRows.length === 1 ? "1 colaborador" : `${batchRows.length} colaboradores`;
    const absent = batchRows.length - present;
    const message = action === "invite" ? `Registrar a ${attempt}ª convocação de ${participants} como Aguardando.`
      : action === "attendance" ? `Registrar ${present} ${present === 1 ? "presença" : "presenças"} e ${absent} ${absent === 1 ? "falta" : "faltas"} na ${attempt}ª convocação.`
        : `Marcar Certificado emitido como ${certificate === "yes" ? "Sim" : "Não"} para ${participants}.`;
    setError("");
    setReview({
      message,
      payload: {
        batch_action: action, attempt_number: attempt, batch_rows: batchRows,
        ...(action === "invite" && { invited_on: invitedOn, training_on: trainingOn }),
        ...(action === "certificate" && { certificate_value: certificate === "yes" }),
      },
    });
  }

  async function apply() {
    setSaving(true);
    setError("");
    try {
      const count = await applyTrainingBatch(session.id, review.payload);
      await onUpdated(count);
      setSelected(new Set());
      setReview(null);
    } catch (failure) {
      setError(failure?.message || "Não foi possível salvar o lote. Tente novamente.");
      setReview(null);
      await onUpdated();
    } finally {
      setSaving(false);
    }
  }

  const footer = (
    <div className="flex flex-wrap justify-between gap-2">
      <button type="button" onClick={onCloseSession} disabled={saving || !!review || !session.posted_in_system || !session.posted_in_official_sheet}
        title="Exige os dois lançamentos em Sim" className={BUTTON}>Encerrar turma</button>
      <button type="button" onClick={onDismiss} disabled={saving} className={BUTTON}>Fechar painel</button>
    </div>
  );

  return (
    <ResponsiveDialog open title="Gerenciar em lote" description={session.training_title}
      desktopClassName="sm:max-w-3xl" footer={footer}
      onOpenChange={(open) => { if (!open && !saving) onDismiss(); }}>
      {review ? (
        <div className="space-y-4">
          <h3 className="font-semibold">Confirmar atualização</h3>
          <p className="text-sm">{review.message}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BUTTON} disabled={saving} onClick={() => setReview(null)}>Voltar</button>
            <button type="button" disabled={saving} onClick={apply}
              className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {saving ? "Salvando…" : "Confirmar lote"}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={prepare} className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ação em lote">
            {ACTIONS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={action === value}
                onClick={() => { setAction(value); setSelected(new Set()); setError(""); }}
                className={`${BUTTON} aria-pressed:bg-secondary`}>{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {action !== "certificate" && (
              <div className="grid gap-1 text-sm font-medium">
                <Label htmlFor="training-batch-attempt">Convocação</Label>
                <select id="training-batch-attempt" value={attempt} className={SELECT}
                  onChange={(event) => { setAttempt(Number(event.target.value)); setSelected(new Set()); }}>
                  <option value={1}>1ª convocação</option><option value={2}>2ª convocação</option>
                </select>
              </div>
            )}
            {action === "invite" && (
              <>
                <label className="grid gap-1 text-sm font-medium">Data da convocação
                  <Input type="date" value={invitedOn} onChange={(event) => setInvitedOn(event.target.value)} required />
                </label>
                <label className="grid gap-1 text-sm font-medium">Data do treinamento
                  <Input type="date" value={trainingOn} onChange={(event) => setTrainingOn(event.target.value)} min={invitedOn} required />
                </label>
              </>
            )}
            {action === "attendance" && (
              <div className="grid gap-1 text-sm font-medium">
                <Label htmlFor="training-batch-attendance">Comparecimento</Label>
                <select id="training-batch-attendance" value={attendance} onChange={(event) => setAttendance(event.target.value)} className={SELECT}>
                  <option value="attended">Compareceu</option>
                  <option value="absent">Não compareceu</option>
                  <option value="roll">Concluir chamada</option>
                </select>
              </div>
            )}
            {action === "certificate" && (
              <div className="grid gap-1 text-sm font-medium">
                <Label htmlFor="training-batch-certificate">Certificado emitido</Label>
                <select id="training-batch-certificate" value={certificate} onChange={(event) => setCertificate(event.target.value)} className={SELECT}>
                  <option value="yes">Sim</option><option value="no">Não</option>
                </select>
              </div>
            )}
          </div>
          {closingRoll && <p className="rounded-md border p-2 text-sm">Marque os presentes. Ao confirmar, todos os {eligible.length} colaboradores aguardando nesta convocação serão atualizados, inclusive os que estiverem fora da busca. Os desmarcados serão registrados como faltas.</p>}
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-48">
              <Label htmlFor="training-batch-search">Buscar por nome ou matrícula</Label>
              <Input id="training-batch-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={onlyEligible} onChange={(event) => setOnlyEligible(event.target.checked)} />
              Só quem pode ser atualizado
            </label>
          </div>
          <div className="overflow-hidden rounded-md border">
            <label className="flex min-h-11 items-center gap-3 border-b bg-muted px-3 text-sm font-medium">
              <input type="checkbox" checked={allVisibleSelected} onChange={setVisibleSelection} disabled={!selectable.length} />
              Selecionar todos os visíveis
            </label>
            <ul className="max-h-64 divide-y overflow-auto">
              {visible.map((request) => {
                const attempts = request.convocations ?? [];
                const present = ATTENDANCE_OPTIONS.find(({ value }) => value === attempts.at(-1)?.attendance)?.label;
                return (
                  <li key={request.id}>
                    <label className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
                      <input type="checkbox" checked={selected.has(request.id)} disabled={!eligibleIds.has(request.id)}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setSelected((current) => {
                            const next = new Set(current);
                            if (checked) next.add(request.id);
                            else next.delete(request.id);
                            return next;
                          });
                        }} />
                      <span className="min-w-0">
                        <span className="block break-words font-medium">{request.employee_name}{request.registration && ` · ${request.registration}`}</span>
                        <span className="block text-xs text-muted-foreground">
                          {present ? `${attempts.length}ª convocação · ${present}` : "Não convocado"}
                          {" · "}Certificado: {request.certificate_issued == null ? "Não informado" : request.certificate_issued ? "Sim" : "Não"}
                          {!eligibleIds.has(request.id) && " · Fora desta ação"}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
              {!visible.length && <li className="p-3 text-sm text-muted-foreground">Nenhum colaborador nesta seleção.</li>}
            </ul>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p aria-live="polite" className="text-xs text-muted-foreground">
              {chosen.length} selecionados · {requests.length - eligible.length} fora desta ação
            </p>
            <button type="submit" disabled={!affected.length}
              className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              Revisar atualização
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm agenda-danger-text">{error}</p>}
    </ResponsiveDialog>
  );
}
