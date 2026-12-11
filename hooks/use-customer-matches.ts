'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosDelete, axiosGet, axiosPost } from '@/lib/api';
import { HAS_API } from '@/lib/require-api';

/** One side of a suggested pair (backend: src/customer-matches/match-review.ts). */
export type MatchCustomer = {
  id: string;
  name: string;
  phone: string;
  type: string;
  hubId: string;
  hubName: string;
  sales: number;
  amount: number;
  firstSale: string | null;
  lastSale: string | null;
  topProducts: string[];
  openCredits: number;
  owed: number;
  createdAt: string | null;
};

export type MatchPair = { key: string; score: number; reasons: string[]; a: MatchCustomer; b: MatchCustomer };
export type MatchVerdict = 'match' | 'not_match';
export type MatchStats = {
  progress: { answered: number; total: number };
  mine: { total: number; today: number };
  leaderboard: { id: string; name: string; answered: number; matches: number; me: boolean }[];
};

const KEY = ['customerMatches'] as const;

/** The next pairs to answer, most likely first. `skip` holds pairs answered Not sure on this device. */
export function useMatchQueue(skip: string[], enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'queue', skip],
    enabled: HAS_API && enabled,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '10' });
      if (skip.length) params.set('skip', skip.join(','));
      return (await axiosGet(`customer-matches/queue?${params}`, true)) as { pairs: MatchPair[]; progress: MatchStats['progress'] };
    },
  });
}

export function useMatchStats(enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'stats'],
    enabled: HAS_API && enabled,
    queryFn: async () => (await axiosGet('customer-matches/stats', true)) as MatchStats,
  });
}

export function useAnswerMatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { a: string; b: string; verdict: MatchVerdict }) =>
      (await axiosPost('customer-matches/answers', input, true)) as MatchStats,
    onSuccess: (stats) => {
      qc.setQueryData([...KEY, 'stats'], stats);
      void qc.invalidateQueries({ queryKey: [...KEY, 'queue'] });
    },
  });
}

export function useUndoMatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (key: string) => (await axiosDelete(`customer-matches/answers/${encodeURIComponent(key)}`, true)) as MatchStats,
    onSuccess: (stats) => {
      qc.setQueryData([...KEY, 'stats'], stats);
      void qc.invalidateQueries({ queryKey: [...KEY, 'queue'] });
    },
  });
}
