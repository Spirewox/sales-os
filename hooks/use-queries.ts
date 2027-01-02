'use client';

import { useQuery, useMutation, useQueryClient, keepPreviousData, useQueries } from '@tanstack/react-query';
import { useLayoutEffect } from 'react';
import { HAS_API, requireApi } from '@/lib/require-api';
import { submitBulkJob, waitForBulkJob, downloadBulkExport, saveSalesWorkbook } from '@/lib/bulk-jobs';
import { sharedHubMap } from '@/lib/hub-map';
import { ApiError, axiosGet, axiosPost, axiosPatch, axiosDelete, axiosGetBlob, axiosPostForm } from '@/lib/api';
import { customerTypeToApi, customerCompanyNameForApi, customerPhoneForApi } from '@/lib/customer-helpers';
import { mapApiUser } from '@/lib/utils';
import { readListMeta } from '@/lib/fetch-all-pages';
import type { ArchiveStatus } from '@/lib/inventory-archive';
import type { ApiCustomerContactInput } from '@/lib/customer-contacts';
import { readWhoAmICache, writeWhoAmICache } from '@/lib/whoami-cache';
import { MOCK_AUTH, currentMockUser, hasMockSession } from '@/lib/mock-auth';
import {
  ApiUser,
  ApiResponse,
  ApiCreditCustomerSummary,
  ApiCreditRecord,
  ApiListResponse,
  ApiHub,
  ApiCustomer,
  ApiCustomerListResponse,
  ApiCustomerListSummary,
  ApiSale,
  ApiProduct,
  ApiStockLog,
  ApiSupplier,
  ApiSupplierIssue,
  ApiUsersListResponse,
  ApiRole,
  ApiFeedback,
  ApiEnquiry,
  ApiCompensation,
  ApiAuditLog,
  ApiTask,
  ApiSegment,
  ApiDashboardMetricsRaw,
  DashboardMetricsData,
  InventorySalesMetrics,
  ApiProductSupplierRow,
  ApiProductSalesPerformance,
  ProductSupplierRow,
  ProductSalesPerformance,
  DashboardPeriod,
  DashboardSalesSummary,
  DashboardTrendGranularity,
  DashboardCategoryRevenue,
  EMPTY_DASHBOARD_SALES_SUMMARY,
  EMPTY_DASHBOARD_CATEGORY_REVENUE,
  AnalyticsOverviewData,
  EMPTY_ANALYTICS_OVERVIEW,
  ApiBulkImportSaleRow,
  SalesImportValidateResponse,
  SalesImportResult,
  SalesImportChunkResult,
  ApiBulkImportMovementRow,
  InventoryImportValidateResponse,
  InventoryImportResult,
  CustomerImportValidateResponse,
  CustomerImportResult,
  ApiInventoryRequest,
  ApiInventoryRequestLine,
  InventoryRequestStatus,
} from '@/types/api';
import {
  mapCreditCustomerSummary,
  mapCreditRecord,
  buildMetricsFromSummary,
} from '@/lib/credit-mappers';
import {
  feedbackTypeToApi,
  compensationCategoryToApi,
  compensationStatusToApi,
  unwrapApiEntity,
  paginatedList,
} from '@/lib/interaction-payloads';
import {
  mapHub,
  mapCustomer,
  mapSale,
  mapInventoryItem,
  mapStockLog,
  mapSupplier,
  mapSupplierIssue,
  mapProductSupplierRow,
  mapProductSalesPerformance,
  mapAgent,
  mapFeedback,
  mapEnquiry,
  mapCompensation,
  mapAuditLog,
  mapTask,
  mapSegment,
  buildHubMap,
  normalizeDashboardMetrics,
} from '@/lib/api-mappers';
import {
  Compensation,
  Enquiry,
  Feedback,
  Hub,
  InventoryItem,
  FeedbackType,
  FeedbackPriority,
  CustomerListResult,
  CustomerListSummary,
  SalesListResult,
  SalesListSummary,
  AuditLogListResult,
  AuditLogListSummary,
  Supplier,
  SupplierIssue,
  SupplierPurchasesResult,
} from '../types';


function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

type UseQueryEnabledOptions = { enabled?: boolean };

const CUSTOMERS_PAGE_SIZE = 20;
export const SALES_PAGE_SIZE = 25;
const AUDIT_PAGE_SIZE = 25;

const EMPTY_SALES_LIST: SalesListResult = {
  items: [],
  meta: { page: 1, limit: SALES_PAGE_SIZE, total: 0, totalPages: 1 },
  summary: {
    revenue: 0,
    profit: 0,
    count: 0,
    avgOrder: 0,
    creditCount: 0,
    creditAmount: 0,
    deliveryCount: 0,
    revenueChange: 0,
    profitChange: 0,
    unitsByUnit: {},
  },
};

const EMPTY_AUDIT_LIST: AuditLogListResult = {
  items: [],
  meta: { page: 1, limit: AUDIT_PAGE_SIZE, total: 0, totalPages: 1 },
  summary: { total: 0, bulk: 0, sales: 0, inventory: 0, customers: 0 },
};

function defaultSalesSummary(): SalesListSummary {
  return EMPTY_SALES_LIST.summary;
}

function defaultAuditSummary(): AuditLogListSummary {
  return EMPTY_AUDIT_LIST.summary;
}

function parseSalesListResponse(
  raw: unknown,
  hubMap: Record<string, string>,
): SalesListResult {
  let body: unknown = raw;
  if (
    body &&
    typeof body === 'object' &&
    'message' in body &&
    'data' in body &&
    !('items' in body)
  ) {
    body = (body as ApiListResponse<{ items: ApiSale[]; pagination?: SalesListResult['meta']; summary?: SalesListSummary }>).data;
  }

  if (body && typeof body === 'object' && 'items' in body) {
    const data = body as {
      items?: ApiSale[];
      pagination?: Partial<SalesListResult['meta']>;
      summary?: Partial<SalesListSummary>;
    };
    const page = data.pagination?.page ?? 1;
    const limit = data.pagination?.limit ?? SALES_PAGE_SIZE;
    const total = data.pagination?.total ?? 0;
    const totalPages = data.pagination?.totalPages ?? Math.max(1, Math.ceil(total / limit));
    return {
      items: (data.items ?? []).map((s) => mapSale(s, hubMap)),
      meta: { page, limit, total, totalPages },
      summary: { ...defaultSalesSummary(), ...(data.summary ?? {}) },
    };
  }

  if (Array.isArray(body)) {
    return {
      items: body.map((s) => mapSale(s as ApiSale, hubMap)),
      meta: { page: 1, limit: body.length, total: body.length, totalPages: 1 },
      summary: defaultSalesSummary(),
    };
  }

  return EMPTY_SALES_LIST;
}

function parseAuditListResponse(
  raw: unknown,
  hubMap: Record<string, string>,
): AuditLogListResult {
  let body: unknown = raw;
  if (
    body &&
    typeof body === 'object' &&
    'message' in body &&
    'data' in body &&
    !('items' in body)
  ) {
    body = (body as ApiListResponse<{ items: ApiAuditLog[]; pagination?: AuditLogListResult['meta']; summary?: AuditLogListSummary }>).data;
  }

  if (body && typeof body === 'object' && 'items' in body) {
    const data = body as {
      items?: ApiAuditLog[];
      pagination?: Partial<AuditLogListResult['meta']>;
      summary?: Partial<AuditLogListSummary>;
    };
    const page = data.pagination?.page ?? 1;
    const limit = data.pagination?.limit ?? AUDIT_PAGE_SIZE;
    const total = data.pagination?.total ?? 0;
    const totalPages = data.pagination?.totalPages ?? Math.max(1, Math.ceil(total / limit));
    return {
      items: (data.items ?? []).map((l) => mapAuditLog(l, hubMap)),
      meta: { page, limit, total, totalPages },
      summary: { ...defaultAuditSummary(), ...(data.summary ?? {}) },
    };
  }

  if (Array.isArray(body)) {
    return {
      items: body.map((l) => mapAuditLog(l as ApiAuditLog, hubMap)),
      meta: { page: 1, limit: body.length, total: body.length, totalPages: 1 },
      summary: defaultAuditSummary(),
    };
  }

  return EMPTY_AUDIT_LIST;
}

const EMPTY_CUSTOMER_SUMMARY: CustomerListSummary = {
  total: 0,
  b2b: 0,
  b2c: 0,
  repeat: 0,
  totalRevenue: 0,
  avgValue: 0,
  ytdCustomers: 0,
  newThisMonth: 0,
  newLastMonth: 0,
  newCustomersMomPct: 0,
  retentionRate: 0,
};

const EMPTY_CUSTOMER_LIST: CustomerListResult = {
  items: [],
  meta: { page: 1, limit: CUSTOMERS_PAGE_SIZE, total: 0, totalPages: 1 },
  summary: { ...EMPTY_CUSTOMER_SUMMARY },
};

function defaultCustomerListSummary(total: number): CustomerListSummary {
  return { ...EMPTY_CUSTOMER_SUMMARY, total };
}

function normalizeCustomerListSummary(
  summary?: Partial<ApiCustomerListSummary> | null,
  fallbackTotal = 0,
): CustomerListSummary {
  return {
    total: summary?.total ?? fallbackTotal,
    b2b: summary?.b2b ?? 0,
    b2c: summary?.b2c ?? 0,
    repeat: summary?.repeat ?? 0,
    totalRevenue: summary?.totalRevenue ?? 0,
    avgValue: summary?.avgValue ?? 0,
    ytdCustomers: summary?.ytdCustomers ?? 0,
    newThisMonth: summary?.newThisMonth ?? 0,
    newLastMonth: summary?.newLastMonth ?? 0,
    newCustomersMomPct: summary?.newCustomersMomPct ?? 0,
    retentionRate: summary?.retentionRate ?? 0,
  };
}

function isPaginatedCustomerList(value: unknown): value is ApiCustomerListResponse {
  return (
    value !== null &&
    typeof value === 'object' &&
    'meta' in value &&
    'data' in value &&
    Array.isArray((value as ApiCustomerListResponse).data)
  );
}

