/**
 * useEinsatzPlanenFlow — the plumbing of the flow « Einsatz planen », generated from the plan.
 *
 * Writes `einsaetze`: asks `ende`, `notiz`, `beginn`, `auftrag`, `mitarbeiter`.
Changes `auftraege`: the record to change is picked (`flow.pick('auftraege')`), the form is prefilled with its values; ; sets `status` itself.
 * The hook OWNS: the form(s) with exactly these fields and the plan's required
 * ingredients, one record search per picked field (columns and filter from
 * the plan), and the submit plan with its fixed and derived values. A page
 * that only calls `flow.submit.run()` cannot write a field the plan does not
 * know — there is no way to spell it.
 *
 * YOU decide what a person notices, through the options:
 *   steps     which wizard step asks which field (default: one step per pick,
 *             then one for the typed fields, then "Prüfen" = step 5)
 *   items     how a search hit is displayed per pick (title, subtitle, status …)
 *   initial   prefills for typed fields
 *   messages  the sentence for an empty required field, per field
 *
 *   const flow = useEinsatzPlanenFlow({
 *     steps: { auftraege: 1, auftrag: 2, mitarbeiter: 3, ende: 4, notiz: 4, beginn: 4 },
 *     items: { auftrag: r => ({ id: r.id, title: fieldText(r, 'titel') }) },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <EntitySelectStep {...flow.picks.auftrag.select} {...flow.pick('auftrag')} />
 *     <EntitySelectStep {...flow.picks.mitarbeiter.select} {...flow.pick('mitarbeiter')} />
 *     // the record this flow changes: <EntitySelectStep {...flow.picks.auftraege.select} {...flow.pick('auftraege')} />
 *     <Bound form={flow.forms.einsaetze} name="ende" />
 *     <Bound form={flow.forms.einsaetze} name="notiz" />
 *     <Bound form={flow.forms.einsaetze} name="beginn" />
 *     <StepNav onNext={() => flow.validateStep(n)} />
 *     {!flow.submit.done && <SummaryStep forms={flow.formList} submit={flow.submit} />}
 *     {flow.submit.result && <SuccessStep result={flow.submit.result} forms={flow.formList} submit={flow.submit} undo={flow.undo} />}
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
import { requestWizardStep } from '@/lib/journey/useStepForm';
import { reportReadFailure } from '@/lib/journey/readFailures';
import { pickHint, whereSentence, type PickWhere } from '@/lib/journey/policy';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel } from '@/lib/journey/rules';

export type EinsatzPlanenFieldKey = 'auftraege' | 'auftrag' | 'beginn' | 'ende' | 'mitarbeiter' | 'notiz';

export interface EinsatzPlanenForms {
  einsaetze: StepForm<'einsaetze'>;
  auftraege: StepForm<'auftraege'>;
}

// Alias so the option generics stay readable.
type Key = EinsatzPlanenFieldKey;

export interface EinsatzPlanenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** How a search hit reads — the card's title/subtitle/status per pick. */
  items?: {
    auftrag?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    mitarbeiter?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    auftraege?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
  };
  /** A page-side narrowing per pick, on top of the plan's filter (J-3): the
   *  questions of the picked event, the open ones — `r => fieldRef(r, 'veranstaltung') === eventId`.
   *  It may read the page's state: the loaded records are narrowed again on every render. */
  where?: {
    auftrag?: (record: JourneyRecord) => boolean;
    mitarbeiter?: (record: JourneyRecord) => boolean;
    auftraege?: (record: JourneyRecord) => boolean;
  };
  /** The plan's checks BEFORE the write (custom-block spec, step 2: they had no way into the send — the page may
   *  not call useJourneySubmit next to its hook): fresh reads, the sentence that refuses, or null. */
  check?: (ctx: PlanContext) => Promise<string | null | undefined> | string | null | undefined;
}

