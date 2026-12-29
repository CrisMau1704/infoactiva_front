<script setup>
import { AlmacenService } from '@/service/AlmacenService';
import { UbicacionService } from '@/service/UbicacionService';
import { useAuthStore } from '@/stores/auth';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, ref } from 'vue';

const toast = useToast();
const auth = useAuthStore();

const ubicaciones = ref([]);
const almacenes = ref([]);
const loading = ref(false);
const guardando = ref(false);
const submitted = ref(false);

const ubicacionDialog = ref(false);
const eliminarDialog = ref(false);
const ubicacionSeleccionada = ref(null);

const buscar = ref('');
const filtroAlmacen = ref(null);
const filtroEstado = ref(null);

const totalRegistros = ref(0);
const paginaActual = ref(1);
const porPagina = ref(10);

const ubicacion = ref({});

const estados = [
    { label: 'Activo', value: 'activo' },
    { label: 'Inactivo', value: 'inactivo' },
];

// Permisos
const puedeCrear = computed(() =>
    auth.tienePermiso('ubicaciones.crear')
);

const puedeEditar = computed(() =>
    auth.tienePermiso('ubicaciones.editar')
);

const puedeEliminar = computed(() =>
    auth.tienePermiso('ubicaciones.eliminar')
);

// Generar código de ubicación
const codigoGenerado = computed(() => {
    const u = ubicacion.value;

    if (!u.rack || !u.nivel || !u.fila || !u.lado) {
        return '';
    }

    return [
        String(u.rack).padStart(2, '0'),
        String(u.nivel).padStart(2, '0'),
        String(u.fila).padStart(3, '0'),
        String(u.lado).padStart(2, '0'),
    ].join('-');
});

// Cargar ubicaciones
async function cargarUbicaciones() {
    loading.value = true;

    try {
        const respuesta = await UbicacionService.getUbicaciones({
            page: paginaActual.value,
            por_pagina: porPagina.value,
            buscar: buscar.value,
            id_almacen: filtroAlmacen.value,
            estado: filtroEstado.value,
        });

        ubicaciones.value = respuesta.data;
        totalRegistros.value = respuesta.meta.total;

    } catch (error) {
        mostrarError(error, 'No se pudieron cargar las ubicaciones');
    } finally {
        loading.value = false;
    }
}

// Cargar almacenes activos
async function cargarAlmacenes() {
    if (!auth.tienePermiso('almacenes.ver')) return;

    try {
        let pagina = 1;
        let ultimaPagina = 1;
        const registros = [];

        do {
            const respuesta = await AlmacenService.getAlmacenes({
                estado: 'activo',
                por_pagina: 100,
                page: pagina,
            });

            registros.push(...respuesta.data);

            ultimaPagina = respuesta.meta.last_page;
            pagina++;

        } while (pagina <= ultimaPagina);

        almacenes.value = registros;

    } catch (error) {
        mostrarError(error, 'No se pudieron cargar los almacenes');
    }
}

// Paginación
function cambiarPagina(event) {
    paginaActual.value = event.page + 1;
    porPagina.value = event.rows;
    cargarUbicaciones();
}

// Aplicar filtros
function aplicarFiltros() {
    paginaActual.value = 1;
    cargarUbicaciones();
}

// Limpiar filtros
function limpiarFiltros() {
    buscar.value = '';
    filtroAlmacen.value = null;
    filtroEstado.value = null;

    aplicarFiltros();
}

// Nueva ubicación
function nuevaUbicacion() {
    ubicacion.value = {
        id_almacen: null,
        rack: null,
        nivel: null,
        fila: null,
        lado: null,
        capacidad: null,
        estado: 'activo',
    };

    submitted.value = false;
    ubicacionDialog.value = true;
}

// Editar ubicación
function editarUbicacion(data) {
    ubicacion.value = { ...data };
    submitted.value = false;
    ubicacionDialog.value = true;
}

// Guardar ubicación
async function guardarUbicacion() {
    submitted.value = true;

    const u = ubicacion.value;

    if (
        !u.id_almacen ||
        !u.rack ||
        !u.nivel ||
        !u.fila ||
        !u.lado ||
        !u.capacidad
    ) {
        return;
    }

    if (
        u.rack < 1 || u.rack > 99 ||
        u.nivel < 1 || u.nivel > 99 ||
        u.fila < 1 || u.fila > 999 ||
        u.lado < 1 || u.lado > 99 ||
        u.capacidad < 1
    ) {
        toast.add({
            severity: 'warn',
            summary: 'Datos incorrectos',
            detail: 'Verifique los valores ingresados.',
            life: 3000,
        });
        return;
    }

    guardando.value = true;

    try {
        const datos = {
            id_almacen: u.id_almacen,
            rack: u.rack,
            nivel: u.nivel,
            fila: u.fila,
            lado: u.lado,
            capacidad: u.capacidad,
            estado: u.estado,
        };

        let respuesta;

        if (u.id_ubicacion) {
            respuesta = await UbicacionService.updateUbicacion(
                u.id_ubicacion,
                datos
            );
        } else {
            respuesta = await UbicacionService.createUbicacion(datos);
        }

        toast.add({
            severity: 'success',
            summary: 'Correcto',
            detail: respuesta.message,
            life: 3000,
        });

        ubicacionDialog.value = false;
        await cargarUbicaciones();

    } catch (error) {
        mostrarError(error, 'No se pudo guardar la ubicación');
    } finally {
        guardando.value = false;
    }
}

