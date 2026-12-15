import { listTrainingTitles, saveTrainingRequest } from "@/api/agenda";
import { getSupabase, resultOf } from "@/api/supabase";

async function list(table, key = "id") {
  const rows = [];
  let after;
  for (;;) {
    const query = getSupabase().from(table).select("*").order(key).limit(500);
    const page = await resultOf(after ? query.gt(key, after) : query);
    if (!page.length) return rows;
    rows.push(...page);
    after = page.at(-1)[key];
  }
}

export const listTrainingSessions = () => list("training_sessions");
export const listTrainingEmployees = () => list("training_employees");
export const listTrainingSessionCosts = () => list("training_session_costs", "session_id");

export async function saveTrainingSession(id, fields) {
  const client = getSupabase();

  const title = fields.training_title;
  const findTitle = async () => (await listTrainingTitles()).find((item) => item.title.toLowerCase() === title.toLowerCase())?.title;
  let canonical = await findTitle();
  if (!canonical) {
    const { data, error } = await client.from("training_titles").insert({ title }).select("title").single();
    if (error && error.code !== "23505") throw error;
    canonical = data?.title ?? await findTitle();
    if (!canonical) throw new Error("Não foi possível confirmar o título do treinamento.");
  }
  const values = { ...fields, training_title: canonical };
  const table = client.from("training_sessions");
  const operation = id ? table.update(values).eq("id", id) : table.insert(values);
  return resultOf(operation.select().single());
}

export function createTrainingEmployee(fields) {
  return resultOf(getSupabase().from("training_employees").insert(fields).select().single());
}

export async function enrollTrainingEmployee(session, employee, request) {
  if (request) {
    const query = getSupabase().from("training_requests")
      .update({ session_id: session.id, employee_id: employee.id })
      .eq("id", request.id).is("session_id", null);
    const updated = await resultOf((request.employee_id
      ? query.eq("employee_id", request.employee_id)
      : query.is("employee_id", null)).select().maybeSingle());
    if (!updated) throw new Error("Esta solicitação mudou em outra tela. Atualize a lista e tente novamente.");
    return updated;
  }

  return saveTrainingRequest(null, {
    session_id: session.id,
    employee_id: employee.id,
    employee_name: employee.employee_name,
    registration: employee.registration,
    department: employee.department,
    employee_role: employee.employee_role,
    immediate_manager: employee.immediate_manager,
    training_title: session.training_title,
    requester: session.requester,
    requested_date: session.requested_on,
    training_date: session.planned_on,
  });
}

export async function removeTrainingEnrollment(requestId, sessionId) {
  const updated = await resultOf(getSupabase().from("training_requests")
    .update({ session_id: null })
    .eq("id", requestId).eq("session_id", sessionId)
    .select("id").maybeSingle());
  if (!updated) throw new Error("A inscrição mudou em outra tela. Atualize a lista e tente novamente.");
}

export function transferTrainingEnrollment(requestId, targetSessionId) {
  return resultOf(getSupabase().rpc("transfer_training_enrollment", {
    source_request_id: requestId,
    target_session_id: targetSessionId,
  }));
}

export function updateTrainingSessionRecord(sessionId, field, value) {
  return resultOf(getSupabase().from("training_sessions")
    .update({ [field]: value })
    .eq("id", sessionId)
    .select(field)
    .single());
}

export function closeTrainingSession(sessionId) {
  return resultOf(getSupabase().rpc("close_training_session", { target_session_id: sessionId }));
}

export function applyTrainingBatch(sessionId, payload) {
  return resultOf(getSupabase().rpc("apply_training_batch", { target_session_id: sessionId, ...payload }));
}
