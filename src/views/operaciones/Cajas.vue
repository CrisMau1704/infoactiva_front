
<script setup>
import { CajaService } from '@/service/CajaService';
import { RegionalService } from '@/service/RegionalService';
import { useAuthStore } from '@/stores/auth';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, ref } from 'vue';
const toast = useToast();
const auth = useAuthStore();
const accesoNacional = computed(() => Number(auth.idRol) === 1 || auth.tienePermiso('regionales.acceso_nacional'));


const cajas = ref([]);
const regionales = ref([]);
const loading = ref(false);
const guardando = ref(false);
const dialogVisible = ref(false);
const buscar = ref('');
const filtroRegional = ref(null);
const filtroTipo = ref(null);
const resumen = ref(null);

const totalRecords = ref(0);
const pagina = ref(1);
const porPagina = ref(10);
const errores = ref({});

const formulario = ref({
    id_regional: null,
    cantidad: 1,
    tipo: null
    
});

const puedeCrear = computed(() => auth.tienePermiso('cajas.crear'));

const regionalesActivas = computed(() =>
    regionales.value.filter(r => r.estado === 'activo')
);

const tiposCaja = [
    { label: 'CARTÓN', value: 'CARTON' },
    { label: 'METÁLICA', value: 'METALICA' }
];

