import { useState } from "react";
import type { Appointment, Patient } from "../db/types";
import { telUrl, whatsappNumber } from "../lib/contact";
import { PhoneIcon, RouteIcon, WhatsAppIcon } from "./icons";
import { RouteSheet, WhatsAppSheet } from "./ContactSheets";

/** Ligar / WhatsApp / Rota para uma consulta. */
export function ContactRow({ patient, appointment }: { patient?: Patient; appointment: Appointment }) {
  const [wa, setWa] = useState(false);
  const [route, setRoute] = useState(false);
  if (!patient) return null;
  const tel = telUrl(patient.phone);
  return (
    <>
      <div className="contact-row">
        {tel ? (
          <a className="act-btn" href={tel}>
            <PhoneIcon width={16} height={16} /> Ligar
          </a>
        ) : (
          <button className="act-btn" disabled>
            <PhoneIcon width={16} height={16} /> Ligar
          </button>
        )}
        <button className="act-btn wa" disabled={!whatsappNumber(patient.phone)} onClick={() => setWa(true)}>
          <WhatsAppIcon width={16} height={16} /> WhatsApp
        </button>
        <button className="act-btn" onClick={() => setRoute(true)}>
          <RouteIcon width={16} height={16} /> Rota
        </button>
      </div>
      {wa && <WhatsAppSheet patient={patient} appointment={appointment} onClose={() => setWa(false)} />}
      {route && <RouteSheet patient={patient} onClose={() => setRoute(false)} />}
    </>
  );
}