// Confirmar desactivación
function confirmarEliminar(data) {
    ubicacionSeleccionada.value = data;
    eliminarDialog.value = true;
}

// Desactivar ubicación
async function eliminarUbicacion() {
    guardando.value = true;

    try {
        const respuesta = await UbicacionService.deleteUbicacion(
            ubicacionSeleccionada.value.id_ubicacion
        );

        toast.add({
            severity: 'success',
            summary: 'Correcto',
            detail: respuesta.message,
            life: 3000,
        });

        eliminarDialog.value = false;
        await cargarUbicaciones();

    } catch (error) {
        mostrarError(error, 'No se pudo desactivar la ubicación');
    } finally {
        guardando.value = false;
    }
}

// Calcular capacidad disponible
function capacidadDisponible(data) {
    return Number(data.capacidad) - Number(data.cajas_count || 0);
}

// Estado
function severidadEstado(estado) {
    return estado === 'activo' ? 'success' : 'danger';
}

// Mostrar errores
function mostrarError(error, mensaje) {
    const errores = error.errors
        ? Object.values(error.errors).flat().join(' ')
        : error.message;

    toast.add({
        severity: 'error',
        summary: 'Error',
        detail: errores || mensaje,
        life: 5000,
    });
}

onMounted(() => {
    cargarUbicaciones();
    cargarAlmacenes();
});
</script>

