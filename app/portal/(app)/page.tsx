'use client';

import { Suspense } from 'react';
import { usePortalAuth } from '@/contexts/portal-auth-context';
import { useUrlState } from '@/hooks/use-url-state';
import { parsePeriod, periodToParams, type Period } from '@/lib/period';
import { PageHeader, PeriodSelect, SectionErrorBoundary, SectionTabs, useSectionTab, type SectionTab } from '@/components/app';
import { BrandLoader } from '@/components/brand';
import { OverviewSection } from './overview-section';
import { DeliveriesSection } from './deliveries-section';
import { ProductsSection } from './products-section';
import { PerformanceSection } from './performance-section';
import { IssuesSection } from './issues-section';
import { StatementsSection } from './statements-section';

type PortalTab = 'overview' | 'deliveries' | 'products' | 'performance' | 'issues' | 'statements';
const PERIOD_TABS: PortalTab[] = ['overview', 'deliveries', 'performance'];

function PortalHome() {
  const { me } = usePortalAuth();
  const { params, set } = useUrlState();
  const partner = me?.supplier.terms === 'partner';
  const tabs: SectionTab<PortalTab>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'deliveries', label: 'Deliveries' },
    { id: 'products', label: 'Products' },
    { id: 'performance', label: 'Performance' },
    { id: 'issues', label: 'Issues' },
    { id: 'statements', label: 'Statements', hidden: !partner },
  ];
  const tab = useSectionTab(tabs, 'overview');
  const period = parsePeriod(params, '30d');
  const setPeriod = (p: Period) => set(periodToParams(p, '30d'));
  if (!me) return <BrandLoader />;
  const terms = me.supplier.terms;

  return (
    <div className="space-y-5">
      <PageHeader
        title={me.supplier.name}
        description={partner
          ? `How your products sell at Fudfarmer, what we owe you each month, and the stock left on our shelves. We keep a commission on each sale, agreed for each product (see Products).`
          : 'How your products sell at Fudfarmer, the stock left on our shelves, and how your prices compare.'}
        tabs={<SectionTabs tabs={tabs} defaultTab="overview" label="Portal sections" />}
      />
      {PERIOD_TABS.includes(tab) && <PeriodSelect value={period} onChange={setPeriod} />}
      <SectionErrorBoundary label="Portal section" resetKey={`${tab}-${period.preset}-${period.from}-${period.to}`}>
        {tab === 'overview' && <OverviewSection period={period} terms={terms} />}
        {tab === 'deliveries' && <DeliveriesSection period={period} terms={terms} supplier={me.supplier.name} />}
        {tab === 'products' && <ProductsSection supplier={me.supplier.name} />}
        {tab === 'performance' && <PerformanceSection period={period} terms={terms} supplier={me.supplier.name} />}
        {tab === 'issues' && <IssuesSection />}
        {tab === 'statements' && partner && <StatementsSection supplier={me.supplier.name} />}
      </SectionErrorBoundary>
    </div>
  );
}

export default function PortalHomePage() {
  return <Suspense fallback={<BrandLoader />}><PortalHome /></Suspense>;
}
