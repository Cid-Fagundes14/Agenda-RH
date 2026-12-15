import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Filter, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { listTrainingDepartments, listTrainingRequests, listTrainingTitles, saveTrainingRequest, saveTrainingConvocations } from "@/api/agenda";
import { closeTrainingSession, listTrainingEmployees, listTrainingSessionCosts, listTrainingSessions, removeTrainingEnrollment, saveTrainingSession, transferTrainingEnrollment, updateTrainingSessionRecord } from "@/api/trainingSessions";
import TrainingBatchDialog from "@/components/training/TrainingBatchDialog";
import TrainingEnrollmentForm from "@/components/training/TrainingEnrollmentForm";
import TrainingSessionForm, { SESSION_CRITICALITIES } from "@/components/training/TrainingSessionForm";
import TrainingConvocationsDialog from "@/components/training/TrainingConvocationsDialog";
import TrainingRequestForm from "@/components/training/TrainingRequestForm";
import TrainingSessionPosting from "@/components/training/TrainingSessionPosting";
import TrainingSummary from "@/components/training/TrainingSummary";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";
import { ATTENDANCE_OPTIONS, canApplyTrainingBatch, canTransferTrainingEnrollment, CONVOCATION_OPTIONS, summarizeConvocations } from "@/lib/trainingConvocations";
import { formatBR } from "@/lib/dates";
import { exportTrainingSessionsExcel, exportTrainingSessionsPdf } from "@/lib/trainingExport";
import { compareTrainingUrgency, trainingSearchKey, TRAINING_MODALITIES, TRAINING_STATUSES, TRAINING_TYPES, TRAINING_URGENCIES } from "@/lib/trainingRequests";

export const Route = createFileRoute("/_authed/solicitacoes/")({
  head: () => ({ meta: [{ title: "Solicitações de Treinamento · Agenda de RH" }] }),
  component: TrainingRequestsPage,
});