<template>
    <Toast />

    <div class="card">

        <Toolbar class="mb-6">
            <template #start>
                <h4 class="m-0">Gestión de ubicaciones</h4>
            </template>

            <template #end>
                <Button
                    v-if="puedeCrear"
                    label="Nueva ubicación"
                    icon="pi pi-plus"
                    @click="nuevaUbicacion"
                />
            </template>
        </Toolbar>

        <!-- Filtros -->
        <div class="grid grid-cols-12 gap-4 mb-5">

            <div class="col-span-12 md:col-span-4">
                <IconField>
                    <InputIcon class="pi pi-search" />

                    <InputText
                        v-model="buscar"
                        placeholder="Buscar código de ubicación"
                        class="w-full"
                        @keyup.enter="aplicarFiltros"
                    />
                </IconField>
            </div>

            <div
                v-if="auth.tienePermiso('almacenes.ver')"
                class="col-span-12 md:col-span-3"
            >
                <Select
                    v-model="filtroAlmacen"
                    :options="almacenes"
                    optionLabel="nombre"
                    optionValue="id_almacen"
                    placeholder="Todos los almacenes"
                    class="w-full"
                    showClear
                    @change="aplicarFiltros"
                />
            </div>

            <div class="col-span-12 md:col-span-3">
                <Select
                    v-model="filtroEstado"
                    :options="estados"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Todos los estados"
                    class="w-full"
                    showClear
                    @change="aplicarFiltros"
                />
            </div>

            <div class="col-span-12 md:col-span-2 flex gap-2">
                <Button
                    icon="pi pi-search"
                    label="Buscar"
                    @click="aplicarFiltros"
                />

                <Button
                    icon="pi pi-filter-slash"
                    severity="secondary"
                    outlined
                    @click="limpiarFiltros"
                />
            </div>

        </div>

        <!-- Listado -->
        <DataTable
            :value="ubicaciones"
            :loading="loading"
            dataKey="id_ubicacion"
            paginator
            lazy
            :rows="porPagina"
            :first="(paginaActual - 1) * porPagina"
            :totalRecords="totalRegistros"
            :rowsPerPageOptions="[10, 20, 50, 100]"
            @page="cambiarPagina"
            stripedRows
        >

            <template #empty>
                No se encontraron ubicaciones registradas.
            </template>

            <Column field="codigo" header="Código">
                <template #body="{ data }">
                    <span class="font-semibold">
                        {{ data.codigo }}
                    </span>
                </template>
            </Column>

            <Column header="Almacén">
                <template #body="{ data }">
                    {{ data.almacen?.nombre || '—' }}
                </template>
            </Column>

            <Column field="capacidad" header="Capacidad" />

            <Column field="cajas_count" header="Ocupadas" />

            <Column header="Disponibles">
                <template #body="{ data }">
                    <Tag
                        :value="String(capacidadDisponible(data))"
                        :severity="
                            capacidadDisponible(data) > 0
                                ? 'success'
                                : 'danger'
                        "
                    />
                </template>
            </Column>

            <Column field="estado" header="Estado">
                <template #body="{ data }">
                    <Tag
                        :value="data.estado"
                        :severity="severidadEstado(data.estado)"
                    />
                </template>
            </Column>

            <Column
                v-if="puedeEditar || puedeEliminar"
                header="Acciones"
                style="min-width: 8rem"
            >
                <template #body="{ data }">

                    <Button
                        v-if="puedeEditar"
                        icon="pi pi-pencil"
                        outlined
                        rounded
                        class="mr-2"
                        @click="editarUbicacion(data)"
                    />

                    <Button
                        v-if="puedeEliminar && data.estado === 'activo'"
                        icon="pi pi-ban"
                        outlined
                        rounded
                        severity="danger"
                        :disabled="Number(data.cajas_count) > 0"
                        @click="confirmarEliminar(data)"
                    />

                </template>
            </Column>

        </DataTable>

    </div>

    <!-- Formulario -->
    <Dialog
        v-model:visible="ubicacionDialog"
        :header="
            ubicacion.id_ubicacion
                ? 'Editar ubicación'
                : 'Nueva ubicación'
        "
        :style="{ width: '550px' }"
        :breakpoints="{ '640px': '95vw' }"
        modal
    >

        <div class="flex flex-col gap-4">

            <div>
                <label class="block font-bold mb-2">
                    Almacén *
                </label>

                <Select
                    v-model="ubicacion.id_almacen"
                    :options="almacenes"
                    optionLabel="nombre"
                    optionValue="id_almacen"
                    placeholder="Seleccione un almacén"
                    class="w-full"
                    :invalid="submitted && !ubicacion.id_almacen"
                />

                <small
                    v-if="submitted && !ubicacion.id_almacen"
                    class="text-red-500"
                >
                    El almacén es obligatorio.
                </small>
            </div>

            <div class="grid grid-cols-2 gap-4">

                <div>
                    <label class="block font-bold mb-2">
                        Rack *
                    </label>

                    <InputNumber
                        v-model="ubicacion.rack"
                        :min="1"
                        :max="99"
                        :useGrouping="false"
                        fluid
                        :invalid="submitted && !ubicacion.rack"
                    />
                </div>

                <div>
                    <label class="block font-bold mb-2">
                        Nivel *
                    </label>

                    <InputNumber
                        v-model="ubicacion.nivel"
                        :min="1"
                        :max="99"
                        :useGrouping="false"
                        fluid
                        :invalid="submitted && !ubicacion.nivel"
                    />
                </div>

                <div>
                    <label class="block font-bold mb-2">
                        Fila *
                    </label>

                    <InputNumber
                        v-model="ubicacion.fila"
                        :min="1"
                        :max="999"
                        :useGrouping="false"
                        fluid
                        :invalid="submitted && !ubicacion.fila"
                    />
                </div>

                <div>
                    <label class="block font-bold mb-2">
                        Lado *
                    </label>

                    <InputNumber
                        v-model="ubicacion.lado"
                        :min="1"
                        :max="99"
                        :useGrouping="false"
                        fluid
                        :invalid="submitted && !ubicacion.lado"
                    />
                </div>

            </div>

            <!-- Código automático -->
            <div>
                <label class="block font-bold mb-2">
                    Código de ubicación
                </label>

                <InputText
                    :modelValue="codigoGenerado"
                    placeholder="00-00-000-00"
                    class="w-full text-center font-bold text-xl"
                    readonly
                />
            </div>

            <div class="grid grid-cols-2 gap-4">

                <div>
                    <label class="block font-bold mb-2">
                        Capacidad *
                    </label>

                    <InputNumber
                        v-model="ubicacion.capacidad"
                        :min="1"
                        :max="2147483647"
                        :useGrouping="false"
                        fluid
                        :invalid="submitted && !ubicacion.capacidad"
                    />
                </div>

                <div>
                    <label class="block font-bold mb-2">
                        Estado
                    </label>

                    <Select
                        v-model="ubicacion.estado"
                        :options="estados"
                        optionLabel="label"
                        optionValue="value"
                        class="w-full"
                    />
                </div>

            </div>

        </div>

        <template #footer>
            <Button
                label="Cancelar"
                icon="pi pi-times"
                text
                severity="secondary"
                :disabled="guardando"
                @click="ubicacionDialog = false"
            />

            <Button
                label="Guardar"
                icon="pi pi-check"
                :loading="guardando"
                @click="guardarUbicacion"
            />
        </template>

    </Dialog>

    <!-- Confirmar desactivación -->
    <Dialog
        v-model:visible="eliminarDialog"
        header="Confirmar desactivación"
        :style="{ width: '450px' }"
        :breakpoints="{ '640px': '95vw' }"
        modal
    >

        <div class="flex items-center gap-3">
            <i class="pi pi-exclamation-triangle text-3xl" />

            <span v-if="ubicacionSeleccionada">
                ¿Está seguro de desactivar la ubicación
                <b>{{ ubicacionSeleccionada.codigo }}</b>?
            </span>
        </div>

        <template #footer>
            <Button
                label="No"
                icon="pi pi-times"
                text
                :disabled="guardando"
                @click="eliminarDialog = false"
            />

            <Button
                label="Sí, desactivar"
                icon="pi pi-check"
                severity="danger"
                :loading="guardando"
                @click="eliminarUbicacion"
            />
        </template>

    </Dialog>

</template>