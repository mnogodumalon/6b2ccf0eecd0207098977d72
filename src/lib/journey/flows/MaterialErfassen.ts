/**
 * useMaterialErfassenFlow — the plumbing of the flow « Material erfassen », generated from the plan.
 *
 * Writes `material` SEVERAL times — one record per entry of `flow.lists.material`; the form is the editor of one entry: asks `menge`, `auftrag`, `bezeichnung`, `einzelpreis`.
 * The hook OWNS: the form(s) with exactly these fields and the plan's required
 * ingredients, one record search per picked field (columns and filter from
 * the plan), and the submit plan with its fixed and derived values. A page
 * that only calls `flow.submit.run()` cannot write a field the plan does not
 * know — there is no way to spell it.
 *
 * YOU decide what a person notices, through the options:
 *   steps     which wizard step asks which field (default: one step per pick,
 *             then one for the typed fields, then "Prüfen" = step 3)
 *   items     how a search hit is displayed per pick (title, subtitle, status …)
 *   initial   prefills for typed fields
 *   messages  the sentence for an empty required field, per field
 *
 *   Lists (several records of one entity per run): `flow.lists.<key>` holds the
 *   entries — `add()` validates the editor form and takes its values as one more
 *   record, `remove(id)`, `edit(id)` (back into the editor), `entries`, `count`.
 *   Render the editor's fields INSIDE <ListEntries list={flow.lists.<key>}> (the
 *   block adds „Hinzufügen“ and the entry list); „Weiter“ on that step takes a
 *   filled editor as one more entry and needs at least one entry.
 *
 *   const flow = useMaterialErfassenFlow({
 *     steps: { auftrag: 1, menge: 2, bezeichnung: 2, einzelpreis: 2 },
 *     items: { auftrag: r => ({ id: r.id, title: fieldText(r, 'titel') }) },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <EntitySelectStep {...flow.picks.auftrag.select} {...flow.pick('auftrag')} />
 *     <ListEntries list={flow.lists.material}><Bound form={flow.forms.material} name="menge" /><Bound form={flow.forms.material} name="bezeichnung" /><Bound form={flow.forms.material} name="einzelpreis" /></ListEntries>
 *     <StepNav onNext={() => flow.validateStep(n)} />
 *     {!flow.submit.done && <SummaryStep forms={flow.formList} submit={flow.submit} />}
 *     {flow.submit.result && <SuccessStep result={flow.submit.result} forms={flow.formList} submit={flow.submit} />}
 *   </IntentWizardShell>
 */
import { replaceRoute, routeHash } from '@/lib/host';
import { useEffect, useRef, useState } from 'react';
import { JOURNEY_RESET_EVENT, readJourneyExtra, writeJourneyExtra } from '@/lib/journey/draft';
import { DOOR_PARENTS, nounOne } from '@/config/plan';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import {
  useStepForm, useJourneySubmit, useRecordSearch,
  fieldText, fieldLookup, fieldLookups, fieldNumber, fieldDate, fieldRef,
  todayIso, nowIso, isEmptyValue, policyFixedValue, withPickPolicy, usePolicyVersion,  type StepForm, type JourneyRecord, type RefContext, type SelectItemLike, type FormValues, type PlanStep, type PlanContext, type SummaryItem,} from '@/lib/journey';
import { servicePort } from '@/services/journeyPort';
import { readOnly } from '@/lib/journey/port';
import { pickHint, whereSentence, type PickWhere } from '@/lib/journey/policy';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel } from '@/lib/journey/rules';

export type MaterialErfassenFieldKey = 'auftrag' | 'bezeichnung' | 'einzelpreis' | 'menge';

export interface MaterialErfassenForms {
  material: StepForm<'material'>;
}

// Alias so the option generics stay readable.
type Key = MaterialErfassenFieldKey;

