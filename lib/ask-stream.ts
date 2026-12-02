import type { AskResult } from '@/lib/ask';

/**
 * Reads `POST insights/ask/stream`: server-sent events with "status" lines while the agent works,
 * then one "answer" or "error". Auth rides on the session cookie, as with the other API calls.
 */
export async function streamAsk(
  url: string,
  payload: object,
  onStatus: (text: string) => void,
  signal?: AbortSignal,
): Promise<AskResult> {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok || !res.body) {
    let message = 'Could not answer that. Try again.';
    try {
      const body = (await res.json()) as { message?: string | string[] };
      const raw = Array.isArray(body.message) ? body.message[0] : body.message;
      if (raw) message = raw;
    } catch { /* not JSON */ }
    throw new Error(message);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut: number;
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const event = /^event: (.*)$/m.exec(chunk)?.[1]?.trim();
      const data = chunk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n');
      if (!event || !data) continue;
      const parsed = JSON.parse(data) as { text?: string; message?: string } & AskResult;
      if (event === 'status' && parsed.text) onStatus(parsed.text);
      else if (event === 'answer') return parsed;
      else if (event === 'error') throw new Error(parsed.message || 'Could not answer that. Try again.');
    }
  }
  throw new Error('The answer was cut off. Try again.');
}
