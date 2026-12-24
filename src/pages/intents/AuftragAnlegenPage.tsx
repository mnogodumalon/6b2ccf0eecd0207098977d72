/**
 * Auftrag anlegen — 4-Schritt-Wizard.
 * Steps: 1) Kunden auswählen → 2) Titel, Art & Priorität → 3) Einsatzort setzen → 4) Prüfen & anlegen.
 * Reads: kunden. Writes: auftraege (status=neu, fest).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText } from '@/lib/journey';
import { useAuftragAnlegenFlow } from '@/lib/journey/flows/AuftragAnlegen';
import { tx } from '@/i18n';

export default function AuftragAnlegenPage() {
  const [step, setStep] = useState(1);
  const flow = useAuftragAnlegenFlow({
    steps: { kunde: 1, titel: 2, beschreibung: 2, art: 2, prioritaet: 2, einsatzort: 3 },
    items: {
      kunde: k => {
        const name = `${fieldText(k, 'kunde_vorname')} ${fieldText(k, 'kunde_nachname')}`.trim();
        const firma = fieldText(k, 'firma');
        const ort = fieldText(k, 'ort');
        return {
          id: k.id,
          title: name,
          subtitle: [firma, ort].filter(Boolean).join(' · '),
        };
      },
    },
  });

  return (
    <IntentWizardShell
      title={tx('Auftrag anlegen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Erfasse einen neuen Auftrag für einen Kunden mit Art, Priorität und Einsatzort.'),
        needs: [tx('Name des Kunden'), tx('Kurzer Titel des Auftrags'), tx('Adresse des Einsatzorts')],
      }}
    >
      <WizardStep label={tx('Kunde')} description={tx('Für welchen Kunden ist der Auftrag?')}>
        <EntitySelectStep
          {...flow.picks.kunde.select}
          {...flow.pick('kunde')}
          avatar="initials"
          searchPlaceholder={tx('Name oder Firma suchen …')}
        />
      </WizardStep>

      <WizardStep label={tx('Auftrag')} description={tx('Beschreibe, worum es geht.')} needs={['kunde']}>
        <div className="space-y-4">
          <Bound form={flow.forms.auftraege} name="titel" />
          <Bound form={flow.forms.auftraege} name="beschreibung" rows={4} />
          <Bound form={flow.forms.auftraege} name="art" />
          <Bound form={flow.forms.auftraege} name="prioritaet" />
          <StepNav
            onBack={() => setStep(1)}
            onNext={() => flow.validateStep(2)}
            nextStepLabel={tx('Einsatzort')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Einsatzort')} description={tx('Setze den Einsatzort auf der Karte oder suche die Adresse.')}>
        <div className="space-y-4">
          <Bound form={flow.forms.auftraege} name="einsatzort" />
          <StepNav
            onBack={() => setStep(2)}
            onNext={() => flow.validateStep(3)}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            variants={flow.actions}
            items={[{ key: 'status', label: tx('Status'), value: tx('Neu') }]}
            whatHappensNext={tx('Der Auftrag wird mit dem Status „Neu“ angelegt. Danach kannst du direkt einen Einsatz planen.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Einsatz planen'), href: '#/intents/einsatz-planen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
