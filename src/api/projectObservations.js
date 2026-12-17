import { getSupabase, resultOf } from "@/api/supabase";

const COLUMNS = "id, occurred_on, description, created_at, updated_at";
const observations = () => getSupabase().from("project_observations");

export async function listProjectObservations(projectId) {
  const history = [];
  let cursor;
  for (;;) {
    const query = observations().select(COLUMNS).eq("project_id", projectId).order("id").limit(250);
    const page = await resultOf(cursor ? query.gt("id", cursor) : query);
    if (!page.length) break;
    history.push(...page);
    cursor = page.at(-1).id;
  }
  return history.sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)
    || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
}

export async function saveProjectObservation(projectId, entry, fields) {
  const table = observations();
  const query = entry
    ? table.update(fields).eq("project_id", projectId).eq("id", entry.id)
      .eq("updated_at", entry.updated_at)
    : table.insert({ project_id: projectId, ...fields });
  return resultOf(query.select(COLUMNS).maybeSingle());
}
