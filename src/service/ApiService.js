const API_URL = import.meta.env.VITE_API_URL;

export async function apiRequest(endpoint, options = {}) {
    const token = sessionStorage.getItem('token');
    const esLogin = endpoint === '/login';

    const config = {
        ...options,
        headers: {
            'Accept': 'application/json',
            ...(options.body && !(options.body instanceof FormData) && {
                'Content-Type': 'application/json'
            }),
            ...(token && !esLogin && {
                'Authorization': `Bearer ${token}`
            }),
            ...(options.headers || {}),
        },
    };

    if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
        config.body = JSON.stringify(config.body);
    }

    const response = await fetch(`${API_URL}${endpoint}`, config);

    let data;

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    // Sesión expirada o token inválido
    if (response.status === 401 && !esLogin) {
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('permisos');

        if (window.location.pathname !== '/auth/login') {
            window.location.href = '/auth/login';
        }

        throw {
            status: 401,
            message: data.message || 'Sesión expirada'
        };
    }

    // Bloqueo temporal de inicio de sesión
    if (response.status === 429 && esLogin) {
        throw {
            ...data,
            status: 429,
            message: data.bloqueado
                ? data.message
                : 'Demasiadas solicitudes. Intente nuevamente más tarde.',
            bloqueado: data.bloqueado === true,
            segundos_restantes: Number(data.segundos_restantes) || 0
        };
    }

    // Errores de credenciales, validación o servidor
    if (!response.ok) {
        throw {
            ...data,
            status: response.status
        };
    }

    return data;
}

export function buildQuery(params = {}) {
    const clean = Object.fromEntries(
        Object.entries(params).filter(
            ([_, v]) => v !== null && v !== undefined && v !== ''
        )
    );

    const query = new URLSearchParams(clean).toString();

    return query ? `?${query}` : '';
}

export const Api = {
    get: (endpoint) => apiRequest(endpoint, { method: 'GET' }),

    post: (endpoint, body) => apiRequest(endpoint, { method: 'POST', body }),

    put: (endpoint, body) => apiRequest(endpoint, { method: 'PUT', body }),

    patch: (endpoint, body) => apiRequest(endpoint, { method: 'PATCH', body }),

    delete: (endpoint) => apiRequest(endpoint, { method: 'DELETE' }),
};