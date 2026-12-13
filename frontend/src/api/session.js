import { TOKEN_KEY } from './client';

export const NAME_KEY = 'ticketUserName';

// Reads the role from the token saved at login. Returns null when logged out.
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

// Returns the saved user name for the greeting, or an empty string.
export function getName() {
  return localStorage.getItem(NAME_KEY) || '';
}

// Saves the user name at login or register.
export function saveUserName(name) {
  localStorage.setItem(NAME_KEY, name || '');
}

// Removes the token and the name at logout.
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(NAME_KEY);
}