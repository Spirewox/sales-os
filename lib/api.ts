import axios, { AxiosError, isAxiosError } from "axios";
import { changesHubMap, forgetHubMap } from "@/lib/hub-map";

const base_url = process.env.NEXT_PUBLIC_API_URL;
const REQUEST_TIMEOUT_MS = 8_000;

// Dev-only: with no backend configured, answer requests from lib/mock-api sample data.
if (process.env.NODE_ENV === 'development' && !process.env.NEXT_PUBLIC_API_URL) {
  axios.defaults.adapter = async (config) => (await import('@/lib/mock-api/handler')).mockAdapter(config);
}

// Every write goes through here, so the shared location names can't outlive a change to them.
const forgetHubsAfter = (endpoint: string) => { if (changesHubMap(endpoint)) forgetHubMap(); };

const authConfig = (withAuth?: boolean) => ({
  withCredentials: withAuth,
  timeout: REQUEST_TIMEOUT_MS,
});

/** A request that got no answer in time. Says what happened, not what the person did wrong. */
const TIMEOUT_MESSAGE = 'Sales OS took too long to respond. Check your connection and try again.';
/** The same for uploads, where a smaller file is a real way out. */
const UPLOAD_TIMEOUT_MESSAGE = 'The upload took too long. Check your connection, or try a smaller file.';

/** An error from the API that keeps the response body, for callers that need more than the message. */
export class ApiError extends Error {
  constructor(message: string, readonly status?: number, readonly data?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Prefer Nest `message` (string or validation array); fall back for timeouts/network. */
function axiosErrorMessage(error: AxiosError, fallback = 'An error occurred', timeoutMessage = TIMEOUT_MESSAGE): string {
  const data = error.response?.data as { message?: string | string[] } | string | undefined;
  if (typeof data === 'string' && data.trim()) return data;
  const raw =
    data && typeof data === 'object' && 'message' in data ? data.message : undefined;
  if (Array.isArray(raw) && raw.length > 0) {
    const first = String(raw[0] ?? '').trim();
    if (first) {
      return first
        .split('_')
        .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word))
        .join(' ');
    }
  }
  if (typeof raw === 'string' && raw.trim()) return raw;
  if (error.code === 'ECONNABORTED' || /timeout/i.test(error.message)) {
    return timeoutMessage;
  }
  if (!error.response && error.message) return error.message;
  return fallback;
}

export const axiosGet = async (
  endpoint: string,
  withAuth?: boolean,
  timeoutMs?: number,
  /** From a query function: drops the request when its answer is no longer wanted, such as an older search. */
  signal?: AbortSignal,
) => {
  try {
    const res = await axios.get(`${base_url}${endpoint}`, {
      ...authConfig(withAuth),
      ...(timeoutMs != null ? { timeout: timeoutMs } : {}),
      signal,
    });
    return res.data;
  } catch (error) {
    if (isAxiosError(error)) {
      throw new ApiError(axiosErrorMessage(error, error.message), error.response?.status, error.response?.data);
    }
    throw error;
  }
};

export const axiosPost = async (
  endpoint: string,
  data?: object,
  withAuth?: boolean,
  timeoutMs?: number,
) => {
  try {
    const res = await axios.post(`${base_url}${endpoint}`, data, {
      ...authConfig(withAuth),
      ...(timeoutMs != null ? { timeout: timeoutMs } : {}),
    });
    return res.data;
  } catch (error) {
    if (isAxiosError(error)) {
      throw new ApiError(axiosErrorMessage(error), error.response?.status, error.response?.data);
    }
    throw error;
  } finally {
    forgetHubsAfter(endpoint);
  }
};

export const axiosPatch = async (
  endpoint: string,
  data?: object,
  withAuth?: boolean,
) => {
  try {
    const res = await axios.patch(`${base_url}${endpoint}`, data, authConfig(withAuth));
    return res.data;
  } catch (error) {
    if (isAxiosError(error)) {
      throw new Error(axiosErrorMessage(error));
    }
    throw error;
  } finally {
    forgetHubsAfter(endpoint);
  }
};

export const axiosPut = async (
  endpoint: string,
  data?: object,
  withAuth?: boolean,
) => {
  try {
    const res = await axios.put(`${base_url}${endpoint}`, data, authConfig(withAuth));
    return res.data;
  } catch (error) {
    if (isAxiosError(error)) {
      throw new Error(axiosErrorMessage(error));
    }
    throw error;
  } finally {
    forgetHubsAfter(endpoint);
  }
};

export const axiosDelete = async (endpoint: string, withAuth?: boolean) => {
  try {
    const res = await axios.delete(`${base_url}${endpoint}`, authConfig(withAuth));
    return res.data;
  } catch (error) {
    if (isAxiosError(error)) {
      throw new Error(axiosErrorMessage(error));
    }
    throw error;
  } finally {
    forgetHubsAfter(endpoint);
  }
};

export const axiosGetBlob = async (
  endpoint: string,
  withAuth?: boolean,
  timeoutMs?: number,
) => {
  try {
    const res = await axios.get(`${base_url}${endpoint}`, {
      ...authConfig(withAuth),
      responseType: 'arraybuffer',
      ...(timeoutMs != null ? { timeout: timeoutMs } : {}),
    });
    return res.data as ArrayBuffer;
  } catch (error) {
    if (isAxiosError(error)) {
      throw new Error(axiosErrorMessage(error));
    }
    throw error;
  }
};

/** A file the API streams (an image), as a Blob typed by the server, for an object URL. */
export const axiosGetFile = async (endpoint: string, withAuth?: boolean, timeoutMs = 20_000) => {
  try {
    const res = await axios.get(`${base_url}${endpoint}`, { ...authConfig(withAuth), responseType: 'blob', timeout: timeoutMs });
    return res.data as Blob;
  } catch (error) {
    if (isAxiosError(error)) {
      // A blob error body holds the JSON message; read it so the person sees why.
      const body = error.response?.data;
      if (body instanceof Blob) {
        try { error.response!.data = JSON.parse(await body.text()); } catch { /* keep the status message */ }
      }
      throw new Error(axiosErrorMessage(error));
    }
    throw error;
  }
};

export const axiosPostForm = async (
  endpoint: string,
  formData: FormData,
  withAuth?: boolean,
  timeoutMs?: number,
) => {
  try {
    const res = await axios.post(`${base_url}${endpoint}`, formData, {
      ...authConfig(withAuth),
      ...(timeoutMs != null ? { timeout: timeoutMs } : {}),
    });
    return res.data;
  } catch (error) {
    if (isAxiosError(error)) {
      throw new Error(axiosErrorMessage(error, undefined, UPLOAD_TIMEOUT_MESSAGE));
    }
    throw error;
  }
};
