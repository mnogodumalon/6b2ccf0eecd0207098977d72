import type { Auftraege, Einsaetze, Material, Rechnungen } from './app';

export type EnrichedAuftraege = Auftraege & {
  kundeName: string;
};

export type EnrichedEinsaetze = Einsaetze & {
  auftragName: string;
  mitarbeiterName: string;
};

export type EnrichedMaterial = Material & {
  auftragName: string;
};

export type EnrichedRechnungen = Rechnungen & {
  auftragName: string;
};
