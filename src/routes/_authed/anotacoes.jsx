import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { deleteNote, listNotes, saveNote } from "@/api/notes";
import NoteDialog from "@/components/notes/NoteDialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/anotacoes")({
  head: () => ({ meta: [{ title: "Anotações · Agenda de RH" }] }),
  component: NotesPage,
});

const searchKey = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

function NotesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["notes", user?.id];
  const query = useQuery({ queryKey, queryFn: listNotes, enabled: !!user });
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState(null);
  const term = searchKey(search);
  const visible = (query.data ?? []).filter(({ title, body }) =>
    searchKey(title).includes(term) || searchKey(body).includes(term))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || a.id.localeCompare(b.id));

  async function save(fields) {
    const saved = await saveNote(editor.note, fields);
    if (!saved) {
      await queryClient.invalidateQueries({ queryKey });
      throw new Error("A anotação mudou em outra tela. Copie o seu rascunho e reabra a versão atual antes de editar.");
    }
    setEditor(null);
    toast.success("Anotação salva.");
    await queryClient.invalidateQueries({ queryKey });
  }

  async function remove() {
    const removed = await deleteNote(editor.note);
    if (!removed) {
      await queryClient.invalidateQueries({ queryKey });
      throw new Error("A anotação mudou em outra tela. Reabra a versão atual antes de excluir.");
    }
    setEditor(null);
    toast.success("Anotação excluída.");
    await queryClient.invalidateQueries({ queryKey });
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[2.25rem]">Anotações</h1>
        <button type="button" disabled={!query.data} onClick={() => setEditor({ note: null })}
          className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          <Plus className="size-4" aria-hidden="true" />
          Nova Anotação
        </button>
      </header>
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando anotações…</p>}
      {query.isError && (
        <div role="alert" className="card-surface p-4 text-sm">
          <p>Não foi possível carregar as anotações.</p>
          <button type="button" onClick={() => query.refetch()} className="mt-2 min-h-11 rounded-md border px-3 font-medium">
            Tentar novamente
          </button>
        </div>
      )}
      {query.data && (
        <>
          {(query.data.length > 0 || search) && (
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input type="search" aria-label="Buscar anotações" placeholder="Buscar por título ou conteúdo"
                className="min-h-11 bg-card pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          )}
          {visible.length ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {visible.map((note) => (
                <li key={note.id} className="min-w-0">
                  <button type="button" onClick={() => setEditor({ note })} aria-label={`Abrir anotação: ${note.title}`}
                    className="block h-44 w-full overflow-hidden rounded-lg border border-amber-600 border-t-4 border-t-amber-700 bg-amber-200 p-4 text-left align-top text-stone-900 shadow-sm transition hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border-amber-900/80 dark:border-t-amber-600 dark:bg-amber-950/40 dark:text-amber-50 dark:hover:bg-amber-950/65">
                    <span className="flex h-full flex-col gap-2">
                      <span className="line-clamp-2 break-words font-heading text-base font-semibold leading-5">{note.title}</span>
                      <span className="line-clamp-4 whitespace-pre-wrap break-words text-sm leading-5 text-stone-700 dark:text-amber-100/85">{note.body}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card-surface p-4 text-sm text-muted-foreground">
              {term ? "Nenhuma anotação corresponde à busca." : "Nenhuma anotação cadastrada."}
            </p>
          )}
        </>
      )}
      {editor && (
        <NoteDialog note={editor.note} onDismiss={() => setEditor(null)} onSave={save} onDelete={remove} />
      )}
    </div>
  );
}