function parseCustomerListResponse(raw: unknown): {
  data: ApiCustomer[];
  meta: CustomerListResult['meta'];
  summary: CustomerListSummary;
} {
  let body: unknown = raw;

  if (
    body &&
    typeof body === 'object' &&
    'message' in body &&
    'data' in body &&
    !('meta' in body)
  ) {
    body = (body as ApiListResponse<ApiCustomerListResponse>).data;
  }

  if (isPaginatedCustomerList(body)) {
    const list = body;
    const meta = list.meta ?? {
      page: 1,
      limit: list.data?.length ?? 0,
      total: 0,
      totalPages: 1,
    };
    return {
      data: list.data ?? [],
      meta,
      summary: normalizeCustomerListSummary(list.summary, meta.total),
    };
  }

  if (Array.isArray(body)) {
    return {
      data: body,
      meta: { page: 1, limit: body.length, total: body.length, totalPages: 1 },
      summary: defaultCustomerListSummary(body.length),
    };
  }

  return { data: [], meta: EMPTY_CUSTOMER_LIST.meta, summary: EMPTY_CUSTOMER_LIST.summary };
}

async function fetchHubsList(): Promise<Hub[]> {
  if (!HAS_API) return [];
  const res = await axiosGet('hub', true) as ApiListResponse<ApiHub[]>;
  return (res.data ?? []).map(mapHub);
}

const fetchHubMap = () => sharedHubMap(async () => buildHubMap(await fetchHubsList()));

function invalidateCredits(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['saleCredits'] });
  qc.invalidateQueries({ queryKey: ['creditSummary'] });
  qc.invalidateQueries({ queryKey: ['creditMetrics'] });
  qc.invalidateQueries({ queryKey: ['credits'] });
}

// --- Auth ---
export function useWhoAmI() {
  const queryClient = useQueryClient();

  // Hydrate from sessionStorage before paint so warm boots skip the flower gate
  useLayoutEffect(() => {
    const cached = readWhoAmICache();
    if (!cached) return;
    if (queryClient.getQueryData(['whoami']) != null) return;
    queryClient.setQueryData(['whoami'], cached);
    void queryClient.invalidateQueries({ queryKey: ['whoami'] });
  }, [queryClient]);

  return useQuery({
    queryKey: ['whoami'],
    refetchInterval: 60_000,
    queryFn: async () => {
      if (MOCK_AUTH) {
        if (!hasMockSession()) throw new Error('Not signed in (mock)');
        return currentMockUser();
      }
      const res = await axiosGet('auth/whoami', true) as ApiResponse<ApiUser>;
      const user = mapApiUser(res.data);
      writeWhoAmICache(user);
      return user;
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function useAnalyticsOverview(filters?: {
  hub_id?: string;
  period?: string;
  date_from?: string;
  date_to?: string;
}, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['analyticsOverview', filters],
    enabled: opts?.enabled ?? true,
    queryFn: async () => {
      if (!HAS_API) return EMPTY_ANALYTICS_OVERVIEW;
      const params = new URLSearchParams();
      if (filters?.hub_id) params.set('hub_id', filters.hub_id);
      if (filters?.period) params.set('period', filters.period);
      if (filters?.date_from) params.set('date_from', filters.date_from);
      if (filters?.date_to) params.set('date_to', filters.date_to);
      const qs = params.toString();
      const path = qs ? `analytics/overview?${qs}` : 'analytics/overview';
      const res = await axiosGet(path, true) as ApiResponse<AnalyticsOverviewData>;
      const data = res.data ?? EMPTY_ANALYTICS_OVERVIEW;
      return {
        ...EMPTY_ANALYTICS_OVERVIEW,
        ...data,
        sales: {
          ...EMPTY_ANALYTICS_OVERVIEW.sales,
          ...data.sales,
          weeklyTrend: data.sales?.weeklyTrend ?? [],
          dailyTrend: data.sales?.dailyTrend ?? [],
          aovWeeklyTrend: data.sales?.aovWeeklyTrend ?? [],
        },
        products: { ...EMPTY_ANALYTICS_OVERVIEW.products, ...data.products },
        customers: {
          ...EMPTY_ANALYTICS_OVERVIEW.customers,
          ...data.customers,
          acquisitionWeeklyTrend: data.customers?.acquisitionWeeklyTrend ?? [],
          clvDistribution: (data.customers?.clvDistribution ?? []).map((b) => ({
            ...b,
            revenue: b.revenue ?? 0,
          })),
          segmentData: (data.customers?.segmentData ?? []).map((s) => ({
            name: s.name,
            customers: s.customers ?? s.value ?? 0,
            revenue: s.revenue ?? 0,
            value: s.value ?? s.customers ?? 0,
          })),
          topSpenders: (data.customers?.topSpenders ?? []).map((t) => ({
            ...t,
            totalOrders: t.totalOrders ?? 0,
          })),
        },
        credit: {
          ...EMPTY_ANALYTICS_OVERVIEW.credit,
          ...data.credit,
          collectionWeeklyTrend: data.credit?.collectionWeeklyTrend ?? [],
        },
      } satisfies AnalyticsOverviewData;
    },
  });
}

// --- Hubs ---
export function useHubs() {
  return useQuery({
    queryKey: ['hubs'],
    queryFn: fetchHubsList,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useCreateHub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      hub_name: string;
      hub_address?: string;
      hub_phone?: string;
      hub_manager?: string;
      is_active?: boolean;
      location_type?: 'hub' | 'rsp' | 'kitchen';
      parent_hub?: string | null;
      ownership_type?: 'RO' | 'RF';
    }) => {
      requireApi();
      const res = await axiosPost(
        'hub',
        {
          hub_name: dto.hub_name,
          hub_address: dto.hub_address?.trim() || '-',
          hub_phone: dto.hub_phone?.trim() || '-',
          hub_manager: dto.hub_manager,
          is_active: dto.is_active ?? true,
          location_type: dto.location_type,
          parent_hub: dto.parent_hub,
          ownership_type: dto.ownership_type,
        },
        true,
      ) as ApiListResponse<ApiHub>;
      return mapHub(res.data);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hubs'] }),
  });
}

export function useUpdateHub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...dto
    }: {
      id: string;
      hub_name?: string;
      hub_address?: string;
      hub_phone?: string;
      hub_manager?: string | null;
      is_active?: boolean;
      location_type?: 'hub' | 'rsp' | 'kitchen';
      parent_hub?: string | null;
      ownership_type?: 'RO' | 'RF';
    }) => {
      requireApi();
      const res = await axiosPatch(`hub/${id}`, dto, true) as ApiListResponse<ApiHub>;
      return mapHub(res.data);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hubs'] }),
  });
}

export type PosTillRow = {
  deviceId: string;
  label: string;
  lastSeen: string | null;
  boundAt: string | null;
  passkey: boolean;
};

export function usePosTills(hubId?: string, scopeKey?: string) {
  return useQuery({
    queryKey: ['pos-tills', hubId, scopeKey],
    enabled: Boolean(hubId),
    queryFn: async () => {
      requireApi();
      const res = await axiosGet(`hub/${hubId}/pos-devices`, true) as { data: PosTillRow[] };
      return res.data ?? [];
    },
  });
}

export function useCreateTillCode() {
  return useMutation({
    mutationFn: async (hubId: string) => {
      requireApi();
      return axiosPost(`hub/${hubId}/pos-enrollment-codes`, {}, true) as Promise<{
        data: { code: string; expiresAt: string; hubId: string; hubName: string };
      }>;
    },
  });
}

export function useRevokeTill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ hubId, deviceId }: { hubId: string; deviceId: string }) => {
      requireApi();
      return axiosDelete(`hub/${hubId}/pos-devices/${encodeURIComponent(deviceId)}`, true);
    },
    onSuccess: async (_data, vars) => {
      await Promise.all([qc.invalidateQueries({ queryKey: ['pos-tills', vars.hubId] }), qc.invalidateQueries({ queryKey: ['pos-overview'] })]);
    },
  });
}

export function useUpgradeHub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      const res = await axiosPatch(`hub/${id}/upgrade`, {}, true) as ApiListResponse<ApiHub>;
      return mapHub(res.data);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hubs'] }),
  });
}

export function useDowngradeHub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      child_rsp_actions,
      manager_action,
      reassign_hub_id,
      parent_hub_id,
      ownership_type,
    }: {
      id: string;
      child_rsp_actions: { rsp_id: string; action: 'reassign' | 'standalone'; target_hub_id?: string }[];
      manager_action: 'keep' | 'reassign';
      reassign_hub_id?: string;
      parent_hub_id?: string | null;
      ownership_type: 'RO' | 'RF';
    }) => {
      requireApi();
      const res = await axiosPatch(
        `hub/${id}/downgrade`,
        { child_rsp_actions, manager_action, reassign_hub_id, parent_hub_id, ownership_type },
        true,
      ) as ApiListResponse<ApiHub>;
      return mapHub(res.data);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hubs'] }),
  });
}

export function useDeleteHub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      return axiosDelete(`hub/${id}`, true);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hubs'] }),
  });
}

// --- Roles ---
export function useRoles() {
  return useQuery({
    queryKey: ['roles'],
    queryFn: async () => {
      if (!HAS_API) return [];
      const res = await axiosGet('roles', true);
      const list = Array.isArray(res) ? res : (res as ApiListResponse<ApiRole[]>).data ?? [];
      return list as ApiRole[];
    },
  });
}

export function useCreateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      name: string;
      label: string;
      description?: string;
      permissions?: { module: string; submodules: string[] }[];
    }) => axiosPost('roles', dto, true) as Promise<ApiRole>,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['roles'] }),
  });
}

export function useUpdateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      permissions,
      label,
      description,
      hub_scope_ids,
    }: {
      id: string;
      hub_scope_ids?: string[] | null;
      permissions?: { module: string; submodules: string[] }[];
      label?: string;
      description?: string;
    }) => {
      if (!HAS_API) throw new Error('Role updates require API connection');
      return axiosPatch(`roles/${id}`, { permissions, label, description, hub_scope_ids }, true);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['roles'] });
      qc.invalidateQueries({ queryKey: ['whoami'] });
    },
  });
}

export function useDeleteRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => axiosDelete(`roles/${id}`, true),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['roles'] }),
  });
}

// --- Agents (Users) ---
export function useAgents(
  query?: {
    search?: string;
    role_id?: string;
    hub_id?: string;
    status?: string;
    limit?: number;
  },
  options?: UseQueryEnabledOptions,
) {
  return useQuery({
    queryKey: ['agents', query],
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      if (!HAS_API) return [];
      const q = { limit: 200, ...query };
      const res = await axiosGet(`users${buildQuery(q)}`, true) as ApiUsersListResponse;
      return (res.users ?? []).map(mapAgent);
    },
  });
}

export function useCreateAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      full_name: string;
      email: string;
      username?: string;
      phone: string;
      role_id: string;
      hub_id?: string;
      /** Every assigned location; hub_id is the primary among them. */
      hub_ids?: string[];
      restricted_hub_ids?: string[] | null;
    }) => {
      requireApi();
      return axiosPost('users/create', dto, true);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  });
}

