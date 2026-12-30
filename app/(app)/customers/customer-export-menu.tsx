'use client';

import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import type { Customer } from '@/types';
import type { SaleCreditRecord } from '@/types/credits';
import { fetchSales } from '@/hooks/use-queries';
import { useExport } from '@/hooks/use-export';
import { usePermissions } from '@/hooks/use-permissions';
import {
  CUSTOMER_CREDIT_COLUMNS, customerCreditRows, customerCreditTotals, customerSalesColumns, customerSalesRows, customerSalesTotals, customerSlug,
} from '@/lib/exports/customer-history';
import { saleRows } from '@/lib/sale-rows';
import { OverflowMenu } from '@/components/app';
import { customerTitle, hasPhone } from './customer-links';

/** The customer profile's Export button: their sales or credit history, as PDF or Excel. */
export function CustomerExportMenu({ customer, credits, hasSales, loading, scoped }: Readonly<{
  customer: Customer;
  /** Every credit record on file, cleared ones included. */
  credits: SaleCreditRecord[];
  hasSales: boolean;
  loading: boolean;
  /** The viewer sees only their own outlets' records, so the PDF says so. */
  scoped: boolean;
}>) {
  const { can } = usePermissions();
  const { primary, secondary } = customerTitle(customer);
  const slug = customerSlug(primary);
  const who = [secondary, hasPhone(customer.phone) ? customer.phone : null].filter(Boolean).join(', ');
  const heading = (totals: string) => [...(who ? [who] : []), totals, ...(scoped ? ['Only records from the outlets of the person who exported this.'] : [])];
  const creditRows = customerCreditRows(credits);

  const sales = useExport({
    module: `sales-history-${slug}`,
    title: `Sales history: ${primary}`,
    noun: { one: 'purchase', many: 'purchases' },
    columns: customerSalesColumns(credits),
    // Paged from the API: the profile itself loads only the latest 200 sales.
    fetchPage: async (page, limit) => {
      const res = await fetchSales({ customer_id: customer.id, exclude_voided: true, page, limit });
      return { items: res.items.flatMap(saleRows), totalPages: res.meta.totalPages };
    },
    select: customerSalesRows,
    pageSize: 100,
    details: (rows) => heading(customerSalesTotals(rows)),
  });
  const credit = useExport({
    module: `credit-history-${slug}`,
    title: `Credit history: ${primary}`,
    noun: { one: 'credit record', many: 'credit records' },
    columns: CUSTOMER_CREDIT_COLUMNS,
    fetchPage: async () => ({ items: creditRows, totalPages: 1 }),
    details: (rows) => heading(customerCreditTotals(rows)),
  });

  const noSales = hasSales ? undefined : 'No sales to export';
  const noCredit = creditRows.length > 0 ? undefined : 'No credit to export';
  return (
    <OverflowMenu
      size="sm"
      align="start"
      label="Export customer history"
      className="text-xs [&_svg]:size-3.5"
      trigger={{ text: 'Export', icon: <Download aria-hidden />, disabled: loading || sales.pending || credit.pending || !!(noSales && noCredit) }}
      items={[
        { label: 'Sales history (PDF)', icon: <FileText aria-hidden />, onSelect: () => sales.run('pdf'), hidden: !can('sales.view'), disabled: !!noSales, description: noSales },
        { label: 'Sales history (Excel)', icon: <FileSpreadsheet aria-hidden />, onSelect: () => sales.run('xlsx'), hidden: !can('sales.view'), disabled: !!noSales, description: noSales },
        { label: 'Credit history (PDF)', icon: <FileText aria-hidden />, onSelect: () => credit.run('pdf'), hidden: !can('credits.view'), disabled: !!noCredit, description: noCredit },
        { label: 'Credit history (Excel)', icon: <FileSpreadsheet aria-hidden />, onSelect: () => credit.run('xlsx'), hidden: !can('credits.view'), disabled: !!noCredit, description: noCredit },
      ]}
    />
  );
}
