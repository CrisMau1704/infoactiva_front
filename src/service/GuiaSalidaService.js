import { apiRequest, buildQuery } from './ApiService';

export const GuiaSalidaService = {

    getGuiasSalida(params = {}) {
        return apiRequest(`/guias-salida${buildQuery(params)}`);
    },

    getStock(params = {}) {
        return apiRequest(`/guias-salida/stock${buildQuery(params)}`);
    },

    getGuiaSalida(id) {
        return apiRequest(`/guias-salida/${id}`);
    },

    createGuiaSalida(data) {
        return apiRequest('/guias-salida', {
            method: 'POST',
            body: data
        });
    },

};