export function useUpdateAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      full_name,
      email,
      username,
      phone,
      role_id,
      hub_id,
      hub_ids,
      restricted_hub_ids,
      is_active,
    }: {
      id: string;
      full_name?: string;
      email?: string;
      username?: string;
      phone?: string;
      role_id?: string;
      hub_id?: string;
      hub_ids?: string[];
      restricted_hub_ids?: string[] | null;
      is_active?: boolean;
    }) => {
      requireApi();
      return axiosPatch(
        `users/${id}`,
        { full_name, email, username, phone, role_id, hub_id, hub_ids, restricted_hub_ids, is_active },
        true,
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agents'] });
      qc.invalidateQueries({ queryKey: ['whoami'] });
    },
  });
}

export function useDeleteAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      return axiosDelete(`users/${id}`, true);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  });
}

export function useRegeneratePin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      return axiosPost(`users/${id}/regenerate-pin`, {}, true);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agents'] }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: async (dto: { currentPassword: string; newPassword: string }) => {
      requireApi('Password reset');
      return axiosPost('auth/reset-password', dto, true);
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: async (dto: { email: string }) => {
      requireApi('Password recovery');
      return axiosPost('auth/forgot-password', dto) as Promise<{
        message: string;
      }>;
    },
  });
}

export function useCompletePasswordReset() {
  return useMutation({
    mutationFn: async (dto: { token: string; newPassword: string }) => {
      requireApi('Password reset');
      return axiosPost('auth/reset-password/confirm', dto) as Promise<{
        message: string;
      }>;
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: { full_name?: string; phone?: string }) => {
      requireApi('Profile update');
      return axiosPatch('auth/profile', dto, true) as Promise<{ message: string }>;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['whoami'] });
    },
  });
}

// --- Customers ---
export type CustomerListFilters = {
  search?: string;
  segment_id?: string;
  segment_ids?: string[];
  type?: string;
  hub_id?: string;
  period?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
  sort_by?: 'total_orders' | 'total_spent';
  sort_dir?: 'asc' | 'desc';
  min_orders?: number;
  max_orders?: number;
};

/** One page of customers. Shared by the list and its export. */
export async function fetchCustomers(filters?: CustomerListFilters, signal?: AbortSignal): Promise<CustomerListResult> {
  if (!HAS_API) return EMPTY_CUSTOMER_LIST;
  const params: Record<string, string | number | undefined> = {
    search: filters?.search,
    customer_type: filters?.type ? customerTypeToApi(filters.type) : undefined,
    hub_id: filters?.hub_id,
    segment_id: filters?.segment_id,
    segment_ids: filters?.segment_ids?.length
      ? filters.segment_ids.join(',')
      : undefined,
    period: filters?.period,
    date_from: filters?.date_from,
    date_to: filters?.date_to,
    page: filters?.page,
    limit: filters?.limit,
    sort_by: filters?.sort_by,
    sort_dir: filters?.sort_dir,
    min_orders: filters?.min_orders,
    max_orders: filters?.max_orders,
  };
  const [hubs, raw] = await Promise.all([fetchHubMap(), axiosGet(`customers${buildQuery(params)}`, true, undefined, signal)]);
  const parsed = parseCustomerListResponse(raw);
  return {
    items: parsed.data.map((c) => mapCustomer(c, hubs)),
    meta: { ...parsed.meta, outletScoped: (parsed.meta as { outlet_scoped?: boolean }).outlet_scoped === true },
    summary: parsed.summary,
  };
}

export function useCustomers(filters?: CustomerListFilters, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['customers', filters],
    enabled: options?.enabled ?? true,
    queryFn: ({ signal }) => fetchCustomers(filters, signal),
  });
}

export type CustomerExportFilters = {
  search?: string;
  segment_id?: string;
  segment_ids?: string[];
  type?: string;
  hub_id?: string;
  period?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: 'total_orders' | 'total_spent';
  sort_dir?: 'asc' | 'desc';
  min_orders?: number;
  max_orders?: number;
};

export type EngagementCustomer = {
  id: string;
  name: string;
  /** Company or contact name when the API sends it (shown under the customer). */
  company?: string;
  phone?: string;
  hub: string;
  loyalty: string;
  loyaltyGrade: string | null;
  activity: 'At Risk' | 'Dormant';
  daysSinceLast: number;
  avgInterval: number;
  daysLate: number;
  lastOrderDate: string;
  recommendedAction: string;
  ltv: number;
  totalOrders: number;
  /** Latest feedback, enquiry or compensation logged after the last purchase, if any. */
  lastContactAt?: string | null;
  lastContactKind?: 'feedback' | 'enquiry' | 'compensation' | null;
};

export function useCustomerEngagement(filters?: {
  activity?: 'At Risk' | 'Dormant' | 'All';
  loyalty?: string;
  hub_id?: string;
}, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['customers', 'engagement', filters],
    enabled: options?.enabled ?? true,
    queryFn: async (): Promise<{ items: EngagementCustomer[]; total: number; summaryUpdatedAt?: string; summaryStale?: boolean }> => {
      if (!HAS_API) return { items: [], total: 0 };
      const raw = await axiosGet(
        `customers/engagement${buildQuery({
          activity: filters?.activity,
          loyalty: filters?.loyalty,
          hub_id: filters?.hub_id,
        })}`,
        true,
      ) as { data?: EngagementCustomer[]; meta?: { total?: number; summaryUpdatedAt?: string; summaryStale?: boolean } };
      const items = Array.isArray(raw?.data) ? raw.data : [];
      return { items, total: raw?.meta?.total ?? items.length, summaryUpdatedAt: raw?.meta?.summaryUpdatedAt, summaryStale: raw?.meta?.summaryStale };
    },
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      customer_name: string;
      customer_email?: string;
      customer_phone: string;
      other_phones?: string[];
      customer_type: string;
      customer_location: string;
      company_name?: string;
      assigned_agent?: string;
      business_category?: string;
      /** Business customers: the full contact list, replacing the old one. */
      contacts?: ApiCustomerContactInput[];
      business_address?: string;
      gender?: string;
      family_type?: string;
      marital_status?: string;
      age_group?: string;
      lifestyle?: string;
      employment_status?: string;
      job_type?: string;
      religion?: string;
    }) => {
      const { company_name, customer_type, ...rest } = dto;
      const res = await axiosPost('customers', {
        ...rest,
        customer_type: customerTypeToApi(customer_type),
        customer_phone: customerPhoneForApi(dto.customer_phone),
        ...customerCompanyNameForApi(customer_type, company_name),
      }, true);
      const hubMap = await fetchHubMap();
      // The API may answer with the customer or with { data: customer }.
      return mapCustomer(unwrapApiEntity<ApiCustomer>(res), hubMap);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['dashboardMetrics'] });
    },
  });
}

export function useUpdateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: {
      id: string;
      customer_name?: string;
      customer_email?: string;
      customer_phone?: string;
      /** The person's other numbers, replacing the saved list. */
      other_phones?: string[];
      customer_type?: string;
      customer_location?: string;
      company_name?: string;
      assigned_agent?: string;
      business_category?: string;
      /** Business customers: the full contact list, replacing the old one. */
      contacts?: ApiCustomerContactInput[];
      business_address?: string;
      gender?: string;
      family_type?: string;
      marital_status?: string;
      age_group?: string;
      lifestyle?: string;
      employment_status?: string;
      job_type?: string;
      religion?: string;
    }) => {
      const { company_name, customer_type, customer_phone, ...rest } = dto;
      const res = await axiosPatch(`customers/${id}`, {
        ...rest,
        ...(customer_phone !== undefined ? { customer_phone: customerPhoneForApi(customer_phone) } : {}),
        ...(customer_type !== undefined
          ? {
              customer_type: customerTypeToApi(customer_type),
              ...customerCompanyNameForApi(customer_type, company_name),
            }
          : {}),
      }, true);
      const hubMap = await fetchHubMap();
      // The API may answer with the customer or with { data: customer }.
      return mapCustomer(unwrapApiEntity<ApiCustomer>(res), hubMap);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

export function useDownloadCustomerImportTemplate() {
  return useMutation({
    mutationFn: async () => {
      const buffer = await axiosGetBlob('customers/import/template', true);
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'customer-name-import-template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
  });
}

export function useValidateCustomerImport() {
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const res = await axiosPostForm('customers/import/validate', form, true) as ApiListResponse<CustomerImportValidateResponse> | CustomerImportValidateResponse;
      return unwrapImportResponse(res);
    },
  });
}

export function useImportCustomers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rows: unknown[]) =>
      unwrapImportResponse(
        await axiosPost('customers/import', { rows }, true, 120_000),
      ) as CustomerImportResult,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['auditLogs'] });
      qc.invalidateQueries({ queryKey: ['dashboardMetrics'] });
    },
  });
}

export function useSegments() {
  return useQuery({
    queryKey: ['segments'],
    queryFn: async () => {
      if (!HAS_API) return [];
      const raw = await axiosGet('customers/segments', true);
      const list: ApiSegment[] = Array.isArray(raw) ? raw : (raw as ApiListResponse<ApiSegment[]>).data ?? [];
      return list.map(mapSegment);
    },
  });
}

export function useCreateSegment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: { name: string }) => {
      const raw = await axiosPost('customers/segments', dto, true);
      return mapSegment(unwrapApiEntity<ApiSegment>(raw));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['segments'] }),
  });
}

export function useDeleteSegment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => axiosDelete(`customers/segments/${id}`, true),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['segments'] }),
  });
}

// --- Sales ---
type SalesQueryFilters = {
  status?: string;
  date_from?: string;
  date_to?: string;
  date_field?: string;
  payment_mode?: string;
  hub_id?: string;
  agent_id?: string;
  customer_id?: string;
  /** One sale, for links that open a sale. */
  sale_id?: string;
  channel?: string;
  /** Comma-separated product categories */
  categories?: string;
  /** Comma-separated catalog product ids */
  product_ids?: string;
  search?: string;
  exclude_voided?: boolean;
  page?: number;
  limit?: number;
  sort_by?: 'quantity' | 'amount';
  sort_dir?: 'asc' | 'desc';
};

