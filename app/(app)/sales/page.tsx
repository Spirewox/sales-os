'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { PaymentMode, SalesChannel } from '@/types';
import { FileSpreadsheet, History, Plus, Receipt, Upload } from 'lucide-react';
import { formatCount, formatDate, formatDateTime, formatMoney, formatMoneyShort, plural } from '@/lib/format';
import { comparisonLabel, lagosDay } from '@/lib/period';
import {
  DataTable, EmptyState, KpiStrip, OverflowMenu, PageHeader, SectionErrorBoundary, StatusBadge, type Column,
} from '@/components/app';
import { saleBalance, saleItemsLabel, salePaymentStatus, saleRef, unitsSoldRows } from './sales-utils';
import { useSalesPage } from './use-sales-page';
import { SalesFilterBar } from './sales-filter-bar';
import { SaleDetailPanel } from './sale-detail-panel';
import { Button } from '@/components/ui/button';
import { SaleUnavailable } from './sale-unavailable';
import { RecordSaleSheet } from './add-sale-modal';
import { SalesImportModal, SalesImportReceipt } from './sales-import-modal';
import { SalesImportHistory } from './sales-import-history';
import { useCreditReviews } from '@/hooks/use-credit-reviews';
import { useHasOutlet } from '@/hooks/use-hub-scope';
import { CreditReviewDrawer } from '@/components/credits/credit-review-drawer';
import type { CreditReview } from '@/lib/credit-reviews';
import { PaymentReviewSection } from '@/components/payment-reviews/payment-review-section';
import { CashToGiveBackSection } from '@/components/payment-reviews/cash-to-give-back-section';
import { UnfinishedCheckoutsSection } from '@/components/payment-reviews/unfinished-checkouts-section';
import { PaymentReviewDrawer } from '@/components/payment-reviews/payment-review-drawer';
import { useUrlState } from '@/hooks/use-url-state';
import type { SaleRow } from '@/lib/sale-rows';

/** Flagged sales (no credit) waiting for a reviewer. Flagged credit sales are listed on Credits. */
const saleReviewColumns: Column<CreditReview>[] = [
  {
    id: 'customer', header: 'Customer', mobile: 'title',
    cell: (r) => (
      <span className="block min-w-0">
        <span>{r.customerName}</span>
        <span className="block text-xs font-normal text-muted-foreground">#{saleRef(r.saleId)}, {r.reasonLabel}</span>
      </span>
    ),
  },
  { id: 'amount', header: 'Sale amount', align: 'right', mobile: 'value', sortValue: (r) => r.saleAmount ?? 0, cell: (r) => <span className="font-semibold tabular-nums">{formatMoney(r.saleAmount ?? 0)}</span> },
  {
    id: 'saleDate', header: 'Sale date', mobile: 'meta', sortValue: (r) => r.sale?.date ?? '',
    cell: (r) => (
      <span className="block whitespace-nowrap">
        <span>{r.sale ? formatDateTime(r.sale.date) : '-'}</span>
        {r.sale?.movedFrom && <span className="block text-xs text-muted-foreground">Moved from {formatDateTime(r.sale.movedFrom)}</span>}
      </span>
    ),
  },
  { id: 'advised', header: 'Advised action', mobile: 'subtitle', hideBelow: 'lg', cell: (r) => <span>{r.advised.label}{r.advised.customerName ? `: ${r.advised.customerName}` : ''}</span> },
  {
    id: 'raised', header: 'Raised', mobile: 'meta', sortValue: (r) => r.raisedAt,
    cell: (r) => (
      <span className="block whitespace-nowrap">
        <span>{formatDate(r.raisedAt)}</span>
        <span className="block text-xs text-muted-foreground">{r.raisedByName}</span>
      </span>
    ),
  },
];

export default function SalesPage() {
  return (
    <Suspense fallback={null}>
      <Sales />
    </Suspense>
  );
}

