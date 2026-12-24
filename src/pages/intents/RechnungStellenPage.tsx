/**
 * Rechnung stellen — 3-Schritt-Wizard mit Prüfung.
 * Steps: 1) Erledigten Auftrag wählen → 2) Rechnungsnummer, Betrag, Fälligkeit → 3) PDF anhängen → 4) Prüfen & anlegen.
 * Reads: auftraege (nur erledigte), rechnungen (Nummer eindeutig). Writes: rechnungen (create), auftraege (status → abgerechnet).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useRef } from 'react';
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup } from '@/lib/journey';
import { useRechnungStellenFlow } from '@/lib/journey/flows/RechnungStellen';
import { tx } from '@/i18n';

export default function RechnungStellenPage() {
  const [step, setStep] = useState(1);
  const numberRef = useRef('');

  const flow = useRechnungStellenFlow({
    steps: { auftraege: 1, auftrag: 1, rechnungsnummer: 2, betrag: 2, faellig_am: 2, rechnung_pdf: 3 },
    items: {
      auftrag: (r, ctx) => ({
        id: r.id,
        title: fieldText(r, 'titel'),
        subtitle: ctx.ref('kunde'),
        status: fieldLookup(r, 'status') ?? undefined,
      } as { id: string; title: string }),
    },
    check: async ({ port }) => {
      const nummer = numberRef.current.trim();
      if (!nummer) return null;
      const existing = await port.list('rechnungen', { fields: ['rechnungsnummer'], limit: 500 });
      const taken = existing.some(r => fieldText(r, 'rechnungsnummer').trim().toLowerCase() === nummer.toLowerCase());
      return taken ? tx('Diese Rechnungsnummer ist schon vergeben.') : null;
    },
  });
  numberRef.current = String(flow.forms.rechnungen.get('rechnungsnummer') ?? '');

  const pickAuftrag = flow.pick('auftrag');
  const onPickAuftrag = (id: string) => {
    const rec = flow.picks.auftrag.recordOf(id);
    if (rec) flow.picks.auftraege.adopt(rec);
    flow.targets.auftraege.onSelect(id);
    pickAuftrag.onSelect(id);
    setStep(2);
  };

  return (
    <IntentWizardShell
      title={tx('Rechnung stellen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Für einen erledigten Auftrag eine Rechnung anlegen und den Auftrag abrechnen.'),
        needs: [tx('Rechnungsnummer'), tx('Betrag'), tx('Rechnungs-PDF')],
      }}
    >
      <WizardStep label={tx('Auftrag')} description={tx('Wähle den erledigten Auftrag, den du abrechnen willst.')}>
        <EntitySelectStep
          {...flow.picks.auftrag.select}
          {...pickAuftrag}
          onSelect={onPickAuftrag}
          searchPlaceholder={tx('Auftragstitel suchen …')}
          emptyText={tx('Kein erledigter Auftrag wartet auf eine Rechnung.')}
        />
      </WizardStep>
      <WizardStep label={tx('Rechnung')} description={tx('Nummer, Betrag und Fälligkeit der Rechnung eintragen.')} needs={['auftrag']}>
        <div className="space-y-4">
          <Bound form={flow.forms.rechnungen} name="rechnungsnummer" />
          <Bound form={flow.forms.rechnungen} name="betrag" />
          <Bound form={flow.forms.rechnungen} name="faellig_am" />
          <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(2)} nextStepLabel={tx('PDF anhängen')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('PDF')} description={tx('Hänge die Rechnung als PDF an.')}>
        <div className="space-y-4">
          <Bound form={flow.forms.rechnungen} name="rechnung_pdf" />
          <StepNav onBack={() => setStep(2)} onNext={() => flow.validateStep(3)} nextStepLabel={tx('Prüfen')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'rechnungsdatum-heute', label: tx('Rechnungsdatum'), value: tx('Heute') }]}
            whatHappensNext={tx('Die Rechnung wird angelegt und der Auftrag steht danach auf „abgerechnet“.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          whatHappensNext={tx('Der Auftrag ist abgerechnet. Du kannst die Abrechnung zurücknehmen, falls etwas nicht stimmt.')}
          next={[
            { label: tx('Auftrag anlegen'), href: '#/intents/auftrag-anlegen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