/** One page of sales, without the figures: useSalesSummary has those. Shared by the list and its export. */
export async function fetchSales(filters?: SalesQueryFilters, signal?: AbortSignal): Promise<Omit<SalesListResult, 'summary'>> {
  if (!HAS_API) return EMPTY_SALES_LIST;
  const params: Record<string, string | number | boolean | undefined> = {
    status: filters?.status,
    date_from: filters?.date_from,
    date_to: filters?.date_to,
    date_field: filters?.date_field,
    payment_mode: filters?.payment_mode,
    hub_id: filters?.hub_id,
    agent_id: filters?.agent_id,
    customer_id: filters?.customer_id,
    sale_id: filters?.sale_id,
    channel: filters?.channel,
    categories: filters?.categories,
    product_ids: filters?.product_ids,
    search: filters?.search,
    exclude_voided: filters?.exclude_voided,
    page: filters?.page,
    limit: filters?.limit,
    sort_by: filters?.sort_by,
    sort_dir: filters?.sort_dir,
    include: 'rows',
  };
  const [hubMap, raw] = await Promise.all([fetchHubMap(), axiosGet(`sales${buildQuery(params)}`, true, undefined, signal)]);
  const { items, meta } = parseSalesListResponse(raw, hubMap);
  return { items, meta };
}

export function useSales(
  filters?: SalesQueryFilters,
  options?: UseQueryEnabledOptions,
) {
  return useQuery({
    queryKey: ['sales', filters],
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => fetchSales(filters, signal),
  });
}

/** KPI summary only — omits page so paging the table does not refetch metrics. */
async function fetchSalesSummary(filters?: Omit<SalesQueryFilters, 'page' | 'limit'>, signal?: AbortSignal): Promise<SalesListSummary> {
  if (!HAS_API) return EMPTY_SALES_LIST.summary;
  const params: Record<string, string | number | boolean | undefined> = {
    status: filters?.status,
    date_from: filters?.date_from,
    date_to: filters?.date_to,
    date_field: filters?.date_field,
    payment_mode: filters?.payment_mode,
    hub_id: filters?.hub_id,
    agent_id: filters?.agent_id,
    customer_id: filters?.customer_id,
    sale_id: filters?.sale_id,
    channel: filters?.channel,
    categories: filters?.categories,
    product_ids: filters?.product_ids,
    search: filters?.search,
    exclude_voided: filters?.exclude_voided,
    page: 1,
    limit: 1,
    include: 'summary',
  };
  const raw = await axiosGet(`sales${buildQuery(params)}`, true, undefined, signal);
  return parseSalesListResponse(raw, {}).summary;
}

export function useSalesSummary(
  filters?: Omit<SalesQueryFilters, 'page' | 'limit'>,
  options?: UseQueryEnabledOptions,
) {
  return useQuery({
    queryKey: ['sales-summary', filters],
    enabled: options?.enabled ?? true,
    queryFn: ({ signal }) => fetchSalesSummary(filters, signal),
  });
}

/** One sales summary per filter set (e.g. one per location), sharing useSalesSummary's cache. */
export function useSalesSummaries(filtersList: Omit<SalesQueryFilters, 'page' | 'limit'>[], options?: UseQueryEnabledOptions) {
  return useQueries({
    queries: filtersList.map((filters) => ({
      queryKey: ['sales-summary', filters],
      enabled: options?.enabled ?? true,
      queryFn: ({ signal }) => fetchSalesSummary(filters, signal),
    })),
  });
}

export function useCreateSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      customer_id: string;
      hub_id: string;
      amount: number;
      discount?: number;
      amount_paid?: number;
      payment_mode: string;
      payment_type?: string;
      due_date?: string;
      payment_terms?: string;
      channel?: string;
      delivery_status?: string;
      delivery_address?: string;
      notes?: string;
      profit_margin?: number;
      profit_amount?: number;
      date?: string;
      item?: {
        product_id?: string;
        product_name?: string;
        quantity: number;
        unit?: string;
        sale_unit?: string;
        category?: string;
        batch_number?: string;
      };
    }) => {
      const res = await axiosPost('sales', dto, true) as ApiListResponse<{ sale: ApiSale; credit_record?: ApiCreditRecord }>;
      return {
        sale: mapSale(res.data.sale),
        creditRecord: res.data.credit_record ? mapCreditRecord(res.data.credit_record) : undefined,
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['sales-summary'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['inventory-sales-metrics'] });
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
      qc.invalidateQueries({ queryKey: ['product-batches'] });
      invalidateCredits(qc);
      qc.invalidateQueries({ queryKey: ['dashboardMetrics'] });
    },
  });
}

export function useUpdateSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: { id: string; [key: string]: unknown }) => {
      const res = await axiosPatch(`sales/${id}`, dto, true) as ApiListResponse<ApiSale>;
      const hubMap = await fetchHubMap();
      return mapSale(res.data, hubMap);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['sales-summary'] });
      qc.invalidateQueries({ queryKey: ['inventory-sales-metrics'] });
    },
  });
}

export function useUpdateSaleStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await axiosPatch(`sales/${id}/status`, { status }, true) as ApiListResponse<ApiSale>;
      return mapSale(res.data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['sales-summary'] });
    },
  });
}

export function useUpdateDeliveryStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, delivery_status, delivery_address }: { id: string; delivery_status: string; delivery_address?: string }) => {
      const res = await axiosPatch(`sales/${id}/delivery`, { delivery_status, delivery_address }, true) as ApiListResponse<ApiSale>;
      return mapSale(res.data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['sales-summary'] });
    },
  });
}

export function useVoidSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await axiosPatch(`sales/${id}/void`, {}, true) as ApiListResponse<ApiSale>;
      return mapSale(res.data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['sales-summary'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['inventory-sales-metrics'] });
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
      invalidateCredits(qc);
    },
  });
}

export function invalidateSalesImportQueries(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['sales'] });
  qc.invalidateQueries({ queryKey: ['sales-summary'] });
  qc.invalidateQueries({ queryKey: ['customers'] });
  qc.invalidateQueries({ queryKey: ['inventory'] });
  qc.invalidateQueries({ queryKey: ['inventory-sales-metrics'] });
  qc.invalidateQueries({ queryKey: ['stockLogs'] });
  invalidateCredits(qc);
  qc.invalidateQueries({ queryKey: ['dashboardMetrics'] });
}

function unwrapImportResponse<T>(response: ApiListResponse<T> | T): T {
  if (response && typeof response === 'object' && 'data' in response) {
    return (response as ApiListResponse<T>).data;
  }
  return response as T;
}

export const SALES_IMPORT_TIMEOUT_MS = 120_000;

export function useExportSales() {
  return useMutation({
    mutationFn: async (filters?: Omit<SalesQueryFilters, 'page' | 'limit'>) => {
      const params: Record<string, string | number | boolean | undefined> = {
        status: filters?.status,
        date_from: filters?.date_from,
        date_to: filters?.date_to,
        date_field: filters?.date_field,
        payment_mode: filters?.payment_mode,
        hub_id: filters?.hub_id,
        agent_id: filters?.agent_id,
        customer_id: filters?.customer_id,
        sale_id: filters?.sale_id,
        channel: filters?.channel,
        categories: filters?.categories,
        product_ids: filters?.product_ids,
        search: filters?.search,
        exclude_voided: filters?.exclude_voided,
        sort_by: filters?.sort_by,
        sort_dir: filters?.sort_dir,
      };
      const job = await submitBulkJob('sales-export', { ...params, request_id: crypto.randomUUID() });
      if (job) return downloadBulkExport(await waitForBulkJob(job));
      saveSalesWorkbook(await axiosGetBlob(`sales/export${buildQuery(params)}`, true));
    },
  });
}

export function useDownloadSalesImportTemplate() {
  return useMutation({
    mutationFn: async (type: 'catalog' | 'custom' = 'catalog') => {
      requireApi();
      const buffer = await axiosGetBlob(
        `sales/import/template?type=${type}`,
        true,
        SALES_IMPORT_TIMEOUT_MS,
      );
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sales-import-${type}-template.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });
}

export function useValidateSalesImport() {
  return useMutation({
    mutationFn: async (file: File) => {
      requireApi();
      const form = new FormData();
      form.append('file', file);
      const res = await axiosPostForm(
        'sales/import/validate',
        form,
        true,
        SALES_IMPORT_TIMEOUT_MS,
      ) as ApiListResponse<SalesImportValidateResponse> | SalesImportValidateResponse;
      return unwrapImportResponse(res);
    },
  });
}

export function useImportSales() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rows: ApiBulkImportSaleRow[]) => {
      requireApi();
      const res = await axiosPost('sales/import', { rows }, true) as ApiListResponse<SalesImportResult> | SalesImportResult;
      return unwrapImportResponse(res);
    },
    onSuccess: () => invalidateSalesImportQueries(qc),
  });
}

export async function confirmSalesImport(args: {
  validate_audit_id: string;
}): Promise<SalesImportChunkResult> {
  requireApi();
  const res = await axiosPost(
    'sales/import/confirm',
    {
      validate_audit_id: args.validate_audit_id,
      offset: 0,
      limit: 500,
    },
    true,
    SALES_IMPORT_TIMEOUT_MS,
  ) as ApiListResponse<SalesImportChunkResult> | SalesImportChunkResult;
  return unwrapImportResponse(res);
}

/** @deprecated Prefer confirmSalesImport — imports are atomic (all-or-nothing). */
export const SALES_IMPORT_CHUNK_SIZE = 500;

export async function confirmSalesImportChunk(args: {
  validate_audit_id: string;
  offset: number;
  limit?: number;
}): Promise<SalesImportChunkResult> {
  return confirmSalesImport({ validate_audit_id: args.validate_audit_id });
}

function invalidateInventoryImportQueries(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['inventory'] });
  qc.invalidateQueries({ queryKey: ['stockLogs'] });
  qc.invalidateQueries({ queryKey: ['dashboardMetrics'] });
}

export function useDownloadInventoryImportTemplate() {
  return useMutation({
    mutationFn: async () => {
      requireApi();
      const buffer = await axiosGetBlob('inventory/import/template', true);
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'inventory-import-template.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    },
  });
}

export function useValidateInventoryImport() {
  return useMutation({
    mutationFn: async (file: File) => {
      requireApi();
      const form = new FormData();
      form.append('file', file);
      const res = await axiosPostForm('inventory/import/validate', form, true) as ApiListResponse<InventoryImportValidateResponse> | InventoryImportValidateResponse;
      return unwrapImportResponse(res);
    },
  });
}

export function useImportInventory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ rows, auditId, onProgress }: {
      rows: ApiBulkImportMovementRow[]; auditId?: string; onProgress?: (processed: number) => void;
    }) => {
      requireApi();
      if (auditId) {
        const queued = await submitBulkJob('inventory-import', { validate_audit_id: auditId });
        if (queued) {
          const job = await waitForBulkJob(queued, progress => onProgress?.(progress.processed));
          if (!job.result) throw new Error('The import result is unavailable.');
          return job.result;
        }
      }
      const res = await axiosPost(
        'inventory/import',
        { rows, ...(auditId ? { validate_audit_id: auditId } : {}) },
        true,
        120_000,
      ) as ApiListResponse<InventoryImportResult> | InventoryImportResult;
      return unwrapImportResponse(res);
    },
    onSuccess: () => invalidateInventoryImportQueries(qc),
  });
}

