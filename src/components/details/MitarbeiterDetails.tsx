import type { Mitarbeiter, Einsaetze } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface MitarbeiterDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Mitarbeiter;
  /** 1:N „Einsätze" (mitarbeiter): VOLLE Liste — der Block filtert auf diesen Record. */
  einsaetzeList: Einsaetze[];
  /** Zeilen-Klick → overlay.push auf das Einsaetze-Detail (nie der Edit-Dialog). */
  onOpenEinsaetze: (record: Einsaetze) => void;
  /** Kontextuelles „+": öffnet den Einsaetze-Dialog mit diesem Record vorgesetzt. */
  onAddEinsaetze?: () => void;
}

export function MitarbeiterDetails({
  record,
  einsaetzeList,
  onOpenEinsaetze,
  onAddEinsaetze,
}: MitarbeiterDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('mitarbeiter', 'mitarbeiter_vorname')} value={record.fields.mitarbeiter_vorname} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'mitarbeiter_nachname')} value={record.fields.mitarbeiter_nachname} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'qualifikation')} value={record.fields.qualifikation} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'stundensatz')} value={record.fields.stundensatz} format="text" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('einsaetze')}
        items={einsaetzeList.filter(r => extractRecordId(r.fields.mitarbeiter) === record.record_id)}
        map={r => ({ name: displayNameOf('einsaetze', r.fields as Record<string, unknown>) || appLabel('einsaetze'), meta: displayPart(r.fields.beginn) })}
        onOpen={onOpenEinsaetze}
        onAdd={onAddEinsaetze}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.MITARBEITER} recordId={record.record_id} readOnly={!perms.canWrite('mitarbeiter')} />
    </>
  );
}
