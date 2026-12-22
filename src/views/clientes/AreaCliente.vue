<script setup>
import { AreaClienteService } from '@/service/AreaclienteService';
import { ClienteService } from '@/service/ClienteService';
import { useAuthStore } from '@/stores/auth';
import { FilterMatchMode } from '@primevue/core/api';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, ref } from 'vue';

const toast = useToast();
const auth = useAuthStore();
const accesoNacional = computed(() => Number(auth.idRol) === 1 || auth.tienePermiso('regionales.acceso_nacional'));
const dt = ref();
const areas = ref([]);
const clientes = ref([]);
const regionalesCliente = ref([]);
const cargandoRegionales = ref(false);

const opcionesRegionales = computed(() =>
    regionalesCliente.value
        .filter(item => item.estado === 'activo')
        .map(item => ({
            label: item.regional?.nombre ?? `Regional ${item.id_regional}`,
            value: Number(item.id_cliente_regional)
        }))
);
const area = ref({});
const areaDialog = ref(false);
const deleteAreaDialog = ref(false);
const submitted = ref(false);
const loading = ref(false);
const saving = ref(false);
const totalRecords = ref(0);
const filtroCliente = ref(null);
const filters = ref({ global: { value: null, matchMode: FilterMatchMode.CONTAINS } });
const lazyParams = ref({ first: 0, rows: 10, page: 1, sortField: null, sortOrder: null, buscar: null, estado: null });
const estados = [{ label: 'Activo', value: 'activo' }, { label: 'Inactivo', value: 'inactivo' }];

function notificar(severity, summary, detail) {
    toast.add({ severity, summary, detail, life: severity === 'error' ? 5000 : 3000 });
}
function mensajeError(error, fallback) {
    return error?.status === 422 && error?.errors
        ? Object.values(error.errors).flat().join(', ')
        : error?.message || fallback;
}
async function cargarClientes() {
    try {
        // Requiere que el endpoint de clientes permita obtener el catálogo completo.
        // Si el backend pagina, crear un endpoint de catálogo para los Select.
        let page = 1;
        const lista = [];
        while (true) {
            const response = await ClienteService.getClientes({ por_pagina: 100, page });
            lista.push(...(response.data ?? []));
            if (page >= (response.meta?.ultima_pagina ?? response.meta?.last_page ?? 1)) break;
            page++;
        }
        clientes.value = lista;
    } catch (error) {
        notificar('error', 'Error', mensajeError(error, 'No se pudieron cargar los clientes'));
    }
}
async function cargarAreas() {
    loading.value = true;
    try {
        const params = { page: lazyParams.value.page, por_pagina: lazyParams.value.rows };
        if (lazyParams.value.buscar) params.buscar = lazyParams.value.buscar;
        if (lazyParams.value.estado) params.estado = lazyParams.value.estado;
        if (filtroCliente.value) params.id_cliente = filtroCliente.value;
        if (lazyParams.value.sortField) {
            params.ordenar_por = lazyParams.value.sortField;
            params.direccion = lazyParams.value.sortOrder === 1 ? 'asc' : 'desc';
        }
        const response = await AreaClienteService.getAreas(params);
        areas.value = response.data ?? [];
        totalRecords.value = response.meta?.total ?? areas.value.length;
    } catch (error) {
        notificar('error', 'Error', mensajeError(error, 'No se pudieron cargar las áreas'));
    } finally {
        loading.value = false;
    }
}
onMounted(async () => {
    await cargarClientes();
    await cargarAreas();
});
let busquedaTimer;
function reiniciarListado() {
    lazyParams.value.page = 1;
    lazyParams.value.first = 0;
    cargarAreas();
}
function onBuscarGlobal() {
    clearTimeout(busquedaTimer);
    busquedaTimer = setTimeout(() => {
        lazyParams.value.buscar = filters.value.global.value;
        reiniciarListado();
    }, 400);
}
function onPage(event) {
    lazyParams.value.page = event.page + 1;
    lazyParams.value.rows = event.rows;
    lazyParams.value.first = event.first;
    cargarAreas();
}
function onSort(event) {
    lazyParams.value.sortField = event.sortField;
    lazyParams.value.sortOrder = event.sortOrder;
    cargarAreas();
}


async function cargarRegionalesCliente(idCliente) {
    regionalesCliente.value = [];

    if (!idCliente) return;

    cargandoRegionales.value = true;

    try {
        const response = await ClienteService.getCliente(idCliente);

        regionalesCliente.value = response.data?.cliente_regionales ?? [];
        if (!area.value.id_area && !accesoNacional.value && opcionesRegionales.value.length === 1) {
            area.value.id_cliente_regional = opcionesRegionales.value[0].value;
        }

    } catch (error) {
        notificar(
            'error',
            'Error',
            mensajeError(error, 'No se pudieron cargar las regionales del cliente')
        );
    } finally {
        cargandoRegionales.value = false;
    }
}