// --- Inventory ---
export function useInventory(filters?: { hub_id?: string; category?: string; low_stock?: boolean; search?: string; status?: ArchiveStatus }, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['inventory', filters],
    enabled: options?.enabled ?? true,
    queryFn: async ({ signal }) => {
      if (!HAS_API) return [];
      const params: Record<string, string | boolean | undefined> = {
        hub_id: filters?.hub_id,
        category: filters?.category,
        search: filters?.search,
        low_stock: filters?.low_stock ? 'true' : undefined,
        // Active is the API's default; pickers and live stock leave it out.
        status: filters?.status && filters.status !== 'active' ? filters.status : undefined,
      };
      const [hubMap, res] = await Promise.all([
        fetchHubMap(),
        axiosGet(`inventory${buildQuery(params)}`, true, undefined, signal) as Promise<ApiListResponse<ApiProduct[]>>,
      ]);
      return (res.data ?? []).map((p) => mapInventoryItem(p, hubMap));
    },
  });
}

function useProductStatusChange(action: 'archive' | 'restore') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { id: string }): Promise<InventoryItem> => {
      requireApi();
      const hubMap = await fetchHubMap();
      const res = await axiosPatch(`inventory/${encodeURIComponent(id)}/${action}`, {}, true) as { data: ApiProduct };
      return mapInventoryItem(res.data, hubMap);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['inventory-sales-metrics'] });
    },
    // A 409 means the stock or requests changed: refresh so the hint matches the server.
    onError: () => qc.invalidateQueries({ queryKey: ['inventory'] }),
  });
}

/** Archive a product: it leaves the stock list and pickers; its history stays. 409 while stock or open requests remain. */
export const useArchiveProduct = () => useProductStatusChange('archive');
/** Bring an archived product back to the stock list and pickers. */
export const useRestoreProduct = () => useProductStatusChange('restore');

export function useInventorySalesMetrics(filters?: {
  hub_id?: string;
  period?: string;
  date_from?: string;
  date_to?: string;
}) {
  return useQuery({
    queryKey: ['inventory-sales-metrics', filters],
    queryFn: async (): Promise<InventorySalesMetrics> => {
      if (!HAS_API) {
        return {
          volumeByUnit: { Kg: 0, Litres: 0, Units: 0, ml: 0 },
          topSellers: [],
          mostVolatile: [],
          mealsServed: 0,
        };
      }
      const params: Record<string, string | undefined> = {
        hub_id: filters?.hub_id,
        period: filters?.period,
        date_from: filters?.date_from,
        date_to: filters?.date_to,
      };
      const res = await axiosGet(
        `inventory/sales-metrics${buildQuery(params)}`,
        true,
      ) as ApiListResponse<InventorySalesMetrics>;
      return res.data ?? {
        volumeByUnit: { Kg: 0, Litres: 0, Units: 0, ml: 0 },
        topSellers: [],
        mostVolatile: [],
        mealsServed: 0,
      };
    },
  });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: object) => {
      const res = await axiosPost('inventory', dto, true, 120_000) as ApiListResponse<ApiProduct>;
      const hubMap = await fetchHubMap();
      return mapInventoryItem(res.data, hubMap);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
    },
  });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: { id: string; [key: string]: unknown }) => {
      const res = await axiosPatch(`inventory/${id}`, dto, true) as ApiListResponse<ApiProduct>;
      const hubMap = await fetchHubMap();
      return mapInventoryItem(res.data, hubMap);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inventory'] }),
  });
}

export type StockLogsQueryResult = {
  data: ReturnType<typeof mapStockLog>[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
};

const EMPTY_STOCK_LOGS_RESULT: StockLogsQueryResult = {
  data: [],
  meta: { page: 1, limit: 0, total: 0, totalPages: 1, hasMore: false },
};

export type StockLogFilters = {
  item_id?: string;
  hub_id?: string;
  type?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
};

/** One page of stock movements. Shared by the list and its CSV export. */
export async function fetchStockLogs(filters?: StockLogFilters, signal?: AbortSignal): Promise<StockLogsQueryResult> {
  if (!HAS_API) return EMPTY_STOCK_LOGS_RESULT;
  const [hubMap, res] = await Promise.all([
    fetchHubMap(),
    axiosGet(`inventory/stock-logs${buildQuery(filters ?? {})}`, true, undefined, signal) as Promise<ApiListResponse<ApiStockLog[]>>,
  ]);
  const rows = (res.data ?? []).map((l) => mapStockLog(l, hubMap));
  const page = res.meta?.page ?? filters?.page ?? 1;
  const limit = res.meta?.limit ?? filters?.limit ?? rows.length;
  const total = res.meta?.total ?? rows.length;
  const totalPages =
    res.meta?.totalPages ?? Math.max(1, Math.ceil(total / Math.max(1, limit || 1)));
  const hasMore =
    typeof res.meta?.hasMore === 'boolean'
      ? res.meta.hasMore
      : page * Math.max(1, limit) < total;
  return {
    data: rows,
    meta: { page, limit, total, totalPages, hasMore },
  };
}

export function useStockLogs(filters?: StockLogFilters | null) {
  return useQuery({
    queryKey: ['stockLogs', filters],
    enabled: filters !== null,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<StockLogsQueryResult> => {
      if (filters === null) return EMPTY_STOCK_LOGS_RESULT;
      return fetchStockLogs(filters, signal);
    },
  });
}

export function useProductBatches(
  productId: string | null,
  options?: { includeDepleted?: boolean },
) {
  const includeDepleted = options?.includeDepleted === true;
  return useQuery({
    queryKey: ['product-batches', productId, includeDepleted ? 'depleted' : 'open'],
    enabled: !!productId,
    queryFn: async (): Promise<
      Array<{
        batchNumber: string;
        quantityRemaining: number;
        unitCost: number;
        unitPrice: number;
        cartonPrice?: number;
        cartonWeight?: number;
        stockLogId?: string;
        purchaseLogId?: string;
        expiryDate?: string;
        receivedDate?: string;
        supplier?: string;
        uom?: string;
      }>
    > => {
      if (!productId || !HAS_API) return [];
      const qs = includeDepleted ? '?include_depleted=true' : '';
      const res = await axiosGet(
        `inventory/${productId}/batches${qs}`,
        true,
      ) as ApiListResponse<
        Array<{
          batch_number: string;
          quantity_remaining: number;
          unit_cost: number;
          unit_price?: number;
          carton_price?: number;
          carton_weight?: number;
          stock_log_id?: string;
          purchase_log_id?: string;
          expiry_date?: string;
          received_date?: string;
          supplier?: string;
          uom?: string;
        }>
      >;
      return (res.data ?? []).map((b) => ({
        batchNumber: b.batch_number,
        quantityRemaining: b.quantity_remaining,
        unitCost: b.unit_cost ?? 0,
        unitPrice: b.unit_price ?? 0,
        cartonPrice: b.carton_price ?? 0,
        cartonWeight: b.carton_weight ?? 0,
        stockLogId: b.stock_log_id ?? b.purchase_log_id,
        purchaseLogId: b.purchase_log_id,
        expiryDate: b.expiry_date ? String(b.expiry_date).slice(0, 10) : undefined,
        receivedDate: b.received_date ? String(b.received_date).slice(0, 10) : undefined,
        supplier: b.supplier,
        uom: b.uom,
      }));
    },
  });
}

export function useUpdatePurchaseBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      logId,
      unit_cost,
      unit_price,
    }: {
      logId: string;
      unit_cost?: number;
      unit_price?: number;
    }) => {
      const res = await axiosPatch(
        `inventory/stock-logs/${logId}`,
        { unit_cost, unit_price },
        true,
      );
      return res;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['product-batches'] });
    },
  });
}

export function useProductSuppliers(productId: string | null) {
  return useQuery({
    queryKey: ['product-suppliers', productId],
    enabled: !!productId,
    queryFn: async (): Promise<ProductSupplierRow[]> => {
      if (!productId || !HAS_API) return [];
      const res = await axiosGet(
        `inventory/${productId}/suppliers`,
        true,
      ) as ApiListResponse<ApiProductSupplierRow[]>;
      return (res.data ?? []).map(mapProductSupplierRow);
    },
  });
}

export function useProductSalesPerformance(productId: string | null) {
  return useQuery({
    queryKey: ['product-sales-performance', productId],
    enabled: !!productId,
    queryFn: async (): Promise<ProductSalesPerformance | null> => {
      if (!productId || !HAS_API) return null;
      const res = await axiosGet(
        `inventory/${productId}/sales-performance`,
        true,
      ) as ApiListResponse<ApiProductSalesPerformance>;
      return mapProductSalesPerformance(res.data);
    },
  });
}

export function useCustomer(id: string | null) {
  return useQuery({
    queryKey: ['customer', id],
    enabled: !!id,
    queryFn: async () => {
      if (!id || !HAS_API) return null;
      const [hubMap, raw] = await Promise.all([fetchHubMap(), axiosGet(`customers/${id}`, true)]);
      const entity = unwrapApiEntity<ApiCustomer>(raw);
      return mapCustomer(entity, hubMap);
    },
  });
}

export function useRecordStockMove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: object) => {
      const hubMap = await fetchHubMap();
      const res = await axiosPost('inventory/stock-logs', dto, true) as {
        data?: { product?: unknown; log?: ApiStockLog } | ApiStockLog;
      };
      const payload = res.data;
      if (payload && typeof payload === 'object' && 'log' in payload && payload.log) {
        return {
          product: payload.product,
          log: mapStockLog(payload.log, hubMap),
        };
      }
      return { log: mapStockLog(payload as ApiStockLog, hubMap) };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['supplierPurchases'] });
      qc.invalidateQueries({ queryKey: ['product-suppliers'] });
      qc.invalidateQueries({ queryKey: ['product-sales-performance'] });
      qc.invalidateQueries({ queryKey: ['product-batches'] });
    },
  });
}

