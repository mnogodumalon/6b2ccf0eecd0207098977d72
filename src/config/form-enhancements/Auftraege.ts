// Auto-generated. Per-entity form-enhancements config for "Aufträge".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["titel", "kunde", {"row": ["art", "prioritaet"], "cols": "1fr 1fr"}, "status", "beschreibung"],
  defaults: {
    'status': { kind: 'lookup', key: 'neu', label: 'neu' },
    'prioritaet': { kind: 'lookup', key: 'normal', label: 'normal' },
  },
  computed: {},
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
