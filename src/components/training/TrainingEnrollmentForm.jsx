import { useState } from "react";
import { createTrainingEmployee, enrollTrainingEmployee } from "@/api/trainingSessions";
import ResponsiveDialog from "@/components/ui-shared/ResponsiveDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBR } from "@/lib/dates";
import { trainingSearchKey } from "@/lib/trainingRequests";

const EMPLOYEE_FIELDS = [
  ["employee_name", "Nome do colaborador", 160],
  ["registration", "Matrícula", 80],
  ["department", "Departamento", 160],
  ["employee_role", "Função", 160],
  ["immediate_manager", "Gestor imediato", 160],
];

export default function TrainingEnrollmentForm({ session, request, sessions, employees, requests, onDismiss, onSaved }) {
  const [sessionId, setSessionId] = useState(session?.id ?? "");
  const [employeeId, setEmployeeId] = useState(request?.employee_id ?? "");
  const [createdEmployee, setCreatedEmployee] = useState(null);
  const [search, setSearch] = useState(request?.registration || request?.employee_name || "");
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const selectedSession = session ?? sessions.find(({ id }) => id === sessionId);
  const selectedEmployee = createdEmployee ?? employees.find(({ id }) => id === employeeId);
  const matching = employees.filter((employee) => [employee.employee_name, employee.registration]
    .some((value) => trainingSearchKey(value).includes(trainingSearchKey(search))));

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (!selectedSession || (!selectedEmployee && !creating)) {
      setError("Selecione uma turma e um colaborador.");
      return;
    }
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      let employee = selectedEmployee;
      if (!employee) {
        const profile = Object.fromEntries(EMPLOYEE_FIELDS.map(([name]) => [name, fields.get(name)?.trim() || null]));
        if (!profile.employee_name) {
          setError("Informe o nome do colaborador.");
          return;
        }
        employee = await createTrainingEmployee(profile);
        setCreatedEmployee(employee);
        setCreating(false);
      }
      if (requests.some((row) => row.session_id === selectedSession.id && row.employee_id === employee.id)) {
        setError("Este colaborador já está inscrito nesta turma.");
        return;
      }
      await enrollTrainingEmployee(selectedSession, employee, request);
      await onSaved();
    } catch (failure) {
      setError(failure?.code === "23505"
        ? "A matrícula já está cadastrada ou o colaborador já está inscrito. Atualize a lista e confira."
        : failure instanceof Error ? failure.message : "Não foi possível salvar a inscrição. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveDialog open title={request ? "Vincular à turma" : "Inscrever colaborador"}
      onOpenChange={(open) => { if (!open && !saving) onDismiss(); }}
      footer={<button type="submit" form="training-enrollment-form" disabled={saving}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">
        {saving ? "Salvando…" : request ? "Vincular inscrição" : "Inscrever"}
      </button>}>
      <form id="training-enrollment-form" onSubmit={submit} className="space-y-4">
        {!session && (
          <div className="space-y-1">
            <Label htmlFor="enrollment-session">Turma de {request.training_title}</Label>
            <select id="enrollment-session" required value={sessionId} onChange={(event) => setSessionId(event.target.value)}
              className="h-10 w-full rounded-md border bg-background px-2" disabled={saving}>
              <option value="">Selecione a turma</option>
              {sessions.filter((item) => item.training_title === request.training_title).map((item) => (
                <option key={item.id} value={item.id}>
                  {formatBR(item.planned_on) || "Sem data"}{item.provider ? ` · ${item.provider}` : ""}
                </option>
              ))}
            </select>
            {!sessions.some((item) => item.training_title === request.training_title) && (
              <p className="text-sm text-muted-foreground">Crie uma turma deste treinamento primeiro.</p>
            )}
          </div>
        )}
        {request?.employee_id || createdEmployee ? (
          <p className="text-sm">Colaborador: {selectedEmployee?.employee_name ?? request?.employee_name}</p>
        ) : creating ? (
          <>
            {EMPLOYEE_FIELDS.map(([name, label, maxLength]) => (
              <div key={name} className="space-y-1">
                <Label htmlFor={`enrollment-${name}`}>{label}</Label>
                <Input id={`enrollment-${name}`} name={name} defaultValue={request?.[name] ?? ""}
                  maxLength={maxLength} required={name === "employee_name"} disabled={saving} />
              </div>
            ))}
            <button type="button" disabled={saving} className="min-h-11 text-sm underline"
              onClick={() => { setCreating(false); setError(""); }}>Buscar colaborador existente</button>
          </>
        ) : (
          <>
            <Label htmlFor="employee-search">Buscar por nome ou matrícula</Label>
            <Input id="employee-search" value={search} disabled={saving}
              onChange={(event) => { setSearch(event.target.value); setEmployeeId(""); }} />
            <Label htmlFor="employee-id">Colaborador</Label>
            <select id="employee-id" required value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}
              className="h-10 w-full rounded-md border bg-background px-2" disabled={saving}>
              <option value="">Selecione o colaborador</option>
              {matching.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {[employee.employee_name, employee.registration, employee.department].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
            <button type="button" disabled={saving} className="min-h-11 text-sm underline"
              onClick={() => { setEmployeeId(""); setCreating(true); setError(""); }}>Cadastrar colaborador</button>
          </>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
    </ResponsiveDialog>
  );
}