function headers() {
    return {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`
    };
}

async function cargarCajas() {
    loading.value = true;

    try {
        const params = {
            page: pagina.value,
            por_pagina: porPagina.value
        };

        if (buscar.value.trim()) {
            params.buscar = buscar.value.trim();
        }

        if (filtroRegional.value) {
            params.id_regional = filtroRegional.value;
        }

        if (filtroTipo.value) {
            params.tipo = filtroTipo.value;
        }

        const data = await CajaService.getCajas(params);

        if (
            !Array.isArray(data.data) ||
            data.meta?.total == null ||
            !data.resumen
        ) {
            throw new Error('La API no devolvió el listado y el resumen de cajas correctamente.');
        }

        cajas.value = data.data;
        totalRecords.value = data.meta.total;
        resumen.value = data.resumen;

    } catch (error) {
        cajas.value = [];
        totalRecords.value = 0;
        resumen.value = null;

        toast.add({
            severity: 'error',
            summary: 'Error',
            detail: error.message || 'No se pudieron cargar las cajas.',
            life: 3000
        });

    } finally {
        loading.value = false;
    }
}

async function cargarRegionales() {
    try {
        const data = await RegionalService.getRegionales({
            por_pagina: 100
        });

        if (!Array.isArray(data.data)) {
            throw new Error('La API no devolvió las regionales correctamente.');
        }

        regionales.value = data.data;

    } catch (error) {
        regionales.value = [];

        toast.add({
            severity: 'error',
            summary: 'Error',
            detail: error.message || 'No se pudieron cargar las regionales.',
            life: 3000
        });
    }
}

function abrirRegistro() {
    formulario.value = {
        id_regional: accesoNacional.value ? filtroRegional.value : (regionalesActivas.value[0]?.id_regional ?? null),
        cantidad: 1,
        tipo: null
    };

    errores.value = {};
    dialogVisible.value = true;
}

async function guardarCajas() {
    if (guardando.value) return;

    errores.value = {};

    const cantidad = Number(formulario.value.cantidad);

    // Validar los datos antes de enviarlos
    if (
        !formulario.value.id_regional ||
        !Number.isInteger(cantidad) ||
        cantidad < 1 ||
        cantidad > 1000 ||
        !tiposCaja.some(t => t.value === formulario.value.tipo)
    ) {
        toast.add({
            severity: 'warn',
            summary: 'Datos incompletos',
            detail: 'Seleccione una regional, una cantidad entre 1 y 1000 y un tipo de caja.',
            life: 3000
        });
        return;
    }

    guardando.value = true;

    try {
        const data = await CajaService.registroMasivo({
            id_regional: formulario.value.id_regional,
            cantidad,
            tipo: formulario.value.tipo,
            origen: 'COMPRA'
        });

        toast.add({
            severity: 'success',
            summary: 'Registro exitoso',
            detail: data.message || `Se registraron ${cantidad} cajas correctamente.`,
            life: 4000
        });

        dialogVisible.value = false;

        // Mostrar las cajas de la regional donde se registró el lote
        filtroRegional.value = null;
        filtroTipo.value = null;
        buscar.value = '';
        pagina.value = 1;

    } catch (error) {
        errores.value = error.errors || {};

        toast.add({
            severity: 'error',
            summary: 'Error de registro',
            detail: error.message || 'No se pudieron registrar las cajas.',
            life: 4000
        });

        return;

    } finally {
        guardando.value = false;
    }

    // Actualizar la tabla y los cuatro cuadros
    await cargarCajas();
}

function onPage(event) {
    pagina.value = event.page + 1;
    porPagina.value = event.rows;
    cargarCajas();
}

function buscarCajas() {
    pagina.value = 1;
    cargarCajas();
}

function estadoSeverity(estado) {
    if (estado === 'DISPONIBLE') return 'success';
    if (estado === 'EN TRÁNSITO' || estado === 'EN_TRANSITO') return 'warn';
    if (estado === 'EN CUSTODIA' || estado === 'EN_CUSTODIA') return 'info';
    return 'secondary';
}
function formatearFecha(fecha) {
    if (!fecha) return '—';

    return new Date(fecha).toLocaleString('es-BO', {
        timeZone: 'America/La_Paz',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
}

onMounted(() => {
    cargarRegionales();
    cargarCajas();
});
</script>

<template>
    <div class="card">
        <Toolbar class="mb-6">
            <template #start>
                <Button
                    v-if="puedeCrear"
                    label="Registrar cajas nuevas"
                    icon="pi pi-plus"
                    @click="abrirRegistro"
                />
            </template>

            
        </Toolbar>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            <div v-for="cuadro in [
                { titulo: 'Total de cajas', clave: 'total' },
                { titulo: 'Disponibles', clave: 'disponibles' },
                { titulo: 'En tránsito', clave: 'en_transito' },
                { titulo: 'En custodia', clave: 'en_custodia' }
            ]" :key="cuadro.clave" class="surface-card border border-surface rounded-xl p-4">
                <div class="text-muted-color mb-2">{{ cuadro.titulo }}</div>
                <div class="text-3xl font-bold">{{ loading ? '…' : (resumen?.[cuadro.clave] ?? '—') }}</div>
            </div>
        </div>

        <DataTable
            :value="cajas"
            dataKey="id_caja"
            :loading="loading"
            lazy
            paginator
            :rows="porPagina"
            :first="(pagina - 1) * porPagina"
            :totalRecords="totalRecords"
            :rowsPerPageOptions="[10, 25, 50]"
            @page="onPage"
            responsiveLayout="scroll"
        >
            <template #header>
                <div class="flex flex-wrap gap-3 justify-between items-center">
                    <h4 class="m-0">Control de cajas documentales</h4>

                    <div class="flex flex-wrap gap-2">
                        <Select
                            v-if="accesoNacional"
                            v-model="filtroRegional"
                            :options="regionalesActivas"
                            optionLabel="nombre"
                            optionValue="id_regional"
                            placeholder="Todas las regionales"
                            showClear
                            @change="buscarCajas"
                        />

                        <Select
                            v-model="filtroTipo"
                            :options="tiposCaja"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Todos los tipos"
                            showClear
                            @change="buscarCajas"
                        />

                        <InputText
                            v-model="buscar"
                            placeholder="Buscar código..."
                            @keyup.enter="buscarCajas"
                        />

                        <Button
                            icon="pi pi-search"
                            @click="buscarCajas"
                        />
                    </div>
                </div>
            </template>

            <Column field="id_caja" header="ID" />
            <Column field="codigo" header="Código" />
            <Column header="Regional">
                <template #body="{ data }">
                    {{ data.regional?.nombre || '—' }}
                </template>
            </Column>
            <Column field="tipo" header="Tipo" />
            <Column field="origen" header="Origen" />

            <Column header="Estado">
                <template #body="{ data }">
                    <Tag
                        :value="data.estado"
                        :severity="estadoSeverity(data.estado)"
                    />
                </template>
            </Column>

            <Column header="Cliente">
                <template #body="{ data }">
                    {{ data.cliente?.nombre || 'Sin asignar' }}
                </template>
            </Column>

            <Column header="Fecha de registro">
                <template #body="{ data }">
                    {{ formatearFecha(data.fecha_creacion) }}
                </template>
            </Column>

            <template #empty>
                No se encontraron cajas registradas.
            </template>
        </DataTable>

        <Dialog
            v-model:visible="dialogVisible"
            modal
            header="Registro de cajas nuevas"
            :style="{ width: '500px', maxWidth: '95vw' }"
        >
            <div class="flex flex-col gap-4">
                

                <div>
                    <label class="block font-bold mb-2">Regional *</label>
                    <Select
                        v-model="formulario.id_regional"
                        :disabled="!accesoNacional"
                        :options="regionalesActivas"
                        optionLabel="nombre"
                        optionValue="id_regional"
                        placeholder="Seleccione una regional"
                        fluid
                    />
                    <small v-if="errores.id_regional" class="text-red-500">
                        {{ errores.id_regional[0] }}
                    </small>
                </div>

                <div>
                    <label class="block font-bold mb-2">Cantidad de cajas *</label>
                    <InputNumber
                        v-model="formulario.cantidad"
                        :min="1"
                        :max="1000"
                        :useGrouping="false"
                        showButtons
                        fluid
                    />
                    <small v-if="errores.cantidad" class="text-red-500">
                        {{ errores.cantidad[0] }}
                    </small>
                </div>

                <div>
    <label for="tipo" class="block font-bold mb-2">Tipo de caja *</label>
    <Select
        id="tipo"
        v-model="formulario.tipo"
        :options="tiposCaja"
        optionLabel="label"
        optionValue="value"
        placeholder="Seleccione el tipo de caja"
        :invalid="!!errores.tipo"
        fluid
    />
    <small v-if="errores.tipo" class="text-red-500">
        {{ errores.tipo[0] }}
    </small>
</div>

                <div class="flex flex-col gap-2">
                    <label class="font-bold">Estado inicial</label>
                    <Tag value="DISPONIBLE" severity="success" class="w-fit" />
                </div>

                <div class="flex flex-col gap-2">
                    <label class="font-bold">Origen</label>
                    <InputText modelValue="COMPRA" disabled fluid />
                </div>
            </div>

            <template #footer>
                <Button
                    label="Cancelar"
                    icon="pi pi-times"
                    text
                    :disabled="guardando"
                    @click="dialogVisible = false"
                />
                <Button
                    label="Registrar cajas"
                    icon="pi pi-check"
                    :loading="guardando"
                    @click="guardarCajas"
                />
            </template>
        </Dialog>
    </div>
</template>