function salesColumns(today: string): Column<SaleRow>[] {
  return [
    { id: 'date', header: 'Date', mobile: 'meta', cell: (s) => <span className="whitespace-nowrap tabular-nums">{formatDate(s.date, { day: 'numeric', month: 'short' })}</span> },
    { id: 'ref', header: 'Sale #', hideBelow: 'lg', cell: (s) => <span className="font-mono text-xs text-muted-foreground">#{saleRef(s.id)}</span> },
    {
      id: 'customer', header: 'Customer', mobile: 'title',
      cell: (s) => (
        <span className="inline-flex flex-col">
          <span>{s.customerName}</span>
          <span className="text-xs font-normal text-muted-foreground">{s.channel || 'Walk-In'}{s.offline && ' · Offline'}</span>
        </span>
      ),
    },
    { id: 'items', header: 'Item', mobile: 'subtitle', className: 'max-w-[240px]', cell: (s) => (
      <span className="block min-w-0">
        <span className="block truncate" title={saleItemsLabel(s)}>{saleItemsLabel(s)}</span>
        {s.part && <span className="block text-xs text-muted-foreground">Item {s.part.number} of {s.part.of} in this sale</span>}
      </span>
    ) },
    { id: 'category', header: 'Category', hideBelow: 'xl', cell: (s) => <span className="text-muted-foreground">{s.item?.category || '-'}</span> },
    { id: 'hub', header: 'Hub', hideBelow: 'xl', cell: (s) => <span className="text-muted-foreground">{s.hubName || '-'}</span> },
    {
      id: 'amount', header: 'Amount', align: 'right', mobile: 'value', sortable: true,
      cell: (s) => {
        const { balance } = saleBalance(s);
        return (
          <span className="inline-flex flex-col items-end">
            <span className="font-medium">{formatMoney(s.amount)}</span>
            {s.status !== 'Voided' && balance > 0 && <span className="text-xs text-warning">{formatMoney(balance)} due</span>}
          </span>
        );
      },
    },
    {
      id: 'status', header: 'Payment', mobile: 'meta',
      cell: (s) => {
        const status = salePaymentStatus(s, { today });
        // Method (Cash, Transfer, POS) under the badge, as the old table showed it; not for unpaid credit.
        const method = s.paymentType && s.status !== 'Voided' && s.paymentMode !== PaymentMode.FULL_CREDIT ? s.paymentType : null;
        return (
          <span className="inline-flex flex-col items-start gap-0.5">
            <StatusBadge domain="payment" status={status} />
            {method && <span className="text-xs text-muted-foreground">{method}</span>}
          </span>
        );
      },
    },
  ];
}

function Sales() {
  const { importInputRef, ...p } = useSalesPage();
  const { can, filters, kpis, salesMeta, recordSale } = p;
  const hasOutlet = useHasOutlet();
  // A manual sale needs an Outlet: someone who works only at a Kitchen is not offered Record sale.
  const canCreate = can('sales.create') && hasOutlet;
  const canImport = can('sales.import');
  const saleReviews = useCreditReviews({ status: 'open', kind: 'sale', hubId: p.hubScope.hubIdForApi }, { enabled: can('sales.view') });
  const openSaleReviews = saleReviews.data?.reviews ?? [];
  const [reviewSaleId, setReviewSaleId] = useState<string | null>(null);
  // Till payments sent for review: /sales?payment=<checkout id> opens one (notification links).
  const canReviewPayments = can('sales.review_payments');
  const url = useUrlState();
  const paymentReviewId = canReviewPayments ? url.get('payment') : null;
  const tableLoading = p.salesLoading || p.salesFetching;
  const columns = salesColumns(lagosDay());
  const period = filters.periodText.toLowerCase();
  // A linked sale is brought into view: the figures and payments above push the list off the screen.
  const listRef = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef('');
  useEffect(() => {
    if (!filters.onlySale) scrolledTo.current = '';
    else if (!tableLoading && scrolledTo.current !== filters.onlySale) {
      scrolledTo.current = filters.onlySale;
      listRef.current?.scrollIntoView({ block: 'center' });
    }
  }, [filters.onlySale, tableLoading]);
  const units = unitsSoldRows(kpis.unitsByUnit);
  const [topUnit, ...otherUnits] = units;
  const unitLabel = (u: { unit: string; qty: number }) => `${u.qty.toLocaleString('en-NG')} ${u.unit}`;
  const selectedSkus = p.skuOptions.filter((s) => filters.productIds.includes(s.id));
  const unitsScope = selectedSkus.length
    ? selectedSkus.map((s) => [s.sku, s.name].filter(Boolean).join(' ')).join(', ')
    : filters.categories.length ? filters.categories.join(', ') : 'All categories';
  const deliveriesOnly = filters.channel === SalesChannel.DELIVERY;

  const recordButton = canCreate && (
    <button type="button" onClick={() => p.setShowAddModal(true)} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90">
      <Plus size={16} aria-hidden /> Record sale
    </button>
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 pb-20 md:pb-0">
      <input ref={importInputRef} type="file" accept=".xlsx" className="hidden" aria-hidden tabIndex={-1} onChange={p.handleImportFile} />
      <PageHeader
        title="Sales"
        description="Record sales and check what was sold, to whom, and what is still owed."
        actions={<span className="hidden md:contents">{recordButton}</span>}
        overflow={
          <OverflowMenu
            label="More sales actions"
            items={[
              { label: 'Import sales', icon: <Upload aria-hidden />, onSelect: () => importInputRef.current?.click(), hidden: !canImport },
              { label: 'Import history', icon: <History aria-hidden />, onSelect: () => p.setShowImportHistory(true), hidden: !canImport },
              { label: p.downloadingTemplate ? 'Preparing template…' : 'Catalog sales template', icon: <FileSpreadsheet aria-hidden />, onSelect: () => p.handleDownloadTemplate('catalog'), hidden: !canImport, disabled: p.downloadingTemplate },
              { label: 'Custom product template', icon: <FileSpreadsheet aria-hidden />, onSelect: () => p.handleDownloadTemplate('custom'), hidden: !canImport, disabled: p.downloadingTemplate },
            ]}
          />
        }
      />

      <KpiStrip
        loading={p.summaryFetching}
        cells={[
          {
            label: 'Revenue',
            value: formatMoneyShort(kpis.revenue),
            change: p.revenueChangePct != null ? { pct: p.revenueChangePct, label: comparisonLabel(filters.period) ?? 'vs previous period' } : null,
            detail: p.revenueChangePct == null ? period : undefined,
          },
          { label: 'Sales', value: formatCount(kpis.count), detail: period },
          { label: 'Credit sales', value: formatMoneyShort(kpis.creditAmount), detail: `${plural(kpis.creditCount, 'sale')} on credit`, href: '/credits', tone: kpis.creditAmount > 0 ? 'warning' : 'default' },
          { label: 'Average order', value: formatMoneyShort(kpis.avgOrder), detail: period },
        ]}
      />

      {/* Second strip: profit and volume figures from the same summary (old page showed 7 cards). */}
      <KpiStrip
        label="Profit and volume"
        loading={p.summaryFetching}
        cells={[
          {
            label: 'Profit',
            hidden: !p.isAdmin,
            value: formatMoneyShort(kpis.profit ?? 0),
            change: p.profitChangePct != null ? { pct: p.profitChangePct, label: comparisonLabel(filters.period) ?? 'vs previous period' } : null,
            detail: p.profitChangePct == null ? period : undefined,
            tone: (kpis.profit ?? 0) < 0 ? 'danger' : 'default',
          },
          {
            label: 'Deliveries',
            value: formatCount(kpis.deliveryCount),
            detail: deliveriesOnly ? 'Showing deliveries only' : 'Show delivery sales',
            onClick: () => filters.setChannel(deliveriesOnly ? '' : SalesChannel.DELIVERY),
            active: deliveriesOnly,
          },
          {
            label: 'Units sold',
            value: topUnit ? unitLabel(topUnit) : '0',
            detail: <span title={unitsScope}>{otherUnits.length ? `${otherUnits.map(unitLabel).join(', ')}. ` : ''}{unitsScope}</span>,
          },
        ]}
      />

      {/* Till payments to check, for people with Review payments. Follows the app-wide location. */}
      {canReviewPayments && <PaymentReviewSection hubId={p.hubScope.hubIdForApi} onOpen={(id) => url.set({ payment: id })} />}
      {/* Split till sales a reviewer cancelled after part of the money was taken. */}
      {canReviewPayments && <UnfinishedCheckoutsSection hubId={p.hubScope.hubIdForApi} />}
      {canReviewPayments && <CashToGiveBackSection hubId={p.hubScope.hubIdForApi} />}

      <SalesFilterBar
        filters={filters}
        canPickCustomer={p.canSeeCustomers}
        agents={p.agents}
        categories={p.productCategories}
        skuOptions={p.skuOptions}
        trailing={p.exportMenu}
        resultLabel={tableLoading ? 'Loading sales…' : filters.onlySale ? (
          <>{plural(salesMeta.total, 'sale')}. <Button type="button" variant="link" size="xs" onClick={filters.showAllSales}>Show all sales</Button></>
        ) : salesMeta.totalPages > 1 ? `${(salesMeta.page - 1) * salesMeta.limit + 1} to ${Math.min(salesMeta.page * salesMeta.limit, salesMeta.total)} of ${plural(salesMeta.total, 'sale')}` : plural(salesMeta.total, 'sale')}
      />

      {openSaleReviews.length > 0 && (
        <section aria-labelledby="sales-review-heading" className="space-y-3">
          <h2 id="sales-review-heading" className="text-base font-semibold">
            Flagged for review <span className="font-normal text-muted-foreground">({openSaleReviews.length})</span>
          </h2>
          <SectionErrorBoundary label="Flagged sales">
            <DataTable
              label="Flagged sales waiting for review"
              columns={saleReviewColumns}
              rows={openSaleReviews}
              getRowId={(r) => r.id}
              onRowClick={(r) => setReviewSaleId(r.saleId)}
              defaultSort={{ id: 'raised', dir: 'asc' }}
              pageSize={10}
            />
          </SectionErrorBoundary>
        </section>
      )}
      <PaymentReviewDrawer reviewId={paymentReviewId} onClose={() => url.set({ payment: null })} />
      <CreditReviewDrawer saleId={reviewSaleId} onClose={() => setReviewSaleId(null)} />

      <div ref={listRef} className="scroll-my-24">
      <SectionErrorBoundary label="Sales">
        <DataTable
          label="Sales"
          columns={columns}
          rows={tableLoading ? undefined : p.rows}
          loading={tableLoading}
          getRowId={(s) => s.rowId}
          onRowClick={p.openSale}
          pageSize={p.pageSize}
          manualSort
          sort={filters.sort.startsWith('amount_') ? { id: 'amount', dir: filters.sort === 'amount_asc' ? 'asc' : 'desc' } : null}
          onSortChange={(s) => filters.setSort(s ? `amount_${s.dir}` : 'newest')}
          pagination={{ page: salesMeta.page, totalPages: salesMeta.totalPages, onPageChange: p.setPage, pageSize: p.pageSize, onPageSizeChange: p.setPageSize, total: salesMeta.total }}
          rowClassName={(s) => (s.status === 'Voided' ? 'opacity-60' : undefined)}
          empty={
            <EmptyState
              size="compact"
              icon={<Receipt />}
              title="No sales to show"
              description={filters.onlySale ? 'This sale could not be found, or you do not have access to its location.' : filters.hasFilters ? `No sales match these filters for ${period}.` : `No sales recorded for ${period}.`}
              action={filters.onlySale ? (
                <Button type="button" variant="link" onClick={filters.showAllSales}>Show all sales</Button>
              ) : filters.hasFilters ? (
                <button type="button" onClick={filters.clearAll} className="text-sm font-medium text-primary hover:underline">Clear filters</button>
              ) : recordButton}
            />
          }
        />
      </SectionErrorBoundary>
      </div>

      {/* Phones: Record sale stays in reach at the bottom of the screen. */}
      {canCreate && (
        <div data-bottom-bar className="fixed inset-x-4 bottom-4 z-30 md:hidden">
          <button type="button" onClick={() => p.setShowAddModal(true)} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-md bg-primary text-sm font-medium text-primary-foreground shadow-lg">
            <Plus size={16} aria-hidden /> Record sale
          </button>
        </div>
      )}

      {p.saleId && !p.selectedSale && (
        <SaleUnavailable loading={p.saleFetching} error={p.saleError} onRetry={() => void p.retrySale()} onClose={p.closeDetailPanel} />
      )}

      {p.saleId && p.selectedSale && (
        <SaleDetailPanel
          sale={p.selectedSale}
          detailTab={p.detailTab}
          setDetailTab={p.setDetailTab}
          isEditing={p.isEditing}
          setIsEditing={p.setIsEditing}
          editForm={p.editForm}
          setEditForm={p.setEditForm}
          showVoidConfirm={p.showVoidConfirm}
          setShowVoidConfirm={p.setShowVoidConfirm}
          saleStockLogs={p.saleStockLogs}
          customerSalesHistory={p.customerSalesHistory}
          onClose={p.closeDetailPanel}
          onSelectSale={p.openSale}
          onStartEditing={p.startEditing}
          onSaveEdit={p.saveEdit}
          batchPriceError={p.editBatchPriceError}
          onVoidSale={p.handleVoidSale}
          onUpdateDeliveryStatus={p.handleUpdateDeliveryStatus}
          savingEdit={p.savingEdit}
          voidingSale={p.voidingSale}
          updatingDelivery={p.updatingDelivery}
          can={can}
          isCompanyAdmin={p.isAdmin}
          activeHubs={p.activeHubs}
        />
      )}

      {p.showAddModal && (
        <RecordSaleSheet form={recordSale} onClose={p.closeRecordSale} agents={p.agents} user={p.user} canCreateSale={canCreate} hubName={p.hubScope.hubName} />
      )}

      {p.importFile && <SalesImportModal
        fileName={p.importFile}
        onClose={p.closeImportModal}
        preview={p.importPreview}
        phase={p.importPhase}
        validating={p.validating}
        canConfirm={p.canConfirmImport}
        error={p.importError}
        onConfirm={p.handleImportConfirm}
      />}
      {p.queuedImport && <SalesImportReceipt job={p.queuedImport} onClose={p.closeQueuedImport} />}
      {canImport && p.showImportHistory && <SalesImportHistory onClose={() => p.setShowImportHistory(false)} />}
    </div>
  );
}
