<script setup>
import { GuiaIngresoService } from '@/service/GuiaIngresoService';
import { useAuthStore } from '@/stores/auth';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { useToast } from 'primevue/usetoast';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

const auth = useAuthStore();
const toast = useToast();
const guias = ref([]);
const cajas = ref([]);
const formulario = ref({});
const codigo = ref('');
const buscar = ref('');
const pagina = ref(1);
const porPagina = ref(10);
const totalRecords = ref(0);
const loading = ref(false);
const guardando = ref(false);
const consultando = ref(false);
const dialogVisible = ref(false);
const detalleVisible = ref(false);
const detalle = ref(null);
const video = ref(null);
const camara = ref(false);
let controles = null;
let sesion = 0;
let sesionCamara = 0;
let solicitudGuias = 0;
let solicitudDetalle = 0;
const puedeCrear = computed(() => auth.tienePermiso('guias_ingreso.crear'));
const primera = computed(() => cajas.value[0]);
const puedeRegistrar = computed(() => {
    const f = formulario.value;
    return puedeCrear.value && !guardando.value && !consultando.value && cajas.value.length > 0 &&
        !!f.nombre_entrega_cliente?.trim();
});

function aviso(error) {
    toast.add({ severity: 'error', summary: 'Error', detail: Object.values(error.errors || {}).flat().join(' ') || error.message || 'No se pudo completar la operación.', life: 4000 });
}
async function cargarGuias() {
    const actual = ++solicitudGuias;
    loading.value = true;
    try {
        const data = await GuiaIngresoService.getGuiasIngreso({ page: pagina.value, por_pagina: porPagina.value, buscar: buscar.value.trim() });
        if (actual !== solicitudGuias) return;
        guias.value = data.data;
        totalRecords.value = data.meta.total;
    } catch (error) { if (actual === solicitudGuias) aviso(error); }
    finally { if (actual === solicitudGuias) loading.value = false; }
}
function onPage(event) { pagina.value = event.page + 1; porPagina.value = event.rows; cargarGuias(); }
function buscarGuias() { pagina.value = 1; cargarGuias(); }
function abrirRegistro() {
    sesion++;
    cajas.value = [];
    codigo.value = '';
    consultando.value = false;
    formulario.value = { nombre_entrega_cliente: '', observaciones: '' };
    dialogVisible.value = true;
}
async function agregarCaja(valor = codigo.value) {
    const texto = String(valor || '').trim().toUpperCase();
    if (!texto || consultando.value || guardando.value || !dialogVisible.value) return;
    if (cajas.value.length >= 1000) { aviso(new Error('Máximo de 1000 cajas por guía.')); return; }
    if (cajas.value.some(c => c.codigo === texto)) { aviso(new Error('La caja ya está en la lista.')); return; }
    const actual = sesion;
    consultando.value = true;
    try {
        const { data: caja } = await GuiaIngresoService.buscarCaja(texto);
        if (actual !== sesion) return;
        if (!caja?.id_caja) throw new Error('No se recibió una caja válida.');
        if (cajas.value.some(c => c.id_caja === caja.id_caja)) throw new Error('La caja ya está en la lista.');
        if (primera.value && ['id_cliente','id_area','id_regional'].some(k => Number(primera.value[k]) !== Number(caja[k]))) throw new Error('La caja pertenece a otro cliente, área o regional.');
        if (actual !== sesion) return;
        cajas.value.push(caja);
        codigo.value = '';
    } catch (error) { if (actual === sesion) aviso(error); }
    finally { if (actual === sesion) consultando.value = false; }
}
function quitarCaja(id) {
    cajas.value = cajas.value.filter(c => c.id_caja !== id);
}
function detenerCamara() {
    sesionCamara++;
    camara.value = false;
    controles?.stop();
    controles = null;
    video.value?.srcObject?.getTracks?.().forEach(t => t.stop());
}
async function iniciarCamara() {
    if (!navigator.mediaDevices?.getUserMedia) { aviso(new Error('La cámara requiere HTTPS o localhost.')); return; }
    const actual = ++sesionCamara;
    camara.value = true;
    await nextTick();
    if (actual !== sesionCamara || !video.value) return;
    try {
        const lector = new BrowserMultiFormatReader();
        const control = await lector.decodeFromConstraints({ audio: false, video: { facingMode: { ideal: 'environment' } } }, video.value, (resultado, error, controlActual) => {
            if (!resultado || actual !== sesionCamara || consultando.value || guardando.value) return;
            controlActual.stop();
            detenerCamara();
            agregarCaja(resultado.getText());
        });
        if (actual !== sesionCamara) control.stop();
        else controles = control;
    } catch (error) { if (actual === sesionCamara) { detenerCamara(); aviso(error); } }
}
function cerrarRegistro() { sesion++; detenerCamara(); consultando.value = false; }
async function guardarGuia() {
    if (!puedeRegistrar.value) return;
    detenerCamara();
    guardando.value = true;
    const f = { ...formulario.value, cajas: cajas.value.map(c => ({ id_caja: c.id_caja })) };
    let id;
    try {
        const data = await GuiaIngresoService.createGuiaIngreso(f);
        id = data.data?.id_guia_ingreso;
        dialogVisible.value = false;
        toast.add({ severity: 'success', summary: 'Guía registrada', detail: data.message, life: 4000 });
    } catch (error) { aviso(error); return; }
    finally { guardando.value = false; }
    buscar.value = ''; pagina.value = 1;
    await cargarGuias();
    if (id) await verGuia(id);
}
function fecha(valor) {
    if (!valor) return '—';
    const d = new Date(String(valor).replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? String(valor) : d.toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}
function severity(estado) { return ({ GENERADA: 'info', CONFIRMADA: 'success', ANULADA: 'danger' })[String(estado).toUpperCase()] || 'secondary'; }
async function verGuia(id) {
    const actual = ++solicitudDetalle;
    try {
        const { data: g } = await GuiaIngresoService.getGuiaIngreso(id);
        if (actual !== solicitudDetalle) return;
        if (!Array.isArray(g?.detalles) || g.detalles.length !== Number(g.cantidad_recogida) || g.detalles.some(d => !d.caja?.codigo)) throw new Error('La guía no contiene un detalle completo.');
        detalle.value = g; detalleVisible.value = true;
    } catch (error) { if (actual === solicitudDetalle) aviso(error); }
}
const rangos = computed(() => {
    const lista = [...(detalle.value?.detalles || [])].sort((a,b) => a.caja.codigo.localeCompare(b.caja.codigo, undefined, { numeric: true }));
    const resultado = [];
    for (const d of lista) {
        const codigo = d.caja.codigo;
        const ultimo = resultado.at(-1);
        const a = ultimo?.hasta.match(/^(.*?)(\d+)$/);
        const b = codigo.match(/^(.*?)(\d+)$/);
        if (a && b && a[1] === b[1] && a[2].length === b[2].length && Number(b[2]) === Number(a[2])+1) { ultimo.hasta = codigo; ultimo.cantidad++; }
        else resultado.push({ desde: codigo, hasta: codigo, cantidad: 1 });
    }
    return resultado;
});
function escapeHtml(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]); }
function imprimirGuia() {
    const g = detalle.value;
    if (!g) return;
    const e = escapeHtml;
    const filas = Array.from({ length: Math.max(8, rangos.value.length) }, (_, i) => { const r = rangos.value[i]; return `<tr><td>${i+1}</td><td>${r?.cantidad ?? ''}</td><td>${e(r?.desde)}</td><td>${e(r?.hasta)}</td></tr>`; }).join('');
    const campo = (n,v) => `<div><b>${n}:</b> ${e(v)}</div>`;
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

    iframe.srcdoc = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Guía de ingreso</title><style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:10pt Arial;color:#163340}header{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid}h2{font-size:14pt}.datos{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:15px 0}.datos div{border-bottom:1px dotted #888;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}td,th{border:1px solid;padding:5px;text-align:center;overflow-wrap:anywhere}td{height:25px}thead{display:table-header-group}tr{break-inside:avoid}footer{display:flex;break-inside:avoid;margin-top:20px}footer div{flex:1;border:1px solid;padding:8px;min-width:0;overflow-wrap:anywhere}footer span{display:block;margin-top:45px;border-top:1px solid;text-align:center}</style></head><body><header><b>INFOACTIVA S.R.L.</b><h2>GUÍA DE INGRESO DE ALMACÉN</h2><b>N.º ${e(String(g.id_guia_ingreso).padStart(6,'0'))}</b></header><div class="datos">${campo('Cliente',g.cliente?.nombre)}${campo('Área',g.area?.nombre)}${campo('Responsable del recojo',g.nombre_responsable)}${campo('Regional',g.regional?.nombre)}${campo('Almacén',g.almacen?.nombre)}${campo('Fecha y hora de recojo',fecha(g.fecha_recojo))}</div><table><thead><tr><th rowspan="2">N.º</th><th rowspan="2">Cantidad</th><th colspan="2">RANGOS</th></tr><tr><th>DESDE</th><th>HASTA</th></tr></thead><tbody>${filas}</tbody></table><p><b>Total recogido: ${e(g.cantidad_recogida)} cajas</b></p><p>Observaciones: ${e(g.observaciones)}</p><footer><div><b>CLIENTE</b><p>Nombre: ${e(g.nombre_entrega_cliente)}</p><span>ENTREGUÉ CONFORME</span></div><div><b>RECIBE INFOACTIVA</b><p>Nombre: ${e(g.nombre_responsable)}</p><span>RECIBÍ CONFORME</span></div><div><b>ALMACÉN INFOACTIVA</b><p>Nombre: __________________</p><p>Cargo: __________________</p><p>Hora: __________________</p><span>V.º B.º JEFE DE ALMACÉN</span></div></footer></body></html>`;
    document.body.appendChild(iframe);
}
onMounted(cargarGuias);
onBeforeUnmount(() => { cerrarRegistro(); solicitudGuias++; solicitudDetalle++; });
</script>

