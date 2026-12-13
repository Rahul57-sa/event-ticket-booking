import { TOKEN_KEY } from './client';

export function getRole() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64)).role || null;
  } catch {
    return null;
  }
}