export interface MaterialErfassenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** How a search hit reads — the card's title/subtitle/status per pick. */
  items?: {
    auftrag?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
  };
  /** A page-side narrowing per pick, on top of the plan's filter (J-3): the
   *  questions of the picked event, the open ones — `r => fieldRef(r, 'veranstaltung') === eventId`.
   *  It may read the page's state: the loaded records are narrowed again on every render. */
  where?: {
    auftrag?: (record: JourneyRecord) => boolean;
  };
  /** The plan's checks BEFORE the write (custom-block spec, step 2: they had no way into the send — the page may
   *  not call useJourneySubmit next to its hook): fresh reads, the sentence that refuses, or null. */
  check?: (ctx: PlanContext) => Promise<string | null | undefined> | string | null | undefined;
}

/** One entry of a list the flow creates several records from (`flow.lists.<key>`). */
export interface ListEntry { id: string; values: FormValues; labels: Record<string, string>; rows: SummaryItem[] }

const DEFAULT_STEPS: Record<string, number> = {"auftrag": 1, "bezeichnung": 2, "einzelpreis": 2, "menge": 2};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const MATERIALERFASSEN_REVIEW_STEP = 3;

function fromPick<T>(pick: { recordOf(id: string): JourneyRecord | undefined }, form: StepForm, field: string, read: (r: JourneyRecord) => T): T | undefined {
  const id = form.get(field);
  const rec = typeof id === 'string' && id ? pick.recordOf(id) : undefined;
  return rec ? read(rec) : undefined;
}
// local calendar day — the ISO-string of a Date is UTC and flips the date in the evening (J-7)
function isoDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Returns T, not Partial<T>: a Record's index signature is already "maybe
// absent", and Partial<Record<string, string>> does not assign to the
// Record<string, string> useStepForm wants (tsc, live 23.09.2026 — eight
// errors, one per hook, caught only in the sandbox build).
function only<T extends Record<string, unknown>>(obj: T | undefined, keys: string[]): T | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out as T;
}

function hasValues(form: StepForm, keys: readonly string[] = form.keys): boolean {
  return keys.some(k => !isEmptyValue(form.values[k]));
}

