import { getSupabase, resultOf } from "@/api/supabase";

const PAGE_SIZE = 250;

export async function listMaintenanceRequests() {
  const requests = [];
  let lastId;
  for (;;) {
    const query = getSupabase().from("maintenance_requests").select("*").order("id").limit(PAGE_SIZE);
    const page = await resultOf(lastId ? query.gt("id", lastId) : query);
    requests.push(...page);
    if (page.length < PAGE_SIZE) return requests;
    lastId = page.at(-1).id;
  }
}

export function saveMaintenanceRequest(id, fields) {
  const table = getSupabase().from("maintenance_requests");
  const request = id ? table.update(fields).eq("id", id) : table.insert(fields);
  return resultOf(request.select().single());
}
