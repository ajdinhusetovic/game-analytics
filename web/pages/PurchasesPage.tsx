import { Empty, Panel } from '../components/ui';
import { PurchaseAnalysis } from '../previews/insights';
import { ShopStats } from '../previews/shop';

export function PurchasesPage({ preview, onPreview }: { preview: boolean; onPreview: () => void }) {
  if (!preview) {
    return (
      <Panel>
        <Empty title="Purchase collection is planned." onPreview={onPreview}>
          Switch to the example workspace to explore item statistics and purchase funnels with
          fictional data.
        </Empty>
      </Panel>
    );
  }
  return (
    <>
      <ShopStats />
      <PurchaseAnalysis />
    </>
  );
}
