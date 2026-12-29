import { apiRequest, buildQuery } from './ApiService';

export const GuiaIngresoService = {

    getGuiasIngreso(params = {}) {
        return apiRequest(`/guias-ingreso${buildQuery(params)}`);
    },

    buscarCaja(codigo) {
        return apiRequest(`/guias-ingreso/buscar-caja${buildQuery({ codigo })}`);
    },

    getGuiaIngreso(id) {
        return apiRequest(`/guias-ingreso/${id}`);
    },

    createGuiaIngreso(data) {
        return apiRequest('/guias-ingreso', {
            method: 'POST',
            body: data
        });
    },
      
    verificarRecepcion(id, data) {
        return apiRequest(`/guias-ingreso/${id}/verificar`, {
            method: 'PUT',
            body: data,
        });
    },
        
};