export function useMaterialErfassenFlow(options: MaterialErfassenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const material = useStepForm('material', {
    fields: ["menge", "auftrag", "bezeichnung", "einzelpreis"],
    steps: only(steps, ["menge", "auftrag", "bezeichnung", "einzelpreis"]) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, ["menge", "auftrag", "bezeichnung", "einzelpreis"]),
    messages: only(options.messages as Record<string, string> | undefined, ["menge", "auftrag", "bezeichnung", "einzelpreis"]),
  });
  const [materialEntries, setMaterialEntries] = useState<ListEntry[]>(() => readJourneyExtra<ListEntry[]>('material-erfassen', 'list:material') ?? []);
  useEffect(() => { writeJourneyExtra('material-erfassen', 'list:material', materialEntries.length ? materialEntries : null); }, [materialEntries]);
  // „Weiter“ without a single entry was refused — the block says so until one is there
  const [materialMissing, setMaterialMissing] = useState(false);
  // the list's step is where its editor is TYPED; a field the editor carries from another step
  // (the order every entry belongs to, picked in step 1) is not an entry of its own and stays across entries
  const materialStep = steps['menge'];
  const materialAsked = (["menge", "auftrag", "bezeichnung", "einzelpreis"] as string[]).filter(k => steps[k] === materialStep);
  const materialCarried = (["menge", "auftrag", "bezeichnung", "einzelpreis"] as string[]).filter(k => steps[k] !== materialStep);
  const forms: MaterialErfassenForms = { material };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [];
  const allForms: StepForm[] = [material];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  const searches = {
    auftrag: useRecordSearch(servicePort, 'auftraege', withPickPolicy('auftrag', {
      searchFields: ["titel"] as never,
      filter: "r.v_status in ['geplant', 'in_arbeit', 'erledigt']",
      where: (r: JourneyRecord) => (["geplant", "in_arbeit", "erledigt"].includes(fieldLookup(r, "status")?.key ?? '')) && (options.where?.auftrag?.(r) ?? true),
      toItem: options.items?.auftrag as never,
      claim: 'material.auftrag',
    })),
  };
  // Whether a pick offers „Neu anlegen“ is the plan's call: off for the record
  // this flow changes, for multi picks, for a catalogue entity and for an
  // entity with its own flow. The page spreads `.select` and writes no `create=`.
  // what the person sees under the search field: the rule that narrows the
  // pick (the owner's, else the plan's) — and the link that changes it
  const hintFor = (key: string, entity: EntityKey, planned: PickWhere | null) => pickHint(key, planned,
    w => whereSentence(w, f => labelOf(entity, f), (f, v) => optionsOf(entity, f).find(o => o.key === String(v))?.label ?? String(v)),
    `#/verwaltung/anwendung?line=intent:material-erfassen:read:${entity}`);
  const picks = {
    auftrag: { ...searches.auftrag, select: { ...searches.auftrag.select, create: false as boolean, hint: hintFor('auftrag', 'auftraege', {"conditions": [{"field": "status", "op": "in", "value": ["geplant", "in_arbeit", "erledigt"]}], "mode": "all"} as PickWhere | null) } },
  };

  // Lists — several records of one entity in one run („ein paar Termine“): the
  // editor form takes one entry at a time, `add()` validates it and puts it on
  // the list, the plan creates one record per entry (02.11.2026: the wish said
  // several, the flow made exactly one and nobody reported the difference)
  const lists = {
    material: {
      entries: materialEntries,
      count: materialEntries.length,
      /** „Weiter“ was pressed without an entry — <ListEntries> shows the sentence. */
      missing: materialMissing,
      label: nounOne('material', entityLabel('material')),
      /** Validates the editor and takes its values as one more `material`; false when a required field is empty. */
      add: (): boolean => {
        if (!material.validate()) return false;
        const rows = material.summary().filter(r => r.value !== '—');
        const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        // the snapshot is taken HERE, never inside the updater: React may run the updater in the
        // next render, after reset() below emptied the editor — and payload() reads the latest
        // values (EF-38), so every entry arrived without its dates (EF-41, Doodle KB 5)
        const values = material.payload();
        const labels = { ...material.labels };
        setMaterialEntries(list => [...list, { id, values, labels, rows }]);
        setMaterialMissing(false);
        // what the editor carries from another step belongs to the next entry too
        material.reset(Object.fromEntries(materialCarried.map(k => [k, material.values[k]])) as FormValues, labels);
        return true;
      },
      remove: (id: string) => setMaterialEntries(list => list.filter(e => e.id !== id)),
      /** Takes an entry back into the editor to change it. */
      edit: (id: string) => {
        const e = materialEntries.find(x => x.id === id);
        if (!e) return;
        setMaterialEntries(list => list.filter(x => x.id !== id));
        material.reset(e.values, e.labels);
      },
    },
  };
  const plan: PlanStep[] = [
    ...materialEntries.map((entry, i) => ({
      key: `material:${entry.id}`, entity: 'material', label: `${nounOne('material', entityLabel('material'))} ${i + 1}`,
      values: (): FormValues => ({
        ...entry.values,
      }),
      // the review lists every entry („1. Termin: …“); „Ändern“ leads back to the list's step
      review: () => entry.rows.map(r => ({ ...r, key: `material:${entry.id}:${r.key}`, label: `${i + 1}. ${r.label}`, step: steps[r.key] })),
    } as PlanStep)),
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'material-erfassen', ...(options.check ? { check: options.check } : {}), onSuccess: (r) => {
    // EF-51: a created or changed parent record keeps its pair of doors in step (made, closed, reopened)
    for (const [k, rec] of Object.entries(r.records)) {
      const ent = plan.find(s => s.key === k)?.entity;
      if (ent && Object.values(DOOR_PARENTS).some(d => d.entity === ent)) void syncDoorsAfterWrite(ent, rec.id, rec.fields);
    }
  } });

  // A typed field the plan prefills from the picked record (`user:from_pick`),
  // still the person's to change: filled once, only while empty (PV-12)
  const prefillFrom = (pickKey: string, rec: JourneyRecord) => {
    void pickKey; void rec;
  };

  // Opened with `?<field>=<value>` for a field this flow asks — a dashboard
  // link that pre-picks the event, a form that hands the question on (J-2):
  // a typed field takes the value while it is empty (a draft wins), a pick
  // loads the record, takes it into the pick and selects it WITH its name.
  // `initial` with a bare record id gets its name the same way.
  const [linkedParams] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? ''));
  useEffect(() => {
    let on = true;
    const coerce = (form: StepForm, key: string, raw: string): unknown => {
      const kind = form.rules[key]?.kind;
      if (kind === 'number') { const n = Number(raw); return Number.isFinite(n) ? n : raw; }
      if (kind === 'bool') return raw === 'true' || raw === '1' || raw === 'ja';
      return raw;
    };
    {
      const cur = forms.material.get('auftrag');
      const fromLink = linkedParams.get('auftrag');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.material.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('auftraege', id).then(rec => {
        if (!on || !rec) return;
        picks.auftrag.adopt(rec);
        const name = picks.auftrag.labelOf(rec.id) ?? rec.id;
        (forms.material.set as (k: string, v: unknown, l?: string) => void)('auftrag', rec.id, name);
        prefillFrom('auftrag', rec);
      }).catch(() => undefined);
    }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: MaterialErfassenFieldKey) => {
    const owner = allForms.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined; recordOf?(id: string): JourneyRecord | undefined }>)[field];
    return {
      selectedId: (typeof owner.get(field) === 'string' ? (owner.get(field) as string) : null) || null,
      // `field as never` collapsed the conditional SetArgs<E, never> to never and
      // no argument was assignable any more (tsc, live 23.09.2026); widen `set`
      // itself instead — the label stays a required third argument.
      onSelect: (id: string) => {
        (owner.set as (k: string, v: unknown, l?: string) => void)(field, id, search?.labelOf(id));
        const rec = search?.recordOf?.(id);
        if (rec) prefillFrom(field, rec);
      },
    };
  };
  /** Props for a multi-record pick step: {...flow.picks.x.select} {...flow.pickMany('x')} */
  const pickMany = (field: MaterialErfassenFieldKey) => {
    const owner = allForms.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined }>)[field];
    return owner.records(field, id => search?.labelOf(id));
  };
  /** Validate every field the wizard asks in step `n` — for StepNav.onNext. */
  const validateStep = (n: number): boolean =>
    formList.every(f => f.validate(f.keys.filter(k => steps[k] === n)))    // the list's step: a filled editor is taken as one more entry; at least one entry is needed. On another
    // step the editor's fields asked THERE are checked like any form's (a pick every entry carries).
    && (materialStep !== n
      ? material.validate(material.keys.filter(k => steps[k] === n))
      : hasValues(material, materialAsked) ? lists.material.add()
      : materialEntries.length > 0 || (material.validate(), setMaterialMissing(true), false));
  // What this hook keeps of ONE journey besides the forms: the records it changes, the list entries.
  // It ends with the journey — on `reset()`, on „Verwerfen“ in the shell, on „Weitere anlegen“ on the
  // success card (the runner tells: JOURNEY_RESET_EVENT). Left behind, the next run changed the record
  // of the last one (24.12.2026).
  const forgetOwn = () => { material.reset(); setMaterialEntries([]); setMaterialMissing(false); };
  const forgetOwnRef = useRef(forgetOwn);
  forgetOwnRef.current = forgetOwn;
  useEffect(() => {
    const heard = (e: Event) => { if ((e as CustomEvent<string | null>).detail === 'material-erfassen') forgetOwnRef.current(); };
    window.addEventListener(JOURNEY_RESET_EVENT, heard);
    return () => window.removeEventListener(JOURNEY_RESET_EVENT, heard);
  }, []);
  const reset = () => { formList.forEach(f => f.reset()); submit.reset(); };

  return {
    slug: 'material-erfassen' as const,
    draftKey: 'material-erfassen' as const,    entity: 'material' as const,
    form: material,
    forms, formList, picks, submit, steps, lists,    reviewStep: MATERIALERFASSEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type MaterialErfassenFlow = ReturnType<typeof useMaterialErfassenFlow>;
