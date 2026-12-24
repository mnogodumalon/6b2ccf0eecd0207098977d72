// Generated from the plan — the page „stoerung-melden“: its workings are the hook, its look the block list.
import { DesignedPage, type BlockDrawers } from '@/components/public/DesignedPage';
import { DesignedEntry } from '@/components/public/DesignedEntry';
import { PAGE_BLOCKS } from '@/config/designs';
import { useStoerungMeldenPage } from '@/lib/journey/pages/StoerungMelden';

// the drawers of the block types this page has — nothing else is loaded with it
const DRAW = { entry: DesignedEntry } as unknown as BlockDrawers;

export default function StoerungMelden() {
  return <DesignedPage slug="stoerung-melden" blocks={PAGE_BLOCKS['stoerung-melden']} page={useStoerungMeldenPage()} draw={DRAW} />;
}
