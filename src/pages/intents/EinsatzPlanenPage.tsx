/**
 * Einsatz planen — 3-Schritt-Wizard.
 * Steps: 1) Offenen Auftrag auswählen → 2) Mitarbeiter auswählen → 3) Beginn, Ende und Notiz → Prüfen & planen.
 * Reads: auftraege, mitarbeiter, einsaetze (Belegung). Writes: einsaetze (create), auftraege (status=geplant).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconAlertTriangle } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup, fieldDate, refFilter, useOccupancy } from '@/lib/journey';
import { useEinsatzPlanenFlow, type EinsatzPlanenFlow } from '@/lib/journey/flows/EinsatzPlanen';
import { tx } from '@/i18n';

export default function EinsatzPlanenPage() {
  const fmt = (iso: string | null | undefined) => {
  if (!iso) return '';
  try { return format(parseISO(iso), 'dd.MM.yyyy HH:mm'); } catch { return iso; }
};

  const [step, setStep] = useState(1);
  const flowRef = useRef<EinsatzPlanenFlow | null>(null);

  const flow = useEinsatzPlanenFlow({
    steps: { auftraege: 1, auftrag: 1, mitarbeiter: 2, beginn: 3, ende: 3, notiz: 3 },
    items: {
      auftraege: (r, ctx) => ({
        id: r.id,
        title: fieldText(r, 'titel'),
        subtitle: [ctx.ref('kunde'), fieldLookup(r, 'art')?.label, fieldLookup(r, 'prioritaet')?.label].filter(Boolean).join(' · '),
      }),
      auftrag: (r, ctx) => ({
        id: r.id,
        title: fieldText(r, 'titel'),
        subtitle: ctx.ref('kunde'),
      }),
      mitarbeiter: r => ({
        id: r.id,
        title: `${fieldText(r, 'mitarbeiter_vorname')} ${fieldText(r, 'mitarbeiter_nachname')}`.trim(),
        subtitle: fieldText(r, 'qualifikation'),
      }),
    },
    // fresh read right before the write: no overlapping Einsatz of the same employee
    check: async ({ port }) => {
      const f = flowRef.current;
      if (!f) return null;
      const ma = f.forms.einsaetze.get('mitarbeiter');
      const von = f.forms.einsaetze.get('beginn');
      const bis = f.forms.einsaetze.get('ende');
      if (typeof ma !== 'string' || typeof von !== 'string' || typeof bis !== 'string') return null;
      const existing = await port.list('einsaetze', { filter: refFilter('mitarbeiter', ma) });
      const clash = existing.some(e => {
        const b = fieldDate(e, 'beginn');
        const en = fieldDate(e, 'ende');
        return !!b && !!en && b < bis && von < en;
      });
      return clash ? tx('Der Mitarbeiter hat in diesem Zeitraum bereits einen Einsatz.') : null;
    },
  });
  flowRef.current = flow;

  const mitarbeiterId = flow.forms.einsaetze.get('mitarbeiter');
  const belegung = useOccupancy(flow.port, 'einsaetze', {
    resource: typeof mitarbeiterId === 'string' ? mitarbeiterId : null,
  });

  const pickAuftrag = (id: string) => {
    const rec = flow.picks.auftraege.recordOf(id);
    if (rec) flow.picks.auftrag.adopt(rec);
    flow.pick('auftraege').onSelect(id);
    flow.pick('auftrag').onSelect(id);
  };

  const checkZeitraum = () => {
    const von = flow.forms.einsaetze.get('beginn');
    const bis = flow.forms.einsaetze.get('ende');
    if (!flow.validateStep(3)) return false;
    if (typeof von === 'string' && typeof bis === 'string' && bis <= von) {
      return tx('Das Ende muss nach dem Beginn liegen.');
    }
    return true;
  };

  return (
    <IntentWizardShell
      title={tx('Einsatz planen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Weise einem offenen Auftrag einen Mitarbeiter mit Beginn und Ende zu.'),
        needs: [tx('Den Auftrag'), tx('Den Mitarbeiter'), tx('Beginn und Ende des Einsatzes')],
      }}
    >
      <WizardStep label={tx('Auftrag')} description={tx('Welcher offene Auftrag soll eingeplant werden?')}>
        <EntitySelectStep
          {...flow.picks.auftraege.select}
          selectedId={flow.pick('auftraege').selectedId}
          onSelect={pickAuftrag}
          searchPlaceholder={tx('Titel des Auftrags …')}
        />
      </WizardStep>

      <WizardStep label={tx('Mitarbeiter')} description={tx('Wer übernimmt den Einsatz?')} needs={['auftrag']}>
        <EntitySelectStep
          {...flow.picks.mitarbeiter.select}
          {...flow.pick('mitarbeiter')}
          searchPlaceholder={tx('Name oder Qualifikation …')}
          avatar="initials"
        />
      </WizardStep>

      <WizardStep label={tx('Zeitraum')} description={tx('Wann beginnt und endet der Einsatz?')} needs={['auftrag', 'mitarbeiter']}>
        <div className="space-y-4">
          {belegung.ruled && belegung.blocked.length > 0 && (
            <div className="rounded-md bg-amber-100 p-3 text-sm text-amber-800">
              <p className="flex items-center gap-2 font-medium">
                <IconAlertTriangle size={16} className="shrink-0" />
                {tx('Bereits belegt:')}
              </p>
              <ul className="mt-1 space-y-0.5">
                {belegung.blocked.slice(0, 5).map((b, i) => (
                  <li key={i}>{fmt(b.start)}{b.end ? ` – ${fmt(b.end)}` : ''}</li>
                ))}
              </ul>
            </div>
          )}
          <Bound form={flow.forms.einsaetze} name="beginn" />
          <Bound form={flow.forms.einsaetze} name="ende" />
          <Bound form={flow.forms.einsaetze} name="notiz" rows={3} />
          <StepNav
            onBack={() => setStep(2)}
            onNext={checkZeitraum}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            whatHappensNext={tx('Der Einsatz wird angelegt und der Auftrag erhält den Status „Geplant“.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          next={[
            { label: tx('Noch einen Einsatz planen'), onClick: () => { flow.reset(); setStep(1); } },
            { label: tx('Material erfassen'), href: '#/intents/material-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
          whatHappensNext={tx('Beginn und Ende stehen jetzt im Plan des Mitarbeiters.')}
        />
      )}
    </IntentWizardShell>
  );
}
