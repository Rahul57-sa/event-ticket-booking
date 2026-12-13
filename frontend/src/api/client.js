import axios from 'axios';

// The key under which the login token is saved in the browser.
export const TOKEN_KEY = 'ticketToken';

// The backend address. Set VITE_API_URL in a .env file to change it later.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// One shared connection to the backend, used by every page.
const api = axios.create({ baseURL: API_URL });

// Runs before every request. If a token is saved, it is added to the header.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;