async function onCambiarCliente() {
    area.value.id_cliente_regional = null;

    await cargarRegionalesCliente(area.value.id_cliente);
}

async function openNew() {
    area.value = {
        id_cliente: filtroCliente.value ?? null,
        id_cliente_regional: null,
        nombre: '',
        descripcion: '',
        estado: 'activo'
    };

    regionalesCliente.value = [];
    submitted.value = false;
    areaDialog.value = true;

    if (area.value.id_cliente) {
        await cargarRegionalesCliente(area.value.id_cliente);
    }
}

async function editArea(row) {
    area.value = {
        ...row,
        id_cliente: row.id_cliente,
        id_cliente_regional: row.id_cliente_regional
            ? Number(row.id_cliente_regional)
            : null
    };

    submitted.value = false;
    areaDialog.value = true;

    await cargarRegionalesCliente(row.id_cliente);
}
function hideDialog() {
    areaDialog.value = false;
    submitted.value = false;
}
async function saveArea() {
    submitted.value = true;
   if (
    !area.value.id_cliente ||
    !area.value.id_cliente_regional ||
    !area.value.nombre?.trim()
) {
    return;
}
    saving.value = true;
    try {
        const payload = {
            id_cliente: area.value.id_cliente,
            id_cliente_regional: area.value.id_cliente_regional,
            nombre: area.value.nombre.trim(),
            descripcion: area.value.descripcion || null,
            estado: area.value.estado
        };
        if (area.value.id_area) {
            await AreaClienteService.updateArea(area.value.id_area, payload);
        } else {
            await AreaClienteService.createArea(payload);
        }
        notificar('success', 'Éxito', area.value.id_area ? 'Área actualizada correctamente' : 'Área creada correctamente');
        hideDialog();
        await cargarAreas();
    } catch (error) {
        notificar('error', 'Error', mensajeError(error, 'No se pudo guardar el área'));
    } finally {
        saving.value = false;
    }
}
function confirmDeleteArea(row) {
    area.value = { ...row };
    deleteAreaDialog.value = true;
}
async function deleteArea() {
    saving.value = true;
    try {
        await AreaClienteService.deleteArea(area.value.id_area);
        notificar('success', 'Éxito', 'Área eliminada correctamente');
        deleteAreaDialog.value = false;
        await cargarAreas();
    } catch (error) {
        notificar('error', 'Error', mensajeError(error, 'No se pudo eliminar el área. Puede tener cajas relacionadas.'));
    } finally {
        saving.value = false;
    }
}
function nombreCliente(row) {
    return row.cliente?.nombre ?? clientes.value.find(c => c.id_cliente == row.id_cliente)?.nombre ?? '—';
}
function getEstadoSeverity(estado) { return estado === 'activo' ? 'success' : 'danger'; }
function puedeCrear() { return auth.permisos?.includes('areas.crear'); }
function puedeEditar() { return auth.permisos?.includes('areas.editar'); }
function puedeEliminar() { return auth.permisos?.includes('areas.eliminar'); }
</script>

<template>
    <div class="card">
        <Toolbar class="mb-6">
            <template #start>
                <Button v-if="puedeCrear()" label="Nueva Área" icon="pi pi-plus" severity="primary" @click="openNew" />
            </template>
            <template #end>
                <Button label="Exportar" icon="pi pi-upload" severity="secondary" @click="dt.exportCSV()" />
            </template>
        </Toolbar>

        <DataTable
            ref="dt" :value="areas" dataKey="id_area" :paginator="true"
            :rows="lazyParams.rows" :first="lazyParams.first" :totalRecords="totalRecords"
            :lazy="true" :loading="loading" :filters="filters"
            paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport RowsPerPageDropdown"
            :rowsPerPageOptions="[5, 10, 25, 50]"
            currentPageReportTemplate="Mostrando {first} a {last} de {totalRecords} áreas"
            @page="onPage" @sort="onSort"
        >
            <template #header>
                <div class="flex flex-wrap gap-3 items-center justify-between">
                    <h4 class="m-0">Lista de Áreas por Cliente</h4>
                    <div class="flex flex-wrap gap-2 items-center">
                        <Select
                            v-model="filtroCliente" :options="clientes" optionLabel="nombre" optionValue="id_cliente"
                            placeholder="Todos los clientes" showClear filter class="w-64" @change="reiniciarListado"
                        />
                        <IconField>
                            <InputIcon><i class="pi pi-search" /></InputIcon>
                            <InputText v-model="filters['global'].value" placeholder="Buscar área..." @input="onBuscarGlobal" />
                        </IconField>
                    </div>
                </div>
            </template>
            <Column field="id_area" header="ID" sortable style="min-width: 6rem" />
            <Column field="id_cliente" header="Cliente" style="min-width: 16rem">
                <template #body="slotProps">{{ nombreCliente(slotProps.data) }}</template>
            </Column>

            <Column header="Regional" style="min-width: 12rem">
    <template #body="slotProps">
        {{
            slotProps.data.cliente_regional?.regional?.nombre
                ?? 'Sin regional asignada'
        }}
    </template>
