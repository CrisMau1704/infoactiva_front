import { apiRequest, buildQuery } from './ApiService';

export const CajaService = {


    getCajas(params = {}) {
        return apiRequest(`/cajas${buildQuery(params)}`);
    },


    registroMasivo(data) {
        return apiRequest('/cajas/registro-masivo', {
            method: 'POST',
            body: data,
        });
    },

};