<template>
    <div class="card">
        <Toolbar class="mb-6">
            <template #start><Button v-if="puedeCrear" label="Nueva guía de ingreso" icon="pi pi-plus" @click="abrirRegistro" /></template>
            
        </Toolbar>
        <DataTable :value="guias" dataKey="id_guia_ingreso" :loading="loading" lazy paginator :rows="porPagina" :first="(pagina-1)*porPagina" :totalRecords="totalRecords" :rowsPerPageOptions="[10,25,50]" @page="onPage">
            <template #header><div class="flex flex-wrap gap-3 justify-between items-center"><h4 class="m-0">Guías de ingreso de almacén</h4><div class="flex gap-2"><InputText v-model="buscar" placeholder="Buscar guía..." @keyup.enter="buscarGuias" /><Button icon="pi pi-search" @click="buscarGuias" /></div></div></template>
            <Column field="id_guia_ingreso" header="N.º guía" /><Column field="nombre_cliente" header="Cliente" /><Column field="nombre_area" header="Área" /><Column field="nombre_regional" header="Regional" /><Column field="cantidad_recogida" header="Recogidas" /><Column field="cantidad_recibida" header="Recibidas" />
            <Column header="Fecha"><template #body="{data}">{{ fecha(data.fecha_recojo) }}</template></Column>
            <Column header="Estado"><template #body="{data}"><Tag :value="data.estado" :severity="severity(data.estado)" /></template></Column>
            <Column header="Acciones"><template #body="{data}"><Button icon="pi pi-eye" label="Ver / imprimir" text @click="verGuia(data.id_guia_ingreso)" /></template></Column>
            <template #empty>No se encontraron guías de ingreso.</template>
        </DataTable>
        <Dialog v-model:visible="dialogVisible" modal header="Nueva guía de ingreso" :style="{width:'900px',maxWidth:'95vw'}" :closable="!guardando" :closeOnEscape="!guardando" @hide="cerrarRegistro">
            <div class="flex flex-wrap gap-2 mb-3"><InputText v-model="codigo" placeholder="Código de caja" maxlength="50" :disabled="guardando || consultando" @keyup.enter="agregarCaja()" /><Button label="Agregar" icon="pi pi-plus" :loading="consultando" :disabled="guardando" @click="agregarCaja()" /><Button v-if="!camara" label="Escanear" icon="pi pi-camera" outlined :disabled="guardando || consultando" @click="iniciarCamara" /><Button v-else label="Cerrar cámara" outlined @click="detenerCamara" /></div>
            <video v-if="camara" ref="video" autoplay muted playsinline style="width:100%;max-height:260px;background:#000" />
            <div v-if="primera" class="p-3 border border-surface rounded-border mb-4"><p><b>Cliente:</b> {{ primera.nombre_cliente }}</p><p><b>Área:</b> {{ primera.nombre_area }}</p><p><b>Regional:</b> {{ primera.nombre_regional }}</p><p><b>Almacén:</b> {{ primera.nombre_almacen }}</p><p><b>Responsable:</b> {{ primera.nombre_responsable }}</p></div>
            <DataTable :value="cajas" dataKey="id_caja" paginator :rows="5" class="mb-4">
                <Column field="codigo" header="Código" /><Column field="id_guia_salida" header="Guía salida" />
                <Column><template #body="{data}"><Button icon="pi pi-trash" severity="danger" text :disabled="guardando || consultando" @click="quitarCaja(data.id_caja)" /></template></Column>
                <template #empty>Escanee o ingrese el código de una caja.</template>
            </DataTable>
            <p class="font-bold">Total de cajas recogidas: {{ cajas.length }}</p>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label class="block font-bold mb-2">Persona que entrega (cliente) *</label><InputText v-model="formulario.nombre_entrega_cliente" maxlength="150" fluid :disabled="guardando" /></div>
                <div class="md:col-span-2"><label class="block font-bold mb-2">Observaciones</label><Textarea v-model="formulario.observaciones" maxlength="2000" rows="3" fluid :disabled="guardando" /></div>
            </div>
            <p class="mt-3 text-muted-color">La fecha y hora se registrarán automáticamente. Las cajas permanecerán EN TRÁNSITO hasta su verificación y asignación de ubicación.</p>
            <template #footer><Button label="Cancelar" text :disabled="guardando" @click="dialogVisible=false" /><Button label="Registrar guía" icon="pi pi-check" :loading="guardando" :disabled="!puedeRegistrar" @click="guardarGuia" /></template>
        </Dialog>
        <Dialog v-model:visible="detalleVisible" modal header="Detalle de guía de ingreso" :style="{width:'850px',maxWidth:'95vw'}">
            <div v-if="detalle"><h4>Guía N.º {{ detalle.id_guia_ingreso }}</h4><p>Cliente: {{ detalle.cliente?.nombre }}</p><p>Área: {{ detalle.area?.nombre }}</p><p>Regional: {{ detalle.regional?.nombre }}</p><p>Almacén: {{ detalle.almacen?.nombre }}</p><p>Responsable: {{ detalle.nombre_responsable }}</p><p>Persona que entrega: {{ detalle.nombre_entrega_cliente }}</p><p>Recojo: {{ fecha(detalle.fecha_recojo) }}</p><p>Estado: {{ detalle.estado }}</p>
                <DataTable :value="rangos"><Column field="cantidad" header="Cantidad" /><Column field="desde" header="Desde" /><Column field="hasta" header="Hasta" /></DataTable>
                <p class="font-bold mt-4">Total recogido: {{ detalle.cantidad_recogida }} cajas</p><p>Observaciones: {{ detalle.observaciones || '—' }}</p><Button label="Imprimir guía" icon="pi pi-print" @click="imprimirGuia" />
            </div>
        </Dialog>
    </div>
</template>
