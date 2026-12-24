// Auto-generated. Per-entity form-enhancements config for "Rechnungen".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["rechnungsnummer", "auftrag", {"row": ["rechnungsdatum", "faellig_am"], "cols": "1fr 1fr"}, "betrag", "bezahlt"],
  defaults: {
    'rechnungsdatum': { kind: 'today' },
    'faellig_am': { kind: 'todayOffset', days: 14 },
    'bezahlt': { kind: 'literal', value: false },
  },
  computed: {},
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
