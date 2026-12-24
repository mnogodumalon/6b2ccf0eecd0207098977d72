/**
 * Material erfassen — 3-Schritt-Wizard.
 * Steps: 1) Auftrag wählen → 2) Mehrere Materialpositionen erfassen → 3) Prüfen & anlegen.
 * Reads: auftraege (laufende Aufträge). Writes: material (mehrere Einträge pro Durchlauf).
 * Composes: IntentWizardShell, EntitySelectStep, ListEntries, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { ListEntries } from '@/components/blocks/ListEntries';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup } from '@/lib/journey';
import { useMaterialErfassenFlow } from '@/lib/journey/flows/MaterialErfassen';
import { formatCurrency } from '@/lib/formatters';
import { tx } from '@/i18n';

function toNum(v: unknown): number {
  if (typeof v === 'number') return v;
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export default function MaterialErfassenPage() {
  const [step, setStep] = useState(1);
  const flow = useMaterialErfassenFlow({
    steps: { auftrag: 1, bezeichnung: 2, menge: 2, einzelpreis: 2 },
    items: {
      auftrag: r => ({
        id: r.id,
        title: fieldText(r, 'titel'),
        subtitle: fieldLookup(r, 'status')?.label,
      }),
    },
  });

  const total = flow.lists.material.entries.reduce((sum, e) => {
    const entry = e as unknown as { values?: Record<string, unknown> };
    return sum + toNum(entry.values?.menge) * toNum(entry.values?.einzelpreis);
  }, 0);

  return (
    <IntentWizardShell
      title={tx('Material erfassen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Zu einem laufenden Auftrag mehrere Materialpositionen erfassen.'),
        needs: [tx('Den Auftrag'), tx('Bezeichnung, Menge und Einzelpreis je Position')],
      }}
    >
      <WizardStep label={tx('Auftrag')} description={tx('Zu welchem laufenden Auftrag gehört das Material?')}>
        <EntitySelectStep
          {...flow.picks.auftrag.select}
          {...flow.pick('auftrag')}
          searchPlaceholder={tx('Auftragstitel suchen …')}
          emptyText={tx('Es gibt keinen geplanten oder laufenden Auftrag.')}
        />
      </WizardStep>

      <WizardStep
        label={tx('Positionen')}
        description={tx('Jede Materialposition mit Bezeichnung, Menge und Einzelpreis hinzufügen.')}
        needs={['auftrag']}
      >
        <div className="space-y-4">
          <ListEntries list={flow.lists.material}>
            <Bound form={flow.forms.material} name="bezeichnung" />
            <Bound form={flow.forms.material} name="menge" />
            <Bound form={flow.forms.material} name="einzelpreis" />
          </ListEntries>
          <div className="flex items-center justify-between rounded-md bg-muted px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              {tx`${flow.lists.material.count} Positionen erfasst`}
            </span>
            <span className="font-semibold text-foreground">{formatCurrency(total)}</span>
          </div>
          <StepNav
            onBack={() => setStep(1)}
            onNext={() => flow.validateStep(2)}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')} needs={['auftrag']}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'gesamt', label: tx('Gesamtsumme'), value: formatCurrency(total) }]}
            whatHappensNext={tx('Jede Position wird als eigener Materialeintrag beim Auftrag gespeichert.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Rechnung stellen'), href: '#/intents/rechnung-stellen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
