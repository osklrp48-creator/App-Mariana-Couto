// Edge Function: envia os lembretes de consulta (1h e 30 min antes) por Web Push.
// É chamada a cada minuto pelo pg_cron (veja supabase/PUSH.md).
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { buildMessage, findDueReminders, type ApptRow } from "./logic.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY")!;
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:contato@example.com";
const CRON_SECRET = Deno.env.get("CRON_SECRET")!;

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (!CRON_SECRET || req.headers.get("x-cron-secret") !== CRON_SECRET) {
    return new Response("unauthorized", { status: 401 });
  }

  const { data: rows, error } = await supabase
    .from("appointments")
    .select("id,user_id,patient_id,date,time,notified_60,notified_30")
    .eq("status", "Agendado")
    .or("notified_60.eq.false,notified_30.eq.false")
    .gte("date", new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10));

  if (error) return new Response(`db error: ${error.message}`, { status: 500 });

  const due = findDueReminders((rows ?? []) as ApptRow[], Date.now());
  let sent = 0;

  for (const d of due) {
    const [{ data: patient }, { data: subs }] = await Promise.all([
      supabase.from("patients").select("name").eq("id", d.patientId).eq("user_id", d.userId).maybeSingle(),
      supabase.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", d.userId),
    ]);
    if (!subs || subs.length === 0) continue; // sem aparelho registrado: não marca como enviado

    const msg = buildMessage(d.kind, patient?.name ?? "paciente", d.time);
    const payload = JSON.stringify({
      ...msg,
      tag: `appt-${d.appointmentId}-${d.kind}`,
      appointmentId: d.appointmentId,
    });

    let delivered = false;
    for (const s of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 20 * 60, urgency: "high" },
        );
        delivered = true;
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", s.id); // aparelho não existe mais
        } else {
          console.error("falha no push", status, (err as Error).message);
        }
      }
    }

    if (delivered) {
      await supabase
        .from("appointments")
        .update(d.kind === 60 ? { notified_60: true } : { notified_30: true })
        .eq("id", d.appointmentId);
    }
  }

  return Response.json({ checked: rows?.length ?? 0, due: due.length, sent });
});
