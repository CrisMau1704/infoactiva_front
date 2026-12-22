<script setup>
import { Api } from '@/service/ApiService';
import { useAuthStore } from '@/stores/auth';
import { useToast } from 'primevue/usetoast';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const toast = useToast();
const auth = useAuthStore();

const email = ref('');
const password = ref('');
const loading = ref(false);
const submitted = ref(false);

const intentosRestantes = ref(null);
const segundosRestantes = ref(0);

let intervalo = null;

const bloqueado = computed(() => segundosRestantes.value > 0);

const tiempoRestante = computed(() => {
    const minutos = Math.floor(segundosRestantes.value / 60);
    const segundos = segundosRestantes.value % 60;

    return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
});

function actualizarContador() {
    const fin = Number(localStorage.getItem('bloqueo_login') || 0);

    segundosRestantes.value = Math.max(
        0,
        Math.ceil((fin - Date.now()) / 1000)
    );

    if (segundosRestantes.value === 0) {
        clearInterval(intervalo);
        intervalo = null;
        localStorage.removeItem('bloqueo_login');
        intentosRestantes.value = null;
    }
}

function iniciarBloqueo(segundos) {
    clearInterval(intervalo);

    localStorage.setItem(
        'bloqueo_login',
        String(Date.now() + segundos * 1000)
    );

    actualizarContador();

    if (bloqueado.value) {
        intervalo = setInterval(actualizarContador, 1000);
    }
}

async function handleLogin() {
    if (bloqueado.value || loading.value) return;

    submitted.value = true;

    if (!email.value.trim() || !password.value) {
        toast.add({
            severity: 'warn',
            summary: 'Campos requeridos',
            detail: 'Por favor, ingrese su correo y contraseña',
            life: 3000,
        });
        return;
    }

    loading.value = true;

    try {
        const data = await Api.post('/login', {
            email: email.value.trim(),
            password: password.value,
        });

        intentosRestantes.value = null;
        localStorage.removeItem('bloqueo_login');

        auth.setAuth(
            data.user,
            data.access_token,
            data.user.permisos
        );

        toast.add({
            severity: 'success',
            summary: 'Bienvenido',
            detail: `Hola, ${data.user.nombre}`,
            life: 3000,
        });

        router.push('/');

    } catch (error) {

        if (error.status === 429 && error.bloqueado) {
            intentosRestantes.value = 0;
            iniciarBloqueo(error.segundos_restantes);
            password.value = '';

            toast.add({
                severity: 'error',
                summary: 'Acceso bloqueado',
                detail: 'Ha superado los intentos permitidos.',
                life: 5000,
            });

            return;
        }

        if (error.intentos_restantes !== undefined) {
            intentosRestantes.value = error.intentos_restantes;
        }

        toast.add({
            severity: 'error',
            summary: 'Error al iniciar sesión',
            detail: error.message || 'No se pudo conectar con el servidor',
            life: 5000,
        });

    } finally {
        loading.value = false;
    }
}

onMounted(() => {
    actualizarContador();

    if (bloqueado.value) {
        intervalo = setInterval(actualizarContador, 1000);
    }
});

onBeforeUnmount(() => {
    clearInterval(intervalo);
});
</script>

<template>
    <Toast />

    <div class="bg-surface-50 dark:bg-surface-950 flex items-center justify-center min-h-screen min-w-[100vw] overflow-hidden">

        <div class="flex flex-col items-center justify-center">

            <div style="border-radius: 56px; padding: 0.3rem; background: linear-gradient(180deg, var(--primary-color) 10%, rgba(33, 150, 243, 0) 30%)">

                <div class="w-full bg-surface-0 dark:bg-surface-900 py-20 px-8 sm:px-20" style="border-radius: 53px">

                    <div class="text-center mb-8">

                        <img
                            src="/demo/images/logo-infoactiva.png"
                            alt="Logo Infoactiva"
                            class="mx-auto mb-5"
                            style="width: 230px; height: auto;"
                        />

                        <span class="text-muted-color font-medium">
                            Inicie sesión para continuar
                        </span>

                    </div>

                    <div>

                        <label for="email1" class="block text-surface-900 dark:text-surface-0 text-xl font-medium mb-2">
                            Correo electrónico
                        </label>

                        <InputText
                            id="email1"
                            type="email"
                            placeholder="tucorreo@infoactiva.com"
                            class="w-full md:w-[30rem] mb-8"
                            v-model="email"
                            :invalid="submitted && !email"
                            :disabled="bloqueado || loading"
                            @keyup.enter="handleLogin"
                        />

                        <label for="password1" class="block text-surface-900 dark:text-surface-0 font-medium text-xl mb-2">
                            Contraseña
                        </label>

                        <Password
                            id="password1"
                            v-model="password"
                            placeholder="Contraseña"
                            :toggleMask="true"
                            class="mb-8"
                            fluid
                            :feedback="false"
                            :invalid="submitted && !password"
                            :disabled="bloqueado || loading"
                            @keyup.enter="handleLogin"
                        />

                        <Message
                            v-if="intentosRestantes !== null && !bloqueado"
                            severity="warn"
                            :closable="false"
                            class="mb-4"
                        >
                            Intentos restantes: {{ intentosRestantes }} de 5
                        </Message>

                        <Message
                            v-if="bloqueado"
                            severity="error"
                            :closable="false"
                            class="mb-4"
                        >
                            <div class="text-center w-full">

                                <p class="font-bold">
                                    Acceso temporalmente bloqueado
                                </p>

                                <p>
                                    Ha superado los 5 intentos permitidos.
                                </p>

                                <p class="text-3xl font-bold my-3">
                                    {{ tiempoRestante }}
                                </p>

                                <p>
                                    Tiempo restante para volver a intentar.
                                </p>

                            </div>
                        </Message>

                        <Button
                            :label="bloqueado ? 'Acceso bloqueado' : 'Iniciar sesión'"
                            :icon="bloqueado ? 'pi pi-lock' : 'pi pi-sign-in'"
                            class="w-full"
                            :loading="loading"
                            :disabled="bloqueado || loading"
                            @click="handleLogin"
                        />

                    </div>

                </div>

            </div>

        </div>

    </div>

    <router-view />
</template>