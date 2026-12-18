import { supabase, isCloudConfigured } from "./supabaseClient";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export function isPushConfigured(): boolean {
  return Boolean(VAPID_PUBLIC_KEY) && isCloudConfigured && "PushManager" in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Registra este aparelho para receber push do servidor (funciona com o app
 * fechado). Seguro chamar várias vezes: o endpoint é único e é atualizado.
 */
export async function ensurePushSubscription(): Promise<boolean> {
  try {
    if (!isPushConfigured() || Notification.permission !== "granted") return false;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return false;

    const registration = await navigator.serviceWorker.ready;
    let sub = await registration.pushManager.getSubscription();
    if (!sub) {
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY!),
      });
    }
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;

    const { error } = await supabase.from("push_subscriptions").upsert(
      { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_id: data.session.user.id },
      { onConflict: "endpoint" },
    );
    if (error) throw error;
    return true;
  } catch (err) {
    console.error("Falha ao registrar push", err);
    return false;
  }
}
