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

export const getTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const apiError = (message, { status = 0, data = null, sessionEnded } = {}) => {
  const error = new Error(message);
  error.isApiError = true;
  error.status = status;
  error.data = data;
  error.sessionEnded = !!sessionEnded;
  return error;
};

let ending = null;

// The server no longer takes the session (expired, signed out elsewhere, or the account was
// closed): forget it and go to Login. Requests failing together end it once.
export const endSession = () => {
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

export const toQuery = query => {
  const parts = [];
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
export const toFormData = (fields = {}, files = []) => {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }
    form.append(key, String(value));
  });
  files.filter(Boolean).forEach(file => form.append('images', file));
  return form;
};

// Signing in and the website's public lists never see the token.
const usesToken = url =>
  ![AUTH_BASE_URL, PUBLIC_BASE_URL].some(base => String(url).startsWith(base));

export const request = async (
  url,
  { method = 'GET', query, body, form, timeout = DEFAULT_TIMEOUT_MS } = {},
) => {
  const target = `${url}${toQuery(query)}`;
  const headers = { Accept: 'application/json' };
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

  let payload;
  if (form) {
    // fetch writes the multipart Content-Type with its boundary.
    payload = form;
  } else if (body !== undefined && method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let response;
  let json = null;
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
      error?.name === 'AbortError' ? MESSAGES.slow : MESSAGES.offline,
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

  return { data: json?.data ?? null, message: json?.message || '' };
};

export const api = {
  get: (url, query, options) =>
    request(url, { ...options, method: 'GET', query }),
  post: (url, body = {}, options) =>
    request(url, { ...options, method: 'POST', body }),
  put: (url, body = {}, options) =>
    request(url, { ...options, method: 'PUT', body }),
  patch: (url, body = {}, options) =>
    request(url, { ...options, method: 'PATCH', body }),
  delete: (url, body, options) =>
    request(url, { ...options, method: 'DELETE', body }),
  // Photos (and the text fields that go with them) as a multipart form.
  upload: (url, { fields, files, method = 'POST' } = {}, options) =>
    request(url, {
      timeout: UPLOAD_TIMEOUT_MS,
      ...options,
      method,
      form: toFormData(fields, files),
    }),
};

// A page of a list: data.items with data.pagination { page, limit, total, total_pages }.
export const readPage = data => ({
  items: readItems(data),
  page: Number(data?.pagination?.page) || 1,
  totalPages: Number(data?.pagination?.total_pages) || 1,
  total: Number(data?.pagination?.total) || 0,
});

// A list sent whole: data.items (or, for a few routes, the array itself).
export const readItems = data => {
  const list = Array.isArray(data) ? data : data?.items;
  return Array.isArray(list)
    ? list.filter(item => item && typeof item === 'object')
    : [];
};

export const isSessionEnded = error => !!error?.sessionEnded;
