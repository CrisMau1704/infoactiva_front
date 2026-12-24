<script setup>
import { AreaClienteService } from '@/service/AreaclienteService';
import { ClienteService } from '@/service/ClienteService';
import { GuiaSalidaService } from '@/service/GuiaSalidaService';
import { RegionalService } from '@/service/RegionalService';
import { useAuthStore } from '@/stores/auth';
import JsBarcode from 'jsbarcode';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, ref } from 'vue';

import ExcelJS from 'exceljs';

const auth = useAuthStore();

const accesoNacional = computed(() => Number(auth.idRol) === 1 || auth.tienePermiso('regionales.acceso_nacional'));
const toast = useToast();
const guias = ref([]);
const regionales = ref([]);
const clientes = ref([]);
const areas = ref([]);
const cargandoAreas = ref(false);
let solicitudAreas = 0;
const guardando = ref(false);
const dialogVisible = ref(false);
const detalleVisible = ref(false);
const detalle = ref(null);
const buscar = ref('');
const filtroRegional = ref(null);
const pagina = ref(1);
const porPagina = ref(10);
const totalRecords = ref(0);
const formulario = ref({});
const puedeCrear = computed(() => auth.tienePermiso('guias_salida.crear'));
const puedeVerRegionales = computed(() => auth.tienePermiso('regionales.ver'));
const regionalesActivas = computed(() => regionales.value.filter(r => r.estado === 'activo'));
const tipos = [
    { label: 'Cartón', value: 'CARTON' },
    { label: 'Metálica', value: 'METALICA' }
];
const exportando = ref(false);
const loading = ref(false);
const stockDisponible = ref(null);
const cargandoStock = ref(false);
let solicitudGuias = 0;
let solicitudStock = 0;
let solicitudDetalle = 0;
const puedeRegistrar = computed(() => {
    const f = formulario.value;
    const cantidad = Number(f.cantidad_cajas);
    return puedeCrear.value && !guardando.value && !cargandoStock.value &&
        !!f.id_regional && !!f.id_cliente && !!f.id_area && !cargandoAreas.value &&
        !!f.nombre_solicitante?.trim() && !!f.direccion_entrega?.trim() && !!f.fecha_solicitud && Number.isInteger(cantidad) &&
        cantidad >= 1 && cantidad <= 1000 && stockDisponible.value !== null &&
        cantidad <= stockDisponible.value;
});
let solicitudClientes = 0;

function aviso(error) {
    toast.add({ severity: 'error', summary: 'Error', detail: Object.values(error.errors || {}).flat().join(' ') || error.message || 'No se pudo completar la operación.', life: 4000 });
}
async function cargarGuias() {
    const actual = ++solicitudGuias;
    loading.value = true;
    try {
        const data = await GuiaSalidaService.getGuiasSalida({
            page: pagina.value,
            por_pagina: porPagina.value,
            buscar: buscar.value.trim(),
            id_regional: filtroRegional.value
        });
        if (actual !== solicitudGuias) return;
        guias.value = data.data;
        totalRecords.value = data.meta.total;
    } catch (error) {
        if (actual === solicitudGuias) aviso(error);
    } finally {
        if (actual === solicitudGuias) loading.value = false;
    }
}