const DEFAULT_STEPS: Record<string, number> = {"auftraege": 1, "auftrag": 2, "beginn": 4, "ende": 4, "mitarbeiter": 3, "notiz": 4};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const EINSATZPLANEN_REVIEW_STEP = 5;
// a label of the plan in the page's language
function labelIn(m: Record<string, string>): string {
  const l = (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'de';
  return m[l.slice(0, 2)] ?? m.de ?? Object.values(m)[0] ?? '';
}
// the counter-action (plan: undo) — what puts the changed record back
const UNDO_SETS: Record<string, unknown> = {"status": "neu"};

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
// The picked record as `?record=<id>` in the address — a reload or a shared
// address opens the flow on the same record (J-8). replaceState: no navigation.
function mirrorRecordParam(id: string | null): void {
  try {
    const [base, query = ''] = routeHash().split('?');
    const q = new URLSearchParams(query);
    if (id) q.set('record', id); else q.delete('record');
    const qs = q.toString();
    replaceRoute(`${base.slice(1)}${qs ? `?${qs}` : ''}`);
  } catch {
    /* ignore */
  }
}

export function useEinsatzPlanenFlow(options: EinsatzPlanenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const [auftraegeTargetId, setAuftraegeTargetId] = useState<string | null>(null);
  const einsaetze = useStepForm('einsaetze', {
    fields: ["ende", "notiz", "beginn", "auftrag", "mitarbeiter"],
    steps: only(steps, ["ende", "notiz", "beginn", "auftrag", "mitarbeiter"]) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, ["ende", "notiz", "beginn", "auftrag", "mitarbeiter"]),
    messages: only(options.messages as Record<string, string> | undefined, ["ende", "notiz", "beginn", "auftrag", "mitarbeiter"]),
  });
  const auftraege = useStepForm('auftraege', {
    fields: [],
    steps: only(steps, []) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, []),
    messages: only(options.messages as Record<string, string> | undefined, []),
  });
  const forms: EinsatzPlanenForms = { einsaetze, auftraege };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [einsaetze, auftraege];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  const searches = {
    auftrag: useRecordSearch(servicePort, 'auftraege', withPickPolicy('auftrag', {
      searchFields: ["titel"] as never,
      filter: "r.v_status in ['neu', 'geplant']",
      where: (r: JourneyRecord) => (["neu", "geplant"].includes(fieldLookup(r, "status")?.key ?? '')) && (options.where?.auftrag?.(r) ?? true),
      toItem: options.items?.auftrag as never,
      claim: 'einsaetze.auftrag',
    })),
    mitarbeiter: useRecordSearch(servicePort, 'mitarbeiter', withPickPolicy('mitarbeiter', {
      searchFields: ["mitarbeiter_vorname", "mitarbeiter_nachname", "qualifikation"] as never,
      where: options.where?.mitarbeiter,
      toItem: options.items?.mitarbeiter as never,
      claim: 'einsaetze.mitarbeiter',
    })),
    auftraege: useRecordSearch(servicePort, 'auftraege', withPickPolicy('auftraege', {
      searchFields: ["titel"] as never,
      filter: "r.v_status in ['neu', 'geplant']",
      where: (r: JourneyRecord) => (["neu", "geplant"].includes(fieldLookup(r, "status")?.key ?? '')) && (options.where?.auftraege?.(r) ?? true),
      toItem: options.items?.auftraege as never,
      includeTaken: true,
    })),
  };
  // Whether a pick offers „Neu anlegen“ is the plan's call: off for the record
  // this flow changes, for multi picks, for a catalogue entity and for an
  // entity with its own flow. The page spreads `.select` and writes no `create=`.
  // what the person sees under the search field: the rule that narrows the
  // pick (the owner's, else the plan's) — and the link that changes it
  const hintFor = (key: string, entity: EntityKey, planned: PickWhere | null) => pickHint(key, planned,
    w => whereSentence(w, f => labelOf(entity, f), (f, v) => optionsOf(entity, f).find(o => o.key === String(v))?.label ?? String(v)),
    `#/verwaltung/anwendung?line=intent:einsatz-planen:read:${entity}`);
  // a fixed value the flow sets itself, as a review row with the link that changes it
  const setting = (entity: EntityKey, field: string, value: unknown): SummaryItem => ({
    key: `setting:${entity}.${field}`, label: labelOf(entity, field),
    value: optionsOf(entity, field).find(o => o.key === String(value))?.label ?? String(value ?? ''),
    href: `#/verwaltung/anwendung?line=intent:einsatz-planen:write:${entity}.${field}`,
  });
  const picks = {
    auftrag: { ...searches.auftrag, select: { ...searches.auftrag.select, create: false as boolean, hint: hintFor('auftrag', 'auftraege', {"conditions": [{"field": "status", "op": "in", "value": ["neu", "geplant"]}], "mode": "all"} as PickWhere | null) } },
    mitarbeiter: { ...searches.mitarbeiter, select: { ...searches.mitarbeiter.select, create: false as boolean, hint: hintFor('mitarbeiter', 'mitarbeiter', null as PickWhere | null) } },
    auftraege: { ...searches.auftraege, select: { ...searches.auftraege.select, create: false as boolean, hint: hintFor('auftraege', 'auftraege', {"conditions": [{"field": "status", "op": "in", "value": ["neu", "geplant"]}], "mode": "all"} as PickWhere | null) } },
  };

  const plan: PlanStep[] = [
    {
      key: 'einsaetze', entity: 'einsaetze', form: einsaetze, label: nounOne('einsaetze', entityLabel('einsaetze')), primary: true,    },
    {
      key: 'auftraege', entity: 'auftraege', form: auftraege, label: nounOne('auftraege', entityLabel('auftraege')),
      updates: () => auftraegeTargetId ?? undefined,
      // the review names the record this step changes; "Ändern" leads back to its pick
      target: () => auftraegeTargetId
        ? { key: 'target:auftraege', label: nounOne('auftraege', entityLabel('auftraege')), value: picks.auftraege.labelOf(auftraegeTargetId) ?? auftraegeTargetId, step: steps.auftraege }
        : undefined,
      values: (): FormValues => ({
        status: policyFixedValue('auftraege', 'status') ?? "geplant",
      }),

      // the review shows what this step sets itself — changeable on „Deine Anwendung“, not here
      settings: () => [setting('auftraege', 'status', policyFixedValue('auftraege', 'status') ?? "geplant")],
    },
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'einsatz-planen', ...(options.check ? { check: options.check } : {}), onSuccess: (r) => {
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
    { const v = linkedParams.get('ende'); if (v !== null && isEmptyValue(einsaetze.get('ende'))) (einsaetze.set as (k: string, v: unknown) => void)('ende', coerce(einsaetze, 'ende', v)); }
    { const v = linkedParams.get('notiz'); if (v !== null && isEmptyValue(einsaetze.get('notiz'))) (einsaetze.set as (k: string, v: unknown) => void)('notiz', coerce(einsaetze, 'notiz', v)); }
    { const v = linkedParams.get('beginn'); if (v !== null && isEmptyValue(einsaetze.get('beginn'))) (einsaetze.set as (k: string, v: unknown) => void)('beginn', coerce(einsaetze, 'beginn', v)); }
    {
      const cur = forms.einsaetze.get('auftrag');
      const fromLink = linkedParams.get('auftrag');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.einsaetze.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('auftraege', id).then(rec => {
        if (!on || !rec) return;
        picks.auftrag.adopt(rec);
        const name = picks.auftrag.labelOf(rec.id) ?? rec.id;
        (forms.einsaetze.set as (k: string, v: unknown, l?: string) => void)('auftrag', rec.id, name);
        prefillFrom('auftrag', rec);
      }).catch(() => undefined);
    }
    {
      const cur = forms.einsaetze.get('mitarbeiter');
      const fromLink = linkedParams.get('mitarbeiter');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.einsaetze.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('mitarbeiter', id).then(rec => {
        if (!on || !rec) return;
        picks.mitarbeiter.adopt(rec);
        const name = picks.mitarbeiter.labelOf(rec.id) ?? rec.id;
        (forms.einsaetze.set as (k: string, v: unknown, l?: string) => void)('mitarbeiter', rec.id, name);
        prefillFrom('mitarbeiter', rec);
      }).catch(() => undefined);
    }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** The record(s) this flow CHANGES: picked through {...flow.picks.<entity>.select} {...flow.pick('<entity>')};
   *  picking prefills the form with the record's current values, and the plan step updates that record. */
  const targets = {
    auftraege: {
      selectedId: auftraegeTargetId,
      onSelect: (id: string) => {
        setAuftraegeTargetId(id);
        const rec = picks.auftraege.recordOf(id);
        if (rec) auftraege.reset({ });
        // survives a reload: in the draft's side data, and as `?record=` in the address (J-8)
        writeJourneyExtra('einsatz-planen', 'target:auftraege', id);
        mirrorRecordParam(id);
      },
      get record(): JourneyRecord | undefined { return auftraegeTargetId ? picks.auftraege.recordOf(auftraegeTargetId) : undefined; },
    },
  };
  // Opened for one record — `#/intents/einsatz-planen?record=<id>`, the dashboard's
  // flowActionFor(): that record is the one to change. Loaded, taken into the
  // pick and selected — when this flow may change it at all (the pick's rule).
  // After a reload the pick comes back the same way: from the address, else
  // from the draft's side data (J-8).
  const [linkedId] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? '').get('record')
    ?? readJourneyExtra<string>('einsatz-planen', 'target:auftraege'));
  useEffect(() => {
    if (!linkedId) return;
    let on = true;
    void servicePort.get('auftraege', linkedId).then(rec => {
      if (!on || !rec || !((r: JourneyRecord) => ["neu", "geplant"].includes(fieldLookup(r, "status")?.key ?? ''))(rec)) return;
      reportReadFailure('einsatz-planen:linked', null);
      picks.auftraege.adopt(rec);
      targets.auftraege.onSelect(rec.id);
      // the link named the record — start after the steps that pick it, without the start screen
      const after = Math.max(...Object.keys(targets).map(k => steps[k] ?? 1)) + 1;
      if (new URLSearchParams(routeHash().split('?')[1] ?? '').get('record') === linkedId) requestWizardStep(after);
    }).catch(() => { if (on) reportReadFailure('einsatz-planen:linked', 'auftraege'); });
    return () => { on = false; reportReadFailure('einsatz-planen:linked', null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, [linkedId]);
  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: EinsatzPlanenFieldKey) => {
    if (field in targets) {
      const t = targets[field as keyof typeof targets];
      return { selectedId: t.selectedId, onSelect: t.onSelect };
    }
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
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
  const pickMany = (field: EinsatzPlanenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined }>)[field];
    return owner.records(field, id => search?.labelOf(id));
  };
  /** Validate every field the wizard asks in step `n` — for StepNav.onNext. */
  const validateStep = (n: number): boolean =>
    formList.every(f => f.validate(f.keys.filter(k => steps[k] === n)))    && Object.entries(targets).every(([k, t]) => steps[k] !== n || !!t.selectedId);
  // What this hook keeps of ONE journey besides the forms: the records it changes, the list entries.
  // It ends with the journey — on `reset()`, on „Verwerfen“ in the shell, on „Weitere anlegen“ on the
  // success card (the runner tells: JOURNEY_RESET_EVENT). Left behind, the next run changed the record
  // of the last one (24.12.2026).
  const forgetOwn = () => { setAuftraegeTargetId(null); writeJourneyExtra('einsatz-planen', 'target:auftraege', null); mirrorRecordParam(null); };
  const forgetOwnRef = useRef(forgetOwn);
  forgetOwnRef.current = forgetOwn;
  useEffect(() => {
    const heard = (e: Event) => { if ((e as CustomEvent<string | null>).detail === 'einsatz-planen') forgetOwnRef.current(); };
    window.addEventListener(JOURNEY_RESET_EVENT, heard);
    return () => window.removeEventListener(JOURNEY_RESET_EVENT, heard);
  }, []);
  const reset = () => { formList.forEach(f => f.reset()); submit.reset(); };

  /** The counter-action of the changed record — `undo={flow.undo}` on <SuccessStep> (PV-15). */
  const flowUndo = auftraegeTargetId
    ? { label: labelIn({"de": "Planung zur\u00fccknehmen", "en": "Withdraw scheduling"}), run: async () => {
        const id = auftraegeTargetId;
        await servicePort.update('auftraege', id, UNDO_SETS);
        // the way back is a write like any other: the record's doors follow (a reopened record
        // takes submissions again, EF-58) and the overview re-reads
        if (Object.values(DOOR_PARENTS).some(d => d.entity === 'auftraege')) await syncDoorsAfterWrite('auftraege', id, UNDO_SETS);
        window.dispatchEvent(new CustomEvent('assistant:data-changed'));
      } }
    : undefined;
  return {
    slug: 'einsatz-planen' as const,
    draftKey: 'einsatz-planen' as const,    undo: flowUndo,    entity: 'einsaetze' as const,
    form: einsaetze,
    forms, formList, picks, submit, steps, targets,    reviewStep: EINSATZPLANEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type EinsatzPlanenFlow = ReturnType<typeof useEinsatzPlanenFlow>;
