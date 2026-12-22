import { defineStore } from 'pinia';

export const useAuthStore = defineStore('auth', {

    state: () => ({
        user: JSON.parse(sessionStorage.getItem('user') || 'null'),
        token: sessionStorage.getItem('token') || null,
        permisos: JSON.parse(sessionStorage.getItem('permisos') || '[]'),

        ultimaActividad: Number(
            sessionStorage.getItem('ultimaActividad') || 0
        ),

        tiempoInactividad: 30 * 60 * 1000,
    }),

    getters: {
        estaLogueado: (state) => !!state.token,

        nombreUsuario: (state) => state.user?.nombre || '',

        emailUsuario: (state) => state.user?.email || '',

        rolUsuario: (state) => state.user?.rol?.nombre || '',

        idRol: (state) => state.user?.rol?.id_rol || null,

        esAdministrador: (state) =>
            Number(state.user?.rol?.id_rol) === 1,

        tieneAccesoNacional() {
            return this.esAdministrador ||
                this.permisos.includes('regionales.acceso_nacional');
        },

        idRegional: (state) => {
            const id = state.user?.id_regional ??
                state.user?.regional?.id_regional;

            return id ? Number(id) : null;
        },

        nombreRegional: (state) =>
            state.user?.regional?.nombre || '',
    },

    actions: {

        setAuth(user, token, permisos) {
            this.user = user;
            this.token = token;
            this.permisos = permisos;

            sessionStorage.setItem('user', JSON.stringify(user));
            sessionStorage.setItem('token', token);
            sessionStorage.setItem('permisos', JSON.stringify(permisos));

            this.registrarActividad();
        },

        registrarActividad() {
            if (!this.token) return;

            this.ultimaActividad = Date.now();

            sessionStorage.setItem(
                'ultimaActividad',
                String(this.ultimaActividad)
            );
        },

        sesionExpirada() {
            if (!this.token) return false;

            return Date.now() - this.ultimaActividad >= this.tiempoInactividad;
        },

        logout() {
            this.user = null;
            this.token = null;
            this.permisos = [];
            this.ultimaActividad = 0;

            sessionStorage.removeItem('user');
            sessionStorage.removeItem('token');
            sessionStorage.removeItem('permisos');
            sessionStorage.removeItem('ultimaActividad');
        },

        tienePermiso(codigo) {
            return this.permisos.includes(codigo);
        },

        tieneAlgunPermiso(codigos) {
            return codigos.some((c) => this.permisos.includes(c));
        },
    },
});