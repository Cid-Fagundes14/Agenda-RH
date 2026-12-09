import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Clock, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { listMaintenanceRequests, saveMaintenanceRequest } from "@/api/maintenance";
import MaintenanceForm from "@/components/maintenance/MaintenanceForm";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";
import { formatBR, todayISO } from "@/lib/dates";
import {
  compareMaintenance, maintenanceIsOverdue, maintenanceOpeningTime, maintenanceStatus,
  MAINTENANCE_COLUMNS, MAINTENANCE_CRITICALITIES, MAINTENANCE_STATUSES,
} from "@/lib/maintenanceRequests";
import { trainingSearchKey } from "@/lib/trainingRequests";

export const Route = createFileRoute("/_authed/solicitacoes/manutencao")({
  head: () => ({ meta: [{ title: "Notas de Manutenção · Agenda de RH" }] }),
  component: MaintenancePage,
});

function MaintenanceSummary({ requests, overdueCount, onlyOverdue, onToggleOverdue }) {
  function countGroup(label, field, options) {
    return (
      <div>
        <h3 className="mb-1 text-xs font-semibold text-muted-foreground">{label}</h3>
        <dl className="space-y-1 text-sm">
          {options.map(({ value, label }) => (
            <div key={value} className="flex justify-between gap-2">
              <dt>{label}</dt>
              <dd className="tabular-nums">{requests.filter((request) => (field === "status" ? maintenanceStatus(request.status) : request[field]) === value).length}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  return (
    <aside aria-label="Resumo de manutenção" className="card-surface order-first space-y-4 p-4 xl:order-none">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Resumo</h2>
        <span className="text-xs text-muted-foreground">{requests.length} no total</span>
      </div>
      <button
        type="button"
        aria-pressed={onlyOverdue}
        onClick={onToggleOverdue}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-left text-xs font-semibold text-amber-900 aria-pressed:ring-2 aria-pressed:ring-amber-600 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
      >
        <Clock className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">Abertos há mais de 2 dias</span>
        <span className="tabular-nums">{overdueCount}</span>
      </button>
      {countGroup("Por status", "status", MAINTENANCE_STATUSES)}
      {countGroup("Por criticidade", "criticality", MAINTENANCE_CRITICALITIES)}
    </aside>
  );
}

function MaintenanceCard({ request, today, overdue, onEdit }) {
  const status = MAINTENANCE_STATUSES.find(({ value }) => value === maintenanceStatus(request.status));
  const criticality = MAINTENANCE_CRITICALITIES.find(({ value }) => value === request.criticality);
  const openingTime = maintenanceOpeningTime(request, today);

  return (
    <article className="card-surface min-w-0 space-y-2 p-3">
      <h3 className="break-words text-sm font-semibold">{request.title}</h3>
      {(request.requester || request.service_area) && (
        <p className="break-words text-xs text-muted-foreground">{[request.requester, request.service_area].filter(Boolean).join(" · ")}</p>
      )}
      {request.maintenance_note_number && (
        <p className="break-words text-xs font-medium">Nota nº {request.maintenance_note_number}</p>
      )}
      {request.description && <p className="line-clamp-2 whitespace-pre-line break-words text-sm">{request.description}</p>}
      <div className="flex flex-wrap gap-1.5 text-xs font-medium">
        <span className={`rounded-full px-2 py-1 ${status.className}`}>{status.label}</span>
        <span className={`rounded-full px-2 py-1 ${criticality.className}`}>{criticality.label}</span>
        {overdue && (
          <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Mais de 2 dias em aberto
          </span>
        )}
      </div>
      <div className="space-y-0.5 text-xs text-muted-foreground">
        {request.requested_on && <p>Solicitada em {formatBR(request.requested_on)}</p>}
        {request.opened_on && <p>Aberta em {formatBR(request.opened_on)}</p>}
        {openingTime && <p className="font-medium text-foreground">{openingTime}</p>}
      </div>
      <button type="button" onClick={onEdit} className="min-h-11 rounded-md border px-3 text-sm font-medium">
        Editar
      </button>
    </article>
  );
}

function MaintenancePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["maintenance-requests", user?.id];
  const query = useQuery({ queryKey, queryFn: listMaintenanceRequests, enabled: !!user });
  const [search, setSearch] = useState("");
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [form, setForm] = useState(null);
  const [today, setToday] = useState(todayISO);

  useEffect(() => {
    const refreshDate = () => setToday(todayISO());
    window.addEventListener("focus", refreshDate);
    const timer = window.setInterval(refreshDate, 60_000);
    return () => {
      window.removeEventListener("focus", refreshDate);
      window.clearInterval(timer);
    };
  }, []);

  const requests = query.data ?? [];
  const overdue = new Set(requests.filter((request) => maintenanceIsOverdue(request, today)).map(({ id }) => id));
  const term = trainingSearchKey(search);
  const visible = requests.filter((request) => (
    (!onlyOverdue || overdue.has(request.id)) &&
    [request.title, request.description, request.requester, request.service_area, request.maintenance_note_number]
      .some((value) => trainingSearchKey(value).includes(term))
  )).sort(compareMaintenance);

  async function save(id, fields) {
    await saveMaintenanceRequest(id, fields);
    setForm(null);
    toast.success(id ? "Chamado atualizado." : "Chamado registrado.");
    await queryClient.invalidateQueries({ queryKey });
  }

  return (
    <div>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[2.25rem] sm:leading-tight">
          Notas de Manutenção
        </h1>
        <button
          type="button"
          disabled={!query.data}
          onClick={() => setForm({ request: null })}
          className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          <Plus className="size-4" aria-hidden="true" />
          Novo chamado
        </button>
      </header>

      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando chamados…</p>}
      {query.isError && (
        <div role="alert" className="card-surface mb-4 p-4 text-sm">
          <p>Não foi possível carregar os chamados de manutenção.</p>
          <button type="button" onClick={() => query.refetch()} className="mt-2 min-h-11 rounded-md border px-3 font-medium">
            Tentar novamente
          </button>
        </div>
      )}
      {query.data && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="space-y-3">
            <div className="card-surface flex items-center gap-2 p-3">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por chamado, solicitante, área ou nº da nota"
                aria-label="Buscar chamados de manutenção"
                className="min-h-11 min-w-0 bg-card"
              />
            </div>
            {onlyOverdue && (
              <button type="button" onClick={() => setOnlyOverdue(false)} className="min-h-11 rounded-md border px-3 text-sm font-medium">
                Remover filtro de atraso
              </button>
            )}
            {visible.length === 0 && (
              <p className="card-surface p-4 text-sm text-muted-foreground">
                {requests.length ? "Nenhum chamado corresponde à seleção." : "Nenhum chamado registrado."}
              </p>
            )}
            {visible.length > 0 && (
              <div className="grid gap-3 lg:grid-cols-3">
                {MAINTENANCE_COLUMNS.map(({ label, statuses, color }) => {
                  const items = visible.filter((request) => statuses.includes(maintenanceStatus(request.status)));
                  return (
                    <section key={label} aria-label={label} className="agenda-panel min-w-0 rounded-lg border p-3">
                      <header className="mb-3 flex items-center gap-2">
                        <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
                        <h2 className="text-sm font-semibold">{label}</h2>
                        <span className="text-xs tabular-nums text-muted-foreground">{items.length}</span>
                      </header>
                      <div className="space-y-2">
                        {items.map((request) => (
                          <MaintenanceCard key={request.id} request={request} today={today}
                            overdue={overdue.has(request.id)} onEdit={() => setForm({ request })} />
                        ))}
                        {items.length === 0 && (
                          <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Nenhum chamado nesta etapa.</p>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
          <MaintenanceSummary
            requests={requests}
            overdueCount={overdue.size}
            onlyOverdue={onlyOverdue}
            onToggleOverdue={() => setOnlyOverdue((value) => !value)}
          />
        </div>
      )}
      {form && <MaintenanceForm request={form.request} onDismiss={() => setForm(null)} onSave={save} />}
    </div>
  );
}
