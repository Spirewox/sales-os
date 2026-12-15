'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { axiosPost } from '@/lib/api';
import { requireApi, REAL_API } from '@/lib/require-api';
import { streamAsk } from '@/lib/ask-stream';
import type { AskResult } from '@/lib/ask';
import type { InsightScopeParams } from '@/hooks/use-insights-api';

export type AssistantQuestion = InsightScopeParams & { question: string; thread_id?: string; page: string };

/**
 * A question to Bola. With a real backend the answer streams and `statusText` follows what she is
 * doing ("Reading sales"); the dev mock answers in one go.
 */
export function useAssistant() {
  const [statusText, setStatusText] = useState('');
  const mutation = useMutation({
    mutationFn: async (payload: AssistantQuestion): Promise<AskResult> => {
      requireApi();
      setStatusText('');
      if (REAL_API) return streamAsk(`${process.env.NEXT_PUBLIC_API_URL}insights/assistant/stream`, payload, setStatusText);
      const res = (await axiosPost('insights/assistant', payload, true, 60_000)) as { data?: AskResult } | AskResult;
      return (res && typeof res === 'object' && 'data' in res && res.data ? res.data : res) as AskResult;
    },
    onSettled: () => setStatusText(''),
  });
  return { ...mutation, statusText };
}