async function exportarExcel() {

    exportando.value = true;

    try {
        const registros = [];
        let page = 1;
        let ultimaPagina = 1;

        const filtros = {
            buscar: buscar.value.trim(),
            id_regional: filtroRegional.value
        };

        // Obtener todos los registros de la API
        do {
            const data = await GuiaSalidaService.getGuiasSalida({
                ...filtros,
                page: page,
                por_pagina: 100
            });

            registros.push(...data.data);

            ultimaPagina = data.meta.last_page;
            page++;

        } while (page <= ultimaPagina);

        const libro = new ExcelJS.Workbook();

        const hoja = libro.addWorksheet('Guías de salida');

        // Columnas del Excel
        hoja.columns = [
            { header: 'N.º guía', key: 'guia', width: 12 },
            { header: 'Cliente', key: 'cliente', width: 45 },
            { header: 'Regional', key: 'regional', width: 22 },
            { header: 'Desde', key: 'desde', width: 18 },
            { header: 'Hasta', key: 'hasta', width: 18 },
            { header: 'Cantidad', key: 'cantidad', width: 12 },
            { header: 'Fecha creación', key: 'fecha', width: 18 },
            { header: 'Estado', key: 'estado', width: 18 }
        ];

        registros.forEach(g => {

            hoja.addRow({
                guia: g.id_guia_salida,
                cliente: g.nombre_cliente || g.cliente?.nombre || g.id_cliente,
                regional: g.nombre_regional || g.regional?.nombre || g.id_regional,
                desde: g.rango_desde,
                hasta: g.rango_hasta,
                cantidad: g.cantidad_cajas,
                fecha: fecha(g.fecha_creacion),
                estado: g.estado
            });

        });

        // Diseño del encabezado
        hoja.getRow(1).font = {
            bold: true,
            color: { argb: 'FFFFFFFF' }
        };

        hoja.getRow(1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF163340' }
        };

        hoja.getRow(1).height = 25;

        hoja.autoFilter = 'A1:H1';

        hoja.views = [
            { state: 'frozen', ySplit: 1 }
        ];

        // Descargar archivo
        const buffer = await libro.xlsx.writeBuffer();

        const blob = new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a');

        enlace.href = url;
        enlace.download = 'Guias_Salida_INFOACTIVA.xlsx';

        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();

        URL.revokeObjectURL(url);

        toast.add({
            severity: 'success',
            summary: 'Exportación exitosa',
            detail: `Se exportaron ${registros.length} guías de salida.`,
            life: 3000
        });

    } catch (error) {
        aviso(error);
    } finally {
        exportando.value = false;
    }
}

async function cargarRegionales() {
    if (!puedeVerRegionales.value) {
        const regional = auth.user?.regional;
        const id = auth.user?.id_regional ?? regional?.id_regional;
        if (!accesoNacional.value && id) regionales.value = [{ id_regional: Number(id), nombre: regional?.nombre ?? `Regional ${id}`, estado: 'activo' }];
        return;
    }
    try { regionales.value = (await RegionalService.getRegionales({ por_pagina: 100 })).data; }
    catch (error) { aviso(error); }
}
async function cargarClientes() {
    const actual = ++solicitudClientes;
    clientes.value = [];
    formulario.value.id_cliente = null;
    cargarAreas();
    if (!formulario.value.id_regional) return;
    try {
        // Cargar clientes de la regional seleccionada.
        const idRegional = formulario.value.id_regional;
        let page = 1;
        const lista = [];
        while (true) {
            const data = await ClienteService.getClientes({ id_regional: idRegional, por_pagina: 100, page });
            if (actual !== solicitudClientes) return;
            lista.push(...(data.data ?? []));
            if (page >= (data.meta?.ultima_pagina ?? data.meta?.last_page ?? 1)) break;
            page++;
        }
        clientes.value = lista.filter(c => (c.cliente_regionales ?? []).some(r => Number(r.id_regional) === Number(idRegional) && r.estado === 'activo'));
    } catch (error) { if (actual === solicitudClientes) aviso(error); }
}
async function cargarAreas() {
    const actual = ++solicitudAreas;
    areas.value = [];
    formulario.value.id_area = null;
    cargandoAreas.value = false;
    const idCliente = formulario.value.id_cliente;
    if (!idCliente) return;
    cargandoAreas.value = true;
    try {
        let page = 1;
        let lista = [];
        do {
            const data = await AreaClienteService.getAreas({ id_cliente: idCliente, id_regional: formulario.value.id_regional, estado: 'activo', por_pagina: 100, page });
            if (actual !== solicitudAreas) return;
            lista.push(...(data.data || []));
            if (page >= (data.meta?.ultima_pagina ?? data.meta?.last_page ?? 1)) break;
            page++;
        } while (true);
        areas.value = lista.filter(a => Number(a.id_cliente) === Number(idCliente) && a.estado === 'activo');
    } catch (error) {
        if (actual === solicitudAreas) aviso(error);
    } finally {
        if (actual === solicitudAreas) cargandoAreas.value = false;
    }
}

