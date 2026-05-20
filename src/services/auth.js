import { signInWithEmailAndPassword, signOut } from 'firebase/auth';

export const DEFAULT_ADMIN = {
  username: 'admin',
  password: 'admin123',
  displayName: '系統管理員',
  role: 'admin',
  storeId: 'HQ'
};

export function usernameToEmail(username) {
  return `${String(username).trim().toLowerCase()}@stockflow.app`;
}

export async function loginWithUsername(auth, username, password) {
  const email = usernameToEmail(username);
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logout(auth) {
  await signOut(auth);
}

export async function createAuthAccount({ apiKey, username, password }) {
  const email = usernameToEmail(username);
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true
      })
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || 'AUTH_CREATE_FAILED');
  }
  return data;
}
