import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { IconAlertTriangle, IconBolt, IconCalendarPlus, IconCheck, IconPackage, IconPlus, IconReceipt } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor } from '@/config/plan';
import type { Rechnungen } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { formatDate, formatCurrency, lookupKey } from '@/lib/formatters';
import { dateFnsLocale, fieldLabel, tx } from '@/i18n';
import { gruss, namen, undoToast, useClock } from '@/lib/polish';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { HeroBanner } from '@/components/HeroBanner';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { KanbanWidget, type KanbanCard, type KanbanColumn } from '@/components/widgets/KanbanWidget';
import { ResourceTimeline, type ResourceEvent, type ResourceGroup } from '@/components/widgets/ResourceTimeline';
import { MapWidget, type MapMarker, type MapTone } from '@/components/widgets/MapWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';

type KpiFilter = 'dringend' | 'ohne_einsatz' | null;

const PRIO_RANK: Record<string, number> = { hoch: 0, normal: 1, niedrig: 2 };

function goFlow(slug: string) {
  window.location.hash = `#/intents/${slug}`;
}

/** Datetime for the wire: keep the original clock time when the widget hands back a bare day. */
function norm(v: string, orig?: string): string {
  if (v.length <= 10) return v + (orig ? orig.slice(10, 16) : 'T08:00');
  return v.slice(0, 16);
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const {
    kunden, mitarbeiter, auftraege, einsaetze, rechnungen,
    mitarbeiterMap, setEinsaetze, setRechnungen, fetchAll,
  } = data;
  const clock = useClock();
  const today = format(clock, 'yyyy-MM-dd');
  const nowKey = format(clock, "yyyy-MM-dd'T'HH:mm");
  const [kpi, setKpi] = useState<KpiFilter>(null);

  // ONE advance-helper for the overdue hero, the invoice rows and the overlay footer.
  const markPaid = async (r: Rechnungen) => {
    const nr = r.fields.rechnungsnummer ?? '';
    const before = r.fields.bezahlt ?? false;
    setRechnungen(prev => prev.map(x => (x.record_id === r.record_id ? { ...x, fields: { ...x.fields, bezahlt: true } } : x)));
    try {
      await LivingAppsService.updateRechnungenEntry(r.record_id, { bezahlt: true });
      undoToast(tx`Rechnung ${nr} — als bezahlt markiert`, () => {
        setRechnungen(prev => prev.map(x => (x.record_id === r.record_id ? { ...x, fields: { ...x.fields, bezahlt: before } } : x)));
        void LivingAppsService.updateRechnungenEntry(r.record_id, { bezahlt: before }).catch(() => fetchAll());
      });
    } catch {
      fetchAll();
    }
  };

  const crud = useEntityCrud(data, {
    footer: top => {
      if (top.type === 'rechnungen' && !top.record.fields.bezahlt) {
        return { label: tx('Als bezahlt markieren'), onClick: () => markPaid(top.record) };
      }
      if (top.type === 'auftraege') {
        const s = lookupKey(top.record.fields.status);
        const go = s === 'neu' ? flowActionFor('auftraege', 'status', top.record.record_id, 'geplant')
          : s === 'erledigt' ? flowActionFor('auftraege', 'status', top.record.record_id, 'abgerechnet')
          : null;
        if (go) return { label: s === 'neu' ? tx('Einsatz planen') : tx('Rechnung stellen'), onClick: go };
      }
      return undefined;
    },
  });
  const enrichedAuftraege = crud.enriched.auftraege;
  const enrichedEinsaetze = crud.enriched.einsaetze;
  const enrichedRechnungen = crud.enriched.rechnungen;

  // ---- Rechnungen ----
  const openInvoices = useMemo(
    () => enrichedRechnungen
      .filter(r => !r.fields.bezahlt)
      .sort((a, b) => (a.fields.faellig_am ?? '9999').localeCompare(b.fields.faellig_am ?? '9999')),
    [enrichedRechnungen],
  );
  const overdue = openInvoices.filter(r => r.fields.faellig_am && r.fields.faellig_am < today);
  const openSum = openInvoices.reduce((s, r) => s + (r.fields.betrag ?? 0), 0);
  const overdueSum = overdue.reduce((s, r) => s + (r.fields.betrag ?? 0), 0);

  const chartRows = useMemo<ChartRow<Rechnungen>[]>(
    () => rechnungen.map(r => ({ id: `rechnung:${r.record_id}`, data: r })),
    [rechnungen],
  );

  // ---- Einsatzplanung ----
  const groups = useMemo<ResourceGroup[]>(
    () => mitarbeiter.map(m => ({
      key: m.record_id,
      label: [m.fields.mitarbeiter_vorname, m.fields.mitarbeiter_nachname].filter(Boolean).join(' ') || m.record_id,
    })),
    [mitarbeiter],
  );
  const events = useMemo<ResourceEvent[]>(
    () => enrichedEinsaetze
      .filter(e => !!e.fields.beginn)
      .map(e => ({
        id: `einsatz:${e.record_id}`,
        start: e.fields.beginn!,
        end: e.fields.ende,
        title: e.auftragName || tx('Einsatz'),
        subtitle: `${(e.fields.beginn ?? '').slice(11, 16)}–${(e.fields.ende ?? '').slice(11, 16)}`,
        tone: 'primary' as const,
        group: extractRecordId(e.fields.mitarbeiter) ?? '',
      })),
    [enrichedEinsaetze],
  );

  const todays = enrichedEinsaetze.filter(e => (e.fields.beginn ?? '').slice(0, 10) === today);
  const next = enrichedEinsaetze
    .filter(e => (e.fields.beginn ?? '') > nowKey)
    .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''))[0];

  const dropEinsatz = async (id: string, newStart: string, newEnd?: string, newGroup?: string) => {
    const rid = id.split(':')[1];
    const rec = einsaetze.find(e => e.record_id === rid);
    if (!rec) return;
    const start = norm(newStart, rec.fields.beginn);
    const end = newEnd ? norm(newEnd, rec.fields.ende) : rec.fields.ende;
    if (end && end <= start) return tx('Das Ende muss nach dem Beginn liegen.');
    const maId = newGroup ?? extractRecordId(rec.fields.mitarbeiter);
    const clash = einsaetze.find(o =>
      o.record_id !== rid && extractRecordId(o.fields.mitarbeiter) === maId
      && !!o.fields.beginn && !!o.fields.ende && !!end
      && o.fields.beginn < end && o.fields.ende > start);
    if (clash) {
      const name = (maId && mitarbeiterMap.get(maId)?.fields.mitarbeiter_vorname) || '';
      return tx`${name} ist in dieser Zeit bereits eingeplant.`;
    }
    const prev = { ...rec.fields };
    const patch = {
      beginn: start,
      ...(end ? { ende: end } : {}),
      ...(newGroup ? { mitarbeiter: createRecordUrl(APP_IDS.MITARBEITER, newGroup) } : {}),
    };
    setEinsaetze(list => list.map(e => (e.record_id === rid ? { ...e, fields: { ...e.fields, ...patch } } : e)));
    try {
      await LivingAppsService.updateEinsaetzeEntry(rid, patch);
      undoToast(tx('Einsatz verschoben'), () => {
        setEinsaetze(list => list.map(e => (e.record_id === rid ? { ...e, fields: prev } : e)));
        void LivingAppsService.updateEinsaetzeEntry(rid, {
          beginn: prev.beginn, ende: prev.ende, mitarbeiter: prev.mitarbeiter,
        }).catch(() => fetchAll());
      });
    } catch {
      fetchAll();
    }
  };

  // ---- Auftragstafel ----
  const columns = useMemo<KanbanColumn[]>(
    () => (LOOKUP_OPTIONS['auftraege']?.['status'] ?? []).map(o => ({ key: o.key, label: o.label })),
    [],
  );
  const withEinsatz = useMemo(() => {
    const s = new Set<string>();
    einsaetze.forEach(e => { const id = extractRecordId(e.fields.auftrag); if (id) s.add(id); });
    return s;
  }, [einsaetze]);
  const isDringend = (a: (typeof enrichedAuftraege)[number]) =>
    lookupKey(a.fields.prioritaet) === 'hoch' && !['erledigt', 'abgerechnet'].includes(lookupKey(a.fields.status) ?? '');
  const isOhneEinsatz = (a: (typeof enrichedAuftraege)[number]) =>
    ['neu', 'geplant'].includes(lookupKey(a.fields.status) ?? 'neu') && !withEinsatz.has(a.record_id);
  const dringendCount = enrichedAuftraege.filter(isDringend).length;
  const ohneEinsatzCount = enrichedAuftraege.filter(isOhneEinsatz).length;

  const cards = useMemo<KanbanCard[]>(() => {
    const list = enrichedAuftraege
      .filter(a => kpi === 'dringend' ? isDringend(a) : kpi === 'ohne_einsatz' ? isOhneEinsatz(a) : true)
      .sort((a, b) => (PRIO_RANK[lookupKey(a.fields.prioritaet) ?? 'normal'] ?? 1) - (PRIO_RANK[lookupKey(b.fields.prioritaet) ?? 'normal'] ?? 1));
    return list.map(a => {
      const prio = lookupKey(a.fields.prioritaet);
      return {
        id: `auftrag:${a.record_id}`,
        column: lookupKey(a.fields.status) ?? 'neu',
        title: a.fields.titel ?? tx('Ohne Titel'),
        subtitle: [a.kundeName, a.fields.prioritaet?.label].filter(Boolean).join(' · '),
        tone: prio === 'hoch' ? ('warning' as const) : ('default' as const),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrichedAuftraege, kpi, withEinsatz]);

  const moveCard = (cardId: string, newColumn: string) => {
    const rid = cardId.split(':')[1];
    const rec = enrichedAuftraege.find(a => a.record_id === rid);
    if (!rec) return;
    if (newColumn === 'geplant' || newColumn === 'abgerechnet') {
      const go = flowActionFor('auftraege', 'status', rid, newColumn);
      if (go) go();
      return newColumn === 'geplant' ? tx('Bitte im Ablauf „Einsatz planen“ bestätigen.') : tx('Bitte im Ablauf „Rechnung stellen“ bestätigen.');
    }
    crud.auftraege.openEdit(rec);
    return tx('Den Status bitte im Auftrag ändern.');
  };

  // ---- Karte ----
  const markers = useMemo<MapMarker[]>(
    () => enrichedAuftraege.flatMap(a => {
      const geo = a.fields.einsatzort;
      if (!geo) return [];
      const s = lookupKey(a.fields.status);
      const tone: MapTone = s === 'neu' ? 'warning' : s === 'in_arbeit' ? 'success' : s === 'geplant' ? 'primary' : 'default';
      return [{
        id: `auftrag:${a.record_id}`,
        lat: geo.lat,
        long: geo.long,
        title: a.fields.titel ?? tx('Ohne Titel'),
        subtitle: geo.info ?? a.kundeName,
        tone,
      }];
    }),
    [enrichedAuftraege],
  );

  // ---- Header ----
  const context = todays.length > 0
    ? tx`Heute im Einsatz: ${namen(todays.map(e => e.mitarbeiterName).filter(Boolean))}.`
    : next
      ? tx`Heute keine Einsätze — als Nächstes ${next.mitarbeiterName} bei ${next.auftragName} am ${formatDate(next.fields.beginn)}.`
      : tx('Noch keine Einsätze geplant — leg einen Auftrag an und plane den ersten Einsatz.');

  const isEmpty = auftraege.length === 0 && kunden.length === 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => goFlow('auftrag-anlegen')}><IconPlus size={16} className="shrink-0" />{tx('Auftrag anlegen')}</Button>
          <Button variant="outline" onClick={() => goFlow('einsatz-planen')}><IconCalendarPlus size={16} className="shrink-0" />{tx('Einsatz planen')}</Button>
          <Button variant="outline" onClick={() => goFlow('material-erfassen')}><IconPackage size={16} className="shrink-0" />{tx('Material erfassen')}</Button>
          <Button variant="outline" onClick={() => goFlow('rechnung-stellen')}><IconReceipt size={16} className="shrink-0" />{tx('Rechnung stellen')}</Button>
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        hero={isEmpty ? (
          <div className="rounded-2xl bg-card shadow-lg p-8 flex flex-col items-center text-center gap-3">
            <IconBolt size={48} className="text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{tx('Richte deinen Betrieb ein: Lege den ersten Auftrag mit Kunde an.')}</p>
            <Button onClick={() => goFlow('auftrag-anlegen')}>{tx('Ersten Auftrag anlegen')}</Button>
          </div>
        ) : overdue.length > 0 ? (
          <HeroBanner
            icon={<IconAlertTriangle size={18} />}
            action={{ label: tx('Als bezahlt markieren'), onClick: () => markPaid(overdue[0]) }}
          >
            {tx`Überfällig: ${namen(overdue.map(r => r.auftragName).filter(Boolean))} — ${formatCurrency(overdueSum)} offen, älteste Fälligkeit war ${formatDate(overdue[0].fields.faellig_am)}.`}
          </HeroBanner>
        ) : undefined}
        kpis={isEmpty ? undefined : (
          <StatStrip>
            <StatStripItem
              title={tx('Hohe Priorität')}
              value={dringendCount}
              tone={dringendCount > 0 ? 'warning' : 'default'}
              onClick={() => setKpi(k => (k === 'dringend' ? null : 'dringend'))}
              active={kpi === 'dringend'}
            />
            <StatStripItem
              title={tx('Ohne Einsatz')}
              value={ohneEinsatzCount}
              onClick={() => setKpi(k => (k === 'ohne_einsatz' ? null : 'ohne_einsatz'))}
              active={kpi === 'ohne_einsatz'}
            />
            <StatStripItem title={tx('Offene Rechnungen')} value={formatCurrency(openSum)} />
          </StatStrip>
        )}
        primary={
          <div className="space-y-6">
            <ResourceTimeline
              events={events}
              groups={groups}
              axis="day"
              defaultRange="week"
              locale={dateFnsLocale()}
              onEventClick={ev => {
                const rec = einsaetze.find(e => e.record_id === ev.id.split(':')[1]);
                if (rec) crud.einsaetze.openDetail(rec);
              }}
              onEventDrop={dropEinsatz}
              onEmptyClick={(date, group) => {
                if (!crud.einsaetze.canWrite) return;
                crud.einsaetze.openCreate({
                  mitarbeiter: group,
                  beginn: format(date, "yyyy-MM-dd'T'08:00"),
                  ende: format(date, "yyyy-MM-dd'T'16:00"),
                });
              }}
            />
            <KanbanWidget
              cards={cards}
              columns={columns}
              defaultCollapsed={['abgerechnet']}
              onCardClick={card => {
                const rec = auftraege.find(a => a.record_id === card.id.split(':')[1]);
                if (rec) crud.auftraege.openDetail(rec);
              }}
              onCardMove={moveCard}
              onAddCard={crud.auftraege.canWrite ? (column => crud.auftraege.openCreate({ status: column })) : undefined}
            />
            <div className="rounded-2xl bg-card shadow-lg overflow-hidden">
              <div className="px-5 py-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{tx('Offene Rechnungen')}</h2>
                <span className="text-sm text-muted-foreground">{formatCurrency(openSum)}</span>
              </div>
              {openInvoices.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-muted-foreground">{tx('Alle Rechnungen sind bezahlt.')}</p>
              ) : (
                <div className="divide-y divide-border">
                  <div className="hidden md:grid grid-cols-[1.2fr_2fr_1fr_1fr_auto] gap-3 px-5 py-2 text-xs text-muted-foreground">
                    <span>{fieldLabel('rechnungen', 'rechnungsnummer')}</span>
                    <span>{fieldLabel('rechnungen', 'auftrag')}</span>
                    <span>{fieldLabel('rechnungen', 'faellig_am')}</span>
                    <span>{fieldLabel('rechnungen', 'betrag')}</span>
                    <span />
                  </div>
                  {openInvoices.map(r => {
                    const late = !!r.fields.faellig_am && r.fields.faellig_am < today;
                    return (
                      <div
                        key={r.record_id}
                        role="button"
                        tabIndex={0}
                        onClick={() => crud.rechnungen.openDetail(r)}
                        onKeyDown={e => { if (e.key === 'Enter') crud.rechnungen.openDetail(r); }}
                        className="flex flex-wrap md:grid md:grid-cols-[1.2fr_2fr_1fr_1fr_auto] items-center gap-x-3 gap-y-1 px-5 py-3 text-sm cursor-pointer hover:bg-muted"
                      >
                        <span className="font-medium truncate min-w-0">{r.fields.rechnungsnummer ?? '—'}</span>
                        <span className="truncate min-w-0 text-muted-foreground basis-full md:basis-auto order-last md:order-none">{r.auftragName}</span>
                        <span className="min-w-0">
                          {formatDate(r.fields.faellig_am)}
                          {late && <span className="ml-2 text-xs font-medium text-destructive">{tx('überfällig')}</span>}
                        </span>
                        <span className="font-medium">{formatCurrency(r.fields.betrag)}</span>
                        {crud.rechnungen.canWrite && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="ml-auto"
                            onClick={e => { e.stopPropagation(); void markPaid(r); }}
                          >
                            <IconCheck size={16} className="shrink-0" />{tx('Bezahlt')}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        }
        aside={
          <>
            <MapWidget
              markers={markers}
              legend={[
                { label: tx('neu'), tone: 'warning' },
                { label: tx('geplant'), tone: 'primary' },
                { label: tx('in Arbeit'), tone: 'success' },
                { label: tx('erledigt / abgerechnet'), tone: 'default' },
              ]}
              onMarkerClick={m => {
                const rec = auftraege.find(a => a.record_id === m.id.split(':')[1]);
                if (rec) crud.auftraege.openDetail(rec);
              }}
            />
            <ChartWidget<Rechnungen>
              title={tx('Umsatz je Monat')}
              rows={chartRows}
              dimension={{ kind: 'time', accessor: r => r.data.fields.rechnungsdatum ?? null, bucket: 'month', label: tx('Rechnungsdatum') }}
              measure={{ aggregate: 'sum', label: tx('Umsatz'), value: r => r.data.fields.betrag ?? null, format: 'currency' }}
              timeEnd={today}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
