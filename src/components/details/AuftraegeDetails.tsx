import type { Auftraege, Kunden, Einsaetze, Material, Rechnungen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { MapRouteLinks } from '@/components/widgets/MapWidget';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface AuftraegeDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Auftraege;
  /** N:1-Ziel „Kunden": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  kundenList: Kunden[];
  /** Klick auf die Kunden-Relation → overlay.push auf dessen Detail. */
  onOpenKunden?: (record: Kunden) => void;
  /** 1:N „Einsätze" (auftrag): VOLLE Liste — der Block filtert auf diesen Record. */
  einsaetzeList: Einsaetze[];
  /** Zeilen-Klick → overlay.push auf das Einsaetze-Detail (nie der Edit-Dialog). */
  onOpenEinsaetze: (record: Einsaetze) => void;
  /** Kontextuelles „+": öffnet den Einsaetze-Dialog mit diesem Record vorgesetzt. */
  onAddEinsaetze?: () => void;
  /** 1:N „Material" (auftrag): VOLLE Liste — der Block filtert auf diesen Record. */
  materialList: Material[];
  /** Zeilen-Klick → overlay.push auf das Material-Detail (nie der Edit-Dialog). */
  onOpenMaterial: (record: Material) => void;
  /** Kontextuelles „+": öffnet den Material-Dialog mit diesem Record vorgesetzt. */
  onAddMaterial?: () => void;
  /** 1:N „Rechnungen" (auftrag): VOLLE Liste — der Block filtert auf diesen Record. */
  rechnungenList: Rechnungen[];
  /** Zeilen-Klick → overlay.push auf das Rechnungen-Detail (nie der Edit-Dialog). */
  onOpenRechnungen: (record: Rechnungen) => void;
  /** Kontextuelles „+": öffnet den Rechnungen-Dialog mit diesem Record vorgesetzt. */
  onAddRechnungen?: () => void;
}

export function AuftraegeDetails({
  record,
  kundenList,
  onOpenKunden,
  einsaetzeList,
  onOpenEinsaetze,
  onAddEinsaetze,
  materialList,
  onOpenMaterial,
  onAddMaterial,
  rechnungenList,
  onOpenRechnungen,
  onAddRechnungen,
}: AuftraegeDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const kundeTarget = kundenList.find(r => r.record_id === extractRecordId(record.fields.kunde));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('auftraege', 'titel')} value={record.fields.titel} format="text" />
        <RecordField label={fieldLabel('auftraege', 'beschreibung')} value={record.fields.beschreibung} format="longtext" className="md:col-span-2" />
        <RecordField label={fieldLabel('auftraege', 'art')} value={record.fields.art} format="pill" />
        <RecordField label={fieldLabel('auftraege', 'prioritaet')} value={record.fields.prioritaet} format="pill" />
        <RecordField label={fieldLabel('auftraege', 'status')} value={record.fields.status} format="pill" />
        <RecordField label={fieldLabel('auftraege', 'einsatzort')}>
          {record.fields.einsatzort ? (
            <div className="space-y-1">
              <div>{record.fields.einsatzort.info ?? `${record.fields.einsatzort.lat}, ${record.fields.einsatzort.long}`}</div>
              {/* Directions links — the map popup is hover-fleeting; the overlay
                  is the only mobile-reachable place for navigation. */}
              <MapRouteLinks lat={record.fields.einsatzort.lat} long={record.fields.einsatzort.long} />
            </div>
          ) : '—'}
        </RecordField>
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={1}>
        <RecordRelation
          label={fieldLabel('auftraege', 'kunde')}
          name={kundeTarget ? (displayNameOf('kunden', kundeTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[kundeTarget?.fields.email, kundeTarget?.fields.telefon].filter(Boolean).join(' · ') || undefined}
          onClick={kundeTarget && onOpenKunden ? () => onOpenKunden!(kundeTarget!) : undefined}
        />
      </RecordSection>

      <SatelliteSection
        title={appLabel('einsaetze')}
        items={einsaetzeList.filter(r => extractRecordId(r.fields.auftrag) === record.record_id)}
        map={r => ({ name: displayNameOf('einsaetze', r.fields as Record<string, unknown>) || appLabel('einsaetze'), meta: displayPart(r.fields.beginn) })}
        onOpen={onOpenEinsaetze}
        onAdd={onAddEinsaetze}
        getKey={r => r.record_id}
      />

      <SatelliteSection
        title={appLabel('material')}
        items={materialList.filter(r => extractRecordId(r.fields.auftrag) === record.record_id)}
        map={r => ({ name: displayNameOf('material', r.fields as Record<string, unknown>) || appLabel('material'), meta: undefined })}
        onOpen={onOpenMaterial}
        onAdd={onAddMaterial}
        getKey={r => r.record_id}
      />

      <SatelliteSection
        title={appLabel('rechnungen')}
        items={rechnungenList.filter(r => extractRecordId(r.fields.auftrag) === record.record_id)}
        map={r => ({ name: displayNameOf('rechnungen', r.fields as Record<string, unknown>) || appLabel('rechnungen'), meta: displayPart(r.fields.rechnungsdatum) })}
        onOpen={onOpenRechnungen}
        onAdd={onAddRechnungen}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.AUFTRAEGE} recordId={record.record_id} readOnly={!perms.canWrite('auftraege')} />
    </>
  );
}