function RequestFilter({ label, value, onChange, options }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="min-h-11 min-w-0 rounded-md border bg-card px-2 text-sm focus-visible:outline-primary"
    >
      <option value="">{label}</option>
      {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select>
  );
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const hours = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const ENROLLMENT_STATUSES = [...TRAINING_STATUSES, { value: "transferida", label: "Transferida" }];
const money = (amount) => amount == null ? "—" : currency.format(amount);

const SESSION_STAGES = [
  { value: "requested", label: "Solicitados", color: "#64748B" },
  { value: "scheduled", label: "Agendados", color: "#2563EB" },
  { value: "realized", label: "Realizados", color: "#B45309" },
  { value: "closed", label: "Finalizados", color: "#059669" },
];

function sessionStage(session) {
  if (session.closed_at) return "closed";
  if (session.realized_at) return "realized";
  return session.planned_on ? "scheduled" : "requested";
}

function orderedSessionsForTransfer(sessions, request) {
  return sessions.filter((session) => session.id !== request.session_id && session.training_title === request.training_title)
    .sort((a, b) => (a.planned_on ?? "9999-12-31").localeCompare(b.planned_on ?? "9999-12-31")
      || (a.start_time ?? "24:00").localeCompare(b.start_time ?? "24:00"));
}

function TrainingRequestsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["training-requests", user?.id];
  const [scope, setScope] = useState("");
  const [sessionStageTab, setSessionStageTab] = useState(null);
  const [criticality, setCriticality] = useState("");
  const [sessionForm, setSessionForm] = useState(null);
  const [enrollment, setEnrollment] = useState(null);
  const [savingRealization, setSavingRealization] = useState(false);
  const [batch, setBatch] = useState(null);
  const [closingSession, setClosingSession] = useState(null);
  const [closing, setClosing] = useState(false);
  const [removal, setRemoval] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [training, setTraining] = useState("");
  const [department, setDepartment] = useState("");
  const [exporting, setExporting] = useState("");
  const [status, setStatus] = useState("");
  const [urgency, setUrgency] = useState("");
  const [form, setForm] = useState(null);
  const [convocationsFor, setConvocationsFor] = useState(null);
  const [openTransfer, setOpenTransfer] = useState(false);
  const [attempt, setAttempt] = useState("");
  const [attendance, setAttendance] = useState("");
  const [onlyRecall, setOnlyRecall] = useState(false);
  const extraFilterCount = Number(Boolean(attempt)) + Number(Boolean(attendance)) + Number(onlyRecall);
  const query = useQuery({
    queryKey,
    enabled: !!user,
    queryFn: async () => {
      const [requests, titles, departments, sessions, employees, costs] = await Promise.all([
        listTrainingRequests(), listTrainingTitles(), listTrainingDepartments(),
        listTrainingSessions(), listTrainingEmployees(), listTrainingSessionCosts(),
      ]);
      const byTitle = (a, b) => a.title.localeCompare(b.title, "pt-BR");
      return { requests, titles: titles.sort(byTitle), departments: departments.sort(byTitle), sessions, employees, costs };
    },
  });
  const { requests = [], titles = [], departments = [], sessions = [], employees = [], costs = [] } = query.data ?? {};
  const selectedSession = sessions.find(({ id }) => id === scope);
  const scopedRequests = selectedSession ? requests.filter((request) => request.session_id === selectedSession.id) : [];
  const recallCount = scopedRequests.filter((request) => canApplyTrainingBatch(request, "invite", 2)).length;
  const certificateCount = scopedRequests.filter((request) => canApplyTrainingBatch(request, "certificate")).length;
  const unassigned = selectedSession ? requests.filter((request) =>
    !request.session_id && request.training_title === selectedSession.training_title) : [];
  const costsBySession = new Map(costs.map((cost) => [cost.session_id, cost]));
  const selectedCosts = selectedSession && costsBySession.get(selectedSession.id);
  const readyToClose = selectedSession?.posted_in_system === true && selectedSession?.posted_in_official_sheet === true;
  const orderedSessions = [...sessions]
    .sort((a, b) => (a.planned_on ?? "9999-12-31").localeCompare(b.planned_on ?? "9999-12-31")
      || (a.start_time ?? "24:00").localeCompare(b.start_time ?? "24:00")
      || a.training_title.localeCompare(b.training_title, "pt-BR")
      || b.created_at.localeCompare(a.created_at));

  const sessionColumns = SESSION_STAGES.map((stage) => ({
    ...stage, sessions: orderedSessions.filter((session) => sessionStage(session) === stage.value
      && (!criticality || session.criticality === criticality)),
  }));
  const mobileStage = sessionStageTab ?? sessionColumns.find((column) => column.sessions.length)?.value ?? "requested";

  function openScope(value) {
    setScope(value);
    setFiltersOpen(false);
    setSearch("");
    setTraining("");
    setDepartment("");
    setStatus("");
    setUrgency("");
    setAttempt("");
    setAttendance("");
    setOnlyRecall(false);
  }

  async function exportAllSessions(format) {
    if (!orderedSessions.length || exporting) return;
    setExporting(format);
    try {
      const bySession = new Map();
      for (const request of requests) {
        if (!request.session_id) continue;
        if (!bySession.has(request.session_id)) bySession.set(request.session_id, []);
        bySession.get(request.session_id).push(request);
      }
      const groups = ["scheduled", "requested", "realized", "closed"].flatMap((stage) =>
        orderedSessions.filter((session) => sessionStage(session) === stage).map((session) => ({
          session,
          stage: SESSION_STAGES.find(({ value }) => value === stage).label,
          requests: (bySession.get(session.id) ?? []).sort((a, b) => a.employee_name.localeCompare(b.employee_name, "pt-BR")),
          costs: costsBySession.get(session.id),
        })));
      if (format === "pdf") await exportTrainingSessionsPdf(groups);
      else await exportTrainingSessionsExcel(groups);
    } catch {
      toast.error("Não foi possível exportar os treinamentos. Tente novamente.");
    } finally {
      setExporting("");
    }
  }

  async function toggleRealization() {
    if (savingRealization) return;
    setSavingRealization(true);
    try {
      const value = selectedSession.realized_at ? null : new Date().toISOString();
      await saveSessionRecord(selectedSession.id, "realized_at", value);
      setSessionStageTab(sessionStage({ ...selectedSession, realized_at: value }));
      toast.success(value ? "Treinamento marcado como realizado." : "Realização desfeita.");
    } catch {
      toast.error("Não foi possível atualizar a realização. Tente novamente.");
    } finally {
      setSavingRealization(false);
    }
  }

  async function closeSession() {
    if (closing) return;
    setClosing(true);
    try {
      await closeTrainingSession(closingSession.id);
      setClosingSession(null);
      await queryClient.invalidateQueries({ queryKey });
      setSessionStageTab("closed");
      openScope("");
      toast.success("Turma encerrada.");
    } catch {
      toast.error("Não foi possível encerrar a turma. Confira os dois lançamentos e tente novamente.");
      await queryClient.invalidateQueries({ queryKey });
    } finally {
      setClosing(false);
    }
  }

  async function removeEnrollment() {
    if (removing) return;
    setRemoving(true);
    try {
      await removeTrainingEnrollment(removal.id, removal.session_id);
      setRemoval(null);
      await queryClient.invalidateQueries({ queryKey });
      toast.success("Colaborador removido da turma.");
    } catch {
      toast.error("Não foi possível remover o colaborador. Atualize a lista e tente novamente.");
    } finally {
      setRemoving(false);
    }
  }

  async function saveSessionRecord(sessionId, field, value) {
    const updated = await updateTrainingSessionRecord(sessionId, field, value);
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(queryKey, (current) => current && ({
      ...current,
      sessions: current.sessions.map((session) => session.id === sessionId ? { ...session, ...updated } : session),
    }));
    await queryClient.invalidateQueries({ queryKey });
  }

  async function saveSession(id, fields) {
    const saved = await saveTrainingSession(id, fields);
    await queryClient.invalidateQueries({ queryKey });
    setSessionForm(null);
    setSessionStageTab(sessionStage(saved));
    openScope(saved.id);
    toast.success(id ? "Turma atualizada." : "Turma cadastrada.");
  }
  const term = trainingSearchKey(search);
  const activeFilterCount = extraFilterCount + [term, training, department, status, urgency].filter(Boolean).length;
  const summaries = new Map(requests.map((request) => [request.id, summarizeConvocations(request)]));
  const absentCount = scopedRequests.filter((request) => summaries.get(request.id).attendance === "absent").length;
  const visible = scopedRequests.filter((request) => (
    (!training || request.training_title === training) &&
    (!department || request.department === department) &&
    (!status || (request.transferred_to_request_id ? "transferida" : request.status) === status) &&
    (!urgency || request.urgency === urgency) &&
    (!attempt || summaries.get(request.id).attempt === attempt) &&
    (!attendance || summaries.get(request.id).attendance === attendance) &&
    (!onlyRecall || summaries.get(request.id).needsRecall) &&
    [request.employee_name, request.registration, request.department, request.requester, request.training_title]
      .some((value) => trainingSearchKey(value).includes(term))
  )).sort(compareTrainingUrgency);

  const exportResults = async (format) => {
    setExporting(format);
    try {
      const filters = [
        training && `Treinamento: ${training}`,
        department && `Área: ${department}`,
        status && `Status: ${ENROLLMENT_STATUSES.find(({ value }) => value === status)?.label}`,
        urgency && `Urgência: ${TRAINING_URGENCIES.find(({ value }) => value === urgency)?.label}`,
        term && `Busca: ${search.trim()}`,
        attempt && `Convocação: ${CONVOCATION_OPTIONS.find(({ value }) => value === attempt)?.label}`,
        attendance && `Comparecimento: ${ATTENDANCE_OPTIONS.find(({ value }) => value === attendance)?.label}`,
        onlyRecall && "A reconvocar",
      ].filter(Boolean);
      const group = {
        session: selectedSession,
        stage: SESSION_STAGES.find(({ value }) => value === sessionStage(selectedSession)).label,
        requests: visible,
        totalsRequests: scopedRequests,
        costs: selectedCosts,
      };
      if (format === "pdf") await exportTrainingSessionsPdf([group], { filters });
      else await exportTrainingSessionsExcel([group], { filters });
    } catch {
      toast.error("Não foi possível exportar as solicitações. Tente novamente.");
    } finally {
      setExporting("");
    }
  };

  const save = async (id, fields) => {
    await saveTrainingRequest(id, fields);
    setForm(null);
    toast.success(id ? "Solicitação atualizada." : "Solicitação registrada.");
    await queryClient.invalidateQueries({ queryKey });
  };

  function openConvocations(request, transfer = false) {
    setOpenTransfer(transfer);
    setConvocationsFor(request);
  }

  const saveConvocations = async (id, previous, attempts) => {
    const saved = await saveTrainingConvocations(id, previous, attempts);
    if (saved) {
      queryClient.setQueryData(queryKey, (current) => current && ({
        ...current,
        requests: current.requests.map((request) => request.id === id ? saved : request),
      }));
      setConvocationsFor(canTransferTrainingEnrollment(saved) ? null : saved);
      toast.success("Convocações salvas.");
    } else {
      setConvocationsFor(null);
      toast.error("Esta solicitação mudou em outra tela. Abra as convocações atualizadas para editar.");
    }
    await queryClient.invalidateQueries({ queryKey });
    return saved;
  };

  async function transferEnrollment(requestId, sessionId) {
    await transferTrainingEnrollment(requestId, sessionId);
    setConvocationsFor(null);
    await queryClient.invalidateQueries({ queryKey });
    toast.success("Colaborador transferido para a outra turma.");
  }

  return (
    <div>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[2.25rem]">Treinamentos</h1>
        <button type="button" disabled={!query.data} onClick={() => setSessionForm({})}
          className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nova turma
        </button>
      </header>

      {selectedSession && (
        <button type="button" onClick={() => openScope("")} className="mb-4 min-h-11 rounded-md border px-3 text-sm font-medium">
          Voltar para turmas
        </button>
      )}
      {query.data && !scope && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <RequestFilter label="Todas as criticidades" value={criticality} onChange={setCriticality} options={SESSION_CRITICALITIES} />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Exportar todas as turmas">
              {[["pdf", "Exportar PDF"], ["xlsx", "Exportar Excel"]].map(([format, label]) => (
                <button key={format} type="button" disabled={!sessions.length || !!exporting}
                  onClick={() => exportAllSessions(format)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50">
                  <Download className="size-4" aria-hidden="true" />
                  {exporting === format ? "Exportando…" : label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-md border p-1 agenda-panel lg:hidden" aria-label="Etapas dos treinamentos">
            {sessionColumns.map((column) => (
              <button key={column.value} type="button" onClick={() => setSessionStageTab(column.value)}
                aria-pressed={mobileStage === column.value}
                className="min-h-11 rounded-md px-1 text-xs font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-sidebar-primary aria-pressed:shadow-sm">
                {column.label} <span className="tabular-nums">{column.sessions.length}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-4">
            {sessionColumns.map((column) => (
              <section key={column.value} aria-labelledby={`training-stage-${column.value}`}
                className={`agenda-panel min-w-0 rounded-lg border p-3 ${mobileStage === column.value ? "" : "hidden lg:block"}`}>
                <header className="mb-3 flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: column.color }} aria-hidden="true" />
                  <h2 id={`training-stage-${column.value}`} className="font-heading text-sm font-semibold text-sidebar-primary">{column.label}</h2>
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">{column.sessions.length}</span>
                </header>
                {column.sessions.length ? (
                  <ul className="space-y-2">
                    {column.sessions.map((session) => {
                      const cost = costsBySession.get(session.id);
                      return (
                        <li key={session.id} className="card-surface">
                          <button type="button" onClick={() => openScope(session.id)} className="block min-h-11 w-full rounded-md p-3 text-left hover:bg-secondary">
                            <span className="block break-words text-sm font-semibold">{session.training_title}</span>
                            {session.requested_on && (
                              <span className="block text-xs text-muted-foreground">Solicitação em {formatBR(session.requested_on)}</span>
                            )}
                            <span className="block break-words text-xs text-muted-foreground">
                              {[
                                session.planned_on ? `Agendamento em ${formatBR(session.planned_on)}` : "Sem agendamento",
                                session.start_time?.slice(0, 5),
                                session.provider,
                              ].filter(Boolean).join(" · ")}
                            </span>
                            <span className="mt-1 block text-xs">
                              {SESSION_CRITICALITIES.find(({ value }) => value === session.criticality)?.label} · {cost?.participant_count ?? 0} inscritos
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rounded-md border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
                    Nenhuma turma nesta etapa.
                  </p>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
      {selectedSession && (
        <section className="card-surface mb-4 space-y-3 p-4" aria-label="Detalhes da turma">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="break-words text-lg font-semibold">{selectedSession.training_title}</h2>
              {selectedSession.closed_at ? <p className="text-sm text-muted-foreground">Turma encerrada</p>
                : selectedSession.realized_at && <p className="text-sm text-muted-foreground">Treinamento realizado</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {!selectedSession.closed_at && (selectedSession.planned_on || selectedSession.realized_at) && (
                <button type="button" disabled={savingRealization} onClick={toggleRealization}
                  className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-60">
                  {selectedSession.realized_at ? "Desfazer realização" : "Marcar como realizado"}
                </button>
              )}
              {!selectedSession.closed_at && (
                <button type="button" onClick={() => setBatch({ action: "invite", attempt: 1 })}
                  className="min-h-11 rounded-md border px-3 text-sm font-semibold hover:bg-secondary">Gerenciar em lote</button>
              )}
              <button type="button" onClick={() => setSessionForm({ session: selectedSession })}
                className="min-h-11 rounded-md border px-3 text-sm font-medium">Editar turma</button>
              <button type="button" onClick={() => setEnrollment({ session: selectedSession })}
                className="min-h-11 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground">Inscrever colaborador</button>
            </div>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Solicitante", selectedSession.requester],
              ["Data da solicitação", formatBR(selectedSession.requested_on)],
              ["Data do Agendamento", formatBR(selectedSession.planned_on)],
              ["Horário", selectedSession.start_time?.slice(0, 5)],
              ["Carga Horária", selectedSession.duration_hours == null ? null : `${hours.format(selectedSession.duration_hours)} h`],
              ["Fornecedor", selectedSession.provider],
              ["Tipo de treinamento", TRAINING_TYPES.find(({ value }) => value === selectedSession.training_type)?.label],
              ["Modalidade", TRAINING_MODALITIES.find(({ value }) => value === selectedSession.modality)?.label],
              ["Local", selectedSession.location],
              ["Facilitador", selectedSession.facilitator],
              ["Criticidade", SESSION_CRITICALITIES.find(({ value }) => value === selectedSession.criticality)?.label],
              ["Inscritos ativos", selectedCosts?.participant_count ?? 0],
              ["Custo total", money(selectedSession.total_cost)],
              ["Custo por colaborador", money(selectedCosts?.cost_per_employee)],
            ].map(([label, value]) => (
              <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value || value === 0 ? value : "—"}</dd></div>
            ))}
          </dl>
          {!selectedSession.closed_at && (recallCount > 0 || certificateCount > 0) && (
            <div className="flex flex-wrap gap-2 border-t pt-3">
              {recallCount > 0 && (
                <button type="button" onClick={() => setBatch({ action: "invite", attempt: 2 })}
                  className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary">{recallCount} a reconvocar</button>
              )}
              {certificateCount > 0 && (
                <button type="button" onClick={() => setBatch({ action: "certificate", attempt: 1 })}
                  className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary">{certificateCount} {certificateCount === 1 ? "certificado" : "certificados"} a conferir</button>
              )}
            </div>
          )}

        </section>
      )}

      {selectedSession && (
        <TrainingSessionPosting key={selectedSession.id} session={selectedSession}
          onUpdate={(field, value) => saveSessionRecord(selectedSession.id, field, value)}>
          {!selectedSession.closed_at && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              {!readyToClose && <p className="text-sm text-muted-foreground">Marque Sim nos dois lançamentos para encerrar a turma.</p>}
              <button type="button" disabled={!readyToClose} onClick={() => setClosingSession(selectedSession)}
                className="ml-auto min-h-11 rounded-md border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-50">
                Encerrar turma
              </button>
            </div>
          )}
        </TrainingSessionPosting>
      )}

      {query.isPending ? <p role="status" className="text-sm text-muted-foreground">Carregando solicitações...</p> : null}
      {query.isError ? (
        <div role="alert" className="card-surface p-4 text-sm">
          <p>Não foi possível carregar as solicitações.</p>
          <button type="button" onClick={() => query.refetch()} className="mt-2 min-h-11 rounded-md border px-3 font-medium">Tentar novamente</button>
        </div>
      ) : null}
      {query.data && selectedSession ? (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_270px]">
          <div className="min-w-0 space-y-3">
            <div className="card-surface agenda-panel space-y-3 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" aria-label="Filtros" aria-controls="training-filters" aria-expanded={filtersOpen}
                  title="Filtros" onClick={() => setFiltersOpen((open) => !open)}
                  className="relative grid size-11 place-items-center rounded-md border bg-card hover:bg-secondary">
                  <Filter className="size-4" aria-hidden="true" />
                  {activeFilterCount > 0 && (
                    <span aria-label={`${activeFilterCount} filtros ativos`}
                      className="absolute right-0.5 top-0.5 rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
                <p aria-live="polite" className="text-xs text-muted-foreground">
                  {visible.length} {visible.length === 1 ? "solicitação nos resultados" : "solicitações nos resultados"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: "pdf", label: "Exportar PDF" },
                    { value: "xlsx", label: "Exportar Excel" },
                  ].map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => exportResults(value)}
                      disabled={!visible.length || !!exporting}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-md border bg-card px-3 text-xs font-semibold hover:bg-secondary disabled:opacity-50"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      {exporting === value ? "Exportando..." : label}
                    </button>
                  ))}
                </div>
              </div>
              <div id="training-filters" hidden={!filtersOpen} className="space-y-3 border-t pt-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Buscar solicitações"
                    placeholder="Buscar colaborador, matrícula, treinamento ou área"
                    maxLength={200}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="min-h-11 bg-card pl-9"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <RequestFilter label="Todos os treinamentos" value={training} onChange={setTraining} options={titles.map(({ title }) => ({ value: title, label: title }))} />
                  <RequestFilter label="Todos os departamentos" value={department} onChange={setDepartment} options={departments.map(({ title }) => ({ value: title, label: title }))} />
                  <RequestFilter label="Todos os status" value={status} onChange={setStatus} options={ENROLLMENT_STATUSES} />
                  <RequestFilter label="Todas as urgências" value={urgency} onChange={setUrgency} options={TRAINING_URGENCIES} />
                </div>
                <details>
                  <summary className="w-fit cursor-pointer rounded px-1 py-2 text-sm font-medium focus-visible:outline-ring">
                    Mais filtros{extraFilterCount ? ` (${extraFilterCount})` : ""}
                  </summary>
                  <div className="mt-1 grid gap-2 sm:grid-cols-2">
                    <RequestFilter label="Todas as convocações" value={attempt} onChange={(value) => { setAttempt(value); setOnlyRecall(false); if (value === "0") setAttendance(""); }}
                      options={CONVOCATION_OPTIONS} />
                    <RequestFilter label="Todos os comparecimentos" value={attendance} onChange={(value) => { setAttendance(value); setOnlyRecall(false); if (value && attempt === "0") setAttempt(""); }}
                      options={ATTENDANCE_OPTIONS} />
                    <label className="flex min-h-11 w-fit items-center gap-2 text-sm">
                      <input type="checkbox" checked={onlyRecall} onChange={(event) => {
                        setOnlyRecall(event.target.checked);
                        if (event.target.checked) { setAttempt(""); setAttendance(""); }
                      }} />
                      A reconvocar
                    </label>
                  </div>
                </details>
              </div>
            </div>

            <dl className="card-surface flex flex-wrap gap-x-8 gap-y-2 p-3 text-sm" aria-label="Totais de convocação e comparecimento">
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Convocados</dt>
                <dd className="font-semibold tabular-nums">{selectedCosts?.invited_count ?? 0}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Compareceram</dt>
                <dd className="font-semibold tabular-nums">{selectedCosts?.attended_count ?? 0}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Não compareceram</dt>
                <dd className="font-semibold tabular-nums">{absentCount}</dd>
              </div>
            </dl>

            {visible.length === 0 ? (
              <p className="card-surface p-4 text-sm text-muted-foreground">
                {scopedRequests.length ? "Nenhuma solicitação corresponde aos filtros." : "Nenhuma inscrição nesta lista."}
              </p>
            ) : (
              <ul className="space-y-2">
                {visible.map((request) => {
                  const urgency = TRAINING_URGENCIES.find(({ value }) => value === request.urgency);
                  const status = TRAINING_STATUSES.find(({ value }) => value === request.status);
                  const convocation = summaries.get(request.id);
                  const trainingDate = request.convocations?.at(-1)?.training_on || selectedSession.planned_on || request.training_date;
                  return (
                    <li key={request.id} className="card-surface flex flex-wrap items-center justify-between gap-3 p-3">
                      <div className="min-w-0 flex-1 basis-44">
                        <h2 className="break-words text-sm font-semibold">{request.employee_name}</h2>
                        {(request.registration || request.department) && (
                          <p className="break-words text-sm text-muted-foreground">{[request.registration, request.department].filter(Boolean).join(" · ")}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-full bg-secondary px-2 py-1 font-medium">{request.transferred_to_request_id ? "Transferida" : status?.label}</span>
                          <span className={`rounded-full px-2 py-1 font-medium ${urgency?.style || "bg-secondary text-muted-foreground"}`}>{urgency?.label || "Sem urgência"}</span>
                          {trainingDate && <span>Treinamento: {formatBR(trainingDate)}</span>}
                          {convocation.attempt !== "0" ? (
                            <span className={`rounded-full px-2 py-1 font-medium ${convocation.attendance === "absent" ? "agenda-danger-surface" : "bg-secondary text-secondary-foreground"}`}>
                              {convocation.label}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex max-w-full flex-col items-start gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button"
                            aria-label={`Convocações de ${request.employee_name}: ${request.training_title}`}
                            onClick={() => openConvocations(request)}
                            className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary">
                            Convocações
                          </button>
                          {!request.transferred_to_request_id && (
                            <>
                              <button type="button"
                                aria-label={`Editar solicitação de ${request.employee_name}: ${request.training_title}`}
                                onClick={() => setForm(request)}
                                className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-secondary">
                                Editar
                              </button>
                              <button type="button" onClick={() => setRemoval(request)}
                                aria-label={`Remover ${request.employee_name} da turma`}
                                className="min-h-11 rounded-md border px-3 text-sm font-medium agenda-danger-text hover:bg-secondary">
                                Remover da turma
                              </button>
                            </>
                          )}
                        </div>
                        {canTransferTrainingEnrollment(request) && (
                          <button type="button" onClick={() => openConvocations(request, true)}
                            className="agenda-danger-surface min-h-8 rounded-md px-2 py-1 text-left text-xs font-semibold hover:underline">
                            Transferir para outra turma
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

          </div>
          <TrainingSummary requests={scopedRequests.filter((request) => !request.transferred_to_request_id)} />
        </div>
      ) : null}

      {selectedSession && unassigned.length > 0 && (
        <details className="card-surface mt-4 p-4">
          <summary className="cursor-pointer text-sm font-medium">Inscrições deste treinamento sem turma ({unassigned.length})</summary>
          <ul className="mt-3 divide-y">
            {unassigned.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-medium">{request.employee_name}</p>
                  <p className="text-muted-foreground">
                    {[request.registration, formatBR(request.training_date || request.requested_date),
                      TRAINING_STATUSES.find(({ value }) => value === request.status)?.label].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => openConvocations(request)} className="min-h-11 rounded-md border px-3">Convocações</button>
                  <button type="button" onClick={() => setForm(request)} className="min-h-11 rounded-md border px-3">Editar</button>
                  <button type="button" onClick={() => setEnrollment({ session: selectedSession, request })}
                    className="min-h-11 rounded-md border px-3">Vincular a esta turma</button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {batch && selectedSession && !selectedSession.closed_at && (
        <TrainingBatchDialog session={selectedSession} requests={scopedRequests}
          initialAction={batch.action} initialAttempt={batch.attempt}
          onDismiss={() => setBatch(null)}
          onCloseSession={() => { setBatch(null); setClosingSession(selectedSession); }}
          onUpdated={async (count) => {
            await queryClient.invalidateQueries({ queryKey });
            if (count != null) toast.success(count === 1 ? "1 inscrição atualizada." : `${count} inscrições atualizadas.`);
          }} />
      )}

      <AlertDialog open={!!closingSession} onOpenChange={(open) => { if (!open && !closing) setClosingSession(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Encerrar esta turma?</AlertDialogTitle>
            <AlertDialogDescription>
              A turma “{closingSession?.training_title}” irá para Turmas encerradas. O histórico dos inscritos continuará disponível.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closing}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={closing} onClick={(event) => { event.preventDefault(); closeSession(); }}>
              {closing ? "Encerrando…" : "Confirmar encerramento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!removal} onOpenChange={(open) => { if (!open && !removing) setRemoval(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover {removal?.employee_name} da turma?</AlertDialogTitle>
            <AlertDialogDescription>
              O colaborador deixa de contar como inscrito nesta turma. O cadastro, as convocações e os certificados ficam no histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={removing} onClick={(event) => { event.preventDefault(); removeEnrollment(); }}>
              {removing ? "Removendo…" : "Confirmar remoção"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {sessionForm && (
        <TrainingSessionForm session={sessionForm.session} titles={titles} onSave={saveSession} onDismiss={() => setSessionForm(null)} />
      )}
      {enrollment && (
        <TrainingEnrollmentForm {...enrollment} employees={employees} requests={requests}
          onDismiss={() => setEnrollment(null)}
          onSaved={async () => {
            setEnrollment(null);
            toast.success("Inscrição salva.");
            await queryClient.invalidateQueries({ queryKey });
          }} />
      )}
      {convocationsFor ? (
        <TrainingConvocationsDialog
          request={convocationsFor}
          openTransfer={openTransfer}
          destinations={orderedSessionsForTransfer(sessions, convocationsFor)}
          onDismiss={() => setConvocationsFor(null)}
          onSave={saveConvocations}
          onTransfer={transferEnrollment}
        />
      ) : null}
      {form ? (
        <TrainingRequestForm request={form.id ? form : null} titles={titles} departments={departments} onDismiss={() => setForm(null)} onSave={save} />
      ) : null}
    </div>
  );
}