export function useSuppliers(filters?: {
  search?: string;
  business_type?: string;
  hub_id?: string;
  category?: string;
  is_active?: boolean;
  code_from?: string;
  code_to?: string;
  page?: number;
  limit?: number;
  sort_by?: 'rating' | 'total_spend';
  sort_dir?: 'asc' | 'desc';
}) {
  return useQuery({
    queryKey: ['suppliers', filters],
    queryFn: async ({ signal }): Promise<{
      items: Supplier[];
      summary: { total: number; active: number; openIssues: number };
    }> => {
      if (!HAS_API) return { items: [], summary: { total: 0, active: 0, openIssues: 0 } };
      const [hubMap, raw] = await Promise.all([
        fetchHubMap(),
        axiosGet(`suppliers${buildQuery(filters ?? {})}`, true, undefined, signal) as Promise<{
          data?: ApiSupplier[];
          summary?: { total?: number; active?: number; open_issues?: number };
        }>,
      ]);
      return {
        items: (raw.data ?? []).map((s) => mapSupplier(s, hubMap)),
        summary: {
          total: raw.summary?.total ?? 0,
          active: raw.summary?.active ?? 0,
          openIssues: raw.summary?.open_issues ?? 0,
        },
      };
    },
  });
}

export function useSupplier(id: string | null) {
  return useQuery({
    queryKey: ['supplier', id],
    enabled: !!id,
    queryFn: async () => {
      if (!id || !HAS_API) return null;
      const hubMap = await fetchHubMap();
      const raw = await axiosGet(`suppliers/${id}`, true) as ApiSupplier;
      return mapSupplier(raw, hubMap);
    },
  });
}

export function useCreateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: Record<string, unknown>) => {
      const hubMap = await fetchHubMap();
      const raw = await axiosPost('suppliers', dto, true) as ApiSupplier;
      return mapSupplier(raw, hubMap);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['suppliers'] }),
  });
}

export function useUpdateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: { id: string } & Record<string, unknown>) => {
      const hubMap = await fetchHubMap();
      const raw = await axiosPatch(`suppliers/${id}`, dto, true) as ApiSupplier;
      return mapSupplier(raw, hubMap);
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplier', vars.id] });
    },
  });
}

export function useSupplierPurchases(supplierId: string | null) {
  return useQuery({
    queryKey: ['supplierPurchases', supplierId],
    enabled: !!supplierId,
    queryFn: async (): Promise<SupplierPurchasesResult> => {
      if (!supplierId || !HAS_API) {
        return { items: [], summary: { orderCount: 0, totalSpend: 0, avgOrder: 0 } };
      }
      const hubMap = await fetchHubMap();
      const raw = await axiosGet(`suppliers/${supplierId}/purchases?limit=200`, true) as {
        data?: ApiStockLog[];
        summary?: { order_count?: number; total_spend?: number; avg_order?: number };
      };
      return {
        items: (raw.data ?? []).map((l) => mapStockLog(l, hubMap)),
        summary: {
          orderCount: raw.summary?.order_count ?? 0,
          totalSpend: raw.summary?.total_spend ?? 0,
          avgOrder: raw.summary?.avg_order ?? 0,
        },
      };
    },
  });
}

/** The issues endpoint may return a bare array or a `{ data: [...] }` envelope. */
export function supplierIssueRows(raw: unknown): ApiSupplierIssue[] {
  if (Array.isArray(raw)) return raw as ApiSupplierIssue[];
  const data = (raw as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as ApiSupplierIssue[]) : [];
}

export function useSupplierIssues(supplierId: string | null) {
  return useQuery({
    queryKey: ['supplierIssues', supplierId],
    enabled: !!supplierId,
    queryFn: async (): Promise<SupplierIssue[]> => {
      if (!supplierId || !HAS_API) return [];
      const raw = await axiosGet(`suppliers/${supplierId}/issues`, true);
      const list = supplierIssueRows(raw);
      return list.map(mapSupplierIssue);
    },
  });
}

/**
 * Issues for many suppliers at once (the API only exposes a per-supplier
 * endpoint). Fetched in batches of 8 so the list page can show an accurate
 * open-issue count on every row.
 */
export function useAllSupplierIssues(supplierIds: string[]) {
  const ids = [...supplierIds].sort();
  return useQuery({
    queryKey: ['supplierIssues', 'all', ids],
    enabled: HAS_API && ids.length > 0,
    staleTime: 60_000,
    queryFn: async (): Promise<SupplierIssue[]> => {
      const all: SupplierIssue[] = [];
      for (let i = 0; i < ids.length; i += 8) {
        const rows = await Promise.all(
          ids.slice(i, i + 8).map(async (id) => {
            try {
              const raw = await axiosGet(`suppliers/${id}/issues`, true);
              const list = supplierIssueRows(raw);
              return list.map(mapSupplierIssue);
            } catch {
              return [];
            }
          }),
        );
        rows.forEach((r) => all.push(...r));
      }
      return all;
    },
  });
}

export function useCreateSupplierIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      supplierId,
      ...dto
    }: {
      supplierId: string;
      type: string;
      severity: string;
      description: string;
      related_item_id?: string;
    }) => {
      const raw = await axiosPost(`suppliers/${supplierId}/issues`, dto, true) as ApiSupplierIssue;
      return mapSupplierIssue(raw);
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['supplierIssues', vars.supplierId] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplierIssues', 'all'] });
    },
  });
}

export function useUpdateSupplierIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      supplierId,
      issueId,
      ...dto
    }: {
      supplierId: string;
      issueId: string;
      status?: string;
      resolution_note?: string;
    }) => {
      const raw = await axiosPatch(
        `suppliers/${supplierId}/issues/${issueId}`,
        dto,
        true,
      ) as ApiSupplierIssue;
      return mapSupplierIssue(raw);
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['supplierIssues', vars.supplierId] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplierIssues', 'all'] });
    },
  });
}

export function useTransferStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: object) => axiosPost('inventory/transfer', dto, true),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['product-batches'] });
    },
  });
}

export function useReconcileProductStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (productId: string) => {
      const res = await axiosPost(
        `inventory/${productId}/reconcile-stock`,
        {},
        true,
      ) as {
        message?: string;
        data?: {
          previous_stock?: number;
          current_stock?: number;
          changed?: boolean;
          product?: ApiProduct;
        };
      };
      return res;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['product-batches'] });
    },
  });
}

/**
 * One stock movement per item. The API takes { movements: StockMoveDto[] }; the forms build
 * { type, notes, updates }, which the API refused with a 400 before this mapped it.
 */
/** An Outlet a request can go to: every active Outlet, whatever locations the user works at. */
export interface RequestSource { id: string; name: string; locationType: string; code?: string; parentHubId: string | null }
/** What an Outlet stocks, for a request line (no costs or prices). */
export interface RequestSourceProduct {
  id: string; name: string; sku: string; category: string; unitOfMeasure: string; currentStock: number;
  cartonWeight?: number; sizeQty?: number; sizeUnit?: string;
}

export function useRequestSources(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['inventory-request-sources'],
    enabled: HAS_API && (options?.enabled ?? true),
    staleTime: 60_000,
    queryFn: async (): Promise<RequestSource[]> => {
      const res = (await axiosGet('inventory/requests/sources', true)) as { data: { id: string; name: string; location_type: string; code: string | null; parent_hub: string | null }[] };
      return res.data.map((h) => ({ id: h.id, name: h.name, locationType: h.location_type, code: h.code ?? undefined, parentHubId: h.parent_hub }));
    },
  });
}

export function useRequestSourceProducts(hubId: string | undefined) {
  return useQuery({
    queryKey: ['inventory-request-source-products', hubId],
    enabled: HAS_API && !!hubId,
    queryFn: async (): Promise<RequestSourceProduct[]> => {
      const res = (await axiosGet(`inventory/requests/sources/${hubId}/products`, true)) as {
        data: { id: string; name: string; sku: string; category: string; unit_of_measure: string; current_stock: number; carton_weight: number | null; size_qty: number | null; size_unit: string | null }[];
      };
      return res.data.map((p) => ({
        id: p.id, name: p.name, sku: p.sku, category: p.category, unitOfMeasure: p.unit_of_measure, currentStock: p.current_stock,
        cartonWeight: p.carton_weight ?? undefined, sizeQty: p.size_qty ?? undefined, sizeUnit: p.size_unit ?? undefined,
      }));
    },
  });
}

/** An Outlet product as a Kitchen picks it for its stock: name, category, unit and size, no costs or prices. */
export interface OutletProduct {
  name: string; category: string; unitOfMeasure: string;
  sizeQty?: number; sizeUnit?: string; cartonWeight?: number;
}

/** Every product our Outlets sell, once by name and category (GET inventory/requests/outlet-products). */
export function useOutletProducts(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['inventory-outlet-products'],
    enabled: HAS_API && (options?.enabled ?? true),
    staleTime: 60_000,
    queryFn: async (): Promise<OutletProduct[]> => {
      const res = (await axiosGet('inventory/requests/outlet-products', true)) as {
        data: { name: string; category: string; unit_of_measure: string; size_qty: number | null; size_unit: string | null; carton_weight: number | null }[];
      };
      return res.data.map((p) => ({
        name: p.name, category: p.category, unitOfMeasure: p.unit_of_measure,
        sizeQty: p.size_qty ?? undefined, sizeUnit: p.size_unit ?? undefined, cartonWeight: p.carton_weight ?? undefined,
      }));
    },
  });
}

export function useBatchStockUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ type, notes, updates }: { type: string; notes?: string; updates: { item_id: string; quantity: number; [key: string]: unknown }[] }) =>
      axiosPost('inventory/batch', { movements: updates.map((u) => ({ ...u, type, notes })) }, true),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
}

export interface InventoryRequestFilters {
  status?: InventoryRequestStatus;
  requesting_location?: string;
  fulfilling_hub?: string;
}

export function useInventoryRequests(filters?: InventoryRequestFilters) {
  return useQuery({
    queryKey: ['inventoryRequests', filters],
    queryFn: async () => {
      if (!HAS_API) return [] as ApiInventoryRequest[];
      const params = new URLSearchParams();
      if (filters?.status) params.set('status', filters.status);
      if (filters?.requesting_location) params.set('requesting_location', filters.requesting_location);
      if (filters?.fulfilling_hub) params.set('fulfilling_hub', filters.fulfilling_hub);
      const qs = params.toString();
      const path = qs ? `inventory/requests?${qs}` : 'inventory/requests';
      const res = await axiosGet(path, true) as ApiListResponse<ApiInventoryRequest[]>;
      return res.data ?? [];
    },
  });
}

