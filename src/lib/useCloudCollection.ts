import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { db } from "../db/db";
import { supabase } from "./supabaseClient";
import { useAuth } from "../contexts/AuthContext";

interface Entity {
  id: string;
}

interface CollectionConfig<Row extends object, T extends Entity> {
  table: string;
  mapRow: (row: Row) => T;
  mirror?: (rows: T[]) => void | Promise<void>;
}

interface CollectionResult<T> {
  data: T[];
  loading: boolean;
  error: string | null;
}

/**
 * Uma única cópia dos dados por tabela (e por usuário), compartilhada por todas as
 * telas. Antes, cada tela que abria refazia o download da tabela inteira e abria
 * um canal Realtime novo, então toda troca de aba esperava a rede. Agora o dado
 * já está na memória (mostra na hora) e o Realtime o mantém atualizado.
 */
interface Store {
  table: string;
  userId: string;
  data: unknown[];
  loading: boolean;
  error: string | null;
  listeners: Set<() => void>;
  channel: RealtimeChannel | null;
  onVisible: (() => void) | null;
  mapRow: (row: never) => Entity;
  mirror?: (rows: never[]) => void | Promise<void>;
  loadedOnce: boolean;
}

const stores = new Map<string, Store>();

function notify(s: Store) {
  s.listeners.forEach((l) => l());
}

function teardown(s: Store) {
  if (s.onVisible) document.removeEventListener("visibilitychange", s.onVisible);
  if (s.channel) supabase.removeChannel(s.channel);
  s.channel = null;
  s.onVisible = null;
  stores.delete(`${s.table}:${s.userId}`);
}

async function fetchStore(s: Store) {
  const { data: rows, error } = await supabase.from(s.table).select("*");
  if (stores.get(`${s.table}:${s.userId}`) !== s) return;
  if (error) {
    s.error = error.message;
    s.loading = false;
    notify(s);
    return;
  }
  s.error = null;
  s.data = ((rows ?? []) as never[]).map(s.mapRow);
  s.loading = false;
  s.loadedOnce = true;
  s.mirror?.(s.data as never[]);
  try {
    localStorage.setItem("mc_cache_user", s.userId);
  } catch {
    /* sem armazenamento: só perde o cache na próxima abertura */
  }
  notify(s);
}

const CACHE_TABLES = ["patients", "treatments", "appointments", "expenses", "revenues"] as const;

/**
 * Abertura rápida: mostra na hora a cópia salva no aparelho (o espelho local) enquanto
 * a versão da nuvem ainda está baixando. Só vale para o mesmo usuário da última sessão.
 */
async function hydrateFromCache(s: Store) {
  try {
    if (localStorage.getItem("mc_cache_user") !== s.userId) return;
    if (!(CACHE_TABLES as readonly string[]).includes(s.table)) return;
    const rows = await (db as unknown as Record<string, { toArray(): Promise<unknown[]> }>)[s.table].toArray();
    if (stores.get(`${s.table}:${s.userId}`) !== s || s.loadedOnce) return;
    s.data = rows;
    s.loading = false;
    notify(s);
  } catch {
    /* sem cache local: espera a nuvem */
  }
}

function startStore(s: Store) {
  void hydrateFromCache(s);
  void fetchStore(s);

  // Rede de segurança: o Realtime pode perder eventos com o app em segundo plano.
  s.onVisible = () => {
    if (document.visibilityState === "visible") void fetchStore(s);
  };
  document.addEventListener("visibilitychange", s.onVisible);

  s.channel = supabase
    .channel(`${s.table}-${s.userId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: s.table, filter: `user_id=eq.${s.userId}` },
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        const prev = s.data as Entity[];
        let next: Entity[];
        if (payload.eventType === "DELETE") {
          const oldId = (payload.old as Partial<Entity>).id;
          next = prev.filter((e) => e.id !== oldId);
        } else {
          const entity = s.mapRow(payload.new as never);
          const idx = prev.findIndex((e) => e.id === entity.id);
          next = idx >= 0 ? [...prev.slice(0, idx), entity, ...prev.slice(idx + 1)] : [...prev, entity];
        }
        s.data = next;
        s.mirror?.(next as never[]);
        notify(s);
      }
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error(`[realtime] ${s.table} ${status} — refetching as fallback`);
        void fetchStore(s);
      }
    });
}

function getStore(table: string, userId: string, mapRow: Store["mapRow"], mirror: Store["mirror"]): Store {
  const key = `${table}:${userId}`;
  let s = stores.get(key);
  if (s) return s;
  // Troca de usuário: descarta o que sobrou do anterior.
  for (const other of [...stores.values()]) if (other.table === table) teardown(other);
  s = { table, userId, data: [], loading: true, error: null, listeners: new Set(), channel: null, onVisible: null, mapRow, mirror, loadedOnce: false };
  stores.set(key, s);
  startStore(s);
  return s;
}

/** Baixa de novo a tabela (usado após gravações, sem depender só do Realtime). */
export async function refreshCollection(table: string) {
  await Promise.all([...stores.values()].filter((s) => s.table === table).map((s) => fetchStore(s)));
}

/** Chamado ao sair da conta: encerra os canais e apaga os dados da memória. */
export function resetCloudCollections() {
  for (const s of [...stores.values()]) {
    teardown(s);
    s.data = [];
    notify(s);
  }
}

export function useCloudCollection<Row extends object, T extends Entity>({
  table,
  mapRow,
  mirror,
}: CollectionConfig<Row, T>): CollectionResult<T> {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [, force] = useState(0);

  const store = userId
    ? getStore(table, userId, mapRow as Store["mapRow"], mirror as Store["mirror"])
    : null;

  useEffect(() => {
    if (!store) return;
    const l = () => force((n) => n + 1);
    store.listeners.add(l);
    // Pode ter mudado entre o render e o efeito.
    l();
    return () => {
      store.listeners.delete(l);
    };
  }, [store]);

  if (!store) return { data: [], loading: false, error: null };
  return { data: store.data as T[], loading: store.loading, error: store.error };
}
