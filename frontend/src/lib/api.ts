import axios from 'axios';

// In produzione le chiamate sono same-origin (/api) e Vercel le riscrive verso Render:
// cookie first-party, niente token in localStorage, compatibile Safari/iPhone.
const API_URL = import.meta.env.VITE_API_URL as string | undefined;
const api = axios.create({
    baseURL: API_URL ? (API_URL.endsWith('/api') ? API_URL : `${API_URL}/api`) : '/api',
    withCredentials: true,
    headers: { 'Content-Type': 'application/json' },
});

function csrfToken(): string | null {
    const match = document.cookie.match(/(?:^|;\s*)(?:__Host-csrf|csrf)=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : null;
}
export function clearLegacyAuthStorage() {
    localStorage.removeItem('token'); localStorage.removeItem('role'); localStorage.removeItem('agencyName');
}
api.interceptors.request.use((config) => {
    const method = (config.method || 'get').toUpperCase();
    if (!['GET','HEAD','OPTIONS'].includes(method)) {
        const csrf = csrfToken();
        if (csrf && config.headers) config.headers['X-CSRF-Token'] = csrf;
    }
    return config;
});
api.interceptors.response.use((r)=>r, async (error) => {
    const { config } = error;
    const method = (config?.method || 'get').toUpperCase();
    const isClientError = error.response && error.response.status >= 400 && error.response.status < 500;
    // Retry solo letture: ritentare POST/PATCH dopo cold start potrebbe duplicare operazioni.
    if (!config || (config._retryCount || 0) >= 2 || isClientError || !['GET','HEAD'].includes(method)) {
        if (error.response?.status === 401) {
            clearLegacyAuthStorage(); sessionStorage.removeItem('role'); sessionStorage.removeItem('agencyName');
            if (!config?.url?.includes('/auth/login') && !config?.url?.includes('/auth/me')) window.location.href = '/login';
        }
        return Promise.reject(error);
    }
    config._retryCount = (config._retryCount || 0) + 1;
    await new Promise(resolve => setTimeout(resolve, config._retryCount * 1000));
    return api(config);
});
export default api;