async function cargarStock() {
    const actual = ++solicitudStock;
    stockDisponible.value = null;
    cargandoStock.value = false;
    const { id_regional, tipo } = formulario.value;
    if (!id_regional || !tipo) return;
    cargandoStock.value = true;
    try {
        const data = await GuiaSalidaService.getStock({ id_regional, tipo });
        if (actual !== solicitudStock) return;
        const cantidad = data.disponibles;
        if (!Number.isInteger(cantidad) || cantidad < 0) throw new Error('No se pudo obtener el stock disponible.');
        stockDisponible.value = cantidad;
    } catch (error) {
        if (actual === solicitudStock) aviso(error);
    } finally {
        if (actual === solicitudStock) cargandoStock.value = false;
    }
}

function cambiarRegional() {
    cargarClientes();
    cargarStock();
}

function abrirRegistro() {
    formulario.value = {
        id_regional: accesoNacional.value ? filtroRegional.value : (regionalesActivas.value[0]?.id_regional ?? null),
        id_cliente: null,
        id_area: null,
        nombre_solicitante: '',
        cargo_solicitante: '',
        nombre_responsable_entrega: '',
        direccion_entrega: '',
        fecha_solicitud: '',
        fecha_entrega_programada: '',
        cantidad_cajas: 1,
        tipo: 'CARTON',
        observaciones: ''
    };
    dialogVisible.value = true;
    cambiarRegional();
}

async function guardarGuia() {
    if (!puedeRegistrar.value) return;
    guardando.value = true;
    const f = { ...formulario.value, cantidad_cajas: Number(formulario.value.cantidad_cajas) };
    f.fecha_solicitud = f.fecha_solicitud + ' 00:00:00';

    f.fecha_entrega_programada = f.fecha_entrega_programada
        ? f.fecha_entrega_programada + ' 00:00:00'
        : null;
    let id;
    try {
        const data = await GuiaSalidaService.createGuiaSalida(f);
        id = data.data?.id_guia_salida;
        dialogVisible.value = false;
        pagina.value = 1;
        filtroRegional.value = f.id_regional;
        buscar.value = '';
        toast.add({ severity: 'success', summary: 'Guía registrada', detail: data.message || 'Guía registrada correctamente.', life: 4000 });
    } catch (error) {
        aviso(error);
        await cargarStock();
        return;
    } finally {
        guardando.value = false;
    }
    await cargarGuias();
    if (id) await verGuia(id);
}

function onPage(event) {
    pagina.value = event.page + 1;
    porPagina.value = event.rows;
    cargarGuias();
}
function buscarGuias() {
    pagina.value = 1;
    cargarGuias();
}
function fecha(valor) {
    if (!valor) return '—';

    const [anio, mes, dia] = String(valor).substring(0, 10).split('-');

    return `${dia}/${mes}/${anio}`;
}
function severity(estado) { return ({ generada: 'info', entregada: 'warn', firmada: 'success', anulada: 'danger' })[String(estado).toLowerCase()] || 'secondary'; }
async function verGuia(id) {
    const actual = ++solicitudDetalle;
    try {
        const data = await GuiaSalidaService.getGuiaSalida(id);
        if (actual !== solicitudDetalle) return;
        const g = data.data;
        if (!g || !Array.isArray(g.detalles) || g.detalles.length !== Number(g.cantidad_cajas) ||
            !g.detalles.length || g.detalles.some(d => !d.caja?.codigo) ||
            new Set(g.detalles.map(d => d.caja.codigo)).size !== g.detalles.length) {
            throw new Error('La guía no contiene un detalle completo de cajas.');
        }
        detalle.value = g;
        detalleVisible.value = true;
    } catch (error) {
        if (actual === solicitudDetalle) aviso(error);
    }
}

