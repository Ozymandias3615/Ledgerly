import axios from "axios";
import { getToken, clearToken } from "./auth";

const API = `${import.meta.env.VITE_API_URL}/api`;

const client = axios.create({ baseURL: API });

client.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearToken();
    }
    return Promise.reject(error);
  }
);

// Ends this device's session on the server, then signs out locally. The token
// is passed explicitly because it's cleared before the request interceptor runs.
// Not awaited: signing out must work offline and while the API is waking up.
export function signOutSession() {
  const token = getToken();
  if (token) {
    client.post("/auth/logout", null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
  clearToken();
}

export default client;
export { API };
