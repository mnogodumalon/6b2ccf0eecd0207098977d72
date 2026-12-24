import { lookupLabel } from '@/i18n';

// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
/** A raw record URL (applookup reference). NEVER render this directly
 *  in JSX — it is a URL, not a display value. Show the enriched `*Name`
 *  field or resolve it via the entity map instead. Assignable to/from
 *  string everywhere; the `& {}` keeps the alias NAME visible in tsc
 *  error messages (a plain primitive alias gets normalized away). */
export type RecordUrl = string & {};
export type GeoLocation = { lat: number; long: number; info?: string };
/** A geo value as the REST API takes it on WRITE: `info` is required there
 *  (400 illegal_field_value "must contain the key 'info'" without it). A point
 *  nobody named — the device's position, a map click — is named by its
 *  coordinates. Every write path calls this (service, public client); anything
 *  that is not a point passes through untouched. */
export function geoForWire(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const g = v as { lat?: unknown; long?: unknown; info?: unknown };
  if (typeof g.lat !== 'number' || typeof g.long !== 'number') return v;
  if (typeof g.info === 'string' && g.info.trim()) return v;
  return { ...g, info: `${g.lat.toFixed(5)}, ${g.long.toFixed(5)}` };
}

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Kunden {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    kunde_vorname?: string;
    kunde_nachname?: string;
    firma?: string;
    email?: string;
    telefon?: string;
    strasse?: string;
    hausnummer?: string;
    plz?: string;
    ort?: string;
  };
}

export interface Mitarbeiter {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    mitarbeiter_vorname?: string;
    mitarbeiter_nachname?: string;
    qualifikation?: string;
    stundensatz?: number;
  };
}

export interface Auftraege {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    kunde?: RecordUrl; // applookup -> URL zu 'Kunden' Record
    titel?: string;
    beschreibung?: string;
    art?: LookupValue;
    prioritaet?: LookupValue;
    status?: LookupValue;
    einsatzort?: GeoLocation; // { lat, long, info }
  };
}

export interface Einsaetze {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    auftrag?: RecordUrl; // applookup -> URL zu 'Auftraege' Record
    mitarbeiter?: RecordUrl; // applookup -> URL zu 'Mitarbeiter' Record
    beginn?: string; // Format: YYYY-MM-DD oder ISO String
    ende?: string; // Format: YYYY-MM-DD oder ISO String
    notiz?: string;
  };
}

export interface Material {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    auftrag?: RecordUrl; // applookup -> URL zu 'Auftraege' Record
    bezeichnung?: string;
    menge?: number;
    einzelpreis?: number;
  };
}

export interface Rechnungen {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    auftrag?: RecordUrl; // applookup -> URL zu 'Auftraege' Record
    rechnungsnummer?: string;
    rechnungsdatum?: string; // Format: YYYY-MM-DD oder ISO String
    betrag?: number;
    faellig_am?: string; // Format: YYYY-MM-DD oder ISO String
    bezahlt?: boolean;
    rechnung_pdf?: string;
  };
}

export const APP_IDS = {
  KUNDEN: '6b2cceeccfb353e003e9401e',
  MITARBEITER: '6b2ccef036eaf49b5c9a3870',
  AUFTRAEGE: '6b2ccef014aade96bc9e7ad7',
  EINSAETZE: '6b2ccef19ebb4b637a51fb11',
  MATERIAL: '6b2ccef201bac8b28728c83f',
  RECHNUNGEN: '6b2ccef2361b9d5375b4c1aa',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'auftraege': {
    art: [{ key: "reparatur", get label() { return lookupLabel('auftraege', 'art', "reparatur") ?? "Reparatur"; } }, { key: "installation", get label() { return lookupLabel('auftraege', 'art', "installation") ?? "Installation"; } }, { key: "wartung", get label() { return lookupLabel('auftraege', 'art', "wartung") ?? "Wartung"; } }],
    prioritaet: [{ key: "niedrig", get label() { return lookupLabel('auftraege', 'prioritaet', "niedrig") ?? "niedrig"; } }, { key: "normal", get label() { return lookupLabel('auftraege', 'prioritaet', "normal") ?? "normal"; } }, { key: "hoch", get label() { return lookupLabel('auftraege', 'prioritaet', "hoch") ?? "hoch"; } }],
    status: [{ key: "neu", get label() { return lookupLabel('auftraege', 'status', "neu") ?? "neu"; } }, { key: "geplant", get label() { return lookupLabel('auftraege', 'status', "geplant") ?? "geplant"; } }, { key: "in_arbeit", get label() { return lookupLabel('auftraege', 'status', "in_arbeit") ?? "in Arbeit"; } }, { key: "erledigt", get label() { return lookupLabel('auftraege', 'status', "erledigt") ?? "erledigt"; } }, { key: "abgerechnet", get label() { return lookupLabel('auftraege', 'status', "abgerechnet") ?? "abgerechnet"; } }],
  },
};

// Optimistic LookupValue writes: never re-type a label — resolve the schema
// option instead (its label is a locale-aware getter; falls back to the key).
// WRONG: status: { key: 'offen', label: 'Offen' }   (frozen in one language)
// RIGHT: status: lookupOption('<appKey>', 'status', 'offen')
export function lookupOption(app: string, field: string, key: string): LookupValue {
  return LOOKUP_OPTIONS[app]?.[field]?.find(o => o.key === key) ?? { key, label: key };
}

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'kunden': {
    'kunde_vorname': 'string/text',
    'kunde_nachname': 'string/text',
    'firma': 'string/text',
    'email': 'string/email',
    'telefon': 'string/tel',
    'strasse': 'string/text',
    'hausnummer': 'string/text',
    'plz': 'string/text',
    'ort': 'string/text',
  },
  'mitarbeiter': {
    'mitarbeiter_vorname': 'string/text',
    'mitarbeiter_nachname': 'string/text',
    'qualifikation': 'string/text',
    'stundensatz': 'number',
  },
  'auftraege': {
    'kunde': 'applookup/select',
    'titel': 'string/text',
    'beschreibung': 'string/textarea',
    'art': 'lookup/radio',
    'prioritaet': 'lookup/radio',
    'status': 'lookup/select',
    'einsatzort': 'geo',
  },
  'einsaetze': {
    'auftrag': 'applookup/select',
    'mitarbeiter': 'applookup/select',
    'beginn': 'date/datetimeminute',
    'ende': 'date/datetimeminute',
    'notiz': 'string/textarea',
  },
  'material': {
    'auftrag': 'applookup/select',
    'bezeichnung': 'string/text',
    'menge': 'number',
    'einzelpreis': 'number',
  },
  'rechnungen': {
    'auftrag': 'applookup/select',
    'rechnungsnummer': 'string/text',
    'rechnungsdatum': 'date/date',
    'betrag': 'number',
    'faellig_am': 'date/date',
    'bezahlt': 'bool',
    'rechnung_pdf': 'file',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
  'auftraege': [
    { field: 'auftrag', entity: 'einsaetze' },
    { field: 'auftrag', entity: 'material' },
    { field: 'auftrag', entity: 'rechnungen' },
  ],
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateKunden = StripLookup<Kunden['fields']>;
export type CreateMitarbeiter = StripLookup<Mitarbeiter['fields']>;
export type CreateAuftraege = StripLookup<Auftraege['fields']>;
export type CreateEinsaetze = StripLookup<Einsaetze['fields']>;
export type CreateMaterial = StripLookup<Material['fields']>;
export type CreateRechnungen = StripLookup<Rechnungen['fields']>;