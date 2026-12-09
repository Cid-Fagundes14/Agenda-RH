import { addDays } from "./dates.js";

export const MAINTENANCE_STATUSES = [
  { value: "pendente", label: "Pendente", className: "bg-muted text-muted-foreground" },
  { value: "enviado", label: "Enviado", className: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" },
  { value: "em_tratativa", label: "Em tratativa", className: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  { value: "finalizado", label: "Finalizado", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
];

export const MAINTENANCE_CRITICALITIES = [
  { value: "critica", label: "Crítica", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
  { value: "alta", label: "Alta", className: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200" },
  { value: "media", label: "Média", className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  { value: "baixa", label: "Baixa", className: "bg-muted text-muted-foreground" },
];

export function maintenanceStatus(status) {
  return status === "aceito" ? "enviado" : status;
}

export function maintenanceIsOverdue(request, today) {
  return Boolean(request.opened_on) && request.status !== "finalizado" && addDays(request.opened_on, 2) < today;
}

export function compareMaintenance(a, b) {
  const completed = Number(a.status === "finalizado") - Number(b.status === "finalizado");
  const priority = (request) => MAINTENANCE_CRITICALITIES.findIndex(({ value }) => value === request.criticality);
  return completed || priority(a) - priority(b) || (a.opened_on ?? "9999-12-31").localeCompare(b.opened_on ?? "9999-12-31") || a.id.localeCompare(b.id);
}

export const MAINTENANCE_COLUMNS = [
  { label: "Pendente", statuses: ["pendente"], color: "#64748B" },
  { label: "Em andamento", statuses: ["enviado", "em_tratativa"], color: "#2563EB" },
  { label: "Finalizado", statuses: ["finalizado"], color: "#059669" },
];

export function maintenanceOpeningTime(request, today) {
  if (!request.requested_on) return null;
  const end = request.opened_on ?? today;
  const days = (Date.parse(end) - Date.parse(request.requested_on)) / 86_400_000;
  if (!Number.isFinite(days) || days < 0) return null;
  if (days === 0) return request.opened_on ? "Aberta no mesmo dia" : "Solicitada hoje";
  const duration = `${days} ${days === 1 ? "dia" : "dias"}`;
  return request.opened_on ? `Aberta em ${duration}` : `Aguardando abertura há ${duration}`;
}
