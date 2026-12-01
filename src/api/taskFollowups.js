import { getSupabase, resultOf } from "@/api/supabase";

const followups = () => getSupabase().from("task_followups");

export async function listTaskFollowups(taskId) {
  const history = [];
  let after;
  for (;;) {
    const query = followups().select("id, occurred_on, description, created_at").eq("task_id", taskId).order("id").limit(250);
    const page = await resultOf(after ? query.gt("id", after) : query);
    if (!page.length) break;
    history.push(...page);
    after = page.at(-1).id;
  }
  return history.sort((a, b) => a.occurred_on.localeCompare(b.occurred_on)
    || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

export function addTaskFollowup(taskId, fields) {
  return resultOf(followups().insert({ task_id: taskId, ...fields })
    .select("id, occurred_on, description, created_at").single());
}

export async function assertTasksHaveNoFollowups(taskIds) {
  for (let index = 0; index < taskIds.length; index += 100) {
    const rows = await resultOf(followups().select("id").in("task_id", taskIds.slice(index, index + 100)).limit(1));
    if (rows.length) {
      throw new Error("Tarefas com histórico de tratativas não podem ser excluídas.");
    }
  }
}
