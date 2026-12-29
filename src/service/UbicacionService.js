import { apiRequest, buildQuery } from './ApiService';

export const UbicacionService = {

    /**
     * Listar ubicaciones con búsqueda, filtros y paginación
     */
    getUbicaciones(params = {}) {
        return apiRequest(`/ubicaciones${buildQuery(params)}`);
    },

    /**
     * Obtener una ubicación por ID
     */
    getUbicacion(id) {
        return apiRequest(`/ubicaciones/${id}`);
    },

    /**
     * Crear una ubicación
     */
    createUbicacion(data) {
        return apiRequest('/ubicaciones', {
            method: 'POST',
            body: data,
        });
    },

    /**
     * Actualizar una ubicación
     */
    updateUbicacion(id, data) {
        return apiRequest(`/ubicaciones/${id}`, {
            method: 'PUT',
            body: data,
        });
    },

    /**
     * Desactivar una ubicación
     */
    deleteUbicacion(id) {
        return apiRequest(`/ubicaciones/${id}`, {
            method: 'DELETE',
        });
    },

};