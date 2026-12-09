import { resetTo } from '../navigation/navigationRef';
import { AUTH_BASE_URL, PUBLIC_BASE_URL } from './endpoints';
import { clearSession, getSession, isExpired } from './session';

/**
 * Talks to API v2. Every answer is an envelope, { success, status, message, data }; requests
 * resolve to { data, message } and fail with an error whose message is a sentence for the user.
 *
 * Plain bodies go as JSON. Only the routes that take photos read multipart forms, so only
 * `api.upload` sends one. The token goes in x-access-token, and never to the sign-in routes.
 */
const DEFAULT_TIMEOUT_MS = 20000;
export const UPLOAD_TIMEOUT_MS = 120000;
// Saving a document that makes a PDF and sends it (DocuSign, email) can take a while.
export const SENDING_TIMEOUT_MS = 120000;

export const MESSAGES = {
  offline:
    "Can't reach Social Sanitation. Check your connection and try again.",
  slow: 'The server took too long to answer. Please try again.',
  unknown: 'Something went wrong. Please try again.',
  tooMany: 'Too many tries. Wait a minute, then try again.',
  sessionEnded: 'Your session has ended. Please log in again.',
};

/** What a request resolves to: the envelope's data and its message ('' when none). */
export interface ApiResult<T> {
  data: T;
  message: string;
}

/** A failed request: the message is a sentence for the user; status is 0 when nothing came back. */
export interface ApiError extends Error {
  isApiError: true;
  status: number;
  data: unknown;
  sessionEnded: boolean;
}

/** Query-string values; empty ones are left out. */
export type Query = Record<
  string,
  string | number | boolean | null | undefined
>;

export interface RequestOptions {
  timeout?: number;
}

/** A photo for a multipart form, as React Native's FormData takes it. */
export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestSpec extends RequestOptions {
  method?: Method;
  query?: Query;
  body?: unknown;
  form?: FormData;
}

interface Envelope {
  success?: boolean;
  message?: unknown;
  data?: unknown;
}

export const getTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const apiError = (
  message: string,
  {
    status = 0,
    data = null,
    sessionEnded = false,
  }: { status?: number; data?: unknown; sessionEnded?: boolean } = {},
): ApiError =>
  Object.assign(new Error(message), {
    isApiError: true as const,
    status,
    data,
    sessionEnded: !!sessionEnded,
  });

/** An error the API client raised, with its status and the server's answer. */
export const isApiError = (error: unknown): error is ApiError =>
  !!error && (error as Partial<ApiError>).isApiError === true;

let ending: Promise<void> | null = null;

// The server no longer takes the session (expired, signed out elsewhere, or the account was
// closed): forget it and go to Login. Requests failing together end it once.
export const endSession = (): Promise<void> => {
  if (!ending) {
    ending = clearSession()
      .catch(() => {})
      .then(() => resetTo('Login'))
      .finally(() => {
        ending = null;
      });
  }
  return ending;
};

export const toQuery = (query?: Query | null): string => {
  const parts: string[] = [];
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }
    parts.push(
      `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );
  });
  return parts.length ? `?${parts.join('&')}` : '';
};

// A multipart body: text fields, then each file under the API's photo field, "images".
export const toFormData = (
  fields: Record<string, unknown> = {},
  files: Array<UploadFile | null | undefined | false> = [],
): FormData => {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }
    form.append(key, String(value));
  });
  files.forEach(file => {
    if (file) {
      form.append('images', file);
    }
  });
  return form;
};

// Signing in and the website's public lists never see the token.
const usesToken = (url: string) =>
  ![AUTH_BASE_URL, PUBLIC_BASE_URL].some(base => String(url).startsWith(base));

export const request = async <T = unknown>(
  url: string,
  {
    method = 'GET',
    query,
    body,
    form,
    timeout = DEFAULT_TIMEOUT_MS,
  }: RequestSpec = {},
): Promise<ApiResult<T>> => {
  const target = `${url}${toQuery(query)}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const withToken = usesToken(url);

  if (withToken) {
    const current = getSession();
    if (!current?.token || isExpired(current.expiresAt)) {
      if (current?.token) {
        await endSession();
      }
      throw apiError(MESSAGES.sessionEnded, {
        status: 401,
        sessionEnded: true,
      });
    }
    headers['x-access-token'] = current.token;
  }

  let payload: FormData | string | undefined;
  if (form) {
    // fetch writes the multipart Content-Type with its boundary.
    payload = form;
  } else if (body !== undefined && method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let response: Response;
  let json: Envelope | null = null;
  try {
    response = await fetch(target, {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    });
    json = await response.json().catch(() => null);
  } catch (error) {
    throw apiError(
      (error as { name?: string } | null)?.name === 'AbortError'
        ? MESSAGES.slow
        : MESSAGES.offline,
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok || json?.success === false) {
    const status = response.status;
    const said =
      typeof json?.message === 'string' && json.message.trim()
        ? json.message.trim()
        : '';
    if (status === 401 && withToken) {
      await endSession();
      throw apiError(said || MESSAGES.sessionEnded, {
        status,
        data: json,
        sessionEnded: true,
      });
    }
    const fallback = status === 429 ? MESSAGES.tooMany : MESSAGES.unknown;
    throw apiError(said || fallback, { status, data: json });
  }

  return {
    data: (json?.data ?? null) as T,
    message: typeof json?.message === 'string' ? json.message : '',
  };
};

export interface UploadSpec {
  fields?: Record<string, unknown>;
  files?: Array<UploadFile | null | undefined | false>;
  method?: Method;
}

/**
 * The API's verbs. T is the shape of the answer's data, which the server decides; callers name
 * it (left unknown, it has to be checked before use).
 */
export const api = {
  get: <T = unknown>(url: string, query?: Query, options?: RequestOptions) =>
    request<T>(url, { ...options, method: 'GET', query }),
  post: <T = unknown>(
    url: string,
    body: unknown = {},
    options?: RequestOptions,
  ) => request<T>(url, { ...options, method: 'POST', body }),
  put: <T = unknown>(
    url: string,
    body: unknown = {},
    options?: RequestOptions,
  ) => request<T>(url, { ...options, method: 'PUT', body }),
  patch: <T = unknown>(
    url: string,
    body: unknown = {},
    options?: RequestOptions,
  ) => request<T>(url, { ...options, method: 'PATCH', body }),
  delete: <T = unknown>(
    url: string,
    body?: unknown,
    options?: RequestOptions,
  ) => request<T>(url, { ...options, method: 'DELETE', body }),
  // Photos (and the text fields that go with them) as a multipart form.
  upload: <T = unknown>(
    url: string,
    { fields, files, method = 'POST' }: UploadSpec = {},
    options?: RequestOptions,
  ) =>
    request<T>(url, {
      timeout: UPLOAD_TIMEOUT_MS,
      ...options,
      method,
      form: toFormData(fields, files),
    }),
};

/** A page of a list, as the screens use it. */
export interface Page<T> {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
}

interface Pagination {
  page?: unknown;
  total_pages?: unknown;
  total?: unknown;
}

// A page of a list: data.items with data.pagination { page, limit, total, total_pages }.
export const readPage = <T = Record<string, unknown>>(
  data: unknown,
): Page<T> => {
  const pagination = (data as { pagination?: Pagination } | null)?.pagination;
  return {
    items: readItems<T>(data),
    page: Number(pagination?.page) || 1,
    totalPages: Number(pagination?.total_pages) || 1,
    total: Number(pagination?.total) || 0,
  };
};

// A list sent whole: data.items (or, for a few routes, the array itself).
export const readItems = <T = Record<string, unknown>>(data: unknown): T[] => {
  const list: unknown = Array.isArray(data)
    ? data
    : (data as { items?: unknown } | null)?.items;
  return Array.isArray(list)
    ? (list.filter(item => item && typeof item === 'object') as T[])
    : [];
};

export const isSessionEnded = (error: unknown): boolean =>
  isApiError(error) && error.sessionEnded;