const codigos = computed(() => (detalle.value?.detalles || []).map(d => d.caja.codigo).sort((a,b) => a.localeCompare(b, undefined, { numeric: true })));
const rangos = computed(() => {
    const resultado = [];
    for (const codigo of codigos.value) {
        const ultimo = resultado.at(-1);
        const a = ultimo?.hasta.match(/^(.*?)(\d+)$/);
        const b = codigo.match(/^(.*?)(\d+)$/);
        if (a && b && a[1] === b[1] && a[2].length === b[2].length && Number(b[2]) === Number(a[2]) + 1) { ultimo.hasta = codigo; ultimo.cantidad++; }
        else resultado.push({ desde: codigo, hasta: codigo, cantidad: 1 });
    }
    return resultado;
});
function escapeHtml(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function imprimir(titulo, contenido, css) {
    const iframe = document.createElement('iframe');

    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';

    iframe.onload = () => {
        const ventana = iframe.contentWindow;

        ventana.onafterprint = () => {
            iframe.remove();
        };

        ventana.focus();
        ventana.print();
    };

    iframe.srcdoc = `
        <!DOCTYPE html>
        <html lang="es">
            <head>
                <meta charset="utf-8">
                <title>${escapeHtml(titulo)}</title>
                <style>${css}</style>
            </head>
            <body>
                ${contenido}
            </body>
        </html>
    `;

    document.body.appendChild(iframe);
}
function imprimirGuia() {
    const g = detalle.value;
    if (!g) return;
    const e = escapeHtml;
    const filas = Array.from({ length: Math.max(8, rangos.value.length) }, (_, i) => {
        const r = rangos.value[i];
        return `<tr><td>${i + 1}</td><td>${r?.cantidad ?? ''}</td><td>${e(r?.desde)}</td><td>${e(r?.hasta)}</td><td></td></tr>`;
    }).join('');
    const campo = (nombre, valor) => `<div class="campo"><b>${nombre}:</b> ${e(valor)}</div>`;
    const fechaHora = (nombre, valor) => campo(nombre, valor ? fecha(valor) : '');
    const contenido = `<header><b>INFOACTIVA S.R.L.</b><h2>GUÍA DE SALIDA DE ALMACÉN</h2><strong>N.º ${e(String(g.id_guia_salida).padStart(6, '0'))}</strong></header>
        <div class="datos">
        ${campo('Cliente', `${g.cliente?.nombre || '—'} (${g.id_cliente})`)}
        ${campo('Área', g.area?.nombre || '—')}
        ${campo('Nombre del solicitante', g.nombre_solicitante)}${campo('Cargo', g.cargo_solicitante)}
        ${campo('Dirección de entrega', g.direccion_entrega)}${campo('Regional', g.regional?.nombre || g.id_regional)}
        ${fechaHora('Fecha y hora de solicitud', g.fecha_solicitud)}${fechaHora('Entrega programada', g.fecha_entrega_programada)}
        ${fechaHora('Fecha y hora de entrega', g.fecha_entrega)}${fechaHora('Generación', g.fecha_creacion)}
        </div>
        <table><thead><tr><th colspan="5" class="banda">DESCRIPCIÓN DEL MATERIAL ENTREGADO</th></tr><tr><th rowspan="2">N.º</th><th rowspan="2">Cantidad</th><th colspan="2">RANGOS</th><th rowspan="2">OBSERVACIONES</th></tr><tr><th>DESDE</th><th>HASTA</th></tr></thead><tbody>${filas}</tbody></table>
        <p class="total">Total: ${e(g.cantidad_cajas)} cajas</p><p class="obs">Observaciones: ${e(g.observaciones)}</p>
        <footer><div><b>ALMACÉN INFOACTIVA</b><p>Nombre: ${e(g.usuario?.nombre)}</p><p>Fecha: __________</p><span>FIRMA Y SELLO</span></div><div><b>ENTREGA INFOACTIVA</b><p>Nombre: ${e(g.nombre_responsable_entrega)}</p><p>Fecha: __________</p><span>FIRMA Y SELLO</span></div><div><b>CLIENTE</b><p>Nombre:</p><p>Cargo: </p><span>RECIBÍ CONFORME</span></div></footer>`;
    imprimir('Guía de salida', contenido, '@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:10pt Arial;color:#163340}header{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid #163340;padding-bottom:8px}header strong{color:#a22}h2{font-size:14pt;text-align:center}.datos{display:grid;grid-template-columns:1fr 1fr;gap:7px 14px;margin:14px 0}.campo{border-bottom:1px dotted #888;min-height:20px;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}td,th{border:1px solid #163340;padding:5px;text-align:center}td{height:25px}.banda{background:#163340;color:white;print-color-adjust:exact}thead{display:table-header-group}tr{break-inside:avoid}.total{text-align:right;font-weight:bold}.obs{min-height:45px;border-bottom:1px dotted #888;white-space:pre-wrap;overflow-wrap:anywhere}footer{display:flex;break-inside:avoid;margin-top:18px}footer div{flex:1;min-width:0;border:1px solid #163340;padding:8px;text-align:center;overflow-wrap:anywhere}footer p{text-align:left}footer span{display:block;margin-top:42px;border-top:1px solid #888;padding-top:4px}');
}
function imprimirEtiquetas(lista = codigos.value) {
    try {
        const contenido = lista.map(codigo => {

            const svg = document.createElementNS(
                'http://www.w3.org/2000/svg', 'svg'
            );

            JsBarcode(svg, codigo, {
                format: 'CODE128',
                width: 2,
                height: 45,
                margin: 10,
                displayValue: false
            });

            return `
                <section class="etiqueta">
                    <b>INFOACTIVA</b>
                    ${new XMLSerializer().serializeToString(svg)}
                    <strong>${escapeHtml(codigo)}-${escapeHtml(detalle.value.id_cliente)}</strong>
                </section>
            `;

        }).join('');

        const css = `
            @page {
                size: 75mm 25mm;
                margin: 0;
            }

            * {
                box-sizing: border-box;
            }

            html, body {
                width: 75mm;
                margin: 0;
                padding: 0;
                font-family: Arial, sans-serif;
            }

            .etiqueta {
                width: 75mm;
                height: 25mm;
                padding: 1mm 3mm;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                break-inside: avoid;
                break-after: page;
                overflow: hidden;
            }

            .etiqueta:last-child {
                break-after: auto;
            }

            .etiqueta svg {
                width: 100%;
                height: 13mm;
            }

            .etiqueta b {
                font-size: 9pt;
            }

            .etiqueta strong {
                font-size: 13pt;
            }
        `;

        imprimir('Etiquetas INFOACTIVA', contenido, css);

    } catch (error) {
        aviso(error);
    }
}
onMounted(() => {
    if (puedeVerRegionales.value || puedeCrear.value) {
        cargarRegionales();
    }

    cargarGuias();
});
</script>

<template>
    <div class="card">
        <Toolbar class="mb-6">
            <template #start><Button v-if="puedeCrear" label="Nueva guía de salida" icon="pi pi-plus" @click="abrirRegistro" /></template>
            <template #end>
        <Button
            label="Exportar Excel"
            icon="pi pi-file-excel"
            severity="success"
            :loading="exportando"
            @click="exportarExcel"
        />
    </template>
            
        </Toolbar>
        <DataTable :value="guias" dataKey="id_guia_salida" :loading="loading" lazy paginator :rows="porPagina" :first="(pagina-1)*porPagina" :totalRecords="totalRecords" :rowsPerPageOptions="[10,25,50]" @page="onPage">
            <template #header>
                <div class="flex flex-wrap gap-3 justify-between items-center">
                    <h4 class="m-0">Guías de salida de almacén</h4>
                    <div class="flex flex-wrap gap-2">
                        <Select
                            v-if="accesoNacional && puedeVerRegionales"
                            v-model="filtroRegional"
                            :options="regionalesActivas"
                            optionLabel="nombre"
                            optionValue="id_regional"
                            placeholder="Todas las regionales"
                            showClear
                            @change="buscarGuias"
/>
                        <InputText v-model="buscar" placeholder="Buscar guía..." @keyup.enter="buscarGuias" />
                        <Button icon="pi pi-search" @click="buscarGuias" />
                    </div>
                </div>
            </template>
            <Column field="id_guia_salida" header="N.º guía" />
            <Column header="Cliente"><template #body="{data}">{{ data.nombre_cliente || data.cliente?.nombre || data.id_cliente }}</template></Column>
            <Column header="Regional"><template #body="{data}">{{ data.nombre_regional || data.regional?.nombre || data.id_regional }}</template></Column>
            <Column field="rango_desde" header="Desde" />
            <Column field="rango_hasta" header="Hasta" />
            <Column field="cantidad_cajas" header="Cantidad" />
            <Column header="Fecha creación"><template #body="{data}">{{ fecha(data.fecha_creacion) }}</template></Column>
            <Column header="Estado"><template #body="{data}"><Tag :value="data.estado" :severity="severity(data.estado)" /></template></Column>
            <Column header="Acciones"><template #body="{data}"><Button icon="pi pi-eye" label="Ver / imprimir" text @click="verGuia(data.id_guia_salida)" /></template></Column>
            <template #empty>No se encontraron guías de salida.</template>
        </DataTable>
        <Dialog v-model:visible="dialogVisible" modal header="Nueva guía de salida" :style="{width:'850px',maxWidth:'95vw'}" :closable="!guardando">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label class="block font-bold mb-2">Regional *</label><Select v-model="formulario.id_regional" :options="regionalesActivas" optionLabel="nombre" optionValue="id_regional" placeholder="Seleccione regional" fluid :disabled="guardando || !accesoNacional" @change="cambiarRegional" /></div>
                <div><label class="block font-bold mb-2">Cliente *</label><Select v-model="formulario.id_cliente" :options="clientes" optionLabel="nombre" optionValue="id_cliente" placeholder="Seleccione cliente" filter fluid :disabled="guardando || !formulario.id_regional" @change="cargarAreas" /></div>
                <div class="md:col-span-2"><label class="block font-bold mb-2">Área del cliente *</label><Select v-model="formulario.id_area" :options="areas" optionLabel="nombre" optionValue="id_area" placeholder="Seleccione área" filter fluid :loading="cargandoAreas" :disabled="guardando || cargandoAreas || !formulario.id_cliente" /></div>
                <div><label class="block font-bold mb-2">Nombre del solicitante *</label><InputText v-model="formulario.nombre_solicitante" maxlength="150" fluid :disabled="guardando" /></div>
                <div><label class="block font-bold mb-2">Cargo del solicitante</label><InputText v-model="formulario.cargo_solicitante" maxlength="100" fluid :disabled="guardando" /></div>
                <div class="md:col-span-2"><label class="block font-bold mb-2">Dirección de entrega *</label><InputText v-model="formulario.direccion_entrega" maxlength="255" fluid :disabled="guardando" /></div>
                <div><label class="block font-bold mb-2">Fecha y hora de solicitud *</label><input type="date" v-model="formulario.fecha_solicitud" class="p-inputtext p-component w-full" :disabled="guardando" /></div>
                <div><label class="block font-bold mb-2">Fecha y hora programada de entrega</label><input type="date" v-model="formulario.fecha_entrega_programada" class="p-inputtext p-component w-full" :disabled="guardando" /></div>
                <div><label class="block font-bold mb-2">Persona que entrega*</label><InputText v-model="formulario.nombre_responsable_entrega" maxlength="150" fluid :disabled="guardando" /></div>
                <div><label class="block font-bold mb-2">Tipo de caja *</label><Select v-model="formulario.tipo" :options="tipos" optionLabel="label" optionValue="value" fluid :disabled="guardando" @change="cargarStock" /></div>
                <div><label class="block font-bold mb-2">Cantidad de cajas *</label><InputNumber v-model="formulario.cantidad_cajas" :min="1" :max="Math.max(1, Math.min(1000, stockDisponible ?? 1000))" :useGrouping="false" showButtons fluid :disabled="guardando" /></div>
                <div class="md:col-span-2"><label class="block font-bold mb-2">Observaciones</label><Textarea v-model="formulario.observaciones" rows="3" fluid :disabled="guardando" /></div>
            </div>
            <div class="mt-4 p-3 border border-surface rounded-border">
                <p v-if="cargandoStock">Consultando stock disponible...</p>
                <p v-else-if="stockDisponible === null">Seleccione una regional para consultar el stock.</p>
                <template v-else>
                    <p class="font-bold">Cajas disponibles: {{ stockDisponible }}</p>
                    <p v-if="stockDisponible === 0" class="text-red-500">No hay cajas disponibles para este tipo.</p>
                    <p v-else-if="formulario.cantidad_cajas > stockDisponible" class="text-red-500">La cantidad supera el stock disponible.</p>
                    <p v-else>Stock restante estimado: {{ stockDisponible - (Number(formulario.cantidad_cajas) || 0) }}</p>
                </template>
            </div>
            <p class="mt-3 text-muted-color">Al registrar la guía se asignarán las cajas disponibles al cliente y pasarán a EN TRÁNSITO.</p>
            <template #footer><Button label="Cancelar" text :disabled="guardando" @click="dialogVisible=false" /><Button label="Registrar guía" icon="pi pi-check" :loading="guardando" :disabled="!puedeRegistrar" @click="guardarGuia" /></template>
        </Dialog>
        <Dialog v-model:visible="detalleVisible" modal header="Detalle de guía de salida" :style="{width:'850px',maxWidth:'95vw'}">
            <div v-if="detalle">
                <h4>Guía N.º {{ detalle.id_guia_salida }}</h4>
                <p>Cliente: {{ detalle.cliente?.nombre || detalle.id_cliente }}</p>
                <p>Regional: {{ detalle.regional?.nombre || detalle.id_regional }}</p>
                <p>Área: {{ detalle.area?.nombre || detalle.id_area || '—' }}</p>
                <p>Solicitante: {{ detalle.nombre_solicitante || '—' }}</p>
                <p>Cargo: {{ detalle.cargo_solicitante || '—' }}</p>
                <p>Dirección: {{ detalle.direccion_entrega || '—' }}</p>
                <p>Solicitud: {{ fecha(detalle.fecha_solicitud) }}</p>
                <p>Generación: {{ fecha(detalle.fecha_creacion) }}</p>
                <p>Entrega programada: {{ fecha(detalle.fecha_entrega_programada) }}</p>
                <p>Entrega efectiva: {{ fecha(detalle.fecha_entrega) }}</p>
                <p>Responsable de entrega: {{ detalle.nombre_responsable_entrega || '—' }}</p>
                
                <DataTable :value="rangos"><Column field="cantidad" header="Cantidad" /><Column field="desde" header="Desde" /><Column field="hasta" header="Hasta" /></DataTable>
                <p class="font-bold mt-4">Total: {{ codigos.length }} cajas</p>
                <p>Observaciones: {{ detalle.observaciones || '—' }}</p>
                <div class="flex flex-wrap gap-2 mt-4"><Button label="Imprimir guía" icon="pi pi-print" @click="imprimirGuia" /><Button :label="`Imprimir ${codigos.length} etiquetas`" icon="pi pi-barcode" outlined :disabled="String(detalle.estado).toLowerCase()==='anulada'" @click="imprimirEtiquetas()" /></div>
                <DataTable :value="codigos.map(codigo => ({codigo}))" paginator :rows="10" class="mt-4"><Column header="Código de caja">
    <template #body="{ data }">
        {{ data.codigo }}-{{ detalle.id_cliente }}
    </template>
</Column><Column header="Etiqueta"><template #body="{data}"><Button icon="pi pi-print" text label="Reimprimir" :disabled="String(detalle.estado).toLowerCase()==='anulada'" @click="imprimirEtiquetas([data.codigo])" /></template></Column></DataTable>
            </div>
        </Dialog>
    </div>
</template>