export function useCreateInventoryRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      requesting_location: string;
      fulfilling_hub: string;
      lines: ApiInventoryRequestLine[];
      notes?: string;
    }) => {
      requireApi();
      const res = await axiosPost('inventory/requests', dto, true) as ApiListResponse<ApiInventoryRequest>;
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventoryRequests'] });
    },
  });
}

export function useApproveInventoryRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      const res = await axiosPatch(`inventory/requests/${id}/approve`, {}, true) as ApiListResponse<ApiInventoryRequest>;
      return res.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inventoryRequests'] }),
  });
}

export function useRejectInventoryRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, rejection_reason }: { id: string; rejection_reason: string }) => {
      requireApi();
      const res = await axiosPatch(`inventory/requests/${id}/reject`, { rejection_reason }, true) as ApiListResponse<ApiInventoryRequest>;
      return res.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inventoryRequests'] }),
  });
}

export function useFulfillInventoryRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      const res = await axiosPatch(`inventory/requests/${id}/fulfill`, {}, true) as ApiListResponse<ApiInventoryRequest>;
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inventoryRequests'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['stockLogs'] });
    },
  });
}

export function useCancelInventoryRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      const res = await axiosPatch(`inventory/requests/${id}/cancel`, {}, true) as ApiListResponse<ApiInventoryRequest>;
      return res.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inventoryRequests'] }),
  });
}

// --- Credits (API with local fallback when no API_URL) ---
export function useSaleCredits() {
  return useQuery({
    queryKey: ['saleCredits'],
    queryFn: async () => {
      if (!HAS_API) return [];
      const summaryRes = await axiosGet('credits/summary', true) as ApiListResponse<ApiCreditCustomerSummary[]>;
      const all: ReturnType<typeof mapCreditRecord>[] = [];
      for (const row of summaryRes.data) {
        const res = await axiosGet(`credits?customer_id=${row.customer_id}`, true) as ApiListResponse<ApiCreditRecord[]>;
        all.push(...res.data.map(mapCreditRecord));
      }
      return all;
    },
  });
}

export function useCreditSummary(filters?: { search?: string; flagged?: boolean; hub_id?: string; /** The archived credits instead of the working ones. */ archived?: boolean }, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['creditSummary', filters],
    enabled: options?.enabled ?? true,
    queryFn: async ({ signal }) => {
      if (!HAS_API) return [];
      const params = new URLSearchParams();
      if (filters?.search) params.set('search', filters.search);
      if (filters?.flagged) params.set('flagged', 'true');
      if (filters?.archived) params.set('archived', 'true');
      if (filters?.hub_id) params.set('hub_id', filters.hub_id);
      const qs = params.toString();
      const path = qs ? `credits/summary?${qs}` : 'credits/summary';
      const res = await axiosGet(path, true, undefined, signal) as ApiListResponse<ApiCreditCustomerSummary[]>;
      return res.data.map(mapCreditCustomerSummary);
    },
  });
}

export function useCreditMetrics() {
  return useQuery({
    queryKey: ['creditMetrics'],
    queryFn: async () => {
      if (!HAS_API) return buildMetricsFromSummary([]);
      const res = await axiosGet('credits/summary', true) as ApiListResponse<ApiCreditCustomerSummary[]>;
      return buildMetricsFromSummary(res.data.map(mapCreditCustomerSummary));
    },
  });
}

/** A customer's credits; with `hub_id`, only those from sales recorded at that outlet. */
export function useCustomerCredits(customerId: string | null, filters?: { status?: string; hub_id?: string }) {
  return useQuery({
    queryKey: ['saleCredits', 'customer', customerId, filters],
    queryFn: async () => {
      if (!customerId) return [];
      if (!HAS_API) return [];
      const res = await axiosGet(`credits${buildQuery({ customer_id: customerId, ...filters })}`, true) as ApiListResponse<ApiCreditRecord[]>;
      return res.data.map(mapCreditRecord);
    },
    enabled: !!customerId,
  });
}

export function useCreditRecord(id: string | null) {
  return useQuery({
    queryKey: ['saleCredits', 'detail', id],
    queryFn: async () => {
      if (!id) return undefined;
      if (!HAS_API) return null;
      const res = await axiosGet(`credits/${id}`, true) as ApiListResponse<ApiCreditRecord>;
      return mapCreditRecord(res.data);
    },
    enabled: !!id,
  });
}

export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      creditId,
      amount,
      method,
      note,
      recordedBy,
      recordedByName,
    }: {
      creditId: string;
      amount: number;
      method: 'Cash' | 'Transfer' | 'POS';
      note?: string;
      recordedBy: string;
      recordedByName: string;
    }) => {
      requireApi();
      const res = await axiosPost(`credits/${creditId}/payment`, { amount, method, note }, true) as ApiListResponse<ApiCreditRecord>;
      return mapCreditRecord(res.data);
    },
    onSuccess: () => invalidateCredits(qc),
  });
}

export function useGeneralCreditPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      customerId,
      hubId,
      amount,
      method,
      note,
    }: {
      customerId: string;
      /** Repay only credits from sales recorded at this outlet. */
      hubId?: string;
      amount: number;
      method: 'Cash' | 'Transfer' | 'POS';
      note?: string;
    }) => {
      requireApi();
      const res = await axiosPost(
        'credits/general-payment',
        { customer_id: customerId, hub_id: hubId, amount, method, note },
        true,
      ) as ApiListResponse<{
        customer_id: string;
        amount_paid: number;
        allocations: { credit_id: string; amount: number; balance_after: number }[];
        total_outstanding: number;
        credits: ApiCreditRecord[];
      }>;
      return {
        customerId: res.data.customer_id,
        amountPaid: res.data.amount_paid,
        allocations: res.data.allocations,
        totalOutstanding: res.data.total_outstanding,
        credits: (res.data.credits ?? []).map(mapCreditRecord),
      };
    },
    onSuccess: () => invalidateCredits(qc),
  });
}

export function useExtendDueDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      creditId,
      newDueDate,
      reason,
      extendedByName,
    }: {
      creditId: string;
      newDueDate: string;
      reason?: string;
      extendedByName: string;
    }) => {
      requireApi();
      const res = await axiosPatch(`credits/${creditId}/extend-due-date`, { new_due_date: newDueDate, reason }, true) as ApiListResponse<ApiCreditRecord>;
      return mapCreditRecord(res.data);
    },
    onSuccess: () => invalidateCredits(qc),
  });
}

/** Clears a balance under ₦1 on one credit without a payment (recorded as a write-off). */
export function useWriteOffCredit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ creditId, note }: { creditId: string; note?: string }) => {
      requireApi();
      const res = await axiosPost(`credits/${creditId}/write-off`, { note }, true) as ApiListResponse<ApiCreditRecord>;
      return mapCreditRecord(res.data);
    },
    onSuccess: () => invalidateCredits(qc),
  });
}

/** Put an archived credit back into the figures, with its original due date. */
export function useRestoreCredit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (creditId: string) => {
      requireApi();
      const res = await axiosPost(`credits/${creditId}/restore`, {}, true) as ApiListResponse<ApiCreditRecord>;
      return mapCreditRecord(res.data);
    },
    onSuccess: () => {
      invalidateCredits(qc);
      for (const key of ['dashboardMetrics', 'analyticsOverview']) void qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

export function useFlagCredit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ creditId, reason }: { creditId: string; reason?: string }) => {
      requireApi();
      const res = await axiosPatch(`credits/${creditId}/flag`, { flag_reason: reason }, true) as ApiListResponse<ApiCreditRecord>;
      return mapCreditRecord(res.data);
    },
    onSuccess: () => invalidateCredits(qc),
  });
}

// --- Feedback ---
export function useFeedback(filters?: { status?: 'open' | 'resolved'; customer_id?: string }, options?: UseQueryEnabledOptions) {
  return useQuery({
    queryKey: ['feedback', filters],
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      if (!HAS_API) return [];
      const raw = await axiosGet(`feedbacks${buildQuery(filters ?? {})}`, true);
      return paginatedList<ApiFeedback>(raw).map(mapFeedback);
    },
  });
}

export function useCreateFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      customerId: string;
      customerName: string;
      type: FeedbackType;
      content: string;
      priority?: FeedbackPriority;
    }) => {
      const priorityMap: Record<FeedbackPriority, string> = {
        [FeedbackPriority.LOW]: 'Low',
        [FeedbackPriority.MEDIUM]: 'Medium',
        [FeedbackPriority.HIGH]: 'High',
        [FeedbackPriority.URGENT]: 'Urgent',
      };
      requireApi();
      const raw = await axiosPost(
        'feedbacks',
        {
          customer: dto.customerId,
          type: feedbackTypeToApi(dto.type),
          content: dto.content,
          ...(dto.priority ? { priority: priorityMap[dto.priority] } : {}),
        },
        true,
      );
      return mapFeedback(unwrapApiEntity<ApiFeedback>(raw));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['feedback'] });
      qc.invalidateQueries({ queryKey: ['dashboardMetrics'] });
    },
  });
}

export function useUpdateFeedbackPriority() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, priority }: { id: string; priority: FeedbackPriority }) => {
      const priorityMap: Record<FeedbackPriority, string> = {
        [FeedbackPriority.LOW]: 'Low',
        [FeedbackPriority.MEDIUM]: 'Medium',
        [FeedbackPriority.HIGH]: 'High',
        [FeedbackPriority.URGENT]: 'Urgent',
      };
      requireApi();
      const raw = await axiosPatch(
        `feedbacks/${id}/priority`,
        { priority: priorityMap[priority] },
        true,
      );
      return mapFeedback(unwrapApiEntity<ApiFeedback>(raw));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['feedback'] }),
  });
}

export function useResolveFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, resolution }: { id: string; resolution: string }) => {
      requireApi();
      const raw = await axiosPatch(`feedbacks/${id}/resolve`, { resolution }, true);
      return mapFeedback(unwrapApiEntity<ApiFeedback>(raw));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['feedback'] }),
  });
}

// --- Enquiries ---
/** Backend list endpoints cap limit at 100 (see ListCompensationQueryDto). */
const INTERACTION_LIST_LIMIT = 100;

/**
 * One page of feedback, enquiries or compensations, for a CSV export that needs every row.
 * Pages are at most INTERACTION_LIST_LIMIT rows, the backend's cap.
 */