</Column>
            <Column field="nombre" header="Área" sortable style="min-width: 14rem" />
            <Column field="descripcion" header="Descripción" style="min-width: 16rem" />
            <Column field="estado" header="Estado" sortable style="min-width: 8rem">
                <template #body="slotProps">
                    <Tag :value="slotProps.data.estado" :severity="getEstadoSeverity(slotProps.data.estado)" />
                </template>
            </Column>
            <Column :exportable="false" header="Acciones" style="min-width: 10rem">
                <template #body="slotProps">
                    <Button v-if="puedeEditar()" icon="pi pi-pencil" outlined rounded class="mr-2" @click="editArea(slotProps.data)" />
                    <Button v-if="puedeEliminar()" icon="pi pi-trash" outlined rounded severity="danger" @click="confirmDeleteArea(slotProps.data)" />
                </template>
            </Column>
        </DataTable>

        <Dialog v-model:visible="areaDialog" :style="{ width: '550px', maxWidth: '95vw' }" :header="area.id_area ? 'Editar Área' : 'Nueva Área'" :modal="true">
            <div class="flex flex-col gap-4">
               
<!-- CLIENTE -->
<div>
    <label for="id_cliente" class="block font-bold mb-2">
        Cliente *
    </label>

    <Select
        id="id_cliente"
        v-model="area.id_cliente"
        :options="clientes"
        optionLabel="nombre"
        optionValue="id_cliente"
        placeholder="Seleccione un cliente"
        filter
        fluid
        :disabled="!!area.id_area"
        :invalid="submitted && !area.id_cliente"
        @change="onCambiarCliente"
    />

    <small
        v-if="submitted && !area.id_cliente"
        class="text-red-500"
    >
        El cliente es obligatorio
    </small>
</div>

<!-- REGIONAL -->
<div>
    <label for="id_cliente_regional" class="block font-bold mb-2">
        Regional *
    </label>

    <Select
        id="id_cliente_regional"
        v-model="area.id_cliente_regional"
        :options="opcionesRegionales"
        optionLabel="label"
        optionValue="value"
        placeholder="Seleccione una regional"
        :disabled="!!area.id_area || !accesoNacional || !area.id_cliente || cargandoRegionales"
        :loading="cargandoRegionales"
        :invalid="submitted && !area.id_cliente_regional"
        fluid
    />

    <small
        v-if="submitted && !area.id_cliente_regional"
        class="text-red-500"
    >
        La regional es obligatoria
    </small>

    <small
        v-if="area.id_cliente && !cargandoRegionales && opcionesRegionales.length === 0"
        class="text-orange-500"
    >
        El cliente no tiene regionales habilitadas.
    </small>
</div>

                <div>
                    <label for="nombre" class="block font-bold mb-2">Nombre del área *</label>
                    <InputText id="nombre" v-model.trim="area.nombre" required autofocus fluid :invalid="submitted && !area.nombre?.trim()" />
                    <small v-if="submitted && !area.nombre?.trim()" class="text-red-500">El nombre es obligatorio</small>
                </div>
                <div>
                    <label for="descripcion" class="block font-bold mb-2">Descripción</label>
                    <Textarea id="descripcion" v-model="area.descripcion" rows="3" fluid />
                </div>
                <div>
                    <label for="estado" class="block font-bold mb-2">Estado</label>
                    <Select id="estado" v-model="area.estado" :options="estados" optionLabel="label" optionValue="value" fluid />
                </div>
            </div>
            <template #footer>
                <Button label="Cancelar" icon="pi pi-times" text @click="hideDialog" />
                <Button label="Guardar" icon="pi pi-check" :loading="saving" @click="saveArea" />
            </template>
        </Dialog>

        <Dialog v-model:visible="deleteAreaDialog" :style="{ width: '450px', maxWidth: '95vw' }" header="Confirmar" :modal="true">
            <div class="flex items-center gap-4">
                <i class="pi pi-exclamation-triangle text-3xl text-orange-500" />
                <span>¿Está seguro de eliminar el área <b>{{ area.nombre }}</b>?</span>
            </div>
            <template #footer>
                <Button label="No" icon="pi pi-times" text @click="deleteAreaDialog = false" />
                <Button label="Sí" icon="pi pi-check" severity="danger" :loading="saving" @click="deleteArea" />
            </template>
        </Dialog>
    </div>
</template>
