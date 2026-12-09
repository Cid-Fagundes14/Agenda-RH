import { getSupabase, resultOf } from "@/api/supabase";

const PAGE_SIZE = 250;
const NOTE_FIELDS = "id, title, body, updated_at";

export async function listNotes() {
  const notes = [];
  let cursor;
  for (;;) {
    const query = getSupabase().from("notes").select(NOTE_FIELDS).order("id").limit(PAGE_SIZE);
    const page = await resultOf(cursor ? query.gt("id", cursor) : query);
    if (!page.length) return notes;
    notes.push(...page);
    cursor = page.at(-1).id;
  }
}

export async function saveNote(note, fields) {
  const table = getSupabase().from("notes");
  const write = note
    ? table.update(fields).eq("id", note.id).eq("updated_at", note.updated_at)
    : table.insert(fields);
  return resultOf(write.select(NOTE_FIELDS).maybeSingle());
}

export function deleteNote(note) {
  return resultOf(getSupabase().from("notes").delete()
    .eq("id", note.id).eq("updated_at", note.updated_at).select("id").maybeSingle());
}