export async function fetchInteractionPage(kind: 'feedback', page: number, limit: number): Promise<{ items: Feedback[]; totalPages: number }>;
export async function fetchInteractionPage(kind: 'enquiries', page: number, limit: number): Promise<{ items: Enquiry[]; totalPages: number }>;
export async function fetchInteractionPage(kind: 'compensations', page: number, limit: number): Promise<{ items: Compensation[]; totalPages: number }>;
export async function fetchInteractionPage(kind: 'feedback' | 'enquiries' | 'compensations', page: number, limit: number) {
  const size = Math.min(limit, INTERACTION_LIST_LIMIT);
  const path = kind === 'feedback' ? 'feedbacks' : kind;
  const raw = await axiosGet(`${path}${buildQuery({ page, limit: size })}`, true);
  const items = kind === 'feedback'
    ? paginatedList<ApiFeedback>(raw).map(mapFeedback)
    : kind === 'enquiries'
      ? paginatedList<ApiEnquiry>(raw).map(mapEnquiry)
      : paginatedList<ApiCompensation>(raw).map(mapCompensation);
  return { items, totalPages: readListMeta(raw, items.length, size).totalPages };
}

export function useEnquiries(filters?: { status?: string }, options?: UseQueryEnabledOptions) {
  return useQuery({
    queryKey: ['enquiries', filters],
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      if (!HAS_API) return [];
      const q = { page: 1, limit: INTERACTION_LIST_LIMIT, ...filters };
      const raw = await axiosGet(`enquiries${buildQuery(q)}`, true);
      return paginatedList<ApiEnquiry>(raw).map(mapEnquiry);
    },
  });
}

export function useCreateEnquiry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      customerName: string;
      email?: string;
      subject?: string;
      message: string;
      date?: string;
      category?: Enquiry['category'];
    }) => {
      requireApi();
      const raw = await axiosPost(
        'enquiries',
        {
          customer_name: dto.customerName,
          customer_email: dto.email?.trim() || 'noreply@fudfarmer.local',
          date: dto.date || new Date().toISOString().split('T')[0],
          subject: dto.subject || 'General Enquiry',
          message: dto.message,
        },
        true,
      );
      return mapEnquiry(unwrapApiEntity<ApiEnquiry>(raw));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['enquiries'] }),
  });
}

export function useResolveEnquiry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, resolution }: { id: string; resolution: string }) => {
      requireApi();
      const raw = await axiosPatch(`enquiries/${id}/resolve`, { resolution }, true);
      return mapEnquiry(unwrapApiEntity<ApiEnquiry>(raw));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['enquiries'] }),
  });
}

// --- Compensations ---
export function useCompensations(filters?: { status?: string }, options?: UseQueryEnabledOptions) {
  return useQuery({
    queryKey: ['compensations', filters],
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      if (!HAS_API) return [];
      const q = { page: 1, limit: INTERACTION_LIST_LIMIT, ...filters };
      const raw = await axiosGet(`compensations${buildQuery(q)}`, true);
      return paginatedList<ApiCompensation>(raw).map(mapCompensation);
    },
  });
}

export function useCreateCompensation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      customerId: string;
      customerName: string;
      reason: string;
      amount: number;
      status: Compensation['status'];
      category: Compensation['category'];
      recordedByAgentId?: string;
      recordedByAgentName?: string;
    }) => {
      requireApi();
      const raw = await axiosPost(
        'compensations',
        {
          customer: dto.customerId,
          category: compensationCategoryToApi(dto.category),
          reason: dto.reason,
          value: dto.amount,
          status: compensationStatusToApi(dto.status),
        },
        true,
      );
      return mapCompensation(unwrapApiEntity<ApiCompensation>(raw));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['compensations'] }),
  });
}

export function useUpdateCompensationStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Compensation['status'] }) => {
      requireApi();
      const raw = await axiosPatch(
        `compensations/${id}/status`,
        { status: compensationStatusToApi(status) },
        true,
      );
      return mapCompensation(unwrapApiEntity<ApiCompensation>(raw));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['compensations'] }),
  });
}

// --- Audit Logs ---
export type AuditLogFilters = {
  entity_type?: string;
  user_id?: string;
  module?: 'sales' | 'inventory' | 'customers' | 'system';
  date_from?: string;
  date_to?: string;
  search?: string;
  category?: string;
  bulk_domain?: string;
  import_type?: string;
  page?: number;
  limit?: number;
};

/** One page of the audit trail. Shared by the list and its CSV export. */
export async function fetchAuditLogs(filters?: AuditLogFilters): Promise<AuditLogListResult> {
  if (!HAS_API) return EMPTY_AUDIT_LIST;
  const hubMap = await fetchHubMap();
  const params: Record<string, string | number | undefined> = {
    entity_type: filters?.entity_type,
    user_id: filters?.user_id,
    module: filters?.module,
    date_from: filters?.date_from,
    date_to: filters?.date_to,
    search: filters?.search,
    category: filters?.category,
    bulk_domain: filters?.bulk_domain,
    import_type: filters?.import_type,
    page: filters?.page,
    limit: filters?.limit,
  };
  const raw = await axiosGet(`audit-trail${buildQuery(params)}`, true);
  return parseAuditListResponse(raw, hubMap);
}

export function useAuditLogs(filters?: AuditLogFilters) {
  return useQuery({
    queryKey: ['auditLogs', filters],
    queryFn: () => fetchAuditLogs(filters),
  });
}

// --- Tasks ---
export function useTasks(filters?: { assigned_to?: string; status?: string }) {
  return useQuery({
    queryKey: ['tasks', filters],
    queryFn: async () => {
      if (!HAS_API) return [];
      const raw = await axiosGet(`tasks${buildQuery(filters ?? {})}`, true);
      const list: ApiTask[] = Array.isArray(raw) ? raw : (raw as ApiListResponse<ApiTask[]>).data ?? [];
      return list.map(mapTask);
    },
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: object) => {
      const raw = await axiosPost('tasks', dto, true);
      return mapTask(raw as ApiTask);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: { id: string } & object) => {
      const raw = await axiosPatch(`tasks/${id}`, dto, true);
      return mapTask(raw as ApiTask);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => axiosDelete(`tasks/${id}`, true),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });
}

// --- Dashboard ---
/** Optional exact window and location for the dashboard endpoints (sent alongside the preset). */
export type DashboardScopeFilters = { date_from?: string; date_to?: string; hub_id?: string };

export function useDashboardSalesSummary(
  granularity: DashboardTrendGranularity = 'all',
  scope?: DashboardScopeFilters,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ['dashboardSalesSummary', granularity, scope],
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<DashboardSalesSummary> => {
      if (!HAS_API) return EMPTY_DASHBOARD_SALES_SUMMARY;
      const res = await axiosGet(
        `dashboard/sales-summary${buildQuery({ granularity, ...scope })}`,
        true,
      ) as ApiResponse<DashboardSalesSummary>;
      return res.data;
    },
  });
}

export function useDashboardRevenueByCategory(period: DashboardPeriod = 'all', scope?: DashboardScopeFilters, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['dashboardRevenueByCategory', period, scope],
    enabled: opts?.enabled ?? true,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<DashboardCategoryRevenue> => {
      if (!HAS_API) return EMPTY_DASHBOARD_CATEGORY_REVENUE;
      const res = await axiosGet(
        `dashboard/revenue-by-category${buildQuery({ period, ...scope })}`,
        true,
      ) as ApiResponse<DashboardCategoryRevenue>;
      return res.data;
    },
  });
}

export function useDashboardMetrics(): ReturnType<typeof useQuery<DashboardMetricsData>> {
  return useQuery({
    queryKey: ['dashboardMetrics'],
    queryFn: async (): Promise<DashboardMetricsData> => {
      requireApi();

      const [
        metricsRaw,
        creditSummaryRes,
        inventoryRes,
        feedbackRaw,
        enquiryRaw,
        customerRaw,
      ] = await Promise.all([
        axiosGet('dashboard/metrics', true) as Promise<ApiDashboardMetricsRaw>,
        axiosGet('credits/summary', true) as Promise<ApiListResponse<ApiCreditCustomerSummary[]>>,
        axiosGet('inventory', true) as Promise<ApiListResponse<ApiProduct[]>>,
        axiosGet('feedbacks', true),
        axiosGet('enquiries', true),
        axiosGet('customers', true),
      ]);

      const hubMap = await fetchHubMap();
      const inventory = (inventoryRes.data ?? []).map((p) => mapInventoryItem(p, hubMap));
      const feedbackList: ApiFeedback[] = Array.isArray(feedbackRaw) ? feedbackRaw : (feedbackRaw as ApiListResponse<ApiFeedback[]>).data ?? [];
      const enquiryList: ApiEnquiry[] = Array.isArray(enquiryRaw) ? enquiryRaw : (enquiryRaw as ApiListResponse<ApiEnquiry[]>).data ?? [];
      const customerList = parseCustomerListResponse(customerRaw);
      const customers = customerList.data.map((c) => mapCustomer(c, hubMap));

      return normalizeDashboardMetrics(metricsRaw, {
        creditSummary: creditSummaryRes.data,
        inventory,
        feedbacks: feedbackList.map(mapFeedback),
        enquiries: enquiryList.map(mapEnquiry),
        customers,
      });
    },
  });
}

// --- Insights (Gemini narrative over structured compare/ask results) ---
export type NarrateInsightPayload = {
  kind: string;
  aLabel: string;
  bLabel: string;
  aWins: number;
  bWins: number;
  periodLabel?: string;
  insights?: string[];
  metrics?: Array<{
    group?: string;
    label: string;
    a: string;
    b: string;
    winner?: 'a' | 'b' | null;
    deltaPct?: number;
  }>;
};

export function useNarrateInsight() {
  return useMutation({
    mutationFn: async (payload: NarrateInsightPayload) => {
      requireApi();
      const res = await axiosPost('insights/narrate', payload, true, 60_000) as
        | { summary?: string }
        | { data?: { summary?: string } };
      const summary =
        (res as { summary?: string }).summary ??
        (res as { data?: { summary?: string } }).data?.summary;
      if (!summary) throw new Error('No summary returned');
      return { summary };
    },
  });
}

/** One sale by id, for links to a sale (/sales?sale=<id>) when it is not on the loaded page. */
export function useSale(id: string | null) {
  return useQuery({
    queryKey: ['sales', 'detail', id],
    enabled: !!id,
    // Not found or not allowed is an answer, so the page can say so at once.
    retry: (failures, error) => !(error instanceof ApiError && (error.status === 403 || error.status === 404)) && failures < 3,
    queryFn: async (): Promise<ReturnType<typeof mapSale> | null> => {
      if (!id || !HAS_API) return null;
      const hubMap = await fetchHubMap();
      const raw = await axiosGet(`sales/${id}`, true);
      const entity = unwrapApiEntity<ApiSale>(raw);
      return entity ? mapSale(entity, hubMap) : null;
    },
  });
}
