/**
 * Required-field messages — WRITTEN BY THE BUILD AGENT, never by a heuristic.
 *
 * The layer knows two things about an empty required field: that it is
 * required and what its label is. Out of that it can only say „„Anreise" ist
 * ein Pflichtfeld". What the person should do instead („Bitte einen Gast
 * auswählen.") is meaning, and meaning is the agent's: the Phase-2 orchestrator
 * writes one short instruction per required field — what is needed, not why — to
 * `.intents-staging/messages.json`, the integration step validates it against
 * the app metadata and renders it into the block below. Scaffold updates keep
 * the block. Do not edit outside the markers.
 *
 * Every door reads this and nothing else: `useStepForm` (flows and public
 * pages), the generated {Entity}Dialog and the public form's server-error line.
 * A field without a sentence falls back to the label sentence — never to a
 * bare „Dieses Feld ist erforderlich".
 *
 * Required fields per entity (from the base view):
 *   - kunden: kunde_vorname (Vorname), kunde_nachname (Nachname)
 *   - mitarbeiter: mitarbeiter_vorname (Vorname), mitarbeiter_nachname (Nachname)
 *   - auftraege: kunde (Kunde), titel (Titel), art (Art), prioritaet (Priorität), status (Status)
 *   - einsaetze: auftrag (Auftrag), mitarbeiter (Mitarbeiter), beginn (Beginn), ende (Ende)
 *   - material: auftrag (Auftrag), bezeichnung (Bezeichnung), menge (Menge), einzelpreis (Einzelpreis (€))
 *   - rechnungen: auftrag (Auftrag), rechnungsnummer (Rechnungsnummer), rechnungsdatum (Rechnungsdatum), betrag (Betrag (€))
 */
import { t, tx } from '@/i18n';
import { labelOf, type EntityKey } from './rules';

/** The writable fields of each entity — the keys a message may address (generated). */
export interface MessageFields {
  "kunden": "kunde_vorname" | "kunde_nachname" | "firma" | "email" | "telefon" | "strasse" | "hausnummer" | "plz" | "ort";
  "mitarbeiter": "mitarbeiter_vorname" | "mitarbeiter_nachname" | "qualifikation" | "stundensatz";
  "auftraege": "kunde" | "titel" | "beschreibung" | "art" | "prioritaet" | "status" | "einsatzort";
  "einsaetze": "auftrag" | "mitarbeiter" | "beginn" | "ende" | "notiz";
  "material": "auftrag" | "bezeichnung" | "menge" | "einzelpreis";
  "rechnungen": "auftrag" | "rechnungsnummer" | "rechnungsdatum" | "betrag" | "faellig_am" | "bezahlt" | "rechnung_pdf";
}
export type MessageFieldKey<E extends EntityKey> = E extends keyof MessageFields ? MessageFields[E] : never;

export const REQUIRED_MESSAGES: { [E in EntityKey]?: Partial<Record<MessageFieldKey<E>, string>> } = {
  // <custom:messages>
  kunden: { kunde_vorname: "Bitte den Vornamen eingeben.", kunde_nachname: "Bitte den Nachnamen eingeben." },
  mitarbeiter: { mitarbeiter_vorname: "Bitte den Vornamen eingeben.", mitarbeiter_nachname: "Bitte den Nachnamen eingeben." },
  auftraege: { kunde: "Bitte einen Kunden auswählen.", titel: "Bitte einen Titel eingeben.", art: "Bitte die Art des Auftrags wählen.", prioritaet: "Bitte eine Priorität wählen.", status: "Bitte einen Status wählen." },
  einsaetze: { auftrag: "Bitte einen Auftrag auswählen.", mitarbeiter: "Bitte einen Mitarbeiter auswählen.", beginn: "Bitte den Beginn wählen.", ende: "Bitte das Ende wählen." },
  material: { auftrag: "Bitte einen Auftrag auswählen.", bezeichnung: "Bitte eine Bezeichnung eingeben.", menge: "Bitte die Menge eingeben.", einzelpreis: "Bitte den Einzelpreis eingeben." },
  rechnungen: { auftrag: "Bitte einen Auftrag auswählen.", rechnungsnummer: "Bitte die Rechnungsnummer eingeben.", rechnungsdatum: "Bitte das Rechnungsdatum wählen.", betrag: "Bitte den Betrag eingeben." },
  // </custom:messages>
};

/** The sentence shown when `key` of `entity` is required and empty — the
 *  agent's own text (translated at runtime like every page string), else the
 *  label sentence. Call it while rendering, not at module scope. */
export function requiredMessage(entity: EntityKey, key: string): string {
  const own = (REQUIRED_MESSAGES as Record<string, Record<string, string | undefined> | undefined>)[entity]?.[key];
  if (own && own.trim()) return tx(own);
  return t('v_required', { label: labelOf(entity, key) });
}

/** True when the agent wrote a sentence for the field. */
export function hasOwnMessage(entity: EntityKey, key: string): boolean {
  const own = (REQUIRED_MESSAGES as Record<string, Record<string, string | undefined> | undefined>)[entity]?.[key];
  return Boolean(own && own.trim());
}
