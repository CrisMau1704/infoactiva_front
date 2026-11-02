
import { apiRequest, buildQuery } from './ApiService';

export const AreaClienteService = {

    getAreas(params = {}) {
        return apiRequest(`/areas${buildQuery(params)}`);
    },

    getArea(id) {
        return apiRequest(`/areas/${id}`);
    },

    createArea(data) {
        return apiRequest('/areas', {
            method: 'POST',
            body: data
        });
    },

    updateArea(id, data) {
        return apiRequest(`/areas/${id}`, {
            method: 'PUT',
            body: data
        });
    },

    deleteArea(id) {
        return apiRequest(`/areas/${id}`, {
            method: 'DELETE'
        });
    }
};
