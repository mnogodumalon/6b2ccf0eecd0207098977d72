// Auto-generated. Per-entity form-enhancements config for "Einsätze".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["auftrag", "mitarbeiter", {"row": ["beginn", "ende"]}, "notiz"],
  defaults: {
    'beginn': { kind: 'today', withTime: true },
    'ende': { kind: 'todayOffset', days: 1, withTime: true },
  },
  computed: {
    '_einsatz_dauer_stunden': { kind: 'dateDiff', from: 'beginn', to: 'ende', unit: 'hours' },
    '_einsatz_kosten': { op: 'mul', left: { kind: 'dateDiff', from: 'beginn', to: 'ende', unit: 'hours' }, right: { kind: 'applookup', ownKey: 'mitarbeiter', lookupKey: 'stundensatz' } },
  },
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
