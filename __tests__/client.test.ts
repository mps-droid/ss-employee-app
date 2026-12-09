/* eslint-env jest */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MESSAGES, api, readItems, readPage, toQuery } from '../src/api/client';
import { endpoints } from '../src/api/endpoints';
import {
  clearSession,
  getSession,
  replaceToken,
  restoreSession,
  startSession,
  type SignInAnswer,
} from '../src/api/session';

const SIGN_IN: SignInAnswer = {
  id: 7,
  name: 'Dana Reyes',
  email: 'dana@example.test',
  user_type: 'EMPLOYEE',
  roles: [{ code: 'supervisor', name: 'Supervisor' }],
  permissions: ['visits.view_all'],
  token: 'opaque-token',
  expires_at: '2099-01-01T00:00:00-05:00',
};

const answer = (status: number, body: unknown) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });

// fetch, replaced before each request test.
let fetchMock: jest.Mock;

const lastCall = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1];

describe('session', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await clearSession();
  });

  it('keeps the token as text, with expires_at and the employee', async () => {
    await startSession(SIGN_IN);
    expect(getSession()).toEqual({
      token: 'opaque-token',
      expiresAt: '2099-01-01T00:00:00-05:00',
      user: {
        id: 7,
        name: 'Dana Reyes',
        email: 'dana@example.test',
        user_type: 'EMPLOYEE',
        roles: [{ code: 'supervisor', name: 'Supervisor' }],
        permissions: ['visits.view_all'],
      },
    });
    await clearSession();
    expect(getSession()).toBeNull();
    expect(await restoreSession()).toBeNull();
  });

  it('restores a saved session at start-up', async () => {
    await startSession(SIGN_IN);
    const saved = await AsyncStorage.getMany(['token', 'user']);
    expect(saved.token).toBe('opaque-token');
    expect(JSON.parse(String(saved.user)).id).toBe(7);
    expect((await restoreSession())?.token).toBe('opaque-token');
  });

  it('treats an expired session, or one the v1 app saved, as signed out', async () => {
    await startSession({ ...SIGN_IN, expires_at: '2000-01-01T00:00:00Z' });
    expect(await restoreSession()).toBeNull();

    await AsyncStorage.setMany({ token: 'v1.jwt.token', roleId: '7' });
    expect(await restoreSession()).toBeNull();
    const left = await AsyncStorage.getMany(['token', 'roleId']);
    expect(left.token).toBeFalsy();
    expect(left.roleId).toBeFalsy();
  });

  it('keeps the new token after a password change', async () => {
    await startSession(SIGN_IN);
    await replaceToken({ token: 'new-token', expires_at: '2099-02-01' });
    expect(getSession()?.token).toBe('new-token');
    expect(getSession()?.user.name).toBe('Dana Reyes');
  });
});

describe('API client', () => {
  beforeEach(async () => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock;
    await AsyncStorage.clear();
    await startSession(SIGN_IN);
  });

  afterEach(async () => {
    await clearSession();
  });

  it('builds query strings without empty values', () => {
    expect(
      toQuery({ page: 2, search: 'a b', status: '', kind: undefined }),
    ).toBe('?page=2&search=a%20b');
    expect(toQuery({})).toBe('');
  });

  it('sends JSON with the token and unwraps the envelope', async () => {
    fetchMock.mockReturnValue(
      answer(200, {
        success: true,
        status: 200,
        message: 'Done.',
        data: { ok: 1 },
      }),
    );
    const result = await api.patch(endpoints.visitPhoto(5), { caption: 'Hi' });
    expect(result).toEqual({ data: { ok: 1 }, message: 'Done.' });
    const [url, init] = lastCall();
    expect(url).toBe('https://api.example.test/api/v2/employee/visit-images/5');
    expect(init.method).toBe('PATCH');
    expect(init.headers['x-access-token']).toBe('opaque-token');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.headers.role_id).toBeUndefined();
    expect(JSON.parse(init.body)).toEqual({ caption: 'Hi' });
  });

  it('never sends the token to the sign-in routes', async () => {
    fetchMock.mockReturnValue(answer(200, { success: true, data: {} }));
    await api.post(endpoints.login, { email: 'a@b.c', password: 'x' });
    const [url, init] = lastCall();
    expect(url).toBe('https://api.example.test/api/v2/auth/employee/login');
    expect(init.headers['x-access-token']).toBeUndefined();
  });

  it('sends photos as a multipart form under "images"', async () => {
    fetchMock.mockReturnValue(
      answer(201, { success: true, data: { items: [] } }),
    );
    const file = { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' };
    await api.upload(endpoints.clockIn(9), {
      fields: { latitude: 1.5, longitude: 2 },
      files: [file],
    });
    const [url, init] = lastCall();
    expect(url).toBe(
      'https://api.example.test/api/v2/employee/bookings/9/clock-in',
    );
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.headers['Content-Type']).toBeUndefined();
    // Jest runs on Node, whose FormData lists its fields with keys().
    expect(Array.from(init.body.keys())).toEqual([
      'latitude',
      'longitude',
      'images',
    ]);
  });

  it('shows the server’s message when a request is refused', async () => {
    fetchMock.mockReturnValue(
      answer(400, {
        success: false,
        status: 400,
        message: 'This visit has ended.',
        data: '',
      }),
    );
    await expect(api.post(endpoints.endVisit(3))).rejects.toMatchObject({
      message: 'This visit has ended.',
      status: 400,
      isApiError: true,
    });
    expect(getSession()).not.toBeNull();
  });

  it('says to wait after too many tries', async () => {
    fetchMock.mockReturnValue(answer(429, {}));
    await expect(api.post(endpoints.sendCode, {})).rejects.toMatchObject({
      message: MESSAGES.tooMany,
    });
  });

  it('ends the session when the server no longer takes the token', async () => {
    fetchMock.mockReturnValue(
      answer(401, {
        success: false,
        message: 'Your session has ended. Please log in again.',
      }),
    );
    await expect(api.get(endpoints.profile)).rejects.toMatchObject({
      sessionEnded: true,
    });
    expect(getSession()).toBeNull();
  });

  it('explains a connection failure', async () => {
    fetchMock.mockReturnValue(
      Promise.reject(new TypeError('Network request failed')),
    );
    await expect(api.get(endpoints.visits)).rejects.toMatchObject({
      message: MESSAGES.offline,
    });
  });

  it('reads pages and whole lists', () => {
    expect(
      readPage({
        items: [{ id: 1 }, null],
        pagination: { page: 2, limit: 10, total: 11, total_pages: 2 },
      }),
    ).toEqual({ items: [{ id: 1 }], page: 2, totalPages: 2, total: 11 });
    expect(readItems({ items: [{ id: 3 }] })).toEqual([{ id: 3 }]);
    expect(readItems(undefined)).toEqual([]);
  });
});
