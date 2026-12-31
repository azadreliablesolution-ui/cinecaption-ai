import { auth } from '../firebase';

export async function getAuthToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in with Google to perform this action.');
  }
  return user.getIdToken(forceRefresh);
}

export async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const token = await getAuthToken(forceRefresh);
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const makeRequest = async (forceRefresh: boolean) => {
    const headers = new Headers(init.headers || {});
    const token = await getAuthToken(forceRefresh);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };

  let res = await makeRequest(false);
  if (res.status === 401 && auth.currentUser) {
    // Attempt one silent ID token refresh in case token expired right before request
    res = await makeRequest(true);
  }
  return res;
}
