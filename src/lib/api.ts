import { auth } from './firebase';

export async function authedFetch<T = unknown>(
  url: string,
  body: Record<string, unknown>
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to use AI features.');
  }
  const token = await user.getIdToken();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}`
    );
  }
  return data as T;
}
