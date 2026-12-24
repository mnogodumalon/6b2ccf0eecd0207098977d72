import type { EnrichedAuftraege, EnrichedEinsaetze, EnrichedMaterial, EnrichedRechnungen } from '@/types/enriched';
import type { Auftraege, Einsaetze, Kunden, Material, Mitarbeiter, Rechnungen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface AuftraegeMaps {
  kundenMap: Map<string, Kunden>;
}

export function enrichAuftraege(
  auftraege: Auftraege[],
  maps: AuftraegeMaps
): EnrichedAuftraege[] {
  return auftraege.map(r => ({
    ...r,
    kundeName: resolveDisplay(r.fields.kunde, maps.kundenMap, 'kunde_vorname'),
  }));
}

interface EinsaetzeMaps {
  auftraegeMap: Map<string, Auftraege>;
  mitarbeiterMap: Map<string, Mitarbeiter>;
}

export function enrichEinsaetze(
  einsaetze: Einsaetze[],
  maps: EinsaetzeMaps
): EnrichedEinsaetze[] {
  return einsaetze.map(r => ({
    ...r,
    auftragName: resolveDisplay(r.fields.auftrag, maps.auftraegeMap, 'titel'),
    mitarbeiterName: resolveDisplay(r.fields.mitarbeiter, maps.mitarbeiterMap, 'mitarbeiter_vorname'),
  }));
}

interface MaterialMaps {
  auftraegeMap: Map<string, Auftraege>;
}

export function enrichMaterial(
  material: Material[],
  maps: MaterialMaps
): EnrichedMaterial[] {
  return material.map(r => ({
    ...r,
    auftragName: resolveDisplay(r.fields.auftrag, maps.auftraegeMap, 'titel'),
  }));
}

interface RechnungenMaps {
  auftraegeMap: Map<string, Auftraege>;
}

export function enrichRechnungen(
  rechnungen: Rechnungen[],
  maps: RechnungenMaps
): EnrichedRechnungen[] {
  return rechnungen.map(r => ({
    ...r,
    auftragName: resolveDisplay(r.fields.auftrag, maps.auftraegeMap, 'titel'),
  }));
}
