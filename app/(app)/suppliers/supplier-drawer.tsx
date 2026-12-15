'use client';

import { useState } from 'react';
import { Ban, CheckCircle2, ClipboardList, Edit3, PackagePlus, Phone } from 'lucide-react';
import { useAgents, useInventory, useSupplierIssues, useSupplierPurchases } from '@/hooks/use-queries';
import type { Supplier } from '@/types';
import { formatDate, formatMoney } from '@/lib/format';
import { EntityDrawer, OverflowMenu, RowAction, SectionErrorBoundary, StatusBadge, type DrawerStat, type SectionTab } from '@/components/app';
import type { SupplierActions } from './supplier-columns';
import { SupplierDetailsTab } from './supplier-details-tab';
import { SupplierIssuesTab, type ResolveState } from './supplier-issues-tab';
import { SupplierPerformanceTab } from './supplier-performance-tab';
import { PartnerProductsTab } from './partner-products-tab';
import { SupplierOffers } from './supplier-offers';
import { SupplierProductsTab } from './supplier-products-tab';
import { SupplierPurchasesTab } from './supplier-purchases-tab';
import { SupplierStatementsTab } from './supplier-statements-tab';
import { logValue } from './supplier-utils';
import { supplierTermsLabel } from '@/lib/partner-suppliers';
import { partnerProducts } from '@/lib/partner-products';

type DrawerTab = 'purchases' | 'statements' | 'issues' | 'products' | 'performance' | 'details';

/** One supplier: Call, Record purchase and Log issue up top; Edit and Deactivate in `⋯`. Purchases first. */
export function SupplierDrawer({ supplier: s, onClose, actions, canResolve }: Readonly<{
  supplier: Supplier;
  onClose: () => void;
  actions: SupplierActions;
  canResolve: boolean;
}>) {
  const [tab, setTab] = useState<DrawerTab>('purchases');
  const [resolve, setResolve] = useState<ResolveState>({ issueId: null, note: '' });
  const { data: purchaseData, isLoading: purchasesLoading } = useSupplierPurchases(s.id);
  const purchases = purchaseData?.items ?? [];
  const { data: issues = [], isLoading: issuesLoading } = useSupplierIssues(s.id);
  // Purchases, issues and products are history: archived products still need their names.
  const { data: inventory = [] } = useInventory({ status: 'all' });
  const { data: agents = [] } = useAgents();
  const agentName = (id?: string) => agents.find((a) => a.id === id)?.name || id || '-';

  // Same rule as the list: the API's total_spend when present, else summed purchases.
  const spend = typeof s.totalSpend === 'number' ? s.totalSpend : purchaseData?.summary.totalSpend || purchases.reduce((a, l) => a + logValue(l), 0);
  const orders = purchaseData?.summary.orderCount || purchases.length;
  const last = purchases.reduce((m, l) => (l.date > m ? l.date : m), '');
  const openIssues = issues.filter((i) => i.status === 'Open').length;
  const isPartner = s.terms === 'partner';
  const partnerList = isPartner ? partnerProducts(s.id, inventory, purchases) : null;
  const productCount = partnerList ? partnerList.rows.length + new Set(partnerList.bought.map((l) => l.itemId)).size : new Set(purchases.map((l) => l.itemId)).size;

  const stats: DrawerStat[] = [
    isPartner
      ? { label: 'Owed now', value: formatMoney(s.owed ?? 0), tone: (s.owed ?? 0) > 0 ? 'warning' : 'default' }
      : { label: 'Total spend', value: spend > 0 ? formatMoney(spend) : '-' },
    { label: isPartner ? 'Deliveries' : 'Orders', value: purchasesLoading ? '…' : orders },
    { label: isPartner ? 'Last delivery' : 'Last purchase', value: purchasesLoading ? '…' : last ? formatDate(last, { day: 'numeric', month: 'short', year: '2-digit' }) : 'None' },
    { label: 'Open issues', value: issuesLoading ? '…' : openIssues, tone: openIssues > 0 ? 'warning' : 'default' },
  ];

  const tabs: SectionTab<DrawerTab>[] = [
    { id: 'purchases', label: isPartner ? 'Deliveries' : 'Purchases', count: purchases.length },
    // A supplier switched from partner to pay up front keeps its statements while partner sales are owed.
    { id: 'statements', label: 'Statements', hidden: !isPartner && s.owed == null },
    { id: 'issues', label: 'Issues', count: openIssues, countTone: 'warning' },
    { id: 'products', label: 'Products', count: productCount },
    { id: 'performance', label: 'Performance' },
    { id: 'details', label: 'Details' },
  ];

  // A partner's stock is received, not purchased; the page opens the right form.
  const purchaseButton = actions.purchase && s.isActive
    ? <RowAction tone="primary" onClick={() => actions.purchase!(s)}><PackagePlus aria-hidden /> {isPartner ? 'Receive stock' : 'Record purchase'}</RowAction>
    : undefined;
  const issueButton = actions.logIssue ? <RowAction onClick={() => actions.logIssue!(s)}><ClipboardList aria-hidden /> Log issue</RowAction> : undefined;

  return (
    <EntityDrawer
      onClose={onClose}
      dismissible={!resolve.issueId}
      title={s.name}
      subtitle={[s.code, s.businessName !== s.name ? s.businessName : null, s.businessType, s.location, isPartner ? supplierTermsLabel(s) : null].filter(Boolean).join(' · ')}
      status={!s.isActive ? <StatusBadge tone="neutral">Inactive</StatusBadge> : undefined}
      actions={
        <>
          {s.phone && <RowAction href={`tel:${s.phone}`}><Phone aria-hidden /> Call</RowAction>}
          {purchaseButton}
          {issueButton}
        </>
      }
      overflow={
        <OverflowMenu
          label={`More actions for ${s.name}`}
          items={[
            { label: 'Edit', icon: <Edit3 />, onSelect: () => actions.edit?.(s), hidden: !actions.edit },
            s.isActive
              ? { label: 'Deactivate', icon: <Ban />, onSelect: () => actions.toggleActive?.(s), hidden: !actions.toggleActive, destructive: true }
              : { label: 'Reactivate', icon: <CheckCircle2 />, onSelect: () => actions.toggleActive?.(s), hidden: !actions.toggleActive },
          ]}
        />
      }
      stats={stats}
      tabs={{ items: tabs, value: tab, onChange: setTab }}
    >
      <SectionErrorBoundary label="Supplier details" resetKey={`${s.id}-${tab}`}>
        {tab === 'purchases' && <SupplierPurchasesTab purchases={purchases} loading={purchasesLoading} inventory={inventory} agentName={agentName} action={purchaseButton} partner={isPartner} />}
        {tab === 'statements' && (isPartner || s.owed != null) && <SupplierStatementsTab supplier={s} />}
        {tab === 'issues' && <SupplierIssuesTab issues={issues} loading={issuesLoading} inventory={inventory} canResolve={canResolve} resolve={resolve} setResolve={setResolve} action={issueButton} />}
        {tab === 'products' && <SupplierOffers supplierId={s.id} />}
        {tab === 'products' && (isPartner ? <PartnerProductsTab supplierId={s.id} inventory={inventory} deliveries={purchases} /> : <SupplierProductsTab purchases={purchases} inventory={inventory} />)}
        {tab === 'performance' && (purchasesLoading ? <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading purchases…</p> : <SupplierPerformanceTab purchases={purchases} partner={isPartner} />)}
        {tab === 'details' && <SupplierDetailsTab supplier={s} />}
      </SectionErrorBoundary>
    </EntityDrawer>
  );
}
