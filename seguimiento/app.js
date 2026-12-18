/* Módulo Seguimiento Consultora - UI v4. Depende de core.js (SegCore), ocr.js (SegOCR) y datos.js (SEG_DATA). */
(function () {
  'use strict';
  const C = window.SegCore, E = C.ESTADOS, OCR = window.SegOCR;
  const D = window.SEG_DATA || { visitas: [], historico: [], historialABM: [] };
  const LS_INT = 'SEG_INTENTOS_V1', LS_COLA = 'SEG_COLA_V1', LS_URL = 'SEG_URL_V1', LS_USER = 'SEG_USER_V1', LS_PADRON = 'SEG_PADRON_V1', LS_ABM = 'SEG_ABM_V1', LS_PREV = 'SEG_PREVENTORES_V1', LS_ASIG = 'SEG_ASIGNACIONES_V1';
  const MOTIVOS = ['Establecimiento cerrado', 'No atiende nadie / sin responsable', 'Domicilio inexistente o incorrecto',
    'Empleador sin personal', 'Rechazo de la visita', 'Dificultad de acceso / clima', 'Otro'];
  const PAGE = 100;
  const ETAPAS_ORDEN = ['U', '1', '2'];
  const ETAPA_LABEL = { U: 'Urgente', '1': 'Etapa 1', '2': 'Etapa 2' };
  const COL = { sinV: '#C9CDD0', sin: '#8A949C', agV: '#B3261E', ag: '#0F4C5C', ef: '#1E7B4B', fa: '#8FB8C4', sd: '#D97706' };
  const M24_META = 2400, M24_MES = 480, M24_INI = '2026-12-01', M24_FIN = '2027-04-30';
  const M24_MESES = [['2026-12', 'Dic-26'], ['2027-01', 'Ene-27'], ['2027-02', 'Feb-27'], ['2027-03', 'Mar-27'], ['2027-04', 'Abr-27']];
  const VISTAS_MAS = ['preventores', 'resumen', 'metas', 'logistica', 'sin_agendar', 'agendadas', 'vencidas', 'pot_fallidas', 'todas', 'abm', 'revisar'];

  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);

  let INTENTOS = load(LS_INT, {});
  let COLA = load(LS_COLA, []);
  let PADRON_LOCAL = load(LS_PADRON, null);
  let ABM_LOCAL = load(LS_ABM, { ts: '', movimientos: [] });
  let PREVENTORES = load(LS_PREV, []);
  let ASIG = load(LS_ASIG, {});
  let ULTIMO_LOTE_ABM = null;
  let abmPopTab = 'resumen';
  let VISITAS_TODAS = [];
  let VISITAS = [];
  let HIST_VISITAS = [];
  let BAJAS_DISCONTINUADAS = [];
  let ORIGINALES_MODIFICADAS = [];
  let vista = 'meta2400', subTab = 'consolidado', pagina = 1;
  let masAbierto = false;
  let verTodosAmbitosResumen = false, verTodasTareasResumen = false;
  let chMain = null, chSec = null, chPlazo = null, chPart = null, chM24Mes = null, chM24Acum = null;
  let partFiltro = 'all'; // 'all' | 'YYYY-MM'
  let ultimoCP = null;
  let geminiActivo = null; // null = sin verificar, true/false según backend
  const OP = { sub: 'sin_asignar', amb: '', loc: '', etapa: '', prev: '', pag: 1, sel: new Set(), rmes: 'periodo', editPrev: null };

  const F = {
    cohorte: '',            // '' | 'Emergente' | 'Residual'
    etapas: ['U', '1', '2'], // selección múltiple de prioridades
    ambito: '',             // nombre normalizado de ámbito
    q: '',                  // búsqueda global
    sub: '',                // subfiltro contextual de cada lista
    etiqueta: '',           // id de ETIQUETAS_LOGISTICA al venir desde Resumen
    estado: '',
    mes: '',
    venc: '',
    tarea: '',
    cruceOct: '',
    obsFiltro: '',          // '' | 'riesgo' | 'alto' | 'medio' | 'con_obs'
    errTipo: '',
    localidad: '',          // filtro de localidad / departamento en vistas de lista
    incOrig: false,         // en vistas operativas (Sin agendar, etc.): excluir duplicadas originales por defecto (toggleable y/o)
    incBajas: false,        // en vistas operativas: excluir bajas por defecto (toggleable y/o)
    incOrigTodas: true,     // en Padrón total ('todas'): incluir originales en cursiva por defecto
    incBajasTodas: true,    // en Padrón total ('todas'): incluir bajas en rojo por defecto
    abmSolo: '',            // '' (listado completo + toggles y/o) | 'altas' | 'modif' | 'bajas'
    abmMeses: [],           // multi-selección de meses ABM ['YYYY-MM', ...]; [] = todos los meses
    excluirMay27: true
  };
  const LOG = { etiqueta: '', zona: '', soloPendientes: true, orden: 'prioridad', q: '', verTodasZonas: false, pagina: 1 };
  const ABM_F = { lote: '', tipo: '', ambito: '', meses: [], q: '', pagina: 1 };

  function claveMovABM(m) {
    return [m.loteId || m.fechaABM || '', m.tipo || '', m.cuit || '', m.nroEstab || '', m.tareasAntes || '', m.tareasDespues || '', m.fechaMaxAntes || '', m.fechaMaxDespues || '', m.detalle || ''].join('|');
  }

  function movimientosABMUnificados() {
    const vistos = {};
    const out = [];
    const push = m => {
      if (!m || (!m.cuit && !m.tipo)) return;
      const k = claveMovABM(m);
      if (vistos[k]) return;
      vistos[k] = true;
      out.push(m);
    };
    (D.historialABM || []).forEach(push);
    ((ABM_LOCAL && ABM_LOCAL.movimientos) || []).forEach(push);
    const pesoTipo = m => {
      if (m.tipo === 'ALTA') return 0;
      if (m.tipo === 'CAMBIO_TAREA') return 1;
      if (m.tipo === 'BAJA') return (m.teniaGestion && m.teniaGestion !== 'No') ? 2 : 3;
      return 4;
    };
    return out.sort((a, b) =>
      String(b.fechaABM || '').localeCompare(String(a.fechaABM || '')) ||
      (pesoTipo(a) - pesoTipo(b)) ||
      String(a.empleador || '').localeCompare(String(b.empleador || ''))
    );
  }

  function baseVisitas() {
    return (PADRON_LOCAL && Array.isArray(PADRON_LOCAL.visitas) && PADRON_LOCAL.visitas.length) ? PADRON_LOCAL.visitas : (D.visitas || []);
  }

  function armarHistoricoVisitas(padron, historico) {
    const porCE = {}, porLoc = {}, porC = {};
    (padron || []).forEach(v => {
      const a = C.normAmbito(v.ambito || v.provincia);
      porCE[String(v.cuit || '').trim() + '|' + String(v.nroEstab || '').trim()] = v;
      if (v.localidad) porLoc[C.sinTildes(v.localidad).toLowerCase().trim()] = a;
      const c = String(v.cuit || '').trim();
      if (c) {
        porC[c] = porC[c] || new Set();
        if (a && a !== '(Sin ámbito)') porC[c].add(a);
      }
    });
    return (historico || []).map((h, idx) => {
      const cuit = String(h.cuit || '').trim();
      const nroEstab = String(h.nroEstabIntercambio || h.nroEstab || '').trim();
      const match = porCE[cuit + '|' + nroEstab] || null;
      let amb = (h.provincia && C.normAmbito(h.provincia)) || (match ? C.normAmbito(match.ambito || match.provincia) : '');
      if (!amb && h.localidad) amb = porLoc[C.sinTildes(h.localidad).toLowerCase().trim()] || '';
      if (!amb && porC[cuit] && porC[cuit].size === 1) amb = Array.from(porC[cuit])[0];
      const tieneDoc = /^https?:\/\//i.test(String(h.documentoAdjunto || '').trim());
      const esEf = h.resultadoVisita === 'Efectiva';
      const estado = esEf
        ? (tieneDoc ? E.EFECTIVA : E.EFECTIVA_SIN_DOC)
        : (tieneDoc ? E.FALLIDA_CERRADA : E.FALLIDA_SIN_DOC);
      const fReal = C.aISO(h.fechaRealizada);
      return {
        id: 'hist|' + (h.rowId != null ? h.rowId : idx),
        esHistorico: true,
        tieneEtapaPadron: !!match,
        origenPlan: h.origenPlan || 'Ciclo Sep–Oct',
        observacionesHist: h.observaciones || '',
        adjuntoHist: tieneDoc ? String(h.documentoAdjunto).trim() : '',
        cuit: cuit,
        empleador: h.empleador || (match ? match.empleador : ''),
        contrato: h.contrato || (match ? match.contrato : ''),
        establecimiento: h.establecimiento || (match ? match.establecimiento : ''),
        localidad: h.localidad || (match ? match.localidad : ''),
        provincia: amb || '',
        ambito: amb || '',
        departamento: match ? match.departamento : '',
        domicilio: match ? match.domicilio : '',
        cp: match ? match.cp : '',
        nroEstab: nroEstab,
        tareas: h.tarea || 'Visita',
        fechaMax: match ? match.fechaMax : '',
        planificacion: match ? match.planificacion : (h.origenPlan || 'Ciclo Sep–Oct'),
        cohorte: 'Emergente',
        estado: estado,
        cerrada: tieneDoc,
        cuentaObjetivo: tieneDoc,
        cerradaPorCruceOct: false,
        vencida: false,
        catVenc: 'cerrada',
        fechaAgendada: '',
        fechaReal: fReal,
        resultadoActual: esEf ? 'Efectiva' : 'Fallida',
        intentos: [],
        partesObs: h.observaciones ? [{ fuente: 'Observaciones', texto: String(h.observaciones).trim() }] : [],
        textoObs: h.observaciones ? String(h.observaciones).trim() : '',
        riesgoFallida: null
      };
    });
  }

  function mesDeABM(m) {
    const s = String((m && m.fechaABM) || '');
    const match = s.match(/^(\d{4}-\d{2})/);
    return match ? match[1] : '';
  }

  function enriquecerConABM() {
    const todos = movimientosABMUnificados();
    BAJAS_DISCONTINUADAS = [];
    ORIGINALES_MODIFICADAS = [];
    if (!todos.length) return;

    // Indexar TODOS los movimientos no-BAJA por clave exacta (CUIT|Estab|TareasDespues|FechaMaxDespues) y por CUIT|Estab en no-obras únicas
    const porExacta = {};
    const porCE = {};
    todos.forEach(m => {
      if (m.tipo === 'BAJA') return;
      const kEx = [m.cuit || '', m.nroEstab || '', C.sinTildes(m.tareasDespues || '').toLowerCase(), m.fechaMaxDespues || ''].join('|');
      (porExacta[kEx] = porExacta[kEx] || []).push(m);
      const ce = (m.cuit || '') + '|' + (m.nroEstab || '');
      (porCE[ce] = porCE[ce] || []).push(m);
    });

    const conteoNoObraCE = {};
    const visitaPorCE = {};
    VISITAS_TODAS.forEach(v => {
      const ce = v.cuit + '|' + v.nroEstab;
      if (!visitaPorCE[ce]) visitaPorCE[ce] = v;
      if (!v.esObra) {
        conteoNoObraCE[ce] = (conteoNoObraCE[ce] || 0) + 1;
      }
    });

    const activasSet = {};
    VISITAS_TODAS.forEach(v => {
      const tFmt = C.sinTildes(C.formatearTareas(v.tareas)).toLowerCase();
      const kEx = [v.cuit || '', v.nroEstab || '', tFmt, v.fechaMax || ''].join('|');
      activasSet[kEx] = true;
      let evs = [];
      const cands = porExacta[kEx];
      if (cands && cands.length) {
        if (!v.esObra) {
          evs = cands.slice();
        } else {
          // Si hay varias obras el mismo día en el mismo estab, desempatar por Obs. IAPSER / detalles
          const idxMatch = cands.findIndex(m => v.obsIAPSER && String(m.detalle || '').indexOf(v.obsIAPSER) >= 0);
          evs = [idxMatch >= 0 ? cands.splice(idxMatch, 1)[0] : cands.shift()];
        }
      } else if (!v.esObra && conteoNoObraCE[v.cuit + '|' + v.nroEstab] === 1) {
        evs = (porCE[v.cuit + '|' + v.nroEstab] || []).slice();
      }
      v.abmEventos = evs;
      v.ultimoABM = evs.length ? evs[0] : null;
      v.esAltaABM = evs.some(m => m.tipo === 'ALTA');
      v.esModificadaABM = evs.some(m => m.tipo === 'CAMBIO_TAREA' || m.tipo === 'CAMBIO_PLAZO' || m.tipo === 'MODIFICACION');
      v.mesesAlta = evs.filter(m => m.tipo === 'ALTA').map(mesDeABM).filter(Boolean);
      v.mesesModif = evs.filter(m => m.tipo !== 'ALTA' && m.tipo !== 'BAJA').map(mesDeABM).filter(Boolean);
    });

    // Construir filas originales (en cursiva) solo cuando cambia la tarea o la fecha máxima (CAMBIO_TAREA / CAMBIO_PLAZO)
    // Si solo cambió un dato informativo (ej. Obs. IAPSER), sigue siendo la misma visita y no se duplica.
    const origVistas = {};
    todos.forEach((m, idx) => {
      if (m.tipo !== 'CAMBIO_TAREA' && m.tipo !== 'CAMBIO_PLAZO') return;
      const tOrig = m.tareasAntes || m.tareasDespues || 'Visita';
      const fOrig = m.fechaMaxAntes || m.fechaMaxDespues || '';
      const ym = mesDeABM(m);
      const kOrig = [m.cuit || '', m.nroEstab || '', C.sinTildes(tOrig).toLowerCase(), fOrig, m.detalle || '', ym].join('|');
      if (origVistas[kOrig]) return;
      origVistas[kOrig] = true;

      const ce = (m.cuit || '') + '|' + (m.nroEstab || '');
      const ref = visitaPorCE[ce] || {};
      const idOrigReal = [m.cuit || '', m.nroEstab || '', C.sinTildes(tOrig).toLowerCase(), fOrig].join('|');
      const ints = INTENTOS[idOrigReal] || [];
      const est = C.estadoVisita(ints);
      const u = C.ultimoIntento(ints);
      const cerrada = C.estaCerrada(est);
      const hoy = C.hoyISO();
      const catVenc = cerrada || !fOrig ? 'cerrada' : (fOrig < hoy ? 'vencida' : (C.mesDe(fOrig) === C.mesDe(hoy) ? 'mes_actual' : 'otro_mes'));

      ORIGINALES_MODIFICADAS.push({
        id: 'orig|' + idx,
        idOriginalReal: idOrigReal,
        esOriginalABM: true,
        tieneEtapaPadron: true,
        cohorte: C.cohorte(fOrig),
        planificacion: ref.planificacion || 'Original ABM',
        cuit: m.cuit || '',
        empleador: m.empleador || ref.empleador || '',
        contrato: ref.contrato || '',
        nroEstab: m.nroEstab || '',
        establecimiento: ref.establecimiento || '',
        ambito: m.ambito || ref.ambito || '',
        provincia: ref.provincia || m.ambito || '',
        localidad: m.localidad || ref.localidad || '',
        departamento: ref.departamento || '',
        domicilio: ref.domicilio || '',
        cp: ref.cp || '',
        tareas: tOrig,
        fechaMax: fOrig,
        fechaSortABM: m.fechaMaxDespues || fOrig,
        plazo: fOrig,
        fechaAgendada: u && u.fechaAgendada ? u.fechaAgendada : '',
        fechaReal: u && u.fechaReal ? u.fechaReal : '',
        resultadoActual: u && u.resultado ? u.resultado : '',
        estado: est,
        cerrada: cerrada,
        cuentaObjetivo: false,
        cerradaPorCruceOct: false,
        vencida: catVenc === 'vencida',
        catVenc: catVenc,
        intentos: ints,
        partesObs: [{ fuente: 'Original antes ABM (' + (m.fechaABM || '') + ')', texto: (m.detalle || 'Versión anterior al cambio') }],
        textoObs: '',
        riesgoFallida: null,
        mesABM: ym,
        ultimoABM: m
      });
    });

    // Construir filas discontinuadas (Bajas registradas que ya no están en el padrón activo)
    const bajasVistas = {};
    const hoy = C.hoyISO();
    todos.forEach((m, idx) => {
      if (m.tipo !== 'BAJA') return;
      const kBaja = [m.cuit || '', m.nroEstab || '', C.sinTildes(m.tareasAntes || '').toLowerCase(), m.fechaMaxAntes || ''].join('|');
      if (activasSet[kBaja] || bajasVistas[kBaja]) return;
      bajasVistas[kBaja] = true;
      const fBaja = m.fechaMaxAntes || '';
      const esVencBaja = !!(fBaja && fBaja < hoy);
      const teniaGest = !!(m.teniaGestion && m.teniaGestion !== 'No');
      BAJAS_DISCONTINUADAS.push({
        id: 'baja|' + idx,
        esBajaABM: true,
        tieneEtapaPadron: true,
        cohorte: C.cohorte(fBaja),
        planificacion: 'Baja ABM',
        cuit: m.cuit || '',
        empleador: m.empleador || '',
        contrato: '',
        nroEstab: m.nroEstab || '',
        establecimiento: '',
        ambito: m.ambito || '',
        provincia: m.ambito || '',
        localidad: m.localidad || '',
        departamento: '',
        domicilio: '',
        cp: '',
        tareas: m.tareasAntes || 'Visita',
        fechaMax: fBaja,
        plazo: fBaja,
        fechaAgendada: '',
        fechaReal: '',
        estado: 'Discontinuada',
        cerrada: teniaGest,
        cuentaObjetivo: false,
        cerradaPorCruceOct: false,
        vencida: !teniaGest && esVencBaja,
        catVenc: teniaGest ? 'cerrada' : (!fBaja ? 'cerrada' : (esVencBaja ? 'vencida' : (C.mesDe(fBaja) === C.mesDe(hoy) ? 'mes_actual' : 'otro_mes'))),
        intentos: [],
        partesObs: [{ fuente: 'Baja ABM (' + (m.fechaABM || '') + ')', texto: (m.detalle || 'Dada de baja del padrón') + (teniaGest ? ' · Gestión previa: ' + m.teniaGestion : '') }],
        textoObs: '',
        riesgoFallida: null,
        mesABM: mesDeABM(m),
        ultimoABM: m
      });
    });
  }

  function recalcular() {
    const base = baseVisitas();
    VISITAS_TODAS = C.armarVisitas(base, INTENTOS, C.hoyISO(), D.historico);
    enriquecerConABM();
    VISITAS = C.filtrarCorteFuturo(VISITAS_TODAS, F.excluirMay27);
    HIST_VISITAS = armarHistoricoVisitas(base, D.historico);
  }

  function etapaClave(v) {
    if (C.esUrgente(v)) return 'U';
    if (C.esEtapa1(v)) return '1';
    return '2';
  }

  function esSinAgendar(v) {
    return v.estado === E.SIN_AGENDAR || v.estado === E.FALLIDA_REPROGRAMAR;
  }
  function esAgendada(v) {
    return v.estado === E.AGENDADA;
  }
  function esRealizada(v) {
    return v.estado === E.EFECTIVA || v.estado === E.FALLIDA_CERRADA || v.estado === E.EFECTIVA_SIN_DOC || v.estado === E.FALLIDA_SIN_DOC;
  }
  function esSinDoc(v) {
    return v.estado === E.EFECTIVA_SIN_DOC || v.estado === E.FALLIDA_SIN_DOC;
  }

  function pasaFiltroObs(v) {
    if (!F.obsFiltro) return true;
    if (F.obsFiltro === 'riesgo') return !!v.riesgoFallida;
    if (F.obsFiltro === 'alto') return !!(v.riesgoFallida && v.riesgoFallida.nivel === 'alto');
    if (F.obsFiltro === 'medio') return !!(v.riesgoFallida && v.riesgoFallida.nivel === 'medio');
    if (F.obsFiltro === 'con_obs') return !!v.textoObs;
    return true;
  }

  function pasaGlobal(v, ignorarAmbito, ignorarObs) {
    if (F.cohorte && v.cohorte !== F.cohorte) return false;
    if (F.etapas.length < 3 && !v.esBajaABM) {
      if (v.esHistorico && !v.tieneEtapaPadron) return false;
      if (F.etapas.indexOf(etapaClave(v)) < 0) return false;
    }
    if (!ignorarAmbito && F.ambito) {
      const ambV = (v.esHistorico || v.esBajaABM) ? v.ambito : C.normAmbito(v.ambito || v.provincia);
      if (ambV !== F.ambito) return false;
    }
    if (!ignorarObs && !pasaFiltroObs(v)) return false;
    if (F.q) {
      const q = C.sinTildes(F.q).toLowerCase().trim();
      if (q) {
        const h = C.sinTildes([
          v.cuit, v.empleador, v.contrato, v.establecimiento, v.localidad,
          v.departamento, v.provincia, v.ambito, v.domicilio, v.tareas, v.nroEstab, v.cp,
          v.obs, v.obsCS, v.obsIAPSER, v.observacionesHist
        ].join(' ')).toLowerCase();
        if (h.indexOf(q) < 0) return false;
      }
    }
    return true;
  }

  function baseGlobal(ignorarAmbito, ignorarObs) {
    return VISITAS.filter(v => pasaGlobal(v, ignorarAmbito, ignorarObs));
  }

  /** Todas las realizadas sin doble conteo: nuevas cargadas en el padrón (!cerradaPorCruceOct) + histórico Sep–Oct. */
  function realizadasUnificadas(ignorarAmbito) {
    const nuevas = VISITAS.filter(v => !v.cerradaPorCruceOct && esRealizada(v) && pasaGlobal(v, ignorarAmbito));
    const hist = HIST_VISITAS.filter(v => pasaGlobal(v, ignorarAmbito));
    return nuevas.concat(hist);
  }

  function hayFiltroGlobal(ignorarCohorte) {
    return !!((!ignorarCohorte && F.cohorte) || F.etapas.length < 3 || F.ambito || F.obsFiltro || (F.q && F.q.trim()));
  }

  function contarEstados(rows, rowsRealizadasExtra) {
    const s = { sin: 0, sinV: 0, sinPot: 0, reprog: 0, ag: 0, agV: 0, ef: 0, fa: 0, sd: 0 };
    (rows || []).forEach(v => {
      if (esSinAgendar(v)) {
        if (v.vencida) s.sinV++; else s.sin++;
        if (v.riesgoFallida) s.sinPot++;
        if (v.estado === E.FALLIDA_REPROGRAMAR) s.reprog++;
      } else if (esAgendada(v)) {
        if (v.vencida) s.agV++; else s.ag++;
      } else if (!rowsRealizadasExtra) {
        if (v.estado === E.EFECTIVA) s.ef++;
        else if (v.estado === E.FALLIDA_CERRADA) s.fa++;
        else if (esSinDoc(v)) s.sd++;
      }
    });
    if (rowsRealizadasExtra) {
      rowsRealizadasExtra.forEach(v => {
        if (v.estado === E.EFECTIVA) s.ef++;
        else if (v.estado === E.FALLIDA_CERRADA) s.fa++;
        else if (esSinDoc(v)) s.sd++;
      });
    }
    s.S = s.sin + s.sinV;
    s.A = s.ag + s.agV;
    s.Re = s.ef + s.fa; // Cerradas con PDF (único número oficial de Realizadas)
    s.ReTodas = s.ef + s.fa + s.sd;
    s.T = s.S + s.A + s.Re;
    s.V = (rows || []).filter(v => v.vencida).length;
    return s;
  }

  const enVista = {
    todas: () => true,
    sin_agendar: esSinAgendar,
    agendadas: esAgendada,
    realizadas: esRealizada,
    vencidas: v => v.vencida,
    pot_fallidas: v => !v.cerrada && !!v.riesgoFallida,
    pendientes: v => !v.cerrada,
    revisar: v => v.revisarDuplicada
  };

  function pillEstado(s, vencida) {
    if (s === E.SIN_AGENDAR) {
      return vencida
        ? '<span class="pill p-bad">○ Sin agendar · venc.</span>'
        : '<span class="pill p-sin">○ Sin agendar</span>';
    }
    if (s === E.FALLIDA_REPROGRAMAR) {
      return '<span class="pill p-warn">↻ Fallida: a reprogramar</span>';
    }
    if (s === E.AGENDADA) {
      return vencida
        ? '<span class="pill p-bad">⚠ Agendada · venc.</span>'
        : '<span class="pill p-ag">📅 En término</span>';
    }
    if (s === E.EFECTIVA) return '<span class="pill p-ok">✔ Efectiva c/PDF</span>';
    if (s === E.FALLIDA_CERRADA) return '<span class="pill p-bad">✖ Fallida c/PDF</span>';
    if (s === E.EFECTIVA_SIN_DOC || s === E.FALLIDA_SIN_DOC) {
      return `<span class="pill p-warn">📎 ${esc(s)}</span>`;
    }
    if (s === 'Discontinuada') {
      return '<span class="pill p-sin" style="text-decoration:line-through">✖ Discontinuada (Baja ABM)</span>';
    }
    return `<span class="pill p-sin">${esc(s)}</span>`;
  }

  function pasaSubfiltro(v) {
    if (vista === 'realizadas' && !F.etiqueta) {
      if (!F.sub) return v.cuentaObjetivo; // Por defecto muestra las cerradas c/PDF (ej. 268)
      if (F.sub === 'ef' || F.sub === 'Efectiva') return v.estado === E.EFECTIVA;
      if (F.sub === 'fa' || F.sub === 'Fallida') return v.estado === E.FALLIDA_CERRADA;
      if (F.sub === 'sd') return esSinDoc(v);
      if (F.sub === 'all') return true;
      return true;
    }
    if (!F.sub) return true;
    if (vista === 'sin_agendar') {
      if (F.sub === 'venc') return v.vencida;
      if (F.sub === 'plazo') return !v.vencida;
      if (F.sub === 'reprog') return v.estado === E.FALLIDA_REPROGRAMAR;
    } else if (vista === 'agendadas') {
      if (F.sub === 'venc') return v.vencida;
      if (F.sub === 'plazo') return !v.vencida;
    } else if (vista === 'vencidas') {
      if (F.sub === 'sin') return esSinAgendar(v);
      if (F.sub === 'ag') return esAgendada(v);
      if (F.sub === 'sd') return esSinDoc(v);
    } else if (vista === 'pot_fallidas') {
      if (F.sub === 'alto') return !!(v.riesgoFallida && v.riesgoFallida.nivel === 'alto');
      if (F.sub === 'medio') return !!(v.riesgoFallida && v.riesgoFallida.nivel === 'medio');
    }
    return true;
  }

  function mesesABMDisponibles() {
    const s = new Set();
    movimientosABMUnificados().forEach(m => {
      const ym = mesDeABM(m);
      if (ym) s.add(ym);
    });
    return Array.from(s).sort();
  }

  function mostrarOrigEnVista(vName) {
    return (vName === 'todas') ? !!F.incOrigTodas : !!F.incOrig;
  }

  function mostrarBajasEnVista(vName) {
    return (vName === 'todas') ? !!F.incBajasTodas : !!F.incBajas;
  }

  function filtrarPorVistaBase(arr, vName) {
    if (F.etiqueta) return C.filtrarPorEtiqueta(arr, F.etiqueta, C.hoyISO());
    if (vName === 'todas') return arr;
    if (vName === 'sin_agendar') return arr.filter(v => v.esBajaABM ? !v.cerrada : esSinAgendar(v));
    if (vName === 'realizadas') return arr.filter(v => v.esBajaABM ? v.cerrada : esRealizada(v));
    if (enVista[vName]) return arr.filter(enVista[vName]);
    return arr;
  }

  function coincideMesesABM(mesesLista) {
    if (!F.abmMeses || !F.abmMeses.length) return true;
    return (mesesLista || []).some(m => F.abmMeses.indexOf(m) >= 0);
  }

  function scopeABMVista(vName) {
    const vig = (vName === 'realizadas' && !F.etiqueta)
      ? realizadasUnificadas(false)
      : filtrarPorVistaBase(baseGlobal(false), vName);
    const origs = filtrarPorVistaBase(ORIGINALES_MODIFICADAS.filter(o => pasaGlobal(o, false) && coincideMesesABM([o.mesABM])), vName);
    const bajas = filtrarPorVistaBase(BAJAS_DISCONTINUADAS.filter(b => pasaGlobal(b, false) && coincideMesesABM([b.mesABM])), vName);
    const altasVigs = vig.filter(v => v.esAltaABM && coincideMesesABM(v.mesesAlta));
    const modifVigs = vig.filter(v => v.esModificadaABM && coincideMesesABM(v.mesesModif));
    return {
      vig,
      origs,
      bajas,
      altasVigs,
      modifVigs,
      paresMod: modifVigs.length + origs.length
    };
  }

  function baseListaSinSub() {
    const sc = scopeABMVista(vista);
    if (F.abmSolo === 'altas') return sc.altasVigs;
    if (F.abmSolo === 'modif') return sc.modifVigs.concat(sc.origs);
    if (F.abmSolo === 'bajas') return sc.bajas;
    let out = sc.vig.slice();
    if (mostrarOrigEnVista(vista) && sc.origs.length) out = out.concat(sc.origs);
    if (mostrarBajasEnVista(vista) && sc.bajas.length) out = out.concat(sc.bajas);
    return out;
  }

  function badgeObsHTML(v) {
    const rf = v.riesgoFallida;
    if (rf) {
      const cls = rf.nivel === 'alto' ? 'p-bad' : 'p-warn';
      return `<span class="pill ${cls} obs-trig" data-obs-id="${esc(v.id)}">⚠ ${esc(rf.motivo)}</span>`;
    }
    if (v.textoObs) {
      return `<span class="pill p-sin obs-trig" data-obs-id="${esc(v.id)}">💬 Obs.</span>`;
    }
    return '<span class="note">–</span>';
  }

  function filtrar() {
    const intercalarPairs = (F.abmSolo === 'modif') || mostrarOrigEnVista(vista);
    return baseListaSinSub().filter(v => {
      if (!pasaSubfiltro(v)) return false;
      if (F.estado && v.estado !== F.estado) return false;
      if (F.mes && C.mesDe(v.fechaMax || v.fechaReal) !== F.mes) return false;
      if (F.venc && v.catVenc !== F.venc) return false;
      if (F.tarea && !C.coincideTarea(v, F.tarea)) return false;
      if (F.localidad && C.zonaVisita(v) !== F.localidad) return false;
      if (vista === 'revisar' && F.errTipo && (!v.errores || v.errores.indexOf(F.errTipo) < 0)) return false;
      if (F.cruceOct === 'con' && !v.cruceOct) return false;
      if (F.cruceOct === 'Efectiva' && !(v.cruceOct && v.cruceOct.resultado === 'Efectiva')) return false;
      if (F.cruceOct === 'Fallida' && !(v.cruceOct && v.cruceOct.resultado === 'Fallida')) return false;
      return true;
    }).sort((a, b) => {
      if (F.abmSolo === 'modif') {
        return String(a.cuit || '').localeCompare(String(b.cuit || '')) ||
          String(a.nroEstab || '').localeCompare(String(b.nroEstab || '')) ||
          ((a.esOriginalABM ? 0 : 1) - (b.esOriginalABM ? 0 : 1)) ||
          (a.fechaMax || '9').localeCompare(b.fechaMax || '9');
      }
      if (vista === 'realizadas') {
        return (b.fechaReal || '').localeCompare(a.fechaReal || '') || String(a.empleador || '').localeCompare(String(b.empleador || ''));
      }
      if (vista === 'revisar') {
        const ka = `${a.cuit}|${String(a.nroEstab).padStart(4, '0')}|${a.fechaMax || '9'}`;
        const kb = `${b.cuit}|${String(b.nroEstab).padStart(4, '0')}|${b.fechaMax || '9'}`;
        return ka.localeCompare(kb);
      }
      const fa = (intercalarPairs && a.fechaSortABM) ? a.fechaSortABM : (a.fechaMax || '9');
      const fb = (intercalarPairs && b.fechaSortABM) ? b.fechaSortABM : (b.fechaMax || '9');
      return fa.localeCompare(fb) ||
        String(a.cuit || '').localeCompare(String(b.cuit || '')) ||
        String(a.nroEstab || '').localeCompare(String(b.nroEstab || '')) ||
        ((a.esOriginalABM ? 0 : 1) - (b.esOriginalABM ? 0 : 1));
    });
  }

  const opts = (arr, sel, all) => `<option value="">${all}</option>` + arr.map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const pct = (a, b) => b ? Math.round(a * 100 / b) + '%' : '–';
  const pct1 = x => (Math.round(x * 1000) / 10).toLocaleString('es-AR') + '%';
  const n1 = x => (Math.round(x * 10) / 10).toLocaleString('es-AR');
  const fmt = n => Math.round(n || 0).toLocaleString('es-AR');

  const prevIdDe = v => (v && ASIG[v.id]) ? String(ASIG[v.id]) : '';
  const nomPrev = id => {
    const p = PREVENTORES.find(x => x.id === id);
    return p ? p.nombre : '';
  };
  const esMetaHecha = v => !!(v && v.cuentaObjetivo && v.fechaReal && v.fechaReal >= M24_INI && v.fechaReal <= M24_FIN);
  const esAbiertaOp = v => !!(v && !v.cuentaObjetivo);
  function etapaOp(v) {
    if (esMetaHecha(v) || v.cuentaObjetivo) return ['Realizada', 'p-ok'];
    if (v.fechaAgendada) return ['Programada', 'p-warn'];
    if (prevIdDe(v)) return ['Asignada', 'p-teal'];
    return ['Sin asignar', 'p-sin'];
  }
  function opcionesPrevHTML(sel, placeholder) {
    let out = placeholder ? `<option value="">${esc(placeholder)}</option>` : '';
    const activos = PREVENTORES.filter(p => p.activo !== false);
    out += activos.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.nombre)}${p.zona ? ' · ' + esc(p.zona) : ''}</option>`).join('');
    if (sel && !activos.some(p => p.id === sel)) {
      const pInact = PREVENTORES.find(p => p.id === sel);
      if (pInact) out += `<option value="${esc(pInact.id)}" selected>${esc(pInact.nombre)} (inactivo)</option>`;
    }
    return out;
  }
  function toast(msg, esErr) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (esErr ? ' err' : '');
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 2800);
  }
  function coincideBusquedaGlobal(v) {
    if (!F.q || !F.q.trim()) return true;
    const q = C.sinTildes(F.q).toLowerCase().trim();
    const h = C.sinTildes([
      v.cuit, v.empleador, v.contrato, v.establecimiento, v.localidad,
      v.departamento, v.provincia, v.ambito, v.domicilio, v.tareas, v.nroEstab, v.cp,
      v.obs, v.obsCS, v.obsIAPSER, v.observacionesHist, nomPrev(prevIdDe(v))
    ].join(' ')).toLowerCase();
    return h.indexOf(q) >= 0;
  }

  /* ---------- NAVEGACIÓN LATERAL Y BARRA DE FILTROS GLOBAL ---------- */
  function renderRail() {
    const rows = baseGlobal(false);
    const reals = realizadasUnificadas(false);
    const s = contarEstados(rows, reals);
    const nPot = rows.filter(v => !v.cerrada && v.riesgoFallida).length;
    const nRev = rows.filter(v => v.revisarDuplicada).length;
    const excluidas = VISITAS_TODAS.length - C.filtrarCorteFuturo(VISITAS_TODAS, true).length;
    const nTodasFull = rows.length + ORIGINALES_MODIFICADAS.filter(o => pasaGlobal(o, false)).length + BAJAS_DISCONTINUADAS.filter(b => pasaGlobal(b, false)).length;
    const nAbiertasOp = VISITAS.filter(esAbiertaOp).length;
    const nSubirOp = VISITAS.filter(v => esAbiertaOp(v) && v.fechaAgendada).length;
    const nRealOp = VISITAS_TODAS.filter(esMetaHecha).length;
    const nPrevAct = PREVENTORES.filter(p => p.activo !== false).length;
    const showMas = masAbierto || VISTAS_MAS.indexOf(vista) >= 0;

    const item = (k, ico, lbl, cnt, alerta) =>
      `<button type="button" class="nav ${vista === k ? 'on' : ''}" onclick="App.ir('${k}')"><span>${ico}</span><span>${lbl}</span>${cnt != null ? `<span class="n ${alerta && cnt > 0 ? 'al' : ''}">${fmt(cnt)}</span>` : ''}</button>`;

    $('rail').innerHTML = `
      <div class="brand"><small>IAPSER ART</small><div>Seguimiento de Visitas</div></div>
      <div class="grp">Gestión</div>
      ${item('meta2400', '🎯', 'Meta 2.400')}
      ${item('asignar', '📋', 'Asignar y programar', nAbiertasOp)}
      ${item('subir', '📄', 'Subir PDFs', nSubirOp, true)}
      ${item('realizadas', '✅', 'Realizadas', nRealOp)}
      <button type="button" class="nav" onclick="App.abrirNota()"><span>🖨️</span><span>Nota de Gestión</span></button>
      <div class="nav-mas-box">
        <button type="button" class="nav ${VISTAS_MAS.indexOf(vista) >= 0 && !showMas ? 'on' : ''}" onclick="App.togMas()"><span>⋯</span><span>Más ${showMas ? '▴' : '▾'}</span></button>
        ${showMas ? `<div class="nav-sub">
          ${item('preventores', '👷', 'Preventores (ABM)', nPrevAct)}
          <div class="nav-mas-sep"></div>
          ${item('resumen', '📊', 'Resumen')}
          ${item('metas', '📈', 'Metas y evolución')}
          ${item('logistica', '🧭', 'Logística por ámbito')}
          ${item('vencidas', '⚠', 'Vencidas (col. R)', s.V, true)}
          ${item('pot_fallidas', '⚡', 'Pot. fallidas', nPot, true)}
          ${item('todas', '🗂', 'Padrón total', nTodasFull)}
          ${item('abm', '📜', 'Bitácora de novedades', movimientosABMUnificados().length)}
          ${item('revisar', '🔎', 'Errores / A revisar', nRev, nRev > 0)}
          <div class="nav-mas-sep"></div>
          <button type="button" class="nav" onclick="App.abrirConfig()"><span>⚙</span><span>Configurar</span></button>
          <a class="nav" href="../index.html"><span>↩</span><span>Plataforma anterior</span></a>
        </div>` : ''}
      </div>
      <div class="rail-foot">
        <label class="cut-rail" title="Predeterminado: excluye visitas con fecha máxima desde Mayo 2027 inclusive">
          <input type="checkbox" ${F.excluirMay27 ? 'checked' : ''} onchange="App.toggleMay27(this.checked)">
          <span>Excluir ≥ May-2027${excluidas ? ` (${excluidas})` : ''}</span>
        </label>
        <div>Etapa 1 → 31/01/27 · Etapa 2 → 30/04/27<br>Urgente: vence según col. R</div>
      </div>`;
  }

  function barraFiltrosGlobalHTML(totalMostrado) {
    const ambitosDisp = Array.from(new Set(baseGlobal(true, true).map(v => C.normAmbito(v.ambito || v.provincia)).filter(Boolean))).sort();
    if (F.ambito && ambitosDisp.indexOf(F.ambito) < 0) ambitosDisp.push(F.ambito);
    const baseSinObs = baseGlobal(false, true);
    const nRiesgoG = baseSinObs.filter(v => v.riesgoFallida).length;
    const nAltoG = baseSinObs.filter(v => v.riesgoFallida && v.riesgoFallida.nivel === 'alto').length;
    const nMedioG = baseSinObs.filter(v => v.riesgoFallida && v.riesgoFallida.nivel === 'medio').length;
    const nConObsG = baseSinObs.filter(v => v.textoObs).length;
    const btnU = (val, lbl, cls) => `<button type="button" class="${cls} ${F.cohorte === val ? 'on' : ''}" onclick="App.setCohorte('${val}')">${lbl}</button>`;
    const hayAct = hayFiltroGlobal(false);
    return `<div class="fbar">
      <div class="fg">
        <label>Universo</label>
        <div class="seg">
          ${btnU('', 'Todos', '')}
          ${btnU('Emergente', 'Emergentes', 'e')}
          ${btnU('Residual', 'Residuales', 'r')}
        </div>
      </div>
      <div class="fg">
        <label>Prioridad</label>
        ${ETAPAS_ORDEN.map(k => `<span class="chk ${F.etapas.indexOf(k) >= 0 ? 'on' : ''}" onclick="App.togEtapa('${k}')"><i></i>${ETAPA_LABEL[k]}</span>`).join('')}
        ${F.etapas.length < 3 ? `<button type="button" class="clear-lnk" onclick="App.todasEtapas()">todas</button>` : ''}
      </div>
      <div class="fg">
        <label>Ámbito</label>
        <select class="${F.ambito ? 'act' : ''}" onchange="App.setAmbito(this.value)">
          <option value="">Todos (${ambitosDisp.length})</option>
          ${ambitosDisp.map(a => `<option value="${esc(a)}" ${F.ambito === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}
        </select>
      </div>
      <div class="fg">
        <label>Obs. / Riesgo</label>
        <select class="${F.obsFiltro ? 'act' : ''}" onchange="App.setObsFiltro(this.value)">
          <option value="">Todas</option>
          <option value="riesgo" ${F.obsFiltro === 'riesgo' ? 'selected' : ''}>⚠ Pot. fallidas (${fmt(nRiesgoG)})</option>
          <option value="alto" ${F.obsFiltro === 'alto' ? 'selected' : ''}>↳ Riesgo alto (${fmt(nAltoG)})</option>
          <option value="medio" ${F.obsFiltro === 'medio' ? 'selected' : ''}>↳ Riesgo medio (${fmt(nMedioG)})</option>
          <option value="con_obs" ${F.obsFiltro === 'con_obs' ? 'selected' : ''}>💬 Con observaciones (${fmt(nConObsG)})</option>
        </select>
      </div>
      ${hayAct ? `<button type="button" class="clear-lnk" onclick="App.limpiarGlobal()">limpiar filtros</button>` : ''}
      <div class="scope"><b>${fmt(totalMostrado != null ? totalMostrado : baseGlobal(false).length)}</b> visitas</div>
    </div>`;
  }

  function destruirCharts() {
    if (chMain) { chMain.destroy(); chMain = null; }
    if (chSec) { chSec.destroy(); chSec = null; }
    if (chPlazo) { chPlazo.destroy(); chPlazo = null; }
    if (chPart) { chPart.destroy(); chPart = null; }
    if (chM24Mes) { chM24Mes.destroy(); chM24Mes = null; }
    if (chM24Acum) { chM24Acum.destroy(); chM24Acum = null; }
  }

  /* ---------- 1. PANTALLA RESUMEN ---------- */
  function svgDonut(parts, centerTxt, subTxt) {
    const tot = parts.reduce((a, p) => a + p[0], 0);
    if (!tot) {
      return `<svg viewBox="0 0 42 42" width="118" height="118"><circle cx="21" cy="21" r="15.9" fill="none" stroke="#EEF0ED" stroke-width="5.5"/><text x="21" y="22.5" text-anchor="middle" font-size="5.5" fill="#5B6670">0</text></svg>`;
    }
    let off = 25;
    const arcs = parts.map(([v, col]) => {
      if (!v) return '';
      const d = (v * 100) / tot;
      const el = `<circle cx="21" cy="21" r="15.9" fill="none" stroke="${col}" stroke-width="5.5" stroke-dasharray="${d} ${Math.max(0, 100 - d)}" stroke-dashoffset="${off}"/>`;
      off -= d;
      return el;
    }).join('');
    return `<svg viewBox="0 0 42 42" width="118" height="118">
      <circle cx="21" cy="21" r="15.9" fill="none" stroke="#EEF0ED" stroke-width="5.5"/>
      ${arcs}
      <text x="21" y="21" text-anchor="middle" font-size="6.8" font-weight="700" fill="#17202A">${esc(centerTxt)}</text>
      <text x="21" y="26.8" text-anchor="middle" font-size="3.5" fill="#5B6670">${esc(subTxt)}</text>
    </svg>`;
  }

  function renderResumen() {
    destruirCharts();
    const hoy = C.hoyISO();
    const rows = baseGlobal(false);
    const reals = realizadasUnificadas(false);
    const s = contarEstados(rows, reals);
    const sinSubfiltros = !F.ambito && F.etapas.length === 3 && !(F.q && F.q.trim());

    const stackSeg = list => list.map(([v, c, l]) => v ? `<div style="flex:${v};background:${c}" title="${esc(l)}: ${fmt(v)}"></div>` : '').join('');
    const miniSeg = list => list.map(([v, c]) => v ? `<i style="flex:${v};background:${c}"></i>` : '').join('');

    let h = `<div class="page-head"><div><h1>Resumen</h1><div class="sub">Dónde está cada visita hoy, en qué ámbitos se concentra y qué requiere prioridad.</div></div></div>`;
    h += barraFiltrosGlobalHTML(s.T);

    if (s.V > 0) {
      const detalleV = [];
      if (s.sinV) detalleV.push(`<b>${fmt(s.sinV)}</b> sin agendar`);
      if (s.agV) detalleV.push(`<b>${fmt(s.agV)}</b> agendadas`);
      const restV = s.V - s.sinV - s.agV;
      if (restV > 0) detalleV.push(`<b>${fmt(restV)}</b> con resultado sin PDF`);
      h += `<div class="alert-banner">
        <span>⚠ <b>${fmt(s.V)} visitas con la fecha máxima (col. R) superada</b>${detalleV.length ? ': ' + detalleV.join(' · ') : ''}.</span>
        <span class="go" onclick="App.ir('vencidas')">Ver vencidas →</span>
      </div>`;
    }

    /* Bloque 1: Estado de las visitas */
    h += `<div class="sec-t">1 · Estado de las visitas</div>
    <div class="panel" style="margin-bottom:14px">
      <div class="stack">${s.T ? stackSeg([
        [s.sinV, COL.sinV, 'Sin agendar · vencidas (col. R)'],
        [s.sin, COL.sin, 'Sin agendar · en plazo'],
        [s.agV, COL.agV, 'Agendadas · vencidas (col. R)'],
        [s.ag, COL.ag, 'Agendadas · en término'],
        [s.ef, COL.ef, 'Efectivas c/PDF'],
        [s.fa, COL.fa, 'Fallidas c/PDF']
      ]) : ''}</div>
      <div class="stack-l">
        <span>○ Sin agendar: <b>${fmt(s.S)}</b> (${pct(s.S, s.T)})</span>
        <span>📅 Agendadas: <b>${fmt(s.A)}</b> (${pct(s.A, s.T)})</span>
        <span>✅ Realizadas c/PDF: <b>${fmt(s.Re)}</b> (${pct(s.Re, s.T)})</span>
      </div>
    </div>
    <div class="three">
      <div class="sc" onclick="App.ir('sin_agendar')">
        <h4>Sin agendar <span>Ver lista →</span></h4>
        <div class="big">${fmt(s.S)} <small>${pct(s.S, s.T)}</small></div>
        <div class="mini">${miniSeg([[s.sinV, COL.agV], [s.sin, COL.sin]])}</div>
        <div class="ls">
          <div class="clickable ${s.sinV ? 'bad' : ''}" onclick="event.stopPropagation();App.irLista('sin_agendar',{sub:'venc'})"><i style="background:${COL.agV}"></i>Vencidas (col. R)<b>${fmt(s.sinV)}</b></div>
          <div class="clickable" onclick="event.stopPropagation();App.irLista('sin_agendar',{sub:'plazo'})"><i style="background:${COL.sin}"></i>En plazo<b>${fmt(s.sin)}</b></div>
          ${s.sinPot ? `<div class="clickable" onclick="event.stopPropagation();App.ir('pot_fallidas')"><i style="background:${COL.sd}"></i>Potencialmente fallidas (obs.)<b>${fmt(s.sinPot)}</b></div>` : ''}
          ${s.reprog ? `<div class="clickable" onclick="event.stopPropagation();App.irLista('sin_agendar',{sub:'reprog'})"><i style="background:${COL.sd}"></i>Fallidas a reprogramar<b>${fmt(s.reprog)}</b></div>` : ''}
        </div>
      </div>

      <div class="sc ag" onclick="App.ir('agendadas')">
        <h4>Agendadas <span>Ver lista →</span></h4>
        <div class="big">${fmt(s.A)} <small>${pct(s.A, s.T)}</small></div>
        <div class="mini">${miniSeg([[s.agV, COL.agV], [s.ag, COL.ag]])}</div>
        <div class="ls">
          <div class="clickable ${s.agV ? 'bad' : ''}" onclick="event.stopPropagation();App.irLista('agendadas',{sub:'venc'})"><i style="background:${COL.agV}"></i>Vencidas (col. R)<b>${fmt(s.agV)}</b></div>
          <div class="clickable" onclick="event.stopPropagation();App.irLista('agendadas',{sub:'plazo'})"><i style="background:${COL.ag}"></i>En término<b>${fmt(s.ag)}</b></div>
        </div>
      </div>

      <div class="sc re" onclick="App.ir('realizadas')">
        <h4>Realizadas c/PDF <span>Ver lista →</span></h4>
        <div class="big">${fmt(s.Re)} <small>${pct(s.Re, s.T)}</small></div>
        <div class="mini">${miniSeg([[s.ef, COL.ef], [s.fa, COL.fa]])}</div>
        <div class="ls">
          <div class="clickable" onclick="event.stopPropagation();App.irLista('realizadas',{sub:'ef'})"><i style="background:${COL.ef}"></i>Efectivas c/PDF<b>${fmt(s.ef)}</b></div>
          <div class="clickable" onclick="event.stopPropagation();App.irLista('realizadas',{sub:'fa'})"><i style="background:${COL.fa}"></i>Fallidas c/PDF<b>${fmt(s.fa)}</b></div>
        </div>
        ${s.sd ? `<div class="card-foot">📎 Hay <b>${fmt(s.sd)}</b> cargada(s) sin PDF que no suman al objetivo · <button type="button" class="clear-lnk" onclick="event.stopPropagation();App.irLista('realizadas',{sub:'sd'})">ver sin PDF →</button></div>` : ''}
      </div>
    </div>`;

    /* Bloque 2: Concentración por ámbito y prioridades críticas */
    const rowsAmb = baseGlobal(true); // conserva todos los ámbitos visibles para comparar y clicar
    const porAmb = {};
    rowsAmb.forEach(v => {
      const a = C.normAmbito(v.ambito || v.provincia);
      (porAmb[a] = porAmb[a] || []).push(v);
    });
    const listaAmb = Object.keys(porAmb).map(a => ({ ambito: a, c: contarEstados(porAmb[a]) }))
      .sort((x, y) => (y.c.T - x.c.T) || (y.c.V - x.c.V) || x.ambito.localeCompare(y.ambito));
    const limAmb = verTodosAmbitosResumen ? listaAmb.length : Math.min(12, listaAmb.length);
    const maxAmb = listaAmb.length ? listaAmb[0].c.T : 1;

    const tags = C.resumenEtiquetas(rows, hoy);
    const tagsPrio = tags.filter(t => t.grupo === 'prioridad');
    const tagsTar = tags.filter(t => t.grupo === 'tareas');
    const renderTag = t => `<button type="button" class="tag-btn t-${t.tono}${t.count === 0 ? ' zero' : ''}" onclick="App.verEtiqueta('${t.id}')">${esc(t.label)} <span class="cnt">${fmt(t.count)}</span></button>`;

    const abmPorMes = {};
    movimientosABMUnificados().forEach(m => {
      const ym = String(m.fechaABM || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      if (!abmPorMes[ym]) abmPorMes[ym] = { ym, altas: 0, bajas: 0, modif: 0 };
      if (m.tipo === 'ALTA') abmPorMes[ym].altas++;
      else if (m.tipo === 'BAJA') abmPorMes[ym].bajas++;
      else abmPorMes[ym].modif++;
    });
    const abmMeses = Object.values(abmPorMes).sort((a, b) => b.ym.localeCompare(a.ym));
    const abmTagsHTML = abmMeses.length
      ? abmMeses.map(x => `<button type="button" class="tag-btn t-teal" onclick="App.verAbmMes('${esc(x.ym)}')" title="Ver movimientos ABM de ${esc(C.labelMes(x.ym))}">
          ${esc(C.labelMes(x.ym))}:
          <span class="cnt" style="color:var(--ok)">+${fmt(x.altas)} altas</span> ·
          <span class="cnt" style="color:var(--bad)">-${fmt(x.bajas)} bajas</span> ·
          <span class="cnt" style="color:#5B21B6">${fmt(x.modif)} modif.</span>
        </button>`).join('')
      : '<span class="note">Sin movimientos ABM registrados aún.</span>';

    h += `<div class="sec-t">2 · Concentración por ámbito y prioridades críticas</div>
    <div class="two w">
      <div class="panel">
        <h3>
          <span>Concentración por ámbito (${listaAmb.length}) ${F.ambito ? `<span class="pill p-ag">${esc(F.ambito)}</span>` : ''}</span>
          <span>
            ${F.ambito ? `<a onclick="App.setAmbito('')" style="margin-right:10px">Quitar filtro</a>` : ''}
            <a onclick="App.ir('logistica')">Por depto / localidad →</a>
          </span>
        </h3>
        <div class="hbh"><span>Ámbito</span><span>Distribución por estado</span><span class="num">Visitas</span><span class="num">Vencidas</span></div>
        ${listaAmb.length ? listaAmb.slice(0, limAmb).map(x => `<div class="hb ${F.ambito === x.ambito ? 'on' : ''}" data-amb="${esc(x.ambito)}" onclick="App.setAmbito(this.dataset.amb)" title="Clic para filtrar todo por ${esc(x.ambito)}">
          <span class="nm" title="${esc(x.ambito)}">${esc(x.ambito)}</span>
          <div class="b-track"><div class="b" style="width:${Math.max(2, (x.c.T * 100) / maxAmb)}%">${miniSeg([[x.c.sinV, COL.sinV], [x.c.sin, COL.sin], [x.c.agV, COL.agV], [x.c.ag, COL.ag], [x.c.ef + x.c.fa + x.c.sd, COL.ef]])}</div></div>
          <span class="num"><b>${fmt(x.c.T)}</b></span>
          <span class="vv">${x.c.V ? fmt(x.c.V) + ' (' + pct(x.c.V, x.c.T) + ')' : '–'}</span>
        </div>`).join('') : '<div class="note" style="padding:12px 6px">Sin visitas para el filtro activo.</div>'}
        ${listaAmb.length > 12 ? `<div class="note" style="padding:7px 6px 0"><button type="button" class="clear-lnk" onclick="App.togAmbitosResumen()">${verTodosAmbitosResumen ? 'Mostrar Top 12' : `Ver los ${listaAmb.length} ámbitos (+${listaAmb.length - 12} más)`}</button></div>` : ''}
        <div class="legend">
          <span><i style="background:${COL.sinV}"></i>Sin agendar venc.</span>
          <span><i style="background:${COL.sin}"></i>Sin agendar</span>
          <span><i style="background:${COL.agV}"></i>Agend. venc.</span>
          <span><i style="background:${COL.ag}"></i>Agend. en término</span>
          <span><i style="background:${COL.ef}"></i>Realizadas</span>
        </div>
      </div>

      <div class="panel">
        <h3><span>Prioridades críticas</span><span class="note" style="font-weight:400">clic para abrir lista</span></h3>
        <div class="tlbl">Prioridad y plazo</div>
        <div class="tags">${tagsPrio.map(renderTag).join('')}</div>
        <div class="tlbl" style="margin-top:14px">Críticas vencidas por tipo de tarea (col. R)</div>
        <div class="tags">${tagsTar.map(renderTag).join('')}</div>
        <div class="tlbl" style="margin-top:14px">Movimientos ABM mensuales (Altas · Bajas · Modificadas)</div>
        <div class="tags">${abmTagsHTML}</div>
      </div>
    </div>`;

    /* Bloque 3: Tareas y calidad de cumplimiento */
    const tareas = C.catalogoTareas(rows);
    const limTar = verTodasTareasResumen ? tareas.length : Math.min(10, tareas.length);
    const totCerr = s.ef + s.fa;
    const enTermino = totCerr;
    const pctEnTerm = (enTermino + s.V) ? (enTermino / (enTermino + s.V)) : 0;

    h += `<div class="sec-t">3 · Tareas y calidad de cumplimiento</div>
    <div class="two w">
      <div class="panel">
        <h3><span>Resumen por tarea (${tareas.length})</span><span class="note" style="font-weight:400">clic en una fila para filtrar</span></h3>
        <div class="tw" style="border:0">
          <table><thead><tr><th>Tarea</th><th class="num">Total</th><th class="num">Cerradas c/PDF</th><th class="num">Pendientes</th><th class="num">Vencidas (R)</th></tr></thead><tbody>
          ${tareas.length ? tareas.slice(0, limTar).map(t => `<tr data-tarea="${esc(t.key)}" onclick="App.verTarea(this.dataset.tarea)">
            <td>${esc(t.label)}</td>
            <td class="num">${fmt(t.total)}</td>
            <td class="num">${fmt(t.cerradas)}</td>
            <td class="num">${fmt(t.pendientes)}</td>
            <td class="num ${t.vencidas ? 'venc' : ''}">${fmt(t.vencidas)}</td>
          </tr>`).join('') : '<tr><td colspan="5" class="note">Sin tareas para el filtro activo.</td></tr>'}
          </tbody></table>
        </div>
        ${tareas.length > 10 ? `<div class="note" style="padding-top:8px"><button type="button" class="clear-lnk" onclick="App.togTareasResumen()">${verTodasTareasResumen ? 'Mostrar Top 10' : `Ver todas las tareas (${tareas.length})`}</button></div>` : ''}
      </div>

      <div class="panel" style="display:flex;flex-direction:column">
        <h3><span>Cumplimiento en plazo y efectividad</span><a onclick="App.ir('metas')">Metas y evolución →</a></h3>
        <div class="donut-wrap" style="margin:6px 0">
          ${svgDonut([[s.ef, COL.ef], [s.fa, COL.fa]], totCerr ? pct(s.ef, totCerr) : '–', 'efectivas')}
          <div class="ls" style="flex:1;min-width:190px">
            <div><i style="background:${COL.ef}"></i>Efectivas cerradas c/PDF<b>${fmt(s.ef)}</b></div>
            <div><i style="background:${COL.fa}"></i>Fallidas cerradas c/PDF<b>${fmt(s.fa)}</b></div>
            <div style="margin-top:8px"><i style="background:${COL.ag}"></i>Ejecutadas en término<b>${fmt(enTermino)}</b></div>
            <div class="${s.V ? 'bad' : ''}"><i style="background:${COL.agV}"></i>Vencidas fuera de plazo<b>${fmt(s.V)}</b></div>
            <div><span class="note">% en término</span><b>${pct1(pctEnTerm)}</b></div>
          </div>
        </div>
        <div class="card-foot">
          Solo cuenta para el objetivo lo cerrado <b>con PDF</b>. Ver curvas mensuales y metas en <button type="button" class="clear-lnk" onclick="App.ir('metas')">Metas y evolución →</button>
        </div>
      </div>
    </div>`;

    $('main').innerHTML = h;
  }

  /* ---------- 2. METAS Y EVOLUCIÓN (con Chart.js + tablas ejecutivas) ---------- */
  function bloqueCumplimientoHTML(cp, tituloScope) {
    const okBadge = cp.vencidas === 0
      ? `<span class="pill p-ok">✓ 0 vencidas (${pct1(cp.pctEnTermino)} en término)</span>`
      : `<span class="pill p-bad">⚠ ${fmt(cp.vencidas)} vencidas (${pct1(cp.pctEnTermino)} en término)</span>`;
    const activeBtns = `<button type="button" class="${partFiltro === 'all' ? 'on' : ''}" onclick="App.partMes('all')">Acumulado</button>` +
      cp.mesesActivos.map(m => `<button type="button" class="${partFiltro === m.key ? 'on' : ''}" onclick="App.partMes('${esc(m.key)}')">${esc(m.label)}</button>`).join('');
    const resumenMeses = cp.series.filter(x => (x.enTermino + x.vencidas) > 0).slice(0, 4)
      .map(x => `<span>${esc(x.label)}: <b>${x.enTermino}</b> en término · <b class="${x.vencidas ? 'venc' : ''}">${x.vencidas}</b> venc.</span>`).join('');
    return `<div class="grid2" style="margin-top:16px">
      <div class="exec-card">
        <div class="exec-head">
          <div><div class="exec-title">Cumplimiento en Plazo y Visitas Vencidas (${esc(tituloScope)})</div>
          <div class="exec-sub">Visitas ejecutadas en término vs visitas vencidas por período mensual</div></div>
          ${okBadge}
        </div>
        <div style="height:230px"><canvas id="chPlazo"></canvas></div>
        <div class="exec-foot">
          <div style="display:flex;gap:14px;flex-wrap:wrap">${resumenMeses || 'Sin actividad registrada aún'}</div>
          <div>Total ${esc(tituloScope)}: <b>${fmt(cp.enTermino)} en término</b> · <b class="${cp.vencidas ? 'venc' : ''}">${fmt(cp.vencidas)} vencidas</b> (${pct1(cp.pctEnTermino)})</div>
        </div>
      </div>
      <div class="exec-card">
        <div class="exec-head">
          <div><div class="exec-title">Participación: Fallidas vs Efectivas (${esc(tituloScope)})</div>
          <div class="exec-sub">Distribución de visitas efectivas y fallidas cerradas con PDF</div></div>
          <div class="seg-btns" id="partBtns">${activeBtns}</div>
        </div>
        <div style="height:230px;position:relative"><canvas id="chPart"></canvas><div id="partEmpty" class="note" style="display:none;position:absolute;inset:0;align-items:center;justify-content:center">Sin visitas cerradas c/PDF todavía en ${esc(tituloScope)}.</div></div>
        <div class="exec-foot" id="partFoot"></div>
      </div>
    </div>`;
  }

  function renderChartParticipacion(cp, tituloScope) {
    if (chPart) { chPart.destroy(); chPart = null; }
    let ef = cp.efectivas, fa = cp.fallidas;
    if (partFiltro !== 'all') {
      const m = cp.mesesActivos.find(x => x.key === partFiltro);
      if (m) { ef = m.efectivas; fa = m.fallidas; }
    }
    const tot = ef + fa;
    const pEf = tot ? pct1(ef / tot) : '0%';
    const pFa = tot ? pct1(fa / tot) : '0%';
    const foot = $('partFoot');
    if (foot) {
      foot.innerHTML = `<span>Efectivas: <b style="color:var(--teal)">${ef} (${pEf})</b></span>
        <span>Fallidas: <b style="color:var(--amber)">${fa} (${pFa})</b></span>
        <span>Cerradas c/PDF: <b>${tot}</b> | A reprogramar: <b>${cp.fallidasReprog}</b></span>`;
    }
    const emptyEl = $('partEmpty');
    if (!tot) {
      if (emptyEl) emptyEl.style.display = 'flex';
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';
    if (!window.Chart || !$('chPart')) return;
    chPart = new Chart($('chPart'), {
      type: 'doughnut',
      data: {
        labels: [`Efectivas (${tituloScope})`, `Fallidas (${tituloScope})`],
        datasets: [{ data: [ef, fa], backgroundColor: ['#0F4C5C', '#A8470A'], borderWidth: 2, borderColor: '#fff' }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: { legend: { position: 'right', labels: { usePointStyle: true, padding: 14 } } }
      }
    });
  }

  function renderChartsCumplimiento(cp, tituloScope) {
    ultimoCP = { cp, tituloScope };
    if (window.Chart && $('chPlazo')) {
      chPlazo = new Chart($('chPlazo'), {
        type: 'bar',
        data: {
          labels: cp.series.map(x => x.label),
          datasets: [
            { label: 'Visitas en Término (Ejecutadas)', data: cp.series.map(x => x.enTermino), backgroundColor: '#0F4C5C', maxBarThickness: 22 },
            { label: 'Visitas Vencidas (Fuera de Plazo)', data: cp.series.map(x => x.vencidas), backgroundColor: '#A8470A', maxBarThickness: 22 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          scales: { y: { beginAtZero: true } },
          plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 10 } } }
        }
      });
    }
    renderChartParticipacion(cp, tituloScope);
  }

  function renderMetas() {
    destruirCharts();
    const hoy = C.hoyISO();
    const rows = baseGlobal(false);
    const sinSubfiltros = !F.ambito && F.etapas.length === 3 && !(F.q && F.q.trim());
    const histScope = sinSubfiltros ? D.historico : [];
    // Para calcular el tablero respetando filtros de ámbito/prioridad/búsqueda pero manteniendo los 3 universos disponibles:
    const visitasParaTablero = VISITAS.filter(v => {
      if (F.etapas.length < 3 && F.etapas.indexOf(etapaClave(v)) < 0) return false;
      if (F.ambito && C.normAmbito(v.ambito || v.provincia) !== F.ambito) return false;
      if (F.q && !pasaGlobal(v, false)) return false;
      return true;
    });
    const T = C.tablero(visitasParaTablero, histScope, hoy);
    const co = T.consolidado, em = T.emergentes, re = T.residuales;
    const card = (k, v, s, cls, click) => `<div class="card${cls ? ' ' + cls : ''}${click ? ' click' : ''}"${click ? ` onclick="${click}"` : ''}><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s || ''}</div></div>`;

    let h = `<div class="page-head"><div><h1>Metas y evolución</h1><div class="sub">Meta vigente: 500 visitas/mes desde nov-26 (100 emergentes + 400 residuales). Solo cuenta lo cerrado <b>con PDF</b>.</div></div></div>`;
    h += barraFiltrosGlobalHTML(rows.length);

    if (!sinSubfiltros) {
      h += `<div class="info-box">Filtro activo sobre el padrón (${fmt(visitasParaTablero.length)} visitas). El histórico Sep–Oct no tiene columna de ámbito ni etapa, por lo que no se incluye al filtrar.</div>`;
    }

    h += `<div style="margin-bottom:14px"><div class="seg">
      <button type="button" class="${subTab === 'consolidado' ? 'on' : ''}" onclick="App.sub('consolidado')">Objetivo y ritmo (500/mes)</button>
      <button type="button" class="e ${subTab === 'emergentes' ? 'on' : ''}" onclick="App.sub('emergentes')">Emergentes (100/mes)</button>
      <button type="button" class="r ${subTab === 'residuales' ? 'on' : ''}" onclick="App.sub('residuales')">Stock Residual (400/mes)</button>
    </div></div>`;

    if (subTab === 'consolidado') {
      h += `<div class="cards">
        ${card('Objetivo Consolidado (c/PDF)', `${fmt(co.realizadas)} <small>/ ${fmt(co.planTotal)}</small>`, `${pct1(co.pct)} del plan${co.historico.conDocumento ? ` · incluye ${co.historico.conDocumento} Sep–Oct` : ''}`, 'ok')}
        ${card('Programadas este mes (' + co.mesActual + ')', `${fmt(co.agendadasMesActual)} <small>/ ${co.metaMesVigente}</small>`, `${pct(co.agendadasMesActual, co.metaMesVigente)} de la meta mensual (100 em + 400 res)`, 'warn')}
        ${card('Ritmo requerido Etapa 1', `${n1(re.ritmoRequeridoE1)} <small>/mes</small>`, `${re.mesesRestE1} mes(es) restantes hasta 31/01/27`, '')}
        ${card('Vencidas (col. R)', fmt(co.vencidas), `${fmt(re.vencidas)} residual + ${fmt(em.vencidas)} emergente · clic para ver →`, co.vencidas ? 'bad' : '', "App.verVencidas('')")}
        ${card('Con resultado sin PDF', fmt(co.sinDocumento), 'no cuentan para el objetivo' + (co.historico.sinDocumento ? ` (${co.historico.sinDocumento} Sep–Oct)` : ''), co.sinDocumento ? 'bad' : '')}
      </div>
      <div class="sec-t">Evolución mensual consolidada · cerradas c/PDF y programadas vs. meta</div>
      <div class="panel" style="height:295px;margin-bottom:16px"><canvas id="chMain"></canvas></div>
      <div class="grid2">
        <div class="panel"><h3>Resumen consolidado por mes</h3>
          <div class="tw" style="border:0"><table><thead><tr><th>Mes</th><th class="num">Meta</th><th class="num">Emerg. (Ef/Fa)</th><th class="num">Resid. (Ef/Fa)</th><th class="num">Total c/PDF</th><th>Cumpl.</th><th class="num">Prog.</th></tr></thead><tbody>
          ${co.meses.map(m => `<tr style="cursor:default;${m.futuro ? 'color:#8A949C' : ''}"><td>${m.mes}</td><td class="num">${m.meta}</td><td class="num">${m.emTot} <span class="note">(${m.emEf}/${m.emFa})</span></td><td class="num">${m.resTot} <span class="note">(${m.resEf}/${m.resFa})</span></td><td class="num"><b>${m.total}</b></td><td><span class="bar"><i style="width:${Math.min(100, (m.total * 100) / m.meta)}%"></i></span>${pct(m.total, m.meta)}</td><td class="num">${m.agendadas == null ? '–' : m.agendadas}</td></tr>`).join('')}
          </tbody></table></div>
        </div>
        <div class="panel"><h3>Por etapa</h3>
          <div class="tw" style="border:0"><table><thead><tr><th>Etapa</th><th>Plazo</th><th class="num">Total</th><th class="num">Cerradas</th><th>Avance</th><th class="num">Sin prog.</th><th class="num">Venc. (R)</th></tr></thead><tbody>
          ${co.etapas.map(b => `<tr style="cursor:default"><td><b>${esc(b.etapa)}</b></td><td>${/Urgente/.test(b.etapa) ? 'según col. R' : C.aDMY(C.CONFIG.PLAZO_ETAPA[b.etapa])}</td><td class="num">${fmt(b.total)}</td><td class="num">${fmt(b.cerradas)}</td><td><span class="bar"><i style="width:${b.total ? (b.cerradas * 100) / b.total : 0}%"></i></span>${pct(b.cerradas, b.total)}</td><td class="num">${fmt(b.sinAgendar)}</td><td class="num ${b.vencidas ? 'venc' : ''}">${fmt(b.vencidas)}</td></tr>`).join('')}
          ${co.historico.total ? `<tr style="cursor:default"><td>Histórico Sep–Oct (Emerg.)</td><td>ejecutadas</td><td class="num">${fmt(co.historico.total)}</td><td class="num">${fmt(co.historico.conDocumento)}</td><td><span class="bar"><i style="width:${(co.historico.conDocumento * 100) / co.historico.total}%"></i></span>${pct(co.historico.conDocumento, co.historico.total)}</td><td class="num">0</td><td class="num">0</td></tr>` : ''}
          </tbody></table></div>
        </div>
      </div>`;
    } else if (subTab === 'emergentes') {
      h += `<div class="cards">
        ${card('Realizadas del ciclo (c/PDF)', `${fmt(em.realizadas)} <small>/ ${fmt(em.metaAnual)}</small>`, `${pct1(em.pct)} · restan ${fmt(em.restanMetaAnual)}`, 'ok')}
        ${card('Efectivas / Fallidas', `${em.efectivas} / ${em.fallidas}`, `tasa efectividad ${pct1(em.tasaEfectividad)}`, '')}
        ${card('Meta acumulada a hoy', fmt(em.metaAcum), `desvío ${em.desvio >= 0 ? '+' : ''}${em.desvio} (100/mes)`, em.desvio < 0 ? 'bad' : 'ok')}
        ${card('Programadas este mes', fmt(em.agendadasMesActual), `meta ${em.metaMes}/mes · ${pct(em.agendadasMesActual, em.metaMes)}`, 'warn')}
        ${card('Promedio mensual', n1(em.promedioMensual), em.mejorMes ? `mejor mes ${em.mejorMes.mes}: ${em.mejorMes.total} (${em.mejorMes.efectivas} ef + ${em.mejorMes.fallidas} fa)` : '', '')}
        ${card('Arrastre Oct / Vencidas (col. R)', `${em.vencidasOctubre} / ${em.vencidas}`, `con PDF Oct (cruce): ${em.cruceOct.total} (${em.cruceOct.efectivas} ef · ${em.cruceOct.fallidas} fa) · clic →`, em.vencidas ? 'bad' : '', "App.verVencidas('Emergente')")}
      </div>
      <div class="info-box" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px">
        <span><strong>Cruce PDF Octubre vs Emergentes (CUIT + Estab col. M):</strong> ${em.cruceOct.total} filas emergentes coinciden con un PDF de octubre (<b>${em.cruceOct.efectivas} Efectivas</b> y <b>${em.cruceOct.fallidas} Fallidas</b>). Se marcan en la tabla sin sumar doble al objetivo.</span>
        <button type="button" class="btn sec sm" onclick="App.verCruceOct()">Ver esas ${em.cruceOct.total} filas →</button>
      </div>
      <div class="grid2">
        <div class="panel"><h3>Emergentes por mes · Efectivas + Fallidas c/PDF y Programadas (Meta 100/mes)</h3><div style="height:260px"><canvas id="chMain"></canvas></div></div>
        <div class="panel"><h3>Cortes trimestrales (Meta 300/trimestre)</h3>
          <div class="tw" style="border:0"><table><thead><tr><th>Corte</th><th>Período</th><th class="num">Meta</th><th class="num">Ef.</th><th class="num">Fa.</th><th class="num">Total</th><th>Cumpl.</th></tr></thead><tbody>
          ${em.trimestres.map(t => `<tr style="cursor:default"><td><b>${t.q}</b></td><td>${t.desde} → ${t.hasta}</td><td class="num">${t.meta}</td><td class="num">${t.efectivas}</td><td class="num">${t.fallidas}</td><td class="num"><b>${t.total}</b></td><td><span class="bar"><i style="width:${Math.min(100, (t.total * 100) / t.meta)}%"></i></span>${pct(t.total, t.meta)}</td></tr>`).join('')}
          </tbody></table></div>
        </div>
      </div>`;
    } else {
      h += `<div class="cards">
        ${card('Residuales cerradas (c/PDF)', `${fmt(re.realizadas)} <small>/ ${fmt(re.total)}</small>`, `${pct1(re.pct)} del stock residual`, 'ok')}
        ${card('Pendientes a liquidar', fmt(re.pendientes), `Etapa 1 fin ${C.aDMY(re.finE1)} · Etapa 2 fin ${C.aDMY(re.finE2)}`, 'warn')}
        ${card('Programadas este mes', fmt(re.agendadasMesActual), `meta ${re.metaMes}/mes · ${pct(re.agendadasMesActual, re.metaMes)}`, '')}
        ${card('Ritmo requerido (Etapa 1)', `${n1(re.ritmoRequeridoE1)} <small>/mes</small>`, `${re.mesesRestE1} mes(es) hasta Ene-27`, '')}
        ${card('Técnicas / Especiales', `${fmt(re.tecnicas)} / ${fmt(re.especiales)}`, 'tipología del stock residual', '')}
        ${card('Vencidas (col. R)', fmt(re.vencidas), 'fecha máx. (col. R) superada · clic para ver →', re.vencidas ? 'bad' : '', "App.verVencidas('Residual')")}
      </div>
      <div class="grid2" style="margin-bottom:16px">
        <div class="panel"><h3>Residuales por mes · Cerradas c/PDF y Programadas (Meta 400/mes)</h3><div style="height:260px"><canvas id="chMain"></canvas></div></div>
        <div class="panel"><h3>Curva de extinción (Burn-down a 400/mes)</h3><div style="height:260px"><canvas id="chSec"></canvas></div></div>
      </div>
      <div class="panel"><h3>Stock residual por etapa</h3>
        <div class="tw" style="border:0"><table><thead><tr><th>Etapa</th><th>Meta etapa</th><th class="num">Total</th><th class="num">Cerradas c/PDF</th><th>Avance</th><th class="num">Programadas</th><th class="num">Sin programar</th><th class="num">Vencidas (R)</th></tr></thead><tbody>
        ${re.etapas.map(b => `<tr style="cursor:default"><td><b>${esc(b.etapa)}</b></td><td>${/Urgente/.test(b.etapa) ? 'según col. R' : C.aDMY(C.CONFIG.PLAZO_ETAPA[b.etapa])}</td><td class="num">${fmt(b.total)}</td><td class="num">${fmt(b.cerradas)}</td><td><span class="bar"><i style="width:${b.total ? (b.cerradas * 100) / b.total : 0}%"></i></span>${pct(b.cerradas, b.total)}</td><td class="num">${fmt(b.agendadasPend)}</td><td class="num">${fmt(b.sinAgendar)}</td><td class="num ${b.vencidas ? 'venc' : ''}">${fmt(b.vencidas)}</td></tr>`).join('')}
        </tbody></table></div>
      </div>`;
    }

    const cp = C.cumplimientoYParticipacion(visitasParaTablero, histScope, subTab, hoy);
    if (partFiltro !== 'all' && !cp.mesesActivos.some(m => m.key === partFiltro)) partFiltro = 'all';
    const tituloScope = subTab === 'consolidado' ? 'Consolidado' : (subTab === 'emergentes' ? 'Emergentes' : 'Residuales');
    h += bloqueCumplimientoHTML(cp, tituloScope);
    h += `<p class="note" style="margin-top:14px">Solo cierra y cuenta para el objetivo lo que tiene documento PDF asociado. Datos base: ${esc(D.generado || '')}.</p>`;
    $('main').innerHTML = h;
    renderChartsCumplimiento(cp, tituloScope);

    if (!window.Chart) return;
    if (subTab === 'consolidado') {
      const ms = co.meses;
      chMain = new Chart($('chMain'), {
        type: 'bar',
        data: {
          labels: ms.map(x => x.mes),
          datasets: [
            { label: 'Emerg. Efectivas c/PDF', data: ms.map(x => x.emEf), backgroundColor: '#1E7B4B', stack: 'cerradas', order: 2 },
            { label: 'Emerg. Fallidas c/PDF',  data: ms.map(x => x.emFa), backgroundColor: '#B3261E', stack: 'cerradas', order: 2 },
            { label: 'Resid. Efectivas c/PDF', data: ms.map(x => x.resEf), backgroundColor: '#0F4C5C', stack: 'cerradas', order: 2 },
            { label: 'Resid. Fallidas c/PDF',  data: ms.map(x => x.resFa), backgroundColor: '#D97706', stack: 'cerradas', order: 2 },
            { label: 'Programadas (mes)',      data: ms.map(x => x.agendadas), backgroundColor: 'rgba(91,102,112,0.55)', stack: 'agenda', order: 2 },
            { type: 'line', label: 'Meta mensual (100 → 500)', data: ms.map(x => x.meta), borderColor: '#A8470A', borderWidth: 2, borderDash: [6, 4], pointRadius: 3, stepped: true, stack: 'meta', order: 1 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
          plugins: { legend: { position: 'bottom' }, tooltip: { mode: 'index', intersect: false, callbacks: {
            afterBody: items => { const x = ms[items[0].dataIndex]; return x && x.total ? ['Total cerradas c/PDF: ' + x.total + ' (meta ' + x.meta + ')'] : []; }
          } } }
        }
      });
    } else if (subTab === 'emergentes') {
      const ms = em.meses;
      chMain = new Chart($('chMain'), {
        type: 'bar',
        data: {
          labels: ms.map(x => x.mes),
          datasets: [
            { label: 'Efectivas c/PDF', data: ms.map(x => x.futuro ? null : x.efectivas), backgroundColor: '#1E7B4B', stack: 'cerradas', order: 2 },
            { label: 'Fallidas c/PDF',  data: ms.map(x => x.futuro ? null : x.fallidas),  backgroundColor: '#B3261E', stack: 'cerradas', order: 2 },
            { label: 'Programadas',     data: ms.map(x => x.agendadas), backgroundColor: 'rgba(15,76,92,0.55)', stack: 'agenda', order: 2 },
            { type: 'line', label: 'Meta ' + em.metaMes + '/mes', data: ms.map(x => x.meta), borderColor: '#A8470A', borderDash: [6, 4], pointRadius: 0, stack: 'meta', order: 1 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
          plugins: { legend: { position: 'bottom' }, tooltip: { mode: 'index', intersect: false, callbacks: {
            afterBody: items => { const x = ms[items[0].dataIndex]; return x && x.total ? ['Total cerradas c/PDF: ' + x.total] : []; }
          } } }
        }
      });
    } else {
      const ms = re.meses;
      chMain = new Chart($('chMain'), {
        type: 'bar',
        data: {
          labels: ms.map(x => x.mes),
          datasets: [
            { label: 'Efectivas c/PDF', data: ms.map(x => x.futuro ? null : x.efectivas), backgroundColor: '#0F4C5C', stack: 'cerradas', order: 2 },
            { label: 'Fallidas c/PDF',  data: ms.map(x => x.futuro ? null : x.fallidas),  backgroundColor: '#D97706', stack: 'cerradas', order: 2 },
            { label: 'Programadas',     data: ms.map(x => x.agendadas), backgroundColor: 'rgba(91,102,112,0.55)', stack: 'agenda', order: 2 },
            { type: 'line', label: 'Meta ' + re.metaMes + '/mes', data: ms.map(x => x.meta), borderColor: '#A8470A', borderDash: [6, 4], pointRadius: 0, stack: 'meta', order: 1 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
          plugins: { legend: { position: 'bottom' } }
        }
      });
      chSec = new Chart($('chSec'), {
        type: 'line',
        data: {
          labels: re.burn.map(x => x.mes),
          datasets: [
            { label: 'Trayectoria meta (400/mes)', data: re.burn.map(x => x.teorico), borderColor: '#A8470A', borderDash: [6, 4], pointRadius: 3 },
            { label: 'Stock remanente real',       data: re.burn.map(x => x.real),    borderColor: '#0F4C5C', backgroundColor: '#0F4C5C', pointRadius: 4 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } }, plugins: { legend: { position: 'bottom' } } }
      });
    }
  }

  /* ---------- 3. LOGÍSTICA POR ÁMBITO Y DEPARTAMENTO/LOCALIDAD ---------- */
  function filtrarLogisticaLista() {
    const hoy = C.hoyISO();
    const q = C.sinTildes(LOG.q).toLowerCase().trim();
    const baseSinAmb = baseGlobal(true).filter(v => !LOG.soloPendientes || !v.cerrada);
    const porEt = C.filtrarPorEtiqueta(baseSinAmb, LOG.etiqueta, hoy);
    const ambKeyAct = F.ambito ? C.sinTildes(F.ambito).toLowerCase() : '';
    const out = porEt.filter(v => {
      const ambKey = C.sinTildes(C.normAmbito(v.ambito || v.provincia)).toLowerCase();
      if (ambKeyAct && ambKey !== ambKeyAct) return false;
      const zonaKey = ambKey + '|' + C.sinTildes(C.zonaVisita(v)).toLowerCase();
      if (LOG.zona && zonaKey !== LOG.zona) return false;
      if (q) {
        const h = C.sinTildes([v.cuit, v.empleador, v.establecimiento, v.domicilio, v.localidad, v.departamento, v.ambito, v.tareas, v.cp, v.obs, v.obsCS, v.obsIAPSER].join(' ')).toLowerCase();
        if (h.indexOf(q) < 0) return false;
      }
      return true;
    });
    return out.sort((a, b) => {
      if (LOG.orden === 'zona_cp') {
        const ka = [C.normAmbito(a.ambito || a.provincia), C.zonaVisita(a), String(a.cp || '').padStart(5, '0'), a.domicilio || '', a.cuit].join('|');
        const kb = [C.normAmbito(b.ambito || b.provincia), C.zonaVisita(b), String(b.cp || '').padStart(5, '0'), b.domicilio || '', b.cuit].join('|');
        return ka.localeCompare(kb);
      }
      if (LOG.orden === 'fecha') {
        return (a.fechaMax || '9').localeCompare(b.fechaMax || '9') || C.zonaVisita(a).localeCompare(C.zonaVisita(b));
      }
      return (C.prioridadLogistica(a) - C.prioridadLogistica(b)) || (a.fechaMax || '9').localeCompare(b.fechaMax || '9') || C.zonaVisita(a).localeCompare(C.zonaVisita(b));
    });
  }

  function renderLogistica() {
    destruirCharts();
    const hoy = C.hoyISO();
    const baseSinAmb = baseGlobal(true).filter(v => !LOG.soloPendientes || !v.cerrada);
    const ambKeyAct = F.ambito ? C.sinTildes(F.ambito).toLowerCase() : '';

    // 1. Etiquetas dinámicas (cruce bidireccional con Ámbito/Zona)
    const baseGeo = baseSinAmb.filter(v => {
      const ambKey = C.sinTildes(C.normAmbito(v.ambito || v.provincia)).toLowerCase();
      if (ambKeyAct && ambKey !== ambKeyAct) return false;
      const zonaKey = ambKey + '|' + C.sinTildes(C.zonaVisita(v)).toLowerCase();
      if (LOG.zona && zonaKey !== LOG.zona) return false;
      return true;
    });
    const tags = C.resumenEtiquetas(baseGeo, hoy);
    const tagsPrio = tags.filter(t => t.grupo === 'prioridad');
    const tagsTareas = tags.filter(t => t.grupo === 'tareas');

    // 2. Agrupación geográfica (filtrada por la etiqueta activa)
    const baseEt = C.filtrarPorEtiqueta(baseSinAmb, LOG.etiqueta, hoy);
    const geo = C.agruparLogistica(baseEt);
    const zonasVisibles = ambKeyAct ? geo.zonas.filter(z => z.ambKey === ambKeyAct) : geo.zonas;
    const limiteZonas = (ambKeyAct || LOG.verTodasZonas) ? zonasVisibles.length : Math.min(25, zonasVisibles.length);
    const ambSelObj = ambKeyAct ? geo.ambitos.find(a => a.key === ambKeyAct) : null;
    const zonaSelObj = LOG.zona ? geo.zonas.find(z => z.key === LOG.zona) : null;
    const etSelObj = LOG.etiqueta ? tags.find(t => t.id === LOG.etiqueta) : null;

    // 3. Lista operativa de ruta
    const ruta = filtrarLogisticaLista();
    const pags = Math.max(1, Math.ceil(ruta.length / PAGE));
    if (LOG.pagina > pags) LOG.pagina = pags;
    const sl = ruta.slice((LOG.pagina - 1) * PAGE, LOG.pagina * PAGE);
    const estabSet = new Set(ruta.map(v => `${v.cuit}|${v.nroEstab}`));
    const nVencRuta = ruta.filter(v => v.vencida).length;
    const nUrgRuta = ruta.filter(v => !v.cerrada && C.esUrgente(v)).length;
    const nProgRuta = ruta.filter(v => v.estado === E.AGENDADA).length;
    const haySel = !!(LOG.etiqueta || F.ambito || LOG.zona || LOG.q);

    const btnTag = t => `<button type="button" class="tag-btn t-${t.tono}${LOG.etiqueta === t.id ? ' on' : ''}${t.count === 0 ? ' zero' : ''}" onclick="App.logTag('${t.id}')">${esc(t.label)} <span class="cnt">${fmt(t.count)}</span></button>`;

    let h = `<div class="page-head"><div><h1>Logística por ámbito</h1><div class="sub">Agrupación geográfica por ámbito y departamento/localidad para armar hojas de ruta.</div></div></div>`;
    h += barraFiltrosGlobalHTML(ruta.length);

    h += `<div class="panel" style="margin-bottom:14px">
      <div class="tlbl">Prioridad y etapa</div>
      <div class="tags">${tagsPrio.map(btnTag).join('')}</div>
      <div class="tlbl" style="margin-top:11px">Críticas vencidas (col. R)</div>
      <div class="tags">${tagsTareas.map(btnTag).join('')}</div>
    </div>`;

    h += `<div class="two w">
      <div class="panel">
        <h3>
          <span>Por Ámbito (${geo.ambitos.length}) ${etSelObj ? `<span class="pill p-ag">${esc(etSelObj.label)}</span>` : ''}</span>
          ${F.ambito ? `<button type="button" class="btn sec sm" onclick="App.setAmbito('')">Ver todos los ámbitos</button>` : '<span class="note" style="font-weight:400">Clic para enfocar zona</span>'}
        </h3>
        <div class="amb-grid">
          ${geo.ambitos.length ? geo.ambitos.map(a => `<button type="button" class="amb-card${ambKeyAct === a.key ? ' on' : ''}" data-amb="${esc(a.ambito)}" onclick="App.setAmbito(this.dataset.amb)">
            <div class="an" title="${esc(a.ambito)}">${esc(a.ambito)}</div>
            <div class="av">${fmt(a.total)}</div>
            <div class="as"><span class="${a.vencidas ? 'venc' : ''}">${a.vencidas} venc.</span>${a.urgentes ? `<span><b>${a.urgentes}</b> urg.</span>` : ''}<span>${a.estabUnicos} estab.</span></div>
          </button>`).join('') : '<span class="note">Sin visitas para esta etiqueta.</span>'}
        </div>
      </div>

      <div class="panel">
        <h3>
          <span>${ambSelObj ? `Departamentos / Localidades en ${esc(ambSelObj.ambito)} (${zonasVisibles.length})` : `Concentración por Departamento / Localidad (Top ${limiteZonas} de ${zonasVisibles.length})`}</span>
          <span style="display:flex;gap:6px;align-items:center">
            ${LOG.zona ? `<button type="button" class="btn sec sm" onclick="App.logZona('')">Quitar localidad</button>` : ''}
            ${!ambKeyAct && zonasVisibles.length > 25 ? `<button type="button" class="btn sec sm" onclick="App.logToggleZonas()">${LOG.verTodasZonas ? 'Ver Top 25' : 'Ver todas (' + zonasVisibles.length + ')'}</button>` : ''}
          </span>
        </h3>
        <div style="max-height:310px;overflow:auto">
          <table class="grid-op"><thead><tr>${ambKeyAct ? '' : '<th>Ámbito</th>'}<th>Depto / Localidad</th><th class="num">Visitas</th><th class="num">Estab.</th><th class="num">Venc. (R)</th><th class="num">Urg.</th><th class="num">AT/EP</th><th class="num">PESE/363</th><th class="num">Obras</th><th class="num">Sin prog.</th></tr></thead><tbody>
          ${zonasVisibles.length ? zonasVisibles.slice(0, limiteZonas).map(z => `<tr class="${LOG.zona === z.key ? 'zona-on' : ''}" data-zona="${esc(z.key)}" data-amb="${esc(z.ambito)}" onclick="App.logZona(this.dataset.zona,this.dataset.amb)">
            ${ambKeyAct ? '' : `<td>${esc(z.ambito)}</td>`}
            <td><b>${esc(z.zona)}</b></td><td class="num"><b>${z.total}</b></td><td class="num">${z.estabUnicos}</td>
            <td class="num ${z.vencidas ? 'venc' : ''}">${z.vencidas}</td>
            <td class="num">${z.urgentes || '–'}</td>
            <td class="num ${z.atEp ? 'venc' : ''}">${z.atEp || '–'}</td>
            <td class="num ${z.pese363 ? 'venc' : ''}">${z.pese363 || '–'}</td>
            <td class="num">${z.obras || '–'}</td>
            <td class="num">${z.sinProgramar}</td>
          </tr>`).join('') : '<tr><td colspan="10" class="note">Sin zonas con visitas para el filtro activo.</td></tr>'}
          </tbody></table>
        </div>
      </div>
    </div>`;

    const focoPartes = [];
    if (etSelObj) focoPartes.push(`Etiqueta: <b>${esc(etSelObj.label)}</b>`);
    if (F.ambito) focoPartes.push(`Ámbito: <b>${esc(F.ambito)}</b>`);
    if (zonaSelObj) focoPartes.push(`Zona: <b>${esc(zonaSelObj.zona)}</b>`);

    h += `<div class="route-bar">
      <span>${focoPartes.length ? focoPartes.join(' · ') : '<b>Todo el país</b>'}</span>
      <span>· <b>${fmt(ruta.length)}</b> visitas (<b>${fmt(estabSet.size)}</b> estab. únicos)</span>
      <span>· <b class="${nVencRuta ? 'venc' : ''}">${fmt(nVencRuta)}</b> venc. · <b>${fmt(nUrgRuta)}</b> urg. · <b>${fmt(nProgRuta)}</b> prog.</span>
      <span style="flex:1"></span>
      <label style="display:inline-flex;align-items:center;gap:5px;margin:0;cursor:pointer;font-size:12px"><input type="checkbox" style="width:auto;margin:0" ${LOG.soloPendientes ? 'checked' : ''} onchange="App.logOpt('soloPendientes',this.checked)"> Solo pendientes</label>
      <select style="padding:5px 8px;font-size:12px;border:1px solid var(--line);border-radius:6px;background:#fff" onchange="App.logOpt('orden',this.value)" title="Orden de la hoja de ruta">
        <option value="prioridad" ${LOG.orden === 'prioridad' ? 'selected' : ''}>Orden: Prioridad crítica</option>
        <option value="zona_cp" ${LOG.orden === 'zona_cp' ? 'selected' : ''}>Orden: Zona + CP + Domicilio (ruta)</option>
        <option value="fecha" ${LOG.orden === 'fecha' ? 'selected' : ''}>Orden: Fecha máx. (col. R)</option>
      </select>
      <input type="search" id="logSearch" placeholder="Filtrar domicilio, empleador, CP…" value="${esc(LOG.q)}" style="padding:5px 9px;font-size:12px;border:1px solid var(--line);border-radius:6px;min-width:190px;background:#fff" oninput="App.logBuscar(this.value)">
      ${haySel ? '<button type="button" class="btn sec sm" onclick="App.logLimpiar()">Limpiar</button>' : ''}
      <button type="button" class="btn sm" onclick="App.exportarRutaCSV()">⬇ Exportar Hoja de Ruta</button>
    </div>`;

    h += `<div class="tw"><div style="overflow:auto;max-height:58vh"><table class="grid-op"><thead><tr>
      <th>Ámbito</th><th>Depto / Localidad</th><th>Domicilio</th><th>CUIT</th><th>Empleador</th><th>Estab. (M)</th><th>Etapa</th><th>Tareas</th>
      <th title="Observaciones y alerta de visita potencialmente fallida">Obs. / Riesgo</th><th title="Fecha máxima según Columna R de la planilla">Fecha máx. (R)</th><th title="Fecha programada cargada por el preventor">F. programada</th><th>Estado</th><th>Acción</th>
    </tr></thead><tbody>`;
    sl.forEach(v => {
      const tareasTxt = C.formatearTareas(v.tareas);
      const ambTxt = C.normAmbito(v.ambito || v.provincia);
      const zonaTxt = C.zonaVisita(v);
      const fechaCelda = C.aDMY(v.fechaMax) + (v.vencida ? ' <span class="pill p-bad">Vencida</span>' : '');
      h += `<tr class="${v.vencida ? 'is-venc' : ''}" data-id="${esc(v.id)}" onclick="App.abrir(this.dataset.id)">
        <td>${esc(ambTxt)}</td>
        <td class="clip" style="max-width:125px" title="${esc(zonaTxt)}">${esc(zonaTxt)}</td>
        <td class="clip" style="max-width:165px" title="${esc(v.domicilio)}">${esc(v.domicilio)}</td>
        <td>${esc(v.cuit)}</td>
        <td class="clip${v.textoObs ? ' obs-trig' : ''}" ${v.textoObs ? `data-obs-id="${esc(v.id)}"` : `title="${esc(v.empleador)}"`} style="max-width:170px">${esc(v.empleador)}</td>
        <td>${esc(v.nroEstab)}</td>
        <td>${esc(v.planificacion)}</td>
        <td class="clip" style="max-width:205px" title="${esc(tareasTxt)}">${esc(tareasTxt)}</td>
        <td>${badgeObsHTML(v)}</td>
        <td class="${v.vencida ? 'venc' : ''}">${fechaCelda}</td>
        <td>${C.aDMY(v.fechaAgendada)}</td>
        <td>${pillEstado(v.estado, v.vencida)}</td>
        <td><button type="button" class="btn sec sm" data-id="${esc(v.id)}" onclick="event.stopPropagation();App.abrir(this.dataset.id)">📅 Programar</button></td>
      </tr>`;
    });
    if (!sl.length) h += '<tr><td colspan="13" class="note" style="padding:20px;text-align:center">Sin visitas para esta selección.</td></tr>';
    h += `</tbody></table></div><div class="pager"><button type="button" class="btn sec sm" onclick="App.logPag(-1)">‹</button> Página ${LOG.pagina} de ${pags} <button type="button" class="btn sec sm" onclick="App.logPag(1)">›</button></div></div>`;
    $('main').innerHTML = h;
  }

  function exportarRutaCSV() {
    const lista = filtrarLogisticaLista();
    const cols = [
      ['ambitoNorm', 'Ambito'], ['zonaNorm', 'Depto / Localidad'], ['cp', 'CP'], ['domicilio', 'Domicilio'],
      ['cuit', 'CUIT'], ['empleador', 'Empleador'], ['nroEstab', 'Estab (M)'], ['establecimiento', 'Establecimiento'],
      ['planificacion', 'Etapa'], ['tareas', 'Tareas'], ['fechaMax', 'Fecha Maxima (Col R)'], ['vencida', 'Vencida'],
      ['fechaAgendada', 'Fecha Programada (Preventor)'], ['estado', 'Estado'],
      ['riesgoTxt', 'Potencialmente Fallida'], ['obsTodo', 'Observaciones']
    ];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '\ufeff' + cols.map(c => q(c[1])).join(',') + '\n' + lista.map(v => cols.map(([k]) => {
      if (k === 'ambitoNorm') return q(C.normAmbito(v.ambito || v.provincia));
      if (k === 'zonaNorm') return q(C.zonaVisita(v));
      if (k === 'vencida') return q(v.vencida ? 'Si' : 'No');
      if (k === 'riesgoTxt') return q(v.riesgoFallida ? ('Si (' + v.riesgoFallida.nivel + ': ' + v.riesgoFallida.motivo + ')') : 'No');
      if (k === 'obsTodo') return q(v.textoObs || '');
      if (k === 'fechaMax' || k === 'fechaAgendada') return q(C.aDMY(v[k]));
      return q(v[k]);
    }).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'hoja_de_ruta_' + (LOG.etiqueta || 'general') + '_' + C.hoyISO() + '.csv';
    a.click();
  }

  /* ---------- 4. GRILLAS OPERATIVAS DE VISITAS ---------- */
  const META_VISTA = {
    sin_agendar: ['Sin agendar', 'Visitas sin fecha programada o fallidas pendientes de reprogramar.'],
    agendadas: ['Agendadas', 'Visitas con fecha programada por preventor, aún sin resultado cargado.'],
    realizadas: ['Realizadas', 'Todas las visitas realizadas (ciclo vigente + Sep–Oct sin doble conteo). Solo suman al objetivo las que tienen PDF.'],
    vencidas: ['Vencidas (col. R)', 'Visitas abiertas cuya fecha máxima (columna R) ya fue superada.'],
    pot_fallidas: ['Potencialmente fallidas', 'Visitas abiertas con alertas en sus observaciones (cerrado, fallecido, sin actividad AFIP/pública o domicilio dudoso).'],
    todas: ['Padrón total', 'Asignación completa de trabajo (presente, pasada y futura): vigentes, originales en cursiva y bajas en rojo.'],
    pendientes: ['Pendientes', 'Visitas aún no cerradas con documento PDF.'],
    revisar: ['Errores / A revisar', 'Posibles duplicadas por fecha o tareas repetidas entre año anterior y actual.']
  };

  function subtabsVistaHTML(baseRows) {
    if (F.etiqueta) return '';
    if (vista === 'pot_fallidas') {
      const nA = baseRows.filter(v => v.riesgoFallida && v.riesgoFallida.nivel === 'alto').length;
      const nM = baseRows.filter(v => v.riesgoFallida && v.riesgoFallida.nivel === 'medio').length;
      const defs = [
        ['', `Todas (${fmt(baseRows.length)})`],
        ['alto', `Riesgo alto (${fmt(nA)})`],
        ['medio', `Riesgo medio (${fmt(nM)})`]
      ];
      return `<div class="seg">${defs.map(([k, l]) => `<button type="button" class="${F.sub === k ? 'on' : ''}" onclick="App.f('sub','${k}')">${l}</button>`).join('')}</div>`;
    }
    if (vista === 'realizadas') {
      const c = contarEstados([], baseRows);
      const defs = [
        ['', `Con PDF (${fmt(c.Re)})`],
        ['ef', `Efectivas c/PDF (${fmt(c.ef)})`],
        ['fa', `Fallidas c/PDF (${fmt(c.fa)})`]
      ];
      if (c.sd) defs.push(['sd', `Sin PDF (${fmt(c.sd)})`], ['all', `Todas (${fmt(c.ReTodas)})`]);
      return `<div class="seg">${defs.map(([k, l]) => `<button type="button" class="${F.sub === k ? 'on' : ''}" onclick="App.f('sub','${k}')">${l}</button>`).join('')}</div>`;
    }
    const c = contarEstados(baseRows);
    let defs = null;
    if (vista === 'sin_agendar') {
      defs = [['', `Todas (${fmt(c.S)})`], ['venc', `Vencidas col. R (${fmt(c.sinV)})`], ['plazo', `En plazo (${fmt(c.sin)})`]];
      if (c.reprog) defs.push(['reprog', `A reprogramar (${fmt(c.reprog)})`]);
    } else if (vista === 'agendadas') {
      defs = [['', `Todas (${fmt(c.A)})`], ['venc', `Vencidas (${fmt(c.agV)})`], ['plazo', `En término (${fmt(c.ag)})`]];
    } else if (vista === 'vencidas') {
      const nSdV = baseRows.filter(v => esSinDoc(v) && v.vencida).length;
      defs = [['', `Todas (${fmt(c.V)})`], ['sin', `Sin agendar (${fmt(c.sinV)})`], ['ag', `Agendadas (${fmt(c.agV)})`]];
      if (nSdV) defs.push(['sd', `Sin PDF (${fmt(nSdV)})`]);
    }
    if (!defs) return '';
    return `<div class="seg">${defs.map(([k, l]) => `<button type="button" class="${F.sub === k ? 'on' : ''}" onclick="App.f('sub','${k}')">${l}</button>`).join('')}</div>`;
  }

  function botonesABMHTML(sc, totalMostrado) {
    const origOn = !F.abmSolo && mostrarOrigEnVista(vista);
    const bajasOn = !F.abmSolo && mostrarBajasEnVista(vista);
    const soloAltas = F.abmSolo === 'altas';
    const soloMod = F.abmSolo === 'modif';
    const soloBajas = F.abmSolo === 'bajas';
    const totConTodo = sc.vig.length + sc.origs.length + sc.bajas.length;
    const mesesDisp = mesesABMDisponibles();
    const selMeses = F.abmMeses || [];
    return `<div class="abm-bar">
      <span class="abm-lbl">Listado:</span>
      <button type="button" class="abm-btn ${!F.abmSolo ? 'on' : ''}" onclick="App.togAbm('activas')" title="Mostrar listado completo de visitas activas (en Sin agendar excluye bajas y originales por defecto)">
        ${!F.abmSolo ? '✓ ' : ''}Activas <span class="cnt">${fmt(sc.vig.length)}</span>
      </button>
      <button type="button" class="abm-btn ${origOn ? 'on' : (sc.origs.length ? '' : 'dis')}" onclick="App.togAbm('orig')" title="Sumar o quitar versiones originales en cursiva (y/o al listado, intercaladas)">
        ${origOn ? '✓ ' : '+ '}Orig. cursiva <span class="cnt">${fmt(sc.origs.length)}</span>
      </button>
      <button type="button" class="abm-btn ${bajasOn ? 'on-bad' : (sc.bajas.length ? '' : 'dis')}" onclick="App.togAbm('bajas')" title="Sumar o quitar bajas en rojo (y/o al listado)">
        ${bajasOn ? '✓ ' : '+ '}Bajas rojo <span class="cnt">${fmt(sc.bajas.length)}</span>
      </button>
      <span class="abm-sep"></span>
      <span class="abm-lbl">Ver solo:</span>
      <button type="button" class="abm-btn ${soloAltas ? 'on-ok' : (sc.altasVigs.length ? '' : 'dis')}" onclick="App.togAbm('solo_altas')" title="Ver únicamente las altas nuevas del mes o meses elegidos">
        ✔ Solo altas <span class="cnt">${fmt(sc.altasVigs.length)}</span>
      </button>
      <button type="button" class="abm-btn ${soloMod ? 'on-chg' : (sc.paresMod ? '' : 'dis')}" onclick="App.togAbm('solo_modif')" title="Ver únicamente las modificadas (duplicadas: original en cursiva intercalada con modificada)">
        ⇄ Solo modificadas (orig. + modif.) <span class="cnt">${fmt(sc.paresMod)}</span>
      </button>
      <button type="button" class="abm-btn ${soloBajas ? 'on-bad' : (sc.bajas.length ? '' : 'dis')}" onclick="App.togAbm('solo_bajas')" title="Ver únicamente las bajas en rojo del mes o meses elegidos">
        ✖ Solo bajas <span class="cnt">${fmt(sc.bajas.length)}</span>
      </button>
      <span style="margin-left:auto" class="note">Mostrando <b>${fmt(totalMostrado)}</b>${totConTodo !== totalMostrado ? ` de ${fmt(totConTodo)} c/orig. y bajas` : ' visitas'}</span>
      ${mesesDisp.length ? `<div class="abm-meses">
        <span class="abm-lbl">Mes ABM:</span>
        ${mesesDisp.map(ym => `<span class="chk ${selMeses.indexOf(ym) >= 0 ? 'on' : ''}" onclick="App.togAbmMes('${esc(ym)}')"><i></i>${esc(C.labelMes(ym))}</span>`).join('')}
        ${selMeses.length ? '<button type="button" class="clear-lnk" onclick="App.limpiarAbmMeses()">todos los meses</button>' : '<span class="note">(todos los meses)</span>'}
      </div>` : ''}
    </div>`;
  }

  function renderLista() {
    destruirCharts();
    const scABM = scopeABMVista(vista);
    const baseVista = baseListaSinSub();
    const lista = filtrar();
    const total = lista.length, pags = Math.max(1, Math.ceil(total / PAGE));
    if (pagina > pags) pagina = pags;
    const sl = lista.slice((pagina - 1) * PAGE, pagina * PAGE);

    const meses = Array.from(new Set(baseVisitas().map(v => C.mesDe(v.fechaMax)).filter(Boolean))).sort();
    const nVenc = baseVista.filter(v => v.catVenc === 'vencida').length;
    const nMesAct = baseVista.filter(v => v.catVenc === 'mes_actual').length;
    const nOtroMes = baseVista.filter(v => v.catVenc === 'otro_mes').length;
    const tareasCat = C.catalogoTareas(baseVista);
    const tareaOpts = tareasCat.map(t => `<option value="${esc(t.key)}" ${F.tarea === t.key ? 'selected' : ''}>${esc(t.label)} (${t.total})</option>`).join('') +
      (F.tarea && !tareasCat.some(t => t.key === F.tarea) ? `<option value="${esc(F.tarea)}" selected>${esc(F.tarea)} (0)</option>` : '');

    const etObj = F.etiqueta ? C.ETIQUETAS_LOGISTICA.find(x => x.id === F.etiqueta) : null;
    const [tit, desc] = etObj ? [etObj.label, 'Prioridad crítica seleccionada desde Resumen.'] : (META_VISTA[vista] || ['Visitas', '']);
    const hayFiltrosLocales = !!(F.sub || F.etiqueta || F.tarea || F.venc || F.mes || F.estado || F.cruceOct || F.errTipo || F.localidad || F.abmSolo || (F.abmMeses && F.abmMeses.length));

    let ambOptsSin = '', locOptsSin = '';
    if (vista === 'sin_agendar') {
      const ambsMap = {};
      baseGlobal(true).filter(esSinAgendar).forEach(v => {
        const a = C.normAmbito(v.ambito || v.provincia);
        if (a) ambsMap[a] = (ambsMap[a] || 0) + 1;
      });
      ambOptsSin = Object.keys(ambsMap).sort().map(a => `<option value="${esc(a)}" ${F.ambito === a ? 'selected' : ''}>${esc(a)} (${ambsMap[a]})</option>`).join('');

      const locsMap = {};
      baseVista.forEach(v => {
        const z = C.zonaVisita(v);
        if (z) locsMap[z] = (locsMap[z] || 0) + 1;
      });
      locOptsSin = Object.keys(locsMap).sort().map(z => `<option value="${esc(z)}" ${F.localidad === z ? 'selected' : ''}>${esc(z)} (${locsMap[z]})</option>`).join('');
    }

    let h = `<div class="page-head"><div><h1>${esc(tit)}</h1><div class="sub">${esc(desc)}</div></div></div>`;
    h += barraFiltrosGlobalHTML(total);
    h += botonesABMHTML(scABM, total);

    if (etObj) {
      h += `<div class="info-box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
        <span>Filtro de prioridad activa: <b>${esc(etObj.label)}</b> (${fmt(total)} visitas)</span>
        <button type="button" class="btn sec sm" onclick="App.f('etiqueta','')">Quitar prioridad</button>
      </div>`;
    }

    h += `<div class="filters">
      ${subtabsVistaHTML(baseVista)}
      ${vista === 'sin_agendar' ? `<select class="${F.ambito ? 'act' : ''}" onchange="App.setAmbito(this.value)" title="Filtrar por ámbito">
        <option value="">Ámbito: todos</option>
        ${ambOptsSin}
      </select>
      <select class="${F.localidad ? 'act' : ''}" onchange="App.f('localidad',this.value)" title="Filtrar por localidad / departamento">
        <option value="">Localidad: todas</option>
        ${locOptsSin}
      </select>` : ''}
      <select class="${F.tarea ? 'act' : ''}" onchange="App.f('tarea',this.value)" title="Filtrar por tarea (columna Q)">
        <option value="">Tarea: todas</option>
        ${tareaOpts}
      </select>
      ${(vista === 'todas' || vista === 'revisar' || vista === 'pendientes') ? `<select class="${F.venc ? 'act' : ''}" onchange="App.f('venc',this.value)" title="Vencimiento según Fecha máxima (columna R)">
        <option value="">Vencimiento (col. R): todos</option>
        <option value="vencida" ${F.venc === 'vencida' ? 'selected' : ''}>Vencidas (${nVenc})</option>
        <option value="mes_actual" ${F.venc === 'mes_actual' ? 'selected' : ''}>Vencen mes actual (${nMesAct})</option>
        <option value="otro_mes" ${F.venc === 'otro_mes' ? 'selected' : ''}>Vencen otro mes (${nOtroMes})</option>
      </select>` : ''}
      <select class="${F.mes ? 'act' : ''}" onchange="App.f('mes',this.value)">${opts(meses, F.mes, 'Mes fecha máx.: todos')}</select>
      ${vista === 'todas' ? `<select class="${F.estado ? 'act' : ''}" onchange="App.f('estado',this.value)">${opts(Object.values(E), F.estado, 'Estado: todos')}</select>` : ''}
      <select class="${F.cruceOct ? 'act' : ''}" onchange="App.f('cruceOct',this.value)">
        <option value="">Cruce PDF Oct: todos</option>
        <option value="con" ${F.cruceOct === 'con' ? 'selected' : ''}>Con PDF de Oct (todos)</option>
        <option value="Efectiva" ${F.cruceOct === 'Efectiva' ? 'selected' : ''}>PDF Oct: Efectiva</option>
        <option value="Fallida" ${F.cruceOct === 'Fallida' ? 'selected' : ''}>PDF Oct: Fallida</option>
      </select>
      ${vista === 'revisar' ? `<select class="${F.errTipo ? 'act' : ''}" onchange="App.f('errTipo',this.value)">
        <option value="">Tipo de error: todos</option>
        <option value="misma_tarea_anios" ${F.errTipo === 'misma_tarea_anios' ? 'selected' : ''}>Misma tarea año ant. y actual (${baseVista.filter(v => v.errores && v.errores.indexOf('misma_tarea_anios') >= 0).length})</option>
        <option value="duplicada_fecha" ${F.errTipo === 'duplicada_fecha' ? 'selected' : ''}>Duplicada otra fecha (${baseVista.filter(v => v.errores && v.errores.indexOf('duplicada_fecha') >= 0).length})</option>
      </select>` : ''}
      ${hayFiltrosLocales ? '<button type="button" class="btn sec sm" onclick="App.limpiarFiltros()">Limpiar subfiltros</button>' : ''}
      <button type="button" class="btn sec sm" style="margin-left:auto" onclick="App.exportar()">⬇ Exportar CSV</button>
    </div>`;

    h += `<div class="tw"><div style="overflow:auto;max-height:70vh"><table class="grid-op"><thead><tr>
      <th>Universo</th><th>Prioridad</th><th>CUIT</th><th>Empleador</th><th>Estab. (M)</th><th>Ámbito / Localidad</th><th>Tareas</th>
      <th title="Observaciones y alerta de visita potencialmente fallida">Obs. / Riesgo</th><th title="Fecha máxima según Columna R de la planilla">Fecha máx. (R)</th><th title="Fecha programada cargada por el preventor">F. programada</th><th title="Fecha en que se realizó efectivamente la visita">Fecha real</th><th>Estado</th><th>Acción</th>
    </tr></thead><tbody>`;

    sl.forEach(v => {
      const tareasTxt = C.formatearTareas(v.tareas);
      const estabTxt = v.establecimiento ? `${v.nroEstab || '–'} · ${v.establecimiento}` : (v.nroEstab || '–');
      const ambTxt = (v.esHistorico || v.esBajaABM) ? (v.ambito || '–') : C.normAmbito(v.ambito || v.provincia);
      const zonaTxt = (v.esHistorico || v.esBajaABM) ? (v.localidad ? C.zonaVisita(v) : '') : C.zonaVisita(v);
      const locTxt = zonaTxt ? `${ambTxt} / ${zonaTxt}` : ambTxt;
      const cruceTag = v.cruceOct ? ` <a href="${esc(v.cruceOct.url)}" target="_blank" onclick="event.stopPropagation()" class="pill ${v.cruceOct.resultado === 'Efectiva' ? 'p-ok' : 'p-bad'}" title="PDF cargado en Octubre (${esc(v.cruceOct.fecha)} · ${esc(v.cruceOct.tarea)})">PDF Oct: ${v.cruceOct.resultado} ↗</a>` : '';
      const esAnios = v.errores && v.errores.indexOf('misma_tarea_anios') >= 0;
      const errTag = esAnios
        ? `<span class="pill p-bad" title="Misma tarea repetida entre año anterior y actual: ${esc((v.tareasRepetidasAnio || []).join(', '))}">🔁 Año ant./act.</span> `
        : (v.revisarDuplicada ? '<span class="pill p-warn" title="Misma tarea y establecimiento con fecha distinta">⚠ Duplicada</span> ' : '');
      const abmTag = v.esOriginalABM
        ? `<span class="pill p-sin" title="Versión original anterior al cambio ABM (por si el preventor ya la realizó)">Original</span> `
        : ((!v.esBajaABM && v.ultimoABM) ? badgeNovedadABM(v.ultimoABM) + ' ' : '');
      const fechaCelda = (v.fechaMax ? C.aDMY(v.fechaMax) : '–') + (v.vencida ? ' <span class="pill p-bad">Vencida</span>' : '');
      const rowCls = v.esBajaABM ? 'is-baja' : (v.esOriginalABM ? 'is-orig' : (v.vencida ? 'is-venc' : ''));
      const btnAccion = v.esBajaABM
        ? `<button type="button" class="btn sec sm" data-id="${esc(v.id)}" onclick="event.stopPropagation();App.abrir(this.dataset.id)">📋 Ver baja</button>`
        : `<button type="button" class="btn sec sm" data-id="${esc(v.id)}" onclick="event.stopPropagation();App.abrir(this.dataset.id)">📄 PDF</button>`;
      h += `<tr class="${rowCls}" data-id="${esc(v.id)}" onclick="App.abrir(this.dataset.id)">
        <td class="${v.cohorte === 'Emergente' ? 'tE' : 'tR'}">${v.cohorte}</td>
        <td>${esc(v.planificacion)}</td>
        <td>${esc(v.cuit)}</td>
        <td class="clip${v.textoObs ? ' obs-trig' : ''}" ${v.textoObs ? `data-obs-id="${esc(v.id)}"` : `title="${esc(v.empleador)}"`} style="max-width:180px">${esc(v.empleador)}</td>
        <td class="clip" style="max-width:130px" title="${esc(estabTxt)}">${esc(estabTxt)}</td>
        <td class="clip" style="max-width:145px" title="${esc(locTxt)}">${esc(ambTxt)}${zonaTxt ? ` <span class="note">/ ${esc(zonaTxt)}</span>` : ''}</td>
        <td class="clip" style="max-width:240px" title="${esc(tareasTxt)}">${abmTag}${errTag}${cruceTag ? cruceTag + ' ' : ''}${esc(tareasTxt)}</td>
        <td>${v.esBajaABM ? `<span class="note">Baja ${esc((v.ultimoABM && v.ultimoABM.fechaABM || '').slice(0, 10))}</span>` : badgeObsHTML(v)}</td>
        <td class="${v.vencida ? 'venc' : ''}">${fechaCelda}</td>
        <td>${C.aDMY(v.fechaAgendada) || '–'}</td>
        <td>${C.aDMY(v.fechaReal) || '–'}</td>
        <td>${pillEstado(v.estado, v.vencida)}</td>
        <td>${btnAccion}</td>
      </tr>`;
    });
    if (!sl.length) h += '<tr><td colspan="13" class="note" style="padding:24px;text-align:center">Sin visitas para los filtros actuales.</td></tr>';
    h += `</tbody></table></div><div class="pager"><span style="margin-right:auto">${fmt(total)} visita(s)</span><button type="button" class="btn sec sm" onclick="App.pag(-1)">‹</button> Página ${pagina} de ${pags} <button type="button" class="btn sec sm" onclick="App.pag(1)">›</button></div></div>`;
    $('main').innerHTML = h;
  }

  /* ---------- VISTAS OPERATIVAS V6 (Meta 2.400, Asignar, Subir, Realizadas, Preventores) ---------- */
  function m24EsperadoAl(iso) {
    const dt = s => new Date(s + 'T00:00:00');
    const d = dt(iso);
    let tot = 0;
    M24_MESES.forEach(([m]) => {
      const ini = dt(m + '-01'), fin = new Date(ini.getFullYear(), ini.getMonth() + 1, 0);
      if (d >= fin) tot += M24_MES;
      else if (d >= ini) tot += M24_MES * (d.getDate() / fin.getDate());
    });
    return tot;
  }

  function renderMeta2400() {
    destruirCharts();
    const hoy = C.hoyISO();
    const DAY = 86400000;
    const dt = s => new Date(s + 'T00:00:00');
    const enRango = f => !!(f && f >= M24_INI && f <= M24_FIN);

    const hechasMap = {};
    VISITAS_TODAS.forEach(v => { if (esMetaHecha(v)) hechasMap[v.id] = v; });
    const listaUniv = VISITAS.slice();
    Object.keys(hechasMap).forEach(id => {
      if (!listaUniv.some(x => x.id === id)) listaUniv.push(hechasMap[id]);
    });
    const futuras = VISITAS_TODAS.filter(v => C.esMayo2027OAdelante(v) && !esMetaHecha(v)).length;

    const r = { por: 0, asig: 0, prog: 0, real: 0, ef: 0, fa: 0, mes: {} };
    const fechasReal = [];
    M24_MESES.forEach(([m]) => { r.mes[m] = { prog: 0, real: 0 }; });

    listaUniv.forEach(v => {
      if (v.cuentaObjetivo && v.fechaReal && v.fechaReal < M24_INI) return; // cerrada antes del período
      const hecha = !!hechasMap[v.id];
      const agendas = (v.intentos || []).filter(i => enRango(i.fechaAgendada));
      r.por++;
      if (prevIdDe(v) || hecha) r.asig++;
      if (hecha || agendas.length) r.prog++;
      agendas.forEach(i => { const m = i.fechaAgendada.slice(0, 7); if (r.mes[m]) r.mes[m].prog++; });
      if (hecha) {
        r.real++;
        if (v.resultadoActual === 'Efectiva') r.ef++; else r.fa++;
        const m = v.fechaReal.slice(0, 7);
        if (r.mes[m]) r.mes[m].real++;
        fechasReal.push(v.fechaReal);
      }
    });

    const pctMeta = r.real / M24_META * 100;
    const diasTot = Math.round((dt(M24_FIN) - dt(M24_INI)) / DAY) + 1;
    const diasPas = Math.min(diasTot, Math.max(0, Math.round((dt(hoy) - dt(M24_INI)) / DAY) + 1));
    const diasRest = Math.max(0, diasTot - diasPas);
    const faltan = Math.max(0, M24_META - r.real);
    const esperado = m24EsperadoAl(hoy);
    const semRest = diasRest / 7;
    const dif = r.real - esperado;
    const actualSem = diasPas > 0 ? r.real / (diasPas / 7) : 0;
    const stock = r.por - r.real;
    const mesHoy = hoy.slice(0, 7);

    let tp = 0, tr = 0;
    const filasMes = M24_MESES.map(([m, lab]) => {
      const x = r.mes[m]; tp += x.prog; tr += x.real;
      const p = Math.min(100, x.real / M24_MES * 100);
      return `<tr style="cursor:default;${m === mesHoy ? 'background:#F0FDF4;font-weight:600' : ''}">
        <td>${lab}${m === mesHoy ? ' ◂ hoy' : ''}</td>
        <td class="num">${M24_MES}</td><td class="num">${fmt(x.prog)}</td><td class="num">${fmt(x.real)}</td>
        <td><div class="m24-mini"><i style="width:${p}%"></i></div></td></tr>`;
    }).join('');

    $('main').innerHTML = `
      <div class="page-head" style="margin-bottom:14px">
        <div><h1>Meta 2.400 visitas</h1><div class="sub">Del <b>01/12/2026</b> al <b>30/04/2027</b> · Cuenta toda visita <b>realizada con PDF</b> (efectiva o fallida) cuya fecha real caiga en el período.</div></div>
        <label class="cut-rail" style="color:var(--mut);font-size:12.5px"><input type="checkbox" ${F.excluirMay27 ? 'checked' : ''} onchange="App.toggleMay27(this.checked)"> Excluir vencimiento ≥ mayo 2027${futuras ? ` (${fmt(futuras)})` : ''}</label>
      </div>
      <div class="panel" style="margin-bottom:16px">
        <div class="m24-hero">
          <div>
            <h3 style="margin-bottom:2px">¿Cuánto llevamos?</h3>
            <div class="note" style="margin-bottom:12px">Realizadas con PDF desde el 01/12 sobre la meta fija de 2.400</div>
            <div class="m24-big">${fmt(r.real)} <small>/ 2.400</small></div>
            <div class="m24-pct">${pctMeta.toFixed(1).replace('.', ',')}% de la meta · ${fmt(r.ef)} efectivas · ${fmt(r.fa)} fallidas</div>
            <div class="m24-bar">
              <div class="m24-fill" style="width:${Math.min(100, pctMeta)}%"></div>
              <div class="m24-mark" style="left:${Math.min(100, esperado / M24_META * 100)}%"><span>hoy deberíamos llevar ${fmt(esperado)}</span></div>
            </div>
            <div class="m24-scale"><span style="left:0">01/12</span><span style="left:20%">480</span><span style="left:40%">960</span><span style="left:60%">1.440</span><span style="left:80%">1.920</span><span style="left:100%">2.400</span></div>
            <div class="m24-status ${dif >= 0 ? 'ok' : 'bad'}">${dif >= 0 ? `✔ Adelantados ${fmt(dif)} visitas` : `⚠ Atrasados ${fmt(-dif)} visitas respecto del plan`}</div>
          </div>
          <div class="m24-kpis">
            <div class="m24-kpi"><div class="l">Faltan para la meta</div><div class="v">${fmt(faltan)}</div><div class="d">2.400 − realizadas</div></div>
            <div class="m24-kpi"><div class="l">Días que quedan</div><div class="v">${fmt(diasRest)}</div><div class="d">de ${diasTot} (${Math.round(diasPas / diasTot * 100)}% transcurrido)</div></div>
            <div class="m24-kpi"><div class="l">Ritmo necesario</div><div class="v">${semRest > 0 ? fmt(faltan / semRest) + ' / sem.' : '–'}</div><div class="d">${semRest > 0 ? `≈ ${fmt(faltan / diasRest * 30.4)}/mes · ${fmt(faltan / diasRest)}/día` : ''}</div></div>
            <div class="m24-kpi"><div class="l">Ritmo actual</div><div class="v ${actualSem >= (semRest > 0 ? faltan / semRest : 0) ? 'ok' : 'bad'}">${fmt(actualSem)} / sem.</div><div class="d">promedio semanal desde 01/12</div></div>
          </div>
        </div>
      </div>

      <div class="panel" style="margin-bottom:16px">
        <h3 style="margin-bottom:2px">¿Dónde está cada visita?</h3>
        <div class="note" style="margin-bottom:14px">El embudo es acumulado: cada paso incluye a los siguientes. Tocá cualquier paso para ir directo a esas visitas.</div>
        <div class="m24-funnel">
          <div class="m24-step st1" onclick="App.irMetaPaso('sin_asignar')"><div class="n">1 · POR HACER</div><div class="v">${fmt(r.por)}</div><div class="t">visitas del padrón para hacer desde el 01/12</div></div>
          <div class="m24-step st2" onclick="App.irMetaPaso('sin_programar')"><div class="n">2 · ASIGNADAS</div><div class="v">${fmt(r.asig)}</div><div class="t">con preventor asignado en la app</div></div>
          <div class="m24-step st3" onclick="App.irMetaPaso('subir')"><div class="n">3 · PROGRAMADAS</div><div class="v">${fmt(r.prog)}</div><div class="t">con fecha programada desde el 01/12</div></div>
          <div class="m24-step st4" onclick="App.irMetaPaso('realizadas')"><div class="n">4 · REALIZADAS c/PDF</div><div class="v">${fmt(r.real)}</div><div class="t">${fmt(r.ef)} efectivas · ${fmt(r.fa)} fallidas</div></div>
        </div>
        <div class="m24-stuck">
          <div class="c1">Sin preventor asignado<br><b>${fmt(r.por - r.asig)}</b></div>
          <div class="c2">Asignadas, falta programar<br><b>${fmt(r.asig - r.prog)}</b></div>
          <div class="c3">Programadas, falta el PDF<br><b>${fmt(r.prog - r.real)}</b></div>
          <div class="c4">Ya suman a la meta<br><b>${fmt(r.real)}</b></div>
        </div>
        ${stock < faltan ? `<div class="m24-note"><b>Ojo:</b> hoy el padrón tiene <b>${fmt(stock)}</b> visitas pendientes y faltan <b>${fmt(faltan)}</b> para la meta. Aunque se hagan todas, faltarían <b>${fmt(faltan - stock)}</b>, que tienen que entrar como altas nuevas.</div>` : ''}
        ${!PREVENTORES.length ? `<div class="m24-note info">Todavía no hay preventores cargados en la app. Podés darlos de alta en <span class="op-link" onclick="App.ir('preventores')">Más ▾ → Preventores (ABM)</span>.</div>` : ''}
      </div>

      <div class="m24-grid2">
        <div class="panel">
          <h3>Mes a mes <span class="note">Meta pareja: 480/mes</span></h3>
          <div style="height:280px"><canvas id="chM24Mes"></canvas></div>
          <div class="m24-legend"><span style="--c:#F59E0B">Programadas</span><span style="--c:#16A34A">Realizadas c/PDF</span><span style="--c:#17202A">Meta 480/mes</span></div>
        </div>
        <div class="panel">
          <h3>Detalle mensual</h3>
          <table><thead><tr><th>Mes</th><th class="num">Meta</th><th class="num">Progr.</th><th class="num">Realiz.</th><th>Avance</th></tr></thead>
          <tbody>${filasMes}</tbody>
          <tfoot><tr style="font-weight:700"><td>Total</td><td class="num">${fmt(M24_META)}</td><td class="num">${fmt(tp)}</td><td class="num">${fmt(tr)}</td><td>${(tr / M24_META * 100).toFixed(1).replace('.', ',')}%</td></tr></tfoot></table>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin-bottom:2px">¿Vamos llegando?</h3>
        <div class="note" style="margin-bottom:10px">Acumulado de realizadas c/PDF contra el ritmo necesario para llegar a 2.400 el 30/04.</div>
        <div style="height:260px"><canvas id="chM24Acum"></canvas></div>
      </div>`;

    if (window.Chart) {
      chM24Mes = new Chart($('chM24Mes'), {
        data: {
          labels: M24_MESES.map(x => x[1]),
          datasets: [
            { type: 'line', label: 'Meta 480/mes', data: M24_MESES.map(() => M24_MES), borderColor: '#17202A', borderDash: [6, 4], pointRadius: 0, borderWidth: 2 },
            { type: 'bar', label: 'Programadas', data: M24_MESES.map(([m]) => r.mes[m].prog), backgroundColor: '#F59E0B', borderRadius: 6 },
            { type: 'bar', label: 'Realizadas c/PDF', data: M24_MESES.map(([m]) => r.mes[m].real), backgroundColor: '#16A34A', borderRadius: 6 }
          ]
        },
        options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, suggestedMax: 560 } } }
      });

      const pts = [], ideal = [], acumReal = [];
      for (let d = dt(M24_INI); d <= dt(M24_FIN); d = new Date(d.getTime() + 7 * DAY)) pts.push(d);
      if (pts[pts.length - 1] < dt(M24_FIN)) pts.push(dt(M24_FIN));
      const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      pts.forEach(d => {
        const s = iso(d);
        ideal.push(Math.round(m24EsperadoAl(s)));
        acumReal.push(s <= hoy ? fechasReal.filter(f => f <= s).length : null);
      });
      chM24Acum = new Chart($('chM24Acum'), {
        type: 'line',
        data: {
          labels: pts.map(d => d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })),
          datasets: [
            { label: 'Plan para llegar a 2.400', data: ideal, borderColor: '#94A3B8', borderDash: [6, 4], pointRadius: 0, fill: false, borderWidth: 2 },
            { label: 'Realizadas c/PDF (acumulado)', data: acumReal, borderColor: '#16A34A', backgroundColor: 'rgba(22,163,74,.12)', fill: true, borderWidth: 3, pointRadius: 3, spanGaps: false }
          ]
        },
        options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, max: 2400 } } }
      });
    }
  }

  function listaAsignarOp() {
    return VISITAS.filter(esAbiertaOp).filter(v => {
      const pid = prevIdDe(v);
      if (OP.sub === 'sin_asignar' && pid) return false;
      if (OP.sub === 'sin_programar' && (!pid || v.fechaAgendada)) return false;
      if (OP.sub === 'programadas' && !v.fechaAgendada) return false;
      if (OP.amb && C.normAmbito(v.ambito || v.provincia) !== OP.amb) return false;
      if (OP.loc && C.zonaVisita(v) !== OP.loc) return false;
      if (OP.etapa === 'venc' && !v.vencida) return false;
      if (OP.etapa && OP.etapa !== 'venc' && String(v.planificacion || '').indexOf(OP.etapa) !== 0) return false;
      if (OP.prev && pid !== OP.prev) return false;
      if (!coincideBusquedaGlobal(v)) return false;
      return true;
    }).sort((a, b) => (a.fechaMax || '9').localeCompare(b.fechaMax || '9'));
  }

  function renderAsignar() {
    destruirCharts();
    const ab = VISITAS.filter(esAbiertaOp);
    const n = {
      sin_asignar: ab.filter(v => !prevIdDe(v)).length,
      sin_programar: ab.filter(v => prevIdDe(v) && !v.fechaAgendada).length,
      programadas: ab.filter(v => !!v.fechaAgendada).length,
      todas: ab.length
    };
    const lista = listaAsignarOp();
    const PP = 50, pags = Math.max(1, Math.ceil(lista.length / PP));
    OP.pag = Math.min(OP.pag, pags);
    const sl = lista.slice((OP.pag - 1) * PP, OP.pag * PP);
    const ambs = Array.from(new Set(ab.map(v => C.normAmbito(v.ambito || v.provincia)).filter(Boolean))).sort();
    const locs = Array.from(new Set(ab.filter(v => !OP.amb || C.normAmbito(v.ambito || v.provincia) === OP.amb).map(v => C.zonaVisita(v)).filter(Boolean))).sort();
    const todasSel = sl.length > 0 && sl.every(v => OP.sel.has(v.id));

    $('main').innerHTML = `
      <div class="page-head" style="margin-bottom:10px">
        <div><h1>Asignar y programar</h1><div class="sub">Tildá varias visitas para asignarlas o programarlas en bloque, o tocá una fila para abrirla.</div></div>
        <button type="button" class="btn sec sm" onclick="App.ir('preventores')">👷 Preventores (${PREVENTORES.filter(p => p.activo !== false).length})</button>
      </div>
      <div class="op-chips">
        ${[['sin_asignar', '1 · Sin asignar'], ['sin_programar', '2 · Falta programar'], ['programadas', '3 · Programadas'], ['todas', 'Todas pendientes']]
          .map(([k, l]) => `<button type="button" class="op-chip ${OP.sub === k ? 'on' : ''}" onclick="App.opSub('${k}')">${l} <b>${fmt(n[k])}</b></button>`).join('')}
      </div>
      <div class="op-filters">
        <input type="search" id="opQ" placeholder="Buscar empresa, CUIT, localidad, domicilio…" value="${esc(F.q)}" oninput="App.opBuscar(this.value)">
        <select onchange="App.opF('amb',this.value)"><option value="">Todos los ámbitos</option>${ambs.map(a => `<option ${a === OP.amb ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <select onchange="App.opF('loc',this.value)"><option value="">Todas las localidades</option>${locs.map(a => `<option ${a === OP.loc ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <select onchange="App.opF('etapa',this.value)">
          <option value="">Etapa: todas</option>
          ${[['venc', 'Solo vencidas'], ['Urgente', 'Urgentes'], ['Etapa 1', 'Etapa 1 (31/01)'], ['Etapa 2', 'Etapa 2 (30/04)']].map(([k, l]) => `<option value="${k}" ${OP.etapa === k ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        ${OP.sub !== 'sin_asignar' ? `<select onchange="App.opF('prev',this.value)"><option value="">Todos los preventores</option>${opcionesPrevHTML(OP.prev, '')}</select>` : ''}
      </div>
      <div class="op-tw">
        <table class="op-tbl">
          <thead><tr>
            <th style="width:36px"><input type="checkbox" class="op-ck" ${todasSel ? 'checked' : ''} onchange="App.opSelAll(this.checked)" title="Seleccionar esta página"></th>
            <th>Empresa</th><th>Localidad</th><th>Tareas</th><th>Vence</th><th>Preventor</th><th>Programada</th><th>Estado</th>
          </tr></thead>
          <tbody>${sl.map(v => {
            const [et, cl] = etapaOp(v);
            const amb = C.normAmbito(v.ambito || v.provincia);
            const loc = C.zonaVisita(v);
            const tar = C.formatearTareas(v.tareas);
            const pid = prevIdDe(v);
            const alerta = (v.riesgoFallida || v.textoObs) ? `<span class="op-alert obs-trig" data-obs-id="${esc(v.id)}">!</span>` : '';
            return `<tr class="${OP.sel.has(v.id) ? 'op-sel' : ''}" onclick="App.abrir('${esc(v.id)}')">
              <td onclick="event.stopPropagation()"><input type="checkbox" class="op-ck" ${OP.sel.has(v.id) ? 'checked' : ''} onchange="App.opSel('${esc(v.id)}',this.checked)"></td>
              <td><div class="op-emp op-clip">${esc(v.empleador)}${alerta}</div><div class="op-mini">CUIT ${esc(v.cuit)} · Estab ${esc(v.nroEstab)}</div></td>
              <td class="op-clip" style="max-width:160px">${esc(loc || amb)}<div class="op-mini">${esc(amb)}</div></td>
              <td><div class="op-clip" style="max-width:215px" title="${esc(tar)}">${esc(tar)}</div></td>
              <td class="${v.vencida ? 'venc' : ''}">${C.aDMY(v.fechaMax)}${v.vencida ? '<div class="op-mini venc">vencida</div>' : ''}</td>
              <td>${pid ? esc(nomPrev(pid)) : '<span class="op-link">Asignar</span>'}</td>
              <td>${v.fechaAgendada ? C.aDMY(v.fechaAgendada) : (pid ? '<span class="op-link">Programar</span>' : '<span class="op-mini">—</span>')}</td>
              <td><span class="pill ${cl}">${et}</span></td>
            </tr>`;
          }).join('') || `<tr><td colspan="8" class="op-empty">No hay visitas con estos filtros.</td></tr>`}</tbody>
        </table>
        <div class="pager"><span style="margin-right:auto">${fmt(lista.length)} visita(s) · ordenadas por vencimiento</span>
          <button type="button" class="btn sec sm" onclick="App.opPag(-1)" ${OP.pag <= 1 ? 'disabled' : ''}>‹</button> Página ${OP.pag} de ${pags} <button type="button" class="btn sec sm" onclick="App.opPag(1)" ${OP.pag >= pags ? 'disabled' : ''}>›</button>
        </div>
      </div>`;
  }

  function renderActionbar() {
    const bar = $('abar');
    if (!bar) return;
    const n = OP.sel.size;
    const show = vista === 'asignar' && n > 0;
    bar.classList.toggle('show', show);
    if (!show) return;
    $('abN').textContent = n + (n === 1 ? ' seleccionada' : ' seleccionadas');
    const cur = $('abPrev').value;
    $('abPrev').innerHTML = opcionesPrevHTML(cur, '— no cambiar —');
    $('abFecha').min = C.hoyISO();
  }

  function renderSubir() {
    destruirCharts();
    const hoy = C.hoyISO();
    const finSem = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
    const progs = VISITAS.filter(v => esAbiertaOp(v) && v.fechaAgendada && coincideBusquedaGlobal(v))
      .sort((a, b) => a.fechaAgendada.localeCompare(b.fechaAgendada));
    const grupos = [
      ['Ya pasó la fecha: falta el PDF', progs.filter(v => v.fechaAgendada < hoy)],
      ['Hoy', progs.filter(v => v.fechaAgendada === hoy)],
      ['Próximos 7 días', progs.filter(v => v.fechaAgendada > hoy && v.fechaAgendada <= finSem)],
      ['Más adelante', progs.filter(v => v.fechaAgendada > finSem)]
    ].filter(g => g[1].length);
    const haySinProg = VISITAS.some(v => esAbiertaOp(v) && prevIdDe(v) && !v.fechaAgendada);

    $('main').innerHTML = `
      <div class="page-head" style="margin-bottom:12px">
        <div><h1>Subir PDFs</h1><div class="sub">Arrastrá varios PDFs juntos (OCR / Gemini IA detecta empresa, fecha y resultado y los sube a Drive), o subí de a uno desde la lista.</div></div>
      </div>
      <div class="panel" style="margin-bottom:16px">
        <div class="dropzone" id="opDropSubir" onclick="document.getElementById('inMasiva').click()">
          <strong style="font-size:15px;color:var(--teal)">⬆ Arrastrá los PDFs acá o hacé clic para elegirlos</strong>
          <div class="note" style="margin-top:4px">Abre la vista previa para revisar CUIT, N° Estab, fecha real y resultado antes de confirmar y guardar en Drive.</div>
        </div>
      </div>
      <div class="panel">
        <h3 style="margin-bottom:4px">Visitas programadas esperando PDF <span class="note">· ${fmt(progs.length)}</span></h3>
        ${grupos.map(([t, arr]) => `<div class="op-grp">${t} · ${arr.length}</div>
          <div class="op-tw" style="margin-bottom:10px"><table class="op-tbl"><tbody>${arr.map(v => `<tr onclick="App.abrir('${esc(v.id)}')">
            <td style="width:110px"><b>${C.aDMY(v.fechaAgendada)}</b></td>
            <td><div class="op-emp">${esc(v.empleador)}</div><div class="op-mini">${esc(C.zonaVisita(v) || C.normAmbito(v.ambito || v.provincia))} · ${esc(nomPrev(prevIdDe(v)) || 'sin preventor')}</div></td>
            <td class="op-clip" style="max-width:250px">${esc(C.formatearTareas(v.tareas))}</td>
            <td style="text-align:right;width:130px"><button type="button" class="btn sm" onclick="event.stopPropagation();App.abrir('${esc(v.id)}')">📄 Subir PDF</button></td>
          </tr>`).join('')}</tbody></table></div>`).join('')
          || `<div class="op-empty">No hay visitas programadas esperando PDF.<br>Programalas primero en <span class="op-link" onclick="App.irMetaPaso('${haySinProg ? 'sin_programar' : 'sin_asignar'}')">Asignar y programar</span>.</div>`}
      </div>`;

    const dz = $('opDropSubir');
    if (dz) {
      ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
      dz.addEventListener('drop', e => {
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) App.subirDrop(e.dataTransfer.files);
      });
    }
  }

  function listaRealizadasOp() {
    if (OP.rmes === 'hist') {
      const prev = VISITAS_TODAS.filter(v => v.cuentaObjetivo && !v.cerradaPorCruceOct && v.fechaReal && v.fechaReal < M24_INI);
      return prev.concat(HIST_VISITAS).filter(coincideBusquedaGlobal)
        .sort((a, b) => (b.fechaReal || '').localeCompare(a.fechaReal || ''));
    }
    return VISITAS_TODAS.filter(esMetaHecha)
      .filter(v => OP.rmes === 'periodo' || (v.fechaReal && v.fechaReal.slice(0, 7) === OP.rmes))
      .filter(coincideBusquedaGlobal)
      .sort((a, b) => (b.fechaReal || '').localeCompare(a.fechaReal || ''));
  }

  function renderRealizadasOp() {
    destruirCharts();
    const arr = listaRealizadasOp();
    const chips = [['periodo', 'Todo el período (Dic–Abr)'], ...M24_MESES, ['hist', 'Histórico (< 01/12)']];
    $('main').innerHTML = `
      <div class="page-head" style="margin-bottom:10px">
        <div><h1>Realizadas</h1><div class="sub">Visitas cerradas con PDF. Las de <b>Dic-26 a Abr-27</b> son las que suman a la meta de 2.400.</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn sm" onclick="App.abrirNota()">🖨️ Nota de Gestión</button>
          <button type="button" class="btn sec sm" onclick="App.exportarRealizadasOp()">⬇ Exportar CSV</button>
        </div>
      </div>
      <div class="op-chips">${chips.map(([k, l]) => `<button type="button" class="op-chip ${OP.rmes === k ? 'on' : ''}" onclick="App.opF('rmes','${k}')">${l}</button>`).join('')}</div>
      <div class="op-tw">
        <table class="op-tbl">
          <thead><tr><th>Fecha</th><th>Empresa</th><th>Preventor</th><th>Resultado</th><th>PDF</th></tr></thead>
          <tbody>${arr.map(v => {
            const u = C.ultimoIntento(v.intentos);
            const urlPdf = (u && u.adjunto) || v.adjuntoHist || (v.cruceOct && v.cruceOct.url) || '';
            const pid = prevIdDe(v);
            return `<tr onclick="App.abrir('${esc(v.id)}')">
              <td>${C.aDMY(v.fechaReal)}</td>
              <td><div class="op-emp">${esc(v.empleador)}</div><div class="op-mini">${esc(C.zonaVisita(v) || v.localidad || '')} · Estab ${esc(v.nroEstab)}</div></td>
              <td>${pid ? esc(nomPrev(pid)) : '<span class="op-mini">—</span>'}</td>
              <td><span class="pill ${v.resultadoActual === 'Efectiva' ? 'p-ok' : 'p-bad'}">${esc(v.resultadoActual || 'Cerrada')}</span></td>
              <td>${urlPdf ? `<a href="${esc(urlPdf)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Ver PDF ↗</a>` : '–'}</td>
            </tr>`;
          }).join('') || `<tr><td colspan="5" class="op-empty">Todavía no hay realizadas en este filtro.</td></tr>`}</tbody>
        </table>
      </div>`;
  }

  function exportarRealizadasOp() {
    const arr = listaRealizadasOp();
    const cols = [['fechaReal', 'Fecha Real'], ['cuit', 'CUIT'], ['empleador', 'Empleador'], ['nroEstab', 'Estab (M)'], ['localidad', 'Localidad'], ['preventorOp', 'Preventor'], ['resultadoActual', 'Resultado'], ['urlPdf', 'PDF']];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '\ufeff' + cols.map(c => q(c[1])).join(',') + '\n' + arr.map(v => {
      const u = C.ultimoIntento(v.intentos);
      const urlPdf = (u && u.adjunto) || v.adjuntoHist || (v.cruceOct && v.cruceOct.url) || '';
      return cols.map(([k]) => {
        if (k === 'preventorOp') return q(nomPrev(prevIdDe(v)));
        if (k === 'urlPdf') return q(urlPdf);
        return q(v[k]);
      }).join(',');
    }).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'realizadas_' + OP.rmes + '_' + C.hoyISO() + '.csv';
    a.click();
  }

  /* ---------- NOTA DE GESTIÓN POR PERÍODO (COLONIA SUIZA) ---------- */
  let NOTA_CACHE = [];

  function opcionesNotaActuales() {
    const sel = $('notaPeriodo') ? $('notaPeriodo').value : '';
    const esRango = sel === '__rango__';
    return {
      modo: esRango ? 'rango' : 'mes',
      ym: esRango ? '' : sel,
      desde: $('notaDesde') ? $('notaDesde').value : '',
      hasta: $('notaHasta') ? $('notaHasta').value : '',
      fechaISO: ($('notaFecha') && $('notaFecha').value) ? $('notaFecha').value : C.hoyISO(),
      incluirFirma: $('notaFirma') ? $('notaFirma').checked : true,
      textoPersonalizado: $('notaTexto') ? $('notaTexto').value : ''
    };
  }

  function abrirNota() {
    const N = window.SegNota;
    if (!N || !$('dlgNota')) return toast('Módulo de Nota de Gestión no disponible', true);
    NOTA_CACHE = N.recolectarVisitasConPdf(VISITAS_TODAS, HIST_VISITAS, C);
    const periodos = N.periodosDisponibles(NOTA_CACHE);
    const sel = $('notaPeriodo');
    sel.innerHTML = periodos.map(p =>
      `<option value="${esc(p.ym)}">${esc(p.label)} (${p.count} con PDF)</option>`
    ).join('') + '<option value="__rango__">Período personalizado (Desde / Hasta)…</option>';

    if (OP.rmes && /^\d{4}-\d{2}$/.test(OP.rmes) && periodos.some(p => p.ym === OP.rmes)) {
      sel.value = OP.rmes;
    } else if (periodos.length) {
      sel.value = periodos[0].ym;
    } else {
      sel.value = '__rango__';
    }
    if ($('notaFecha') && !$('notaFecha').value) $('notaFecha').value = C.hoyISO();
    if ($('notaDesde') && !$('notaDesde').value) $('notaDesde').value = C.hoyISO().slice(0, 8) + '01';
    if ($('notaHasta') && !$('notaHasta').value) $('notaHasta').value = C.hoyISO();
    actualizarVistaNota(false);
    $('dlgNota').showModal();
  }

  function actualizarVistaNota(mantenerTexto) {
    const N = window.SegNota;
    if (!N) return;
    const opts = opcionesNotaActuales();
    if ($('notaRangoWrap')) $('notaRangoWrap').style.display = opts.modo === 'rango' ? 'flex' : 'none';
    const items = N.filtrarPorPeriodo(NOTA_CACHE, opts);
    if (!mantenerTexto && $('notaTexto')) {
      $('notaTexto').value = N.generarTextoCuerpo(items, opts);
      opts.textoPersonalizado = $('notaTexto').value;
    }
    const m = N.calcularMetricas(items);
    if ($('notaKpis')) {
      $('notaKpis').innerHTML =
        `<span class="pill p-ag">Total con PDF: <b>${fmt(m.total)}</b></span>` +
        `<span class="pill p-ok">Efectivas: <b>${fmt(m.efectivas)}</b></span>` +
        `<span class="pill p-bad">Fallidas: <b>${fmt(m.fallidas)}</b></span>` +
        `<span class="pill p-sin">Siniestros AT/EP: <b>${fmt(m.totalSiniestros)}</b></span>`;
    }
    if ($('notaResumen')) {
      $('notaResumen').textContent = m.total
        ? `${fmt(m.total)} visitas con constancia PDF listas para imprimir (Hoja 1 vertical + tabla apaisada)`
        : 'No hay visitas con constancia PDF en este período';
    }
    if ($('btnImprimirNota')) $('btnImprimirNota').disabled = m.total === 0;
    const frame = $('notaPreview');
    if (frame) frame.srcdoc = N.generarHTML(items, Object.assign({}, opts, { paraImprimir: false }));
  }

  function restaurarTextoNota() {
    actualizarVistaNota(false);
  }

  function imprimirNota() {
    const N = window.SegNota;
    if (!N) return;
    const opts = opcionesNotaActuales();
    const items = N.filtrarPorPeriodo(NOTA_CACHE, opts);
    if (!items.length) return toast('No hay visitas con PDF en el período seleccionado', true);
    const htmlDoc = N.generarHTML(items, Object.assign({}, opts, { paraImprimir: true }));
    const w = window.open('', '_blank');
    if (!w) return toast('El navegador bloqueó la ventana de impresión. Permití pop-ups para imprimir.', true);
    w.document.open();
    w.document.write(htmlDoc);
    w.document.close();
  }

  function renderPreventores() {
    destruirCharts();
    const ab = VISITAS.filter(esAbiertaOp);
    const e = OP.editPrev ? PREVENTORES.find(p => p.id === OP.editPrev) : null;
    const cuenta = id => ({
      asig: ab.filter(v => prevIdDe(v) === id).length,
      prog: ab.filter(v => prevIdDe(v) === id && v.fechaAgendada).length,
      real: VISITAS_TODAS.filter(v => esMetaHecha(v) && prevIdDe(v) === id).length
    });
    $('main').innerHTML = `
      <div class="page-head" style="margin-bottom:12px">
        <div><h1>Preventores (ABM)</h1><div class="sub">Lista de preventores propios de la consultora para asignar visitas. Se guarda aparte y no modifica la planilla de IAPSER.</div></div>
      </div>
      <div class="panel" style="margin-bottom:16px">
        <h3 style="margin-bottom:8px">${e ? 'Editar preventor' : 'Agregar preventor'}</h3>
        <div class="op-filters" style="margin-bottom:0">
          <input id="pNom" placeholder="Nombre y apellido *" value="${esc(e ? e.nombre : '')}" style="flex:2;min-width:200px">
          <input id="pZona" placeholder="Zona / ámbito (ej.: Santa Fe)" value="${esc(e ? e.zona : '')}" style="flex:1;min-width:160px">
          <input id="pTel" placeholder="Teléfono o email" value="${esc(e ? e.tel : '')}" style="flex:1;min-width:160px">
          <button type="button" class="btn" onclick="App.prevGuardar()">${e ? 'Guardar cambios' : '+ Agregar'}</button>
          ${e ? '<button type="button" class="btn sec" onclick="App.prevCancelar()">Cancelar</button>' : ''}
        </div>
      </div>
      <div class="op-tw">
        <table class="op-tbl">
          <thead><tr><th>Preventor</th><th>Zona</th><th>Contacto</th><th class="num">Asignadas</th><th class="num">Programadas</th><th class="num">Realizadas</th><th>Estado</th><th></th></tr></thead>
          <tbody>${PREVENTORES.map(p => {
            const c = cuenta(p.id);
            const act = p.activo !== false;
            return `<tr style="cursor:default;${act ? '' : 'opacity:.55'}">
              <td class="op-emp">${esc(p.nombre)}</td>
              <td>${esc(p.zona || '–')}</td>
              <td>${esc(p.tel || '–')}</td>
              <td class="num">${fmt(c.asig)}</td>
              <td class="num">${fmt(c.prog)}</td>
              <td class="num">${fmt(c.real)}</td>
              <td><span class="pill ${act ? 'p-ok' : 'p-sin'}">${act ? 'Activo' : 'Inactivo'}</span></td>
              <td style="text-align:right;white-space:nowrap">
                <button type="button" class="btn sec sm" onclick="App.prevEditar('${esc(p.id)}')">Editar</button>
                <button type="button" class="btn sec sm" onclick="App.prevToggle('${esc(p.id)}')">${act ? 'Desactivar' : 'Activar'}</button>
                ${(c.asig || c.real) ? '' : `<button type="button" class="btn bad sm" onclick="App.prevBorrar('${esc(p.id)}')">Borrar</button>`}
              </td>
            </tr>`;
          }).join('') || `<tr><td colspan="8" class="op-empty">Todavía no hay preventores cargados. Agregá el primero arriba.</td></tr>`}</tbody>
        </table>
      </div>
      <p class="note" style="margin-top:8px">Desactivar lo oculta de la lista para nuevas asignaciones pero conserva su historial. Solo se puede borrar si no tiene visitas asignadas ni realizadas.</p>`;
  }

  function render(mantenerBusqueda) {
    if (vista === 'tablero') vista = 'meta2400';
    renderRail();
    if (!mantenerBusqueda && $('qGlobal')) $('qGlobal').value = F.q;
    if ($('qClear')) $('qClear').style.display = F.q ? 'block' : 'none';

    if (vista === 'meta2400') renderMeta2400();
    else if (vista === 'asignar') renderAsignar();
    else if (vista === 'subir') renderSubir();
    else if (vista === 'realizadas') renderRealizadasOp();
    else if (vista === 'preventores') renderPreventores();
    else if (vista === 'resumen') renderResumen();
    else if (vista === 'metas') renderMetas();
    else if (vista === 'logistica') renderLogistica();
    else if (vista === 'abm') renderHistorialABM();
    else renderLista();

    renderActionbar();
    const pend = COLA.length;
    const baseTxt = PADRON_LOCAL && PADRON_LOCAL.generado
      ? ('Padrón: ' + PADRON_LOCAL.generado + ' (' + fmt(baseVisitas().length) + ')')
      : (D.generado ? 'Datos: ' + D.generado : '');
    $('sync').textContent = '● ' + baseTxt + (pend ? ' · ' + pend + ' envío(s) pend.' : '');
  }

  /* ---------- FICHA INDIVIDUAL (con detección automática + vista previa PDF) ---------- */
  let editando = null;
  let blobUrlIndividual = '';

  function drivePreviewUrl(u) {
    const m = String(u || '').match(/\/d\/([A-Za-z0-9_-]{10,})|[?&]id=([A-Za-z0-9_-]{10,})/);
    const id = m && (m[1] || m[2]);
    return id ? ('https://drive.google.com/file/d/' + id + '/preview') : '';
  }

  function renderPanePdf(container, src, titulo, openHref) {
    if (!container) return;
    if (!src) {
      container.innerHTML = `<div class="pdf-pane-head"><span>Previsualización de PDF</span></div><div class="pdf-empty">Seleccioná o arrastrá un PDF para previsualizarlo acá al lado de los datos detectados.</div>`;
      return;
    }
    container.innerHTML = `<div class="pdf-pane-head"><span title="${esc(titulo)}">📄 ${esc(titulo)}</span><a href="${esc(openHref || src)}" target="_blank">Abrir aparte ↗</a></div><iframe class="pdf-frame" src="${esc(src)}"></iframe>`;
  }

  function mostrarPreviewIndividual(src, titulo, openHref) {
    const wrap = $('dvSplit');
    const pane = $('dvPreview');
    if (!wrap || !pane) return;
    if (src) {
      $('dlgVisita').classList.add('wide');
      wrap.classList.add('split-preview');
      pane.style.display = 'flex';
      renderPanePdf(pane, src, titulo, openHref);
    } else {
      $('dlgVisita').classList.remove('wide');
      wrap.classList.remove('split-preview');
      pane.style.display = 'none';
      pane.innerHTML = '';
    }
  }

  function intentoEditable(v) {
    const u = C.ultimoIntento(v.intentos);
    if (!u) return { n: 1 };
    if (v.estado === E.FALLIDA_REPROGRAMAR) return { n: u.n + 1 };
    return Object.assign({}, u);
  }

  function abrir(id) {
    if (String(id || '').indexOf('baja|') === 0) {
      const vb = BAJAS_DISCONTINUADAS.find(x => x.id === id);
      if (!vb) return;
      if (blobUrlIndividual) { URL.revokeObjectURL(blobUrlIndividual); blobUrlIndividual = ''; }
      editando = null;
      const m = vb.ultimoABM || {};
      const datoB = (k, val) => `<b>${k}</b><span>${esc(val) || '–'}</span>`;
      $('dvTitulo').textContent = (vb.empleador || 'Visita discontinuada') + (vb.nroEstab ? ' · Estab ' + vb.nroEstab : '');
      $('dvBody').innerHTML = `<div class="val-box bad" style="margin-top:0"><strong>✖ Visita discontinuada (Baja del padrón)</strong><div class="note" style="margin-top:3px">Dejó de venir en el listado del <b>${esc(m.fechaABM || '–')}</b>. No suma a pendientes ni a vencidas operativas.</div></div>
      <div class="kv">
        ${datoB('CUIT / Estab. (M)', vb.cuit + ' · Estab ' + (vb.nroEstab || '–'))}
        ${datoB('Localidad / Ámbito', [vb.localidad, vb.ambito].filter(Boolean).join(', '))}
        ${datoB('Tareas que tenía', vb.tareas)}
        ${datoB('Fecha máx. anterior (col. R)', C.aDMY(vb.fechaMax))}
        ${datoB('Fecha de baja ABM', m.fechaABM || '–')}
        ${datoB('Gestión previa al momento de baja', m.teniaGestion || 'No')}
        <b>Estado</b><span>${pillEstado('Discontinuada', false)}</span>
      </div>`;
      $('dvFoot').innerHTML = `<button type="button" class="btn sec" onclick="dlgVisita.close(); App.ir('abm')">📜 Ver en Bitácora de novedades →</button><button type="button" class="btn" onclick="dlgVisita.close()">Cerrar</button>`;
      $('dlgVisita').showModal();
      return;
    }
    if (String(id || '').indexOf('hist|') === 0) {
      const vh = HIST_VISITAS.find(x => x.id === id);
      if (!vh) return;
      if (blobUrlIndividual) { URL.revokeObjectURL(blobUrlIndividual); blobUrlIndividual = ''; }
      editando = null;
      const datoH = (k, val) => `<b>${k}</b><span>${esc(val) || '–'}</span>`;
      $('dvTitulo').textContent = (vh.empleador || 'Visita') + (vh.nroEstab ? ' · Estab ' + vh.nroEstab : '');
      $('dvBody').innerHTML = `<div id="dvSplit"><div><div class="kv">
        ${datoH('CUIT / Contrato', vh.cuit + (vh.contrato ? ' / ' + vh.contrato : ''))}
        ${datoH('Establecimiento', [vh.establecimiento, vh.domicilio].filter(Boolean).join(' — '))}
        ${datoH('Localidad / Ámbito', [vh.localidad, vh.ambito].filter(Boolean).join(', '))}
        ${datoH('Tareas', C.formatearTareas(vh.tareas))}
        ${datoH('Origen', 'Emergente · ' + vh.origenPlan)}
        ${datoH('Fecha realizada', C.aDMY(vh.fechaReal))}
        <b>Estado</b><span>${pillEstado(vh.estado, false)}</span>
        ${vh.observacionesHist ? datoH('Observaciones', vh.observacionesHist) : ''}
        <b>Documento</b><span>${vh.adjuntoHist ? `<a href="${esc(vh.adjuntoHist)}" target="_blank">Abrir PDF en Google Drive ↗</a>` : 'Sin documento adjunto'}</span>
      </div></div>
      <div class="pdf-pane" id="dvPreview" style="display:none"></div></div>`;
      $('dvFoot').innerHTML = `${vh.adjuntoHist ? `<a class="btn sec" href="${esc(vh.adjuntoHist)}" target="_blank">Abrir PDF aparte ↗</a>` : ''}<button type="button" class="btn" onclick="dlgVisita.close()">Cerrar</button>`;
      const prevH = vh.adjuntoHist ? drivePreviewUrl(vh.adjuntoHist) : '';
      mostrarPreviewIndividual(prevH, `PDF (${C.aDMY(vh.fechaReal)} · ${vh.resultadoActual})`, vh.adjuntoHist);
      $('dlgVisita').showModal();
      return;
    }
    const v = String(id || '').indexOf('orig|') === 0
      ? ORIGINALES_MODIFICADAS.find(x => x.id === id)
      : VISITAS.find(x => x.id === id);
    if (!v) return;
    if (blobUrlIndividual) { URL.revokeObjectURL(blobUrlIndividual); blobUrlIndividual = ''; }
    const it = intentoEditable(v);
    editando = { id: v.esOriginalABM ? v.idOriginalReal : id, it, prevOrig: prevIdDe(v) };
    const previos = v.intentos.filter(x => x.n !== it.n);
    const dato = (k, val) => `<b>${k}</b><span>${esc(val) || '–'}</span>`;
    const motivoBase = MOTIVOS.indexOf((it.motivo || '').split(' - ')[0]) >= 0 ? (it.motivo || '').split(' - ')[0] : '';
    const detalle = (it.motivo || '').indexOf(' - ') > 0 ? it.motivo.split(' - ').slice(1).join(' - ') : (motivoBase ? '' : (it.motivo || ''));
    const cruceHtml = v.cruceOct ? `<div class="info-box"><strong>Cruce con PDF de Octubre (CUIT + Estab ${esc(v.nroEstab)}):</strong><br>${v.cruceOct.items.map(x => `• ${esc(x.fecha)} — <b>${esc(x.resultado)}</b> (${esc(x.tarea)}) · <a href="${esc(x.url)}" target="_blank">Abrir PDF en Drive ↗</a>`).join('<br>')}</div>` : '';
    const abmHtml = v.esOriginalABM
      ? `<div class="info-box" style="background:#FAFBF9;border-color:#D5D8D3;color:#4A5560"><strong>Versión original (antes del cambio ABM ${esc((v.ultimoABM && v.ultimoABM.fechaABM) || '')}):</strong><div style="margin-top:4px">Si el preventor ya realizó esta visita antes del cambio, podés cargar el resultado y el PDF acá sin perder el registro.</div></div>`
      : (v.ultimoABM ? `<div class="info-box" style="background:#F5F3FF;border-color:#DDD6FE;color:#4C1D95"><strong>Novedad ABM (${esc(v.ultimoABM.fechaABM)}):</strong> ${pillTipoABM(v.ultimoABM)}<div style="margin-top:4px">${celdaDetalleABM(v.ultimoABM)}</div></div>` : '');
    const errHtml = v.revisarDuplicada ? `<div class="err" style="display:block"><strong>Error / A revisar:</strong> ${v.errores && v.errores.indexOf('misma_tarea_anios') >= 0 ? `Misma tarea repetida entre año anterior y actual (${esc((v.tareasRepetidasAnio || []).join(', '))})` : 'Misma tarea y establecimiento con fecha máxima distinta'} · Fecha original planilla: <b>${C.aDMY(v.fechaMax)}</b></div>` : '';
    const riesgoHtml = v.riesgoFallida ? `<div class="val-box ${v.riesgoFallida.nivel === 'alto' ? 'bad' : 'warn'}"><strong>⚠ Potencialmente fallida (${esc(v.riesgoFallida.motivo)}):</strong> revisá las observaciones antes de asignar o enviar al preventor.</div>` : '';
    const contactoTxt = [v.responsable, v.telefono, v.email].filter(Boolean).join(' · ');

    $('dvTitulo').textContent = v.empleador + ' · Estab ' + v.nroEstab;
    $('dvBody').innerHTML = `<div id="dvSplit"><div><div class="kv">
      ${dato('CUIT / Contrato', v.cuit + ' / ' + v.contrato)}${dato('Establecimiento', v.establecimiento + ' — ' + v.domicilio)}
      ${dato('Localidad', v.localidad + ', ' + v.provincia)}${dato('Tareas', C.formatearTareas(v.tareas))}
      ${dato('Cohorte / Etapa', v.cohorte + ' · ' + v.planificacion)}
      ${contactoTxt ? dato('Contacto', contactoTxt) : ''}
      <b>Fecha máxima (col. R)</b><span class="${v.vencida ? 'venc' : ''}">${C.aDMY(v.fechaMax)}${v.vencida ? ' <span class="pill p-bad">Vencida</span>' : ''}</span>
      <b>Estado</b><span>${pillEstado(v.estado, v.vencida)}</span>${v.obsCS ? dato('Obs. CS', v.obsCS) : ''}${v.obsIAPSER ? dato('Obs. IAPSER', v.obsIAPSER) : ''}${v.obs ? dato('Observaciones', v.obs) : ''}</div>
      ${abmHtml}
      ${riesgoHtml}
      ${errHtml}
      ${cruceHtml}
      ${previos.length ? `<table class="hist"><thead><tr><th>#</th><th>Programada</th><th>Real</th><th>Resultado</th><th>Motivo</th><th>PDF</th></tr></thead><tbody>${previos.map(p => `<tr style="cursor:default"><td>${p.n}</td><td>${C.aDMY(p.fechaAgendada)}</td><td>${C.aDMY(p.fechaReal)}</td><td>${esc(p.resultado)}</td><td>${esc(p.motivo)}</td><td>${p.adjunto ? `<a href="${esc(p.adjunto)}" target="_blank">ver</a>` : '–'}</td></tr>`).join('')}</tbody></table>` : ''}
      <fieldset><legend>Intento ${it.n} · Programación (preventor)</legend>
        <label>Preventor asignado</label>
        <div style="display:flex;gap:8px;align-items:center"><select id="fPrev" style="flex:1">${opcionesPrevHTML(prevIdDe(v), '— sin asignar —')}</select><button type="button" class="btn sec sm" onclick="App.prevRapido()">+ Nuevo</button></div>
        <label>Fecha programada (la que carga el preventor)</label><input type="date" id="fAg" value="${esc(it.fechaAgendada || '')}"></fieldset>
      <fieldset><legend>Resultado y Documento PDF</legend>
        <label>Documento PDF (obligatorio para cerrar · detecta fecha y resultado automáticamente)</label>
        <input type="file" id="fPdf" accept="application/pdf,.pdf" onchange="App.analizarPdfIndividual(this.files[0])">
        <div id="fOcrInfo" class="note" style="margin-top:4px">${it.adjunto ? `PDF actual: <a href="${esc(it.adjunto)}" target="_blank">abrir ↗</a> (subí otro para reemplazarlo)` : ''}</div>
        <div class="row2"><div><label>Fecha real de la visita (puede ser distinta a la programada)</label><input type="date" id="fReal" max="${C.hoyISO()}" value="${esc(it.fechaReal || '')}"></div>
        <div><label>Resultado</label><select id="fRes" onchange="App.toggleRes()"><option value="">— sin resultado aún —</option><option ${it.resultado === 'Efectiva' ? 'selected' : ''}>Efectiva</option><option ${it.resultado === 'Fallida' ? 'selected' : ''}>Fallida</option></select></div></div>
        <div id="bFall" style="display:none"><div class="row2"><div><label>Motivo</label><select id="fMot"><option value="">—</option>${MOTIVOS.map(m => `<option ${m === motivoBase ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
          <div><label>¿Se vuelve a ir?</label><select id="fRep"><option value="">—</option><option value="Si" ${it.reprograma === 'Si' ? 'selected' : ''}>Sí (se reprograma)</option><option value="No" ${it.reprograma === 'No' ? 'selected' : ''}>No (se cierra)</option></select></div></div>
          <label>Detalle (opcional)</label><input id="fDet" value="${esc(detalle)}"></div>
      </fieldset><div class="err" id="dvErr"></div></div>
      <div class="pdf-pane" id="dvPreview" style="display:none"></div></div>`;
    $('dvFoot').innerHTML = `<button type="button" class="btn sec" onclick="dlgVisita.close()">Cancelar</button><button type="button" class="btn" id="btnGuardar" onclick="App.guardar()">Guardar</button>`;
    toggleRes();
    const prevDrive = it.adjunto ? drivePreviewUrl(it.adjunto) : (v.cerradaPorCruceOct && v.cruceOct ? drivePreviewUrl(v.cruceOct.url) : '');
    const prevTitulo = it.adjunto ? 'PDF guardado en Drive' : (v.cerradaPorCruceOct && v.cruceOct ? `PDF Octubre (${v.cruceOct.fecha} · ${v.cruceOct.resultado})` : '');
    const prevHref = it.adjunto || (v.cerradaPorCruceOct && v.cruceOct ? v.cruceOct.url : '');
    mostrarPreviewIndividual(prevDrive, prevTitulo, prevHref);
    $('dlgVisita').showModal();
  }

  function toggleRes() {
    const r = $('fRes').value;
    $('bFall').style.display = r === 'Fallida' ? 'block' : 'none';
  }

  async function analizarPdfIndividual(file) {
    if (!file || !OCR) return;
    if (!C.esPDF(file)) { $('fOcrInfo').innerHTML = '<span class="venc">Solo se admiten archivos PDF.</span>'; return; }
    if (blobUrlIndividual) URL.revokeObjectURL(blobUrlIndividual);
    blobUrlIndividual = URL.createObjectURL(file);
    mostrarPreviewIndividual(blobUrlIndividual + '#view=FitH', file.name, blobUrlIndividual);
    $('fOcrInfo').innerHTML = '<span class="pill p-ai">Analizando PDF…</span>';
    try {
      const det = await OCR.analizarPDF(file, { backendUrl: url(), visitas: VISITAS, useGemini: geminiActivo !== false });
      if (det.fechaReal && !$('fReal').value && det.fechaReal <= C.hoyISO()) $('fReal').value = det.fechaReal;
      if (det.resultado && !$('fRes').value) { $('fRes').value = det.resultado; toggleRes(); }
      if (det.resultado === 'Fallida' && det.motivoFallida && $('fMot') && !$('fMot').value) {
        const m = MOTIVOS.find(x => x.toLowerCase() === det.motivoFallida.toLowerCase());
        if (m) $('fMot').value = m; else if ($('fDet')) $('fDet').value = det.motivoFallida;
      }
      const fuente = det.source === 'gemini' ? 'Gemini IA' : (det.source === 'ocr_local' ? 'OCR local' : (det.source === 'pdf_texto' ? 'Texto PDF' : 'Nombre archivo'));
      const partes = [];
      if (det.fechaReal) partes.push('fecha ' + C.aDMY(det.fechaReal));
      if (det.resultado) partes.push(det.resultado);
      $('fOcrInfo').innerHTML = `<span class="pill p-ai">✨ ${fuente}</span> ${partes.length ? 'Detectado: ' + esc(partes.join(' · ')) : 'Sin datos automáticos (completá manualmente)'}`;
    } catch (e) {
      $('fOcrInfo').textContent = 'No se pudo analizar automáticamente (podés cargar manualmente).';
    }
  }

  const mostrarErr = m => { const e = $('dvErr'); e.style.display = m ? 'block' : 'none'; e.innerHTML = m; };

  async function guardar() {
    mostrarErr('');
    const { id, it } = editando;
    const res = $('fRes').value;
    const det = $('fDet') ? $('fDet').value.trim() : '';
    const mot = res === 'Fallida' ? ($('fMot').value + (det ? ' - ' + det : '')) : '';
    const file = $('fPdf').files[0];
    const nuevo = {
      n: it.n, fechaAgendada: $('fAg').value, fechaReal: res ? $('fReal').value : '', resultado: res, motivo: res === 'Fallida' && !$('fMot').value ? '' : mot,
      reprograma: res === 'Fallida' ? $('fRep').value : '', adjunto: it.adjunto || '', cargadoPor: load(LS_USER, ''), ts: new Date().toISOString(), adjuntoPendiente: !!file
    };
    const errs = C.validarIntento(nuevo);
    const prevNew = $('fPrev') ? $('fPrev').value : (editando.prevOrig || '');
    const prevCambio = prevNew !== (editando.prevOrig || '');
    if (!res && !nuevo.fechaAgendada && !prevCambio) errs.push('Cargá un preventor, una fecha programada o un resultado');
    if (file && !C.esPDF(file)) errs.push('El documento debe ser un archivo PDF');
    if (C.requiereAdjunto(nuevo) && !nuevo.adjunto && !file) errs.push('Para cerrar la visita hace falta adjuntar el PDF');
    if (errs.length) return mostrarErr(errs.map(esc).join('<br>'));
    if (prevCambio) {
      if (prevNew) ASIG[id] = prevNew;
      else delete ASIG[id];
      save(LS_ASIG, ASIG);
    }
    if (!res && !nuevo.fechaAgendada && !file && prevCambio) {
      recalcular(); render(); $('dlgVisita').close();
      toast('Preventor actualizado');
      enviarGestionLote([{ id, prevId: prevNew }]);
      return;
    }
    $('btnGuardar').disabled = true;
    let b64 = '';
    if (file) {
      if (file.size > 15 * 1024 * 1024) { $('btnGuardar').disabled = false; return mostrarErr('El PDF supera 15 MB'); }
      b64 = await OCR.leerBase64(file);
    }
    const guardado = Object.assign({}, nuevo); delete guardado.adjuntoPendiente;
    const lista = (INTENTOS[id] || []).filter(x => x.n !== nuevo.n); lista.push(guardado); lista.sort((a, b) => a.n - b.n);
    INTENTOS[id] = lista; save(LS_INT, INTENTOS);
    COLA = COLA.filter(q => !(q.id === id && q.intento.n === nuevo.n));
    COLA.push({ id, intento: guardado, pdfBase64: b64, nombreArchivo: file ? nombrePDF(id, guardado) : '' });
    if (!save(LS_COLA, COLA)) { alert('No hay espacio local para el PDF pendiente: configurá la URL y sincronizá antes de seguir.'); }
    recalcular(); render(); $('dlgVisita').close();
    if (prevCambio) enviarGestionLote([{ id, prevId: prevNew }]);
    flush();
  }

  function nombrePDF(id, it) {
    const p = id.split('|');
    return [p[0], 'E' + p[1], (it.fechaReal || it.fechaAgendada || '').replace(/-/g, '')].join('_') + '.pdf';
  }

  /* ---------- SUBIDA MASIVA (OCR + GEMINI IA + PREVISUALIZACIÓN) ---------- */
  let LOTE = [];
  let previewUid = '';
  let renderedPreviewUid = '';
  let dropBound = false;
  let masivaAviso = null;

  function renderPreviewMasiva(force) {
    const it = LOTE.find(x => x.uid === previewUid && x.blobUrl);
    const key = it ? it.uid : '';
    if (!force && key === renderedPreviewUid) return;
    renderedPreviewUid = key;
    if (it) renderPanePdf($('masivaPreview'), it.blobUrl + '#view=FitH', it.nombre, it.blobUrl);
    else renderPanePdf($('masivaPreview'), '', '', '');
  }

  function verPdfLote(uid) {
    previewUid = uid;
    renderPreviewMasiva(true);
    document.querySelectorAll('#masivaLista .bitem').forEach(el => el.classList.toggle('active', el.dataset.uid === uid));
  }

  function actualizarBadgeMotor() {
    const el = $('masivaMotorBadge');
    if (!el) return;
    if (geminiActivo === true) el.innerHTML = '✨ <strong>Motor activo: Gemini IA (en Apps Script)</strong> + respaldo PDF.js / Tesseract local.';
    else if (geminiActivo === false) el.innerHTML = '<strong>Motor activo: PDF.js + Tesseract OCR local</strong> (si agregás <code>GEMINI_API_KEY</code> en Propiedades de Apps Script se activa Gemini IA automáticamente).';
    else el.innerHTML = 'Motor de detección: <strong>Híbrido (Gemini IA si está configurado en Apps Script, o PDF.js + Tesseract local)</strong>.';
  }

  function normCuitMasiva(s) {
    return String(s || '').replace(/\D/g, '');
  }

  function empresasUnicasMasiva() {
    const mapa = new Map();
    VISITAS.forEach(v => {
      const c = normCuitMasiva(v.cuit);
      if (c && !mapa.has(c)) mapa.set(c, { cuit: c, empleador: String(v.empleador || '').trim() });
    });
    return Array.from(mapa.values()).sort((a, b) => a.empleador.localeCompare(b.empleador, 'es'));
  }

  function poblarDatalistEmpresasMasiva() {
    const dl = $('dlEmpresasMasiva');
    if (!dl) return;
    dl.innerHTML = empresasUnicasMasiva().map(e => `<option value="${esc(e.empleador)} (${esc(e.cuit)})"></option>`).join('');
  }

  function etiquetaEmpresaMasiva(cuit) {
    const c = normCuitMasiva(cuit);
    if (!c) return '';
    const v = VISITAS.find(x => normCuitMasiva(x.cuit) === c);
    return v ? `${String(v.empleador || '').trim()} (${c})` : c;
  }

  function resolverCuitDesdeTexto(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    const emps = empresasUnicasMasiva();
    const mCuit = s.match(/(?:^|\D)(\d{2})-?(\d{8})-?(\d)(?:\D|$)/);
    if (mCuit) {
      const c = mCuit[1] + mCuit[2] + mCuit[3];
      if (emps.some(e => e.cuit === c)) return c;
    }
    const norm = C.sinTildes(s).toLowerCase();
    const exactos = emps.filter(e => C.sinTildes(e.empleador).toLowerCase() === norm);
    return exactos.length === 1 ? exactos[0].cuit : '';
  }

  function buscarVisitasPorEmpresa(cuit) {
    const c = normCuitMasiva(cuit);
    if (!c) return [];
    return VISITAS.filter(v => normCuitMasiva(v.cuit) === c).slice().sort((a, b) => {
      const na = parseInt(a.nroEstab, 10), nb = parseInt(b.nroEstab, 10);
      const va = isNaN(na) ? 999999 : na, vb = isNaN(nb) ? 999999 : nb;
      if (va !== vb) return va - vb;
      if (!!a.cerrada !== !!b.cerrada) return a.cerrada ? 1 : -1;
      return (a.plazo || '9').localeCompare(b.plazo || '9');
    });
  }

  function opcionesHtmlEstabMasiva(ops, selectedId) {
    return '<option value="">— Seleccioná un establecimiento —</option>' +
      ops.map(v => `<option value="${esc(v.id)}" ${v.id === selectedId ? 'selected' : ''}>CI ${esc(v.nroEstab)} · ${esc(v.establecimiento || v.localidad || 'Sin nombre')} (${esc(v.cohorte)} · ${esc(C.formatearTareas(v.tareas).slice(0, 40))})${v.cerrada ? ' [Cerrada]' : ''}</option>`).join('');
  }

  function abrirMasiva() {
    masivaAviso = null;
    if (!dropBound) {
      const dz = $('dropMasiva');
      ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
      dz.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files) agregarArchivosMasiva(e.dataTransfer.files); });
      dropBound = true;
    }
    poblarDatalistEmpresasMasiva();
    actualizarBadgeMotor();
    renderMasiva();
    renderPreviewMasiva(true);
    $('dlgMasiva').showModal();
  }

  async function agregarArchivosMasiva(fileList) {
    if (!$('dlgMasiva').open) abrirMasiva();
    masivaAviso = null;
    const files = Array.from(fileList || []);
    const nuevos = [];
    files.forEach(file => {
      if (!C.esPDF(file)) {
        LOTE.push({ uid: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), file, nombre: file.name, status: 'error', error: 'No es un archivo PDF válido' });
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        LOTE.push({ uid: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), file, nombre: file.name, status: 'error', error: 'Supera 15 MB' });
        return;
      }
      const item = {
        uid: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        file, nombre: file.name, blobUrl: URL.createObjectURL(file), status: 'analizando', source: '', base64: '',
        cuit: '', nroEstab: '', fechaReal: '', resultado: 'Efectiva', motivo: '', reprograma: 'No',
        cuitSel: '', empresaTxt: '', visitaId: '', candidatos: [], error: ''
      };
      LOTE.push(item);
      nuevos.push(item);
      if (!previewUid) previewUid = item.uid;
    });
    renderMasiva();
    renderPreviewMasiva();
    for (const item of nuevos) {
      try {
        const det = await OCR.analizarPDF(item.file, { backendUrl: url(), visitas: VISITAS, useGemini: geminiActivo !== false });
        item.base64 = det.base64;
        item.source = det.source;
        if (det.source === 'gemini') geminiActivo = true;
        item.cuit = det.cuit;
        item.nroEstab = det.nroEstab;
        item.fechaReal = (det.fechaReal && det.fechaReal <= C.hoyISO()) ? det.fechaReal : '';
        item.resultado = det.resultado || 'Efectiva';
        item.motivo = det.motivoFallida || '';
        item.reprograma = 'No';
        item.candidatos = det.candidatos || [];
        item.cuitSel = det.cuit || (det.match ? det.match.cuit : '');
        item.empresaTxt = item.cuitSel ? etiquetaEmpresaMasiva(item.cuitSel) : '';
        item.visitaId = det.match ? det.match.id : '';
        item.status = 'listo';
      } catch (e) {
        item.status = 'listo';
        item.error = 'Detección parcial: revisá los campos';
      }
      actualizarBadgeMotor();
      renderMasiva();
    }
  }

  function renderMasivaBanner() {
    const banner = $('masivaEstadoBanner');
    if (!banner) return;
    if (!masivaAviso) {
      banner.style.display = 'none';
      banner.innerHTML = '';
      return;
    }
    banner.className = 'val-box ' + masivaAviso.tipo;
    banner.style.display = 'flex';
    banner.style.justifyContent = 'space-between';
    banner.style.alignItems = 'center';
    banner.style.gap = '10px';
    banner.style.flexWrap = 'wrap';
    const acciones = masivaAviso.tipo === 'ok'
      ? `<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn sec sm" onclick="App.limpiarMasiva()">Limpiar y subir más</button><button type="button" class="btn sm" onclick="dlgMasiva.close()">Cerrar</button></div>`
      : '';
    banner.innerHTML = `<div><strong>${esc(masivaAviso.titulo)}</strong>${masivaAviso.detalle ? `<div class="note" style="margin-top:2px">${esc(masivaAviso.detalle)}</div>` : ''}</div>${acciones}`;
  }

  function renderMasiva() {
    renderMasivaBanner();
    const el = $('masivaLista');
    if (!LOTE.length) {
      el.innerHTML = '<p class="note" style="margin-top:12px">Todavía no agregaste PDFs al lote.</p>';
      $('masivaResumen').textContent = '0 archivos en cola';
      $('btnSubirLote').disabled = true;
      $('btnSubirLote').textContent = 'Confirmar y Subir Lote';
      return;
    }
    el.innerHTML = LOTE.map(it => {
      const badge = it.status === 'analizando' ? '<span class="pill p-ai">Analizando…</span>'
        : it.status === 'subiendo' ? '<span class="pill p-ag">Subiendo a Drive…</span>'
        : it.status === 'subido' ? '<span class="pill p-ok">✓ Subido</span>'
        : it.status === 'error' ? `<span class="pill p-bad">Error: ${esc(it.error)}</span>`
        : `<span class="pill p-ai">✨ ${it.source === 'gemini' ? 'Gemini IA' : (it.source === 'ocr_local' ? 'OCR local' : (it.source === 'pdf_texto' ? 'Texto PDF' : 'Nombre'))}</span>`;

      if (it.status === 'error' && !it.base64) {
        return `<div class="bitem bad"><div class="bitem-head"><strong>${esc(it.nombre)}</strong><div>${badge} <button type="button" class="btn sec sm" onclick="App.quitarLote('${it.uid}')">✕</button></div></div></div>`;
      }
      const ops = it.cuitSel ? buscarVisitasPorEmpresa(it.cuitSel) : [];
      const cls = (it.status === 'subido' ? 'ok' : (it.error ? 'bad' : '')) + (it.uid === previewUid ? ' active' : '');
      const dis = (it.status === 'subiendo' || it.status === 'subido') ? 'disabled' : '';
      const tieneEstab = it.nroEstab !== '' && it.nroEstab != null;
      return `<div class="bitem ${cls}" data-uid="${it.uid}">
        <div class="bitem-head">
          <div style="cursor:pointer" onclick="App.verPdfLote('${it.uid}')"><strong>📄 ${esc(it.nombre)}</strong> ${it.cuit ? `<span class="note">CUIT: ${esc(it.cuit)}${tieneEstab ? ' · CI ' + esc(it.nroEstab) : ''}</span>` : ''}</div>
          <div>${badge} <button type="button" class="btn sec sm" onclick="App.verPdfLote('${it.uid}')">👁 Ver</button>${it.status === 'subido' && it.adjunto ? ` <a class="btn sec sm" href="${esc(it.adjunto)}" target="_blank" rel="noopener">Drive ↗</a>` : ''} <button type="button" class="btn sec sm" ${dis} onclick="App.quitarLote('${it.uid}')">✕</button></div>
        </div>
        ${it.error && it.status !== 'subido' ? `<div class="venc" style="font-size:12px;margin-bottom:6px">${esc(it.error)}</div>` : ''}
        <div class="row2">
          <div><label>Razón Social / Empresa</label><input type="search" list="dlEmpresasMasiva" data-emp-uid="${it.uid}" ${dis} value="${esc(it.empresaTxt || '')}" placeholder="Tipeá razón social o CUIT…" oninput="App.updLote('${it.uid}','empresa',this.value)"></div>
          <div><label data-estab-lbl="${it.uid}">Establecimiento / CI${it.cuitSel ? ' (' + ops.length + (ops.length === 1 ? ' visita' : ' visitas') + ')' : ''}</label>
            <select data-estab-sel="${it.uid}" ${dis || !it.cuitSel ? 'disabled' : ''} onchange="App.updLote('${it.uid}','visitaId',this.value)">${it.cuitSel ? opcionesHtmlEstabMasiva(ops, it.visitaId) : '<option value="">— Elegí primero una empresa —</option>'}</select></div>
        </div>
        <div class="row3">
          <div><label>Fecha real de visita</label><input type="date" ${dis} max="${C.hoyISO()}" value="${esc(it.fechaReal)}" onchange="App.updLote('${it.uid}','fechaReal',this.value)"></div>
          <div><label>Resultado</label><select ${dis} onchange="App.updLote('${it.uid}','resultado',this.value)"><option ${it.resultado === 'Efectiva' ? 'selected' : ''}>Efectiva</option><option ${it.resultado === 'Fallida' ? 'selected' : ''}>Fallida</option></select></div>
          <div>${it.resultado === 'Fallida' ? `<label>¿Se vuelve a ir?</label><select ${dis} onchange="App.updLote('${it.uid}','reprograma',this.value)"><option value="No" ${it.reprograma === 'No' ? 'selected' : ''}>No (cierra con PDF)</option><option value="Si" ${it.reprograma === 'Si' ? 'selected' : ''}>Sí (reprograma)</option></select>` : '<label>Cierre</label><input disabled value="Cierra con PDF">'}</div>
        </div>
        ${it.resultado === 'Fallida' ? `<label>Motivo de fallida</label><select ${dis} onchange="App.updLote('${it.uid}','motivo',this.value)"><option value="">— Elegí motivo —</option>${MOTIVOS.map(m => `<option ${m === it.motivo ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}
      </div>`;
    }).join('');

    const listos = LOTE.filter(x => x.status === 'listo');
    const subidos = LOTE.filter(x => x.status === 'subido').length;
    const subiendo = LOTE.some(x => x.status === 'subiendo');
    $('masivaResumen').textContent = `${LOTE.length} archivo(s) · ${listos.length} listo(s) para subir` + (subidos ? ` · ${subidos} subido(s)` : '');
    $('btnSubirLote').disabled = listos.length === 0 || LOTE.some(x => x.status === 'analizando' || x.status === 'subiendo');
    $('btnSubirLote').textContent = subiendo ? 'Subiendo…' : (listos.length === 0 && subidos > 0 ? '✓ Lote subido' : 'Confirmar y Subir Lote');
  }

  function updLote(uid, k, val) {
    const it = LOTE.find(x => x.uid === uid);
    if (!it) return;
    if (k === 'empresa') {
      it.empresaTxt = val;
      it.error = '';
      const nuevoCuit = resolverCuitDesdeTexto(val);
      if (normCuitMasiva(nuevoCuit) !== normCuitMasiva(it.cuitSel)) {
        it.cuitSel = nuevoCuit;
        const ops = nuevoCuit ? buscarVisitasPorEmpresa(nuevoCuit) : [];
        let elegido = null;
        if (ops.length && it.nroEstab !== '' && it.nroEstab != null) {
          const eStr = String(parseInt(it.nroEstab, 10));
          elegido = ops.find(v => !v.cerrada && String(parseInt(v.nroEstab, 10)) === eStr)
            || ops.find(v => String(parseInt(v.nroEstab, 10)) === eStr)
            || null;
        }
        if (!elegido && ops.length === 1) elegido = ops[0];
        it.visitaId = elegido ? elegido.id : '';
        const lbl = document.querySelector(`[data-estab-lbl="${uid}"]`);
        const sel = document.querySelector(`[data-estab-sel="${uid}"]`);
        if (lbl) lbl.textContent = 'Establecimiento / CI' + (nuevoCuit ? ' (' + ops.length + (ops.length === 1 ? ' visita' : ' visitas') + ')' : '');
        if (sel) {
          sel.disabled = !nuevoCuit;
          sel.innerHTML = nuevoCuit ? opcionesHtmlEstabMasiva(ops, it.visitaId) : '<option value="">— Elegí primero una empresa —</option>';
          sel.value = it.visitaId || '';
        }
      }
      return;
    }
    it[k] = val;
    it.error = '';
    renderMasiva();
  }

  function quitarLote(uid) {
    const it = LOTE.find(x => x.uid === uid);
    if (it && it.blobUrl) URL.revokeObjectURL(it.blobUrl);
    LOTE = LOTE.filter(x => x.uid !== uid);
    if (previewUid === uid) {
      const next = LOTE.find(x => x.blobUrl);
      previewUid = next ? next.uid : '';
    }
    renderMasiva();
    renderPreviewMasiva();
  }
  function limpiarMasiva() {
    LOTE.forEach(it => { if (it.blobUrl) URL.revokeObjectURL(it.blobUrl); });
    LOTE = []; previewUid = ''; masivaAviso = null;
    renderMasiva();
    renderPreviewMasiva(true);
  }

  async function confirmarLote() {
    const pendientes = LOTE.filter(x => x.status === 'listo');
    if (!pendientes.length) return;
    masivaAviso = null;
    let okCount = 0, errCount = 0;
    $('btnSubirLote').disabled = true;
    $('btnSubirLote').textContent = 'Subiendo…';
    const usuario = load(LS_USER, '');
    for (const it of pendientes) {
      const v = VISITAS.find(x => x.id === it.visitaId);
      if (!v) { it.error = 'Seleccioná una visita destino'; errCount++; continue; }
      const nro = intentoEditable(v).n;
      const nuevo = {
        n: nro, fechaAgendada: (intentoEditable(v).fechaAgendada || ''),
        fechaReal: it.fechaReal, resultado: it.resultado,
        motivo: it.resultado === 'Fallida' ? it.motivo : '',
        reprograma: it.resultado === 'Fallida' ? it.reprograma : '',
        adjunto: '', cargadoPor: usuario, ts: new Date().toISOString(), adjuntoPendiente: true
      };
      const errs = C.validarIntento(nuevo);
      if (errs.length) { it.error = errs.join(' · '); errCount++; continue; }
      it.status = 'subiendo'; it.error = ''; renderMasiva();
      try {
        const guardado = Object.assign({}, nuevo); delete guardado.adjuntoPendiente;
        const r = await post({ action: 'saveIntento', id: v.id, intento: guardado, pdfBase64: it.base64, nombreArchivo: nombrePDF(v.id, guardado) });
        if (!r || !r.ok) { it.status = 'listo'; it.error = (r && r.error) || 'Error del backend'; errCount++; renderMasiva(); continue; }
        guardado.adjunto = r.adjunto || '';
        const lista = (INTENTOS[v.id] || []).filter(x => x.n !== guardado.n); lista.push(guardado); lista.sort((a, b) => a.n - b.n);
        INTENTOS[v.id] = lista; save(LS_INT, INTENTOS);
        it.adjunto = guardado.adjunto;
        it.status = 'subido';
        okCount++;
      } catch (e) {
        it.status = 'listo'; it.error = 'Sin conexión con el servidor';
        errCount++;
      }
      recalcular(); renderMasiva();
    }
    if (okCount > 0 && errCount === 0) {
      masivaAviso = {
        tipo: 'ok',
        titulo: `✓ ${okCount === 1 ? '1 archivo guardado y subido correctamente' : okCount + ' archivos guardados y subidos correctamente'}`,
        detalle: 'El PDF quedó en Drive y el intento quedó registrado en Google Sheets (Seguimiento_Intentos).'
      };
    } else if (okCount > 0 && errCount > 0) {
      masivaAviso = {
        tipo: 'warn',
        titulo: `Se subieron ${okCount} archivo(s) y ${errCount} tuvieron error`,
        detalle: 'Revisá las tarjetas marcadas en rojo y volvé a confirmar.'
      };
    } else if (errCount > 0) {
      masivaAviso = {
        tipo: 'bad',
        titulo: `No se pudo subir ningún archivo (${errCount} con error)`,
        detalle: 'Revisá los campos o el mensaje marcado en rojo y volvé a intentar.'
      };
    }
    recalcular(); renderMasiva(); render();
    const mb = document.querySelector('#dlgMasiva .mb');
    if (mb) mb.scrollTop = 0;
  }

  /* ---------- ACTUALIZAR PADRÓN (.XLSX / .CSV) + VALIDADOR DE COLUMNAS ---------- */
  let PADRON_UI = null;
  let padronDropBound = false;

  function parsearCSVTexto(texto) {
    const firstLine = (texto || '').split(/\r?\n/)[0] || '';
    const sep = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
    const rows = [];
    let row = [''], inQ = false;
    for (let i = 0; i < texto.length; i++) {
      const ch = texto[i];
      if (inQ) {
        if (ch === '"' && texto[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
        else if (ch === '"') inQ = false;
        else row[row.length - 1] += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === sep) row.push('');
        else if (ch === '\r') { /* ignore */ }
        else if (ch === '\n') { rows.push(row); row = ['']; }
        else row[row.length - 1] += ch;
      }
    }
    if (row.length > 1 || row[0] !== '') rows.push(row);
    return rows.filter(r => r.some(c => String(c || '').trim() !== ''));
  }

  function mostrarStatusPadron(msg, esOk) {
    const el = $('padronStatus');
    if (!el) return;
    if (!msg) { el.style.display = 'none'; el.innerHTML = ''; return; }
    el.style.display = 'block';
    el.className = esOk ? 'info-box' : 'err';
    el.innerHTML = msg;
  }

  function abrirPadron() {
    if (!padronDropBound) {
      const dz = $('dropPadron');
      ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
      dz.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) cargarArchivoPadron(e.dataTransfer.files[0]); });
      padronDropBound = true;
    }
    mostrarStatusPadron('');
    $('btnPadronRestaurar').style.display = PADRON_LOCAL ? 'inline-block' : 'none';
    renderPadron();
    $('dlgPadron').showModal();
  }

  async function decodificarTextoCSV(file) {
    if (typeof file.arrayBuffer === 'function' && typeof TextDecoder !== 'undefined') {
      const buf = await file.arrayBuffer();
      const utf8 = new TextDecoder('utf-8').decode(buf);
      if (utf8.indexOf('\uFFFD') >= 0) {
        try { return new TextDecoder('windows-1252').decode(buf); } catch (e) { /* fallback */ }
      }
      return utf8;
    }
    return file.text();
  }

  async function cargarArchivoPadron(file) {
    if (!file) return;
    mostrarStatusPadron('');
    const nombre = file.name || 'archivo';
    try {
      const hojas = {};
      let nombresHojas = [];
      if (/\.csv$/i.test(nombre)) {
        const txt = await decodificarTextoCSV(file);
        const rows = parsearCSVTexto(txt.replace(/^\uFEFF/, ''));
        hojas['CSV'] = rows;
        nombresHojas = ['CSV'];
      } else if (/\.(xlsx|xls|ods)$/i.test(nombre)) {
        if (!window.XLSX) {
          return mostrarStatusPadron('No se cargó la librería XLSX (revisá tu conexión a internet o subí el archivo como CSV UTF-8).');
        }
        const buf = await file.arrayBuffer();
        const wb = window.XLSX.read(buf, { type: 'array', cellDates: false });
        nombresHojas = wb.SheetNames || [];
        nombresHojas.forEach(sn => {
          hojas[sn] = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '', raw: true });
        });
      } else {
        return mostrarStatusPadron('Formato no soportado. Subí un archivo .csv (UTF-8), .xlsx, .xls o .ods.');
      }
      if (!nombresHojas.length) return mostrarStatusPadron('El archivo no contiene hojas con datos.');

      let mejorHoja = nombresHojas[0], mejorScore = -1;
      nombresHojas.forEach(sn => {
        const rows = hojas[sn] || [];
        const val = C.validarColumnasPadron(rows[0] || []);
        const bonus = /^general$/i.test(sn.trim()) ? 2 : (/detalle visitas/i.test(sn) ? 1.5 : 0);
        const sc = (val.ok ? 100 : 0) + val.coincidencias.length + bonus;
        if (sc > mejorScore) { mejorScore = sc; mejorHoja = sn; }
      });

      PADRON_UI = {
        archivo: nombre,
        hojas: hojas,
        nombresHojas: nombresHojas,
        hojaActiva: mejorHoja,
        mapeo: {},
        diffTab: 'altas',
        aplicarBajas: true,
        syncSheets: !!url(),
        registrarEmergentes: true,
        mesEmergente: C.mesEmergenteActual(),
        val: null,
        parsed: null,
        diff: null
      };
      recomputarPadronUI();
      renderPadron();
    } catch (e) {
      mostrarStatusPadron('Error al leer el archivo: ' + esc(e && e.message || e));
    }
  }

  function recomputarPadronUI() {
    if (!PADRON_UI) return;
    const rows = PADRON_UI.hojas[PADRON_UI.hojaActiva] || [];
    const val = C.validarColumnasPadron(rows[0] || [], PADRON_UI.mapeo);
    PADRON_UI.val = val;
    if (val.ok) {
      const actuales = baseVisitas();
      const parsed = C.parsearFilasPadron(rows, val, actuales);
      const mapaOct = C.indexarCruceOctubre(D.historico);
      const diff = C.compararPadron(actuales, parsed.visitas, INTENTOS, mapaOct);
      PADRON_UI.parsed = parsed;
      PADRON_UI.diff = diff;
      if (diff.altas.length) PADRON_UI.diffTab = 'altas';
      else if (diff.bajas.length) PADRON_UI.diffTab = 'bajas';
      else if (diff.cambiosTareas.length) PADRON_UI.diffTab = 'tareas';
      else if (diff.otrasModificadas.length) PADRON_UI.diffTab = 'otras';
    } else {
      PADRON_UI.parsed = null;
      PADRON_UI.diff = null;
    }
  }

  function cambiarHojaPadron(sn) {
    if (!PADRON_UI || !PADRON_UI.hojas[sn]) return;
    PADRON_UI.hojaActiva = sn;
    PADRON_UI.mapeo = {};
    recomputarPadronUI();
    renderPadron();
  }

  function remapearColumnaPadron(colEsperada, idxVal) {
    if (!PADRON_UI) return;
    if (idxVal === '') delete PADRON_UI.mapeo[colEsperada];
    else PADRON_UI.mapeo[colEsperada] = parseInt(idxVal, 10);
    recomputarPadronUI();
    renderPadron();
  }

  function setPadronOpt(k, val) {
    if (!PADRON_UI) return;
    PADRON_UI[k] = val;
    renderPadron();
  }

  function renderPadron() {
    const wrapHoja = $('padronHojaWrap');
    const cont = $('padronContenido');
    const btnOk = $('btnAplicarPadron');
    const btnCsv = $('btnPadronDiffCsv');
    const btnJs = $('btnPadronDatosJs');
    $('btnPadronRestaurar').style.display = PADRON_LOCAL ? 'inline-block' : 'none';

    if (!PADRON_UI) {
      wrapHoja.style.display = 'none';
      cont.innerHTML = '';
      btnOk.disabled = true;
      btnCsv.style.display = 'none';
      btnJs.style.display = 'none';
      $('padronResumen').textContent = 'Subí un archivo .csv (UTF-8), .xlsx o .ods para iniciar la validación';
      return;
    }

    const { archivo, nombresHojas, hojaActiva, val, parsed, diff } = PADRON_UI;
    const rows = PADRON_UI.hojas[hojaActiva] || [];
    wrapHoja.style.display = 'flex';
    wrapHoja.innerHTML = `<strong>📄 ${esc(archivo)}</strong>` +
      (nombresHojas.length > 1
        ? `<label style="display:inline-flex;align-items:center;gap:6px">Hoja a importar: <select style="width:auto" onchange="App.cambiarHojaPadron(this.value)">${nombresHojas.map(sn => `<option value="${esc(sn)}" ${sn === hojaActiva ? 'selected' : ''}>${esc(sn)} (${Math.max(0, (PADRON_UI.hojas[sn] || []).length - 1)} filas)</option>`).join('')}</select></label>`
        : `<span class="note">Hoja: ${esc(hojaActiva)} (${Math.max(0, rows.length - 1)} filas)</span>`);

    const hayNovedades = val.nuevasDesconocidas.length || val.faltantes.length || val.cambiosFormato.length || val.cambiosPosicion.length || val.duplicadas.length;
    const clsVal = !val.ok ? 'bad' : (hayNovedades ? 'warn' : 'ok');
    const titVal = !val.ok
      ? `❌ Validador de columnas: faltan ${val.faltantesObligatorias.length} columna(s) obligatoria(s)`
      : (hayNovedades
        ? '⚠ Validador de columnas: esquema válido, pero se detectaron cambios en encabezados'
        : '✅ Validador de columnas: todas las columnas esperadas (A..W) coinciden exactamente');

    let h = `<div class="val-box ${clsVal}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <strong>${titVal}</strong>
        <div class="chip-list" style="margin:0">
          <span class="pill p-ok">Encontradas: ${val.coincidencias.length}/${C.COLUMNAS_PADRON.length}</span>
          ${val.faltantesObligatorias.length ? `<span class="pill p-bad">Obligatorias faltantes: ${val.faltantesObligatorias.length}</span>` : ''}
          ${val.faltantes.length - val.faltantesObligatorias.length > 0 ? `<span class="pill p-warn">Opcionales faltantes: ${val.faltantes.length - val.faltantesObligatorias.length}</span>` : ''}
          ${val.nuevasDesconocidas.length ? `<span class="pill p-warn">Columnas nuevas: ${val.nuevasDesconocidas.length}</span>` : ''}
          ${val.cambiosFormato.length ? `<span class="pill p-ag">Tildes/mayúsculas: ${val.cambiosFormato.length}</span>` : ''}
          ${val.cambiosPosicion.length ? `<span class="pill p-ag">Orden cambiado: ${val.cambiosPosicion.length}</span>` : ''}
          ${val.duplicadas.length ? `<span class="pill p-bad">Duplicadas: ${val.duplicadas.length}</span>` : ''}
        </div>
      </div>`;

    const remapeadas = val.coincidencias.filter(c => c.estado === 'remapeada');
    if (val.faltantes.length || remapeadas.length) {
      const todasOpciones = val.headers.map((hd, i) => ({ idx: i, letra: C.letraCol(i), nombre: hd || '(sin título)' })).filter(o => o.nombre !== '(sin título)');
      h += `<div style="margin-top:8px"><strong>Columnas faltantes o renombradas</strong> <span class="note">(si en el Excel le cambiaron el nombre, podés asociarla acá)</span>
        <table class="diff-tbl" style="margin-top:6px"><thead><tr><th>Columna esperada</th><th>Tipo</th><th>Sugerencia</th><th>Mapear a columna del archivo</th></tr></thead><tbody>`;
      val.faltantes.forEach(f => {
        const sugTxt = f.sugerencias.length
          ? f.sugerencias.slice(0, 2).map(s => `<b>${esc(s.letra)}: "${esc(s.nombre)}"</b> (${esc(s.motivo)})`).join(' · ')
          : '<span class="note">Sin sugerencia clara</span>';
        const optsCol = '<option value="">— No mapear —</option>' + todasOpciones.map(o => {
          const esSug = f.sugerencias.some(s => s.idx === o.idx);
          return `<option value="${o.idx}">${esSug ? '★ ' : ''}${o.letra}: ${esc(o.nombre)}</option>`;
        }).join('');
        h += `<tr style="cursor:default"><td><b>${esc(f.esperada)}</b> <span class="note">(esp. ${f.letraEsperada})</span></td>
          <td>${f.obligatoria ? '<span class="pill p-bad">Obligatoria</span>' : '<span class="pill p-sin">Opcional</span>'}</td>
          <td>${sugTxt}</td>
          <td><select style="padding:3px 6px;font-size:12px" onchange="App.remapearColumnaPadron('${esc(f.esperada)}',this.value)">${optsCol}</select></td></tr>`;
      });
      remapeadas.forEach(c => {
        const optsCol = '<option value="">— Quitar mapeo manual —</option>' + todasOpciones.map(o => `<option value="${o.idx}" ${o.idx === c.idx ? 'selected' : ''}>${o.letra}: ${esc(o.nombre)}</option>`).join('');
        h += `<tr style="cursor:default"><td><b>${esc(c.esperada)}</b></td><td><span class="pill p-ai">Remapeada</span></td>
          <td>Asociada a <b>${c.letra}: "${esc(c.encontrada)}"</b></td>
          <td><select style="padding:3px 6px;font-size:12px" onchange="App.remapearColumnaPadron('${esc(c.esperada)}',this.value)">${optsCol}</select></td></tr>`;
      });
      h += '</tbody></table></div>';
    }

    if (val.agregadas.length) {
      h += `<div style="margin-top:8px"><strong>Columnas adicionales detectadas en el archivo (${val.agregadas.length}):</strong>
        <div class="chip-list">${val.agregadas.map(a => `<span class="pill ${a.esAuxiliarConocida ? 'p-ag' : 'p-warn'}">${a.letra}: ${esc(a.nombre)}${a.esAuxiliarConocida ? ' (auxiliar)' : ' (NUEVA)'}</span>`).join('')}</div>
        <div class="note" style="margin-top:4px">Las columnas marcadas como <b>NUEVA</b> no estaban en el esquema A..W. No rompen la importación, pero revisá si alguna corresponde a un campo renombrado.</div></div>`;
    }
    if (val.cambiosFormato.length) {
      h += `<div class="note" style="margin-top:6px">🔄 <b>Cambio de mayúsculas/tildes:</b> ${val.cambiosFormato.map(c => `${esc(c.esperada)} → "${esc(c.encontrada)}" (${c.letra})`).join(' · ')}</div>`;
    }
    if (val.cambiosPosicion.length) {
      h += `<div class="note" style="margin-top:4px">↔ <b>Cambio de posición</b> (se lee por nombre, sin problema): ${val.cambiosPosicion.map(c => `${esc(c.esperada)} (${c.letraEsperada} → ${c.letra})`).join(' · ')}</div>`;
    }
    if (val.duplicadas.length) {
      h += `<div class="venc" style="font-size:12px;margin-top:4px">⚠ <b>Encabezados duplicados:</b> ${val.duplicadas.map(d => `"${esc(d.nombre)}" en ${d.primeraLetra} y ${d.letra} (se usa la primera)`).join(' · ')}</div>`;
    }

    h += `<details style="margin-top:8px"><summary class="note" style="cursor:pointer">Ver detalle completo de mapeo (${val.coincidencias.length} columnas mapeadas)</summary>
      <table class="diff-tbl"><thead><tr><th>Esperada</th><th>Letra esp.</th><th>En archivo</th><th>Letra arch.</th><th>Estado</th></tr></thead><tbody>
      ${val.coincidencias.map(c => `<tr style="cursor:default"><td>${esc(c.esperada)}</td><td>${c.letraEsperada}</td><td>${esc(c.encontrada)}</td><td>${c.letra}</td><td><span class="pill ${c.estado === 'exacta' ? 'p-ok' : (c.estado === 'remapeada' ? 'p-ai' : 'p-ag')}">${c.estado}</span></td></tr>`).join('')}
      </tbody></table></details></div>`;

    if (val.ok && parsed && diff) {
      h += `<div class="cards" style="margin:12px 0 8px">
        <div class="card ok"><div class="k">Altas (nuevas)</div><div class="v" style="color:var(--ok)">+${fmt(diff.altas.length)}</div><div class="s">ingresan al padrón</div></div>
        <div class="card bad"><div class="k">Bajas (eliminadas)</div><div class="v" style="color:var(--bad)">-${fmt(diff.bajas.length)}</div><div class="s">${diff.bajasConGestion.length ? `<span class="venc">${diff.bajasConGestion.length} con gestión/PDF</span>` : 'sin gestión cargada'}</div></div>
        <div class="card warn"><div class="k">Cambios de tareas</div><div class="v" style="color:#5B21B6">${fmt(diff.cambiosTareas.length)}</div><div class="s">mismo CUIT + Estab (conserva agenda)</div></div>
        <div class="card"><div class="k">Cambios de plazo / datos</div><div class="v">${fmt(diff.otrasModificadas.length)}</div><div class="s">${fmt(diff.sinCambios.length)} sin cambios</div></div>
      </div>`;

      if (diff.bajasConGestion.length) {
        h += `<div class="val-box bad"><strong>⚠ Atención: ${diff.bajasConGestion.length} visita(s) eliminada(s) del archivo ya tienen gestión o PDF cargado.</strong>
          <div class="note" style="margin-top:3px">Sus registros en <code>Seguimiento_Intentos</code> nunca se borran, y se registran en <code>Historial_ABM</code> y <code>Bajas_Historico</code>. Revisá la pestaña "Bajas" antes de confirmar.</div></div>`;
      }
      if (parsed.duplicadosOmitidos.length || parsed.filasSinFecha) {
        h += `<div class="note" style="margin:4px 0">Avisos del archivo: ${parsed.duplicadosOmitidos.length ? `<b>${parsed.duplicadosOmitidos.length} duplicado(s) exacto(s)</b> fuera de obras omitidos. ` : ''}${parsed.filasSinFecha ? `<b>${parsed.filasSinFecha} fila(s)</b> sin Fecha máxima válida en columna R.` : ''}</div>`;
      }

      h += `<div class="opt-row">
        <label><input type="checkbox" ${PADRON_UI.aplicarBajas ? 'checked' : ''} onchange="App.setPadronOpt('aplicarBajas',this.checked)"> Aplicar bajas (quitar las ${diff.bajas.length} eliminadas${PADRON_UI.syncSheets ? ' y respaldarlas en Bajas_Historico + Historial_ABM' : ''})</label>
        <label><input type="checkbox" ${PADRON_UI.syncSheets ? 'checked' : ''} ${url() ? '' : 'disabled'} onchange="App.setPadronOpt('syncSheets',this.checked)"> Sincronizar con Google Sheets (actualiza General, Historial_ABM y preserva X..AJ)</label>
        <label><input type="checkbox" ${PADRON_UI.registrarEmergentes ? 'checked' : ''} onchange="App.setPadronOpt('registrarEmergentes',this.checked)"> Alimentar <b>Visitas emergentes mensuales</b> con las ${diff.altas.length} alta(s) · Mes: <input style="width:74px;padding:2px 6px;font-size:12px" value="${esc(PADRON_UI.mesEmergente)}" onchange="App.setPadronOpt('mesEmergente',this.value.trim())"></label>
      </div>`;

      const dt = PADRON_UI.diffTab;
      h += `<div class="diff-tabs">
        <button type="button" class="${dt === 'altas' ? 'on' : ''}" onclick="App.setPadronOpt('diffTab','altas')">Altas (+${diff.altas.length})</button>
        <button type="button" class="${dt === 'bajas' ? 'on' : ''}" onclick="App.setPadronOpt('diffTab','bajas')">Bajas (-${diff.bajas.length})</button>
        <button type="button" class="${dt === 'tareas' ? 'on' : ''}" onclick="App.setPadronOpt('diffTab','tareas')">Cambios de tareas (${diff.cambiosTareas.length})</button>
        <button type="button" class="${dt === 'otras' ? 'on' : ''}" onclick="App.setPadronOpt('diffTab','otras')">Otros cambios (${diff.otrasModificadas.length})</button>
        ${parsed.duplicadosOmitidos.length ? `<button type="button" class="${dt === 'dups' ? 'on' : ''}" onclick="App.setPadronOpt('diffTab','dups')">Duplicados omitidos (${parsed.duplicadosOmitidos.length})</button>` : ''}
      </div>`;

      h += '<div style="max-height:250px;overflow:auto;border:1px solid var(--line);border-radius:8px">';
      if (dt === 'altas') {
        h += `<table class="diff-tbl"><thead><tr><th>CUIT</th><th>Empleador</th><th>Estab (M)</th><th>Localidad</th><th>Tareas</th><th>Fecha máx. (R)</th></tr></thead><tbody>` +
          (diff.altas.length ? diff.altas.slice(0, 120).map(v => `<tr style="cursor:default"><td>${esc(v.cuit)}</td><td>${esc(v.empleador)}</td><td>${esc(v.nroEstab)}</td><td>${esc(v.localidad)}</td><td>${esc(C.formatearTareas(v.tareas))}</td><td>${C.aDMY(v.fechaMax)}</td></tr>`).join('') : '<tr><td colspan="6" class="note">Sin altas nuevas.</td></tr>') +
          '</tbody></table>';
      } else if (dt === 'bajas') {
        h += `<table class="diff-tbl"><thead><tr><th>CUIT</th><th>Empleador</th><th>Estab (M)</th><th>Tareas</th><th>Fecha máx. (R)</th><th>Gestión</th></tr></thead><tbody>` +
          (diff.bajas.length ? diff.bajas.slice(0, 120).map(b => `<tr style="cursor:default"><td>${esc(b.visita.cuit)}</td><td>${esc(b.visita.empleador)}</td><td>${esc(b.visita.nroEstab)}</td><td>${esc(C.formatearTareas(b.visita.tareas))}</td><td>${C.aDMY(b.visita.fechaMax)}</td><td>${b.tieneGestion ? `<span class="pill p-bad">⚠ ${b.cantIntentos ? b.cantIntentos + ' intento(s)' : 'PDF Oct'}</span>` : '<span class="pill p-sin">Sin gestión</span>'}</td></tr>`).join('') : '<tr><td colspan="6" class="note">Sin bajas.</td></tr>') +
          '</tbody></table>';
      } else if (dt === 'tareas') {
        h += `<table class="diff-tbl"><thead><tr><th>CUIT</th><th>Empleador</th><th>Estab (M)</th><th>Diff de tareas</th><th>Plazo (R)</th><th>Gestión</th></tr></thead><tbody>` +
          (diff.cambiosTareas.length ? diff.cambiosTareas.slice(0, 120).map(m => {
            const dTar = m.diffTareas || C.diffTareas(m.anterior.tareas, m.nueva.tareas);
            const chips = dTar.agregadas.map(t => `<span class="diff-add">+ ${esc(t)}</span>`).join('') +
                          dTar.quitadas.map(t => `<span class="diff-del">− ${esc(t)}</span>`).join('');
            const plazoTxt = m.anterior.fechaMax !== m.nueva.fechaMax ? `${C.aDMY(m.anterior.fechaMax)} → <b>${C.aDMY(m.nueva.fechaMax)}</b>` : C.aDMY(m.nueva.fechaMax);
            return `<tr style="cursor:default"><td>${esc(m.nueva.cuit)}</td><td>${esc(m.nueva.empleador)}</td><td>${esc(m.nueva.nroEstab)}</td><td>${chips || esc(C.formatearTareas(m.nueva.tareas))}<div class="note">Ahora: ${esc(C.formatearTareas(m.nueva.tareas))}</div></td><td>${plazoTxt}</td><td>${m.tieneGestion ? '<span class="pill p-ag">Conserva agenda</span>' : '<span class="note">–</span>'}</td></tr>`;
          }).join('') : '<tr><td colspan="6" class="note">Sin cambios de tareas en establecimientos existentes.</td></tr>') +
          '</tbody></table>';
      } else if (dt === 'otras') {
        h += `<table class="diff-tbl"><thead><tr><th>CUIT</th><th>Empleador</th><th>Estab (M)</th><th>Cambios detectados</th></tr></thead><tbody>` +
          (diff.otrasModificadas.length ? diff.otrasModificadas.slice(0, 120).map(m => `<tr style="cursor:default"><td>${esc(m.nueva.cuit)}</td><td>${esc(m.nueva.empleador)}</td><td>${esc(m.nueva.nroEstab)}</td><td>${m.cambios.map(c => `<b>${esc(c.campo)}:</b> ${esc(c.key === 'fechaMax' ? C.aDMY(c.antes) : c.antes) || '–'} → <b>${esc(c.key === 'fechaMax' ? C.aDMY(c.despues) : c.despues) || '–'}</b>`).join('<br>')}</td></tr>`).join('') : '<tr><td colspan="4" class="note">Sin otros cambios de plazo o datos.</td></tr>') +
          '</tbody></table>';
      } else {
        h += `<table class="diff-tbl"><thead><tr><th>Fila</th><th>CUIT</th><th>Empleador</th><th>Estab (M)</th><th>Tareas</th><th>Fecha máx.</th></tr></thead><tbody>` +
          parsed.duplicadosOmitidos.slice(0, 100).map(d => `<tr style="cursor:default"><td>${d.fila}</td><td>${esc(d.cuit)}</td><td>${esc(d.empleador)}</td><td>${esc(d.nroEstab)}</td><td>${esc(d.tareas)}</td><td>${C.aDMY(d.fechaMax)}</td></tr>`).join('') +
          '</tbody></table>';
      }
      h += '</div>';

      const totalFinal = parsed.visitas.length + (PADRON_UI.aplicarBajas ? 0 : diff.bajas.length);
      $('padronResumen').textContent = `Resultado: ${fmt(totalFinal)} visitas (+${diff.altas.length} altas · ${PADRON_UI.aplicarBajas ? '-' + diff.bajas.length + ' bajas' : diff.bajas.length + ' bajas conservadas'} · ${diff.cambiosTareas.length} cambios de tareas · ${diff.otrasModificadas.length} otros)`;
      btnOk.disabled = false;
      btnCsv.style.display = 'inline-block';
      btnJs.style.display = 'inline-block';
    } else {
      $('padronResumen').textContent = 'Resolvé las columnas obligatorias faltantes para habilitar la actualización';
      btnOk.disabled = true;
      btnCsv.style.display = 'none';
      btnJs.style.display = 'none';
    }

    cont.innerHTML = h;
  }

  function construirVisitasFinalesPadron() {
    if (!PADRON_UI || !PADRON_UI.parsed || !PADRON_UI.diff) return [];
    const altasIds = {};
    PADRON_UI.diff.altas.forEach(a => { altasIds[a.id] = true; });
    const mesEm = (PADRON_UI.mesEmergente || C.mesEmergenteActual()).trim();
    const base = PADRON_UI.parsed.visitas.map(v => {
      if (PADRON_UI.registrarEmergentes && altasIds[v.id] && !v.mesEmergente) {
        return Object.assign({}, v, { mesEmergente: mesEm });
      }
      return v;
    });
    if (!PADRON_UI.aplicarBajas) {
      PADRON_UI.diff.bajas.forEach(b => base.push(b.visita));
    }
    return base;
  }

  function descargarDiffCSV() {
    if (!PADRON_UI || !PADRON_UI.diff) return;
    const { altas, cambiosTareas, otrasModificadas, bajas } = PADRON_UI.diff;
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lineas = [['Tipo', 'CUIT', 'Empleador', 'Estab (M)', 'Tareas', 'Fecha Max (Col R)', 'Detalle Cambios / Gestion'].map(q).join(',')];
    altas.forEach(v => lineas.push(['ALTA', v.cuit, v.empleador, v.nroEstab, C.formatearTareas(v.tareas), C.aDMY(v.fechaMax), 'Registro nuevo'].map(q).join(',')));
    cambiosTareas.forEach(m => {
      const dt = m.diffTareas || C.diffTareas(m.anterior.tareas, m.nueva.tareas);
      const det = (dt.agregadas.length ? '+ ' + dt.agregadas.join(', ') : '') + (dt.quitadas.length ? (dt.agregadas.length ? ' | ' : '') + '- ' + dt.quitadas.join(', ') : '');
      lineas.push(['CAMBIO_TAREA', m.nueva.cuit, m.nueva.empleador, m.nueva.nroEstab, C.formatearTareas(m.nueva.tareas), C.aDMY(m.nueva.fechaMax), det].map(q).join(','));
    });
    otrasModificadas.forEach(m => lineas.push(['MODIFICADA', m.nueva.cuit, m.nueva.empleador, m.nueva.nroEstab, C.formatearTareas(m.nueva.tareas), C.aDMY(m.nueva.fechaMax), m.cambios.map(c => `${c.campo}: ${c.antes} -> ${c.despues}`).join(' | ')].map(q).join(',')));
    bajas.forEach(b => lineas.push(['BAJA', b.visita.cuit, b.visita.empleador, b.visita.nroEstab, C.formatearTareas(b.visita.tareas), C.aDMY(b.visita.fechaMax), b.tieneGestion ? 'CON GESTION/PDF' : 'Sin gestion'].map(q).join(',')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lineas.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'reporte_cambios_padron_' + C.hoyISO() + '.csv';
    a.click();
  }

  function descargarDatosJS() {
    if (!PADRON_UI || !PADRON_UI.parsed) return;
    const ahora = new Date();
    const gen = C.hoyISO(ahora) + ' ' + String(ahora.getHours()).padStart(2, '0') + ':' + String(ahora.getMinutes()).padStart(2, '0');
    const payload = { generado: gen, visitas: construirVisitasFinalesPadron(), historico: D.historico || [], historialABM: movimientosABMUnificados() };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['window.SEG_DATA = ' + JSON.stringify(payload) + ';\n'], { type: 'application/javascript;charset=utf-8' }));
    a.download = 'datos.js';
    a.click();
  }

  function parsearCambiosDetalleABM(detalle) {
    const out = [];
    String(detalle || '').split(' | ').forEach(seg => {
      const s = seg.trim();
      if (!s) return;
      const m = s.match(/^([^:]+):\s*(.*?)\s*→\s*(.*)$/);
      if (m) out.push({ campo: m[1].trim(), antes: m[2].trim(), despues: m[3].trim() });
    });
    return out;
  }

  function esValorVacioABM(val) {
    const s = String(val == null ? '' : val).trim();
    return !s || s === '–' || s === '-' || /^null$/i.test(s);
  }

  function pillTipoABM(mOrTipo) {
    const esObj = mOrTipo && typeof mOrTipo === 'object';
    const tipo = esObj ? mOrTipo.tipo : mOrTipo;
    if (tipo === 'ALTA') return '<span class="pill p-ok">✔ Alta</span>';
    if (tipo === 'BAJA') return '<span class="pill p-bad">✖ Baja</span>';
    if (tipo === 'CAMBIO_TAREA') return '<span class="pill p-chg">⇄ Cambio de tareas</span>';
    if (tipo === 'CAMBIO_PLAZO') return '<span class="pill p-ag">📅 Cambio de plazo</span>';
    if (esObj) {
      const pares = parsearCambiosDetalleABM(mOrTipo.detalle);
      if (pares.length) {
        const campos = Array.from(new Set(pares.map(p => p.campo)));
        return `<span class="pill p-warn">✎ ${esc(campos.join(' + '))}</span>`;
      }
    }
    return '<span class="pill p-warn">✎ Modificación</span>';
  }

  function badgeNovedadABM(m) {
    if (!m) return '';
    const tip = `ABM ${m.fechaABM || ''} · ${m.detalle || m.tipo}`;
    if (m.tipo === 'ALTA') return `<span class="pill p-ok" title="${esc(tip)}">✔ Alta ABM</span>`;
    if (m.tipo === 'CAMBIO_TAREA') return `<span class="pill p-chg" title="${esc(tip)}">⇄ Tareas ABM</span>`;
    if (m.tipo === 'CAMBIO_PLAZO') return `<span class="pill p-ag" title="${esc(tip)}">📅 Plazo ABM</span>`;
    const pares = parsearCambiosDetalleABM(m.detalle);
    const lbl = pares.length ? pares.map(p => p.campo).slice(0, 2).join('+') : 'Modif.';
    return `<span class="pill p-warn" title="${esc(tip)}">✎ ${esc(lbl)}</span>`;
  }

  function celdaDetalleABM(m) {
    if (m.tipo === 'CAMBIO_TAREA') {
      const adds = (m.tareasAgregadas || '').split(' · ').filter(Boolean).map(t => `<span class="diff-add">+ ${esc(t)}</span>`).join('');
      const dels = (m.tareasQuitadas || '').split(' · ').filter(Boolean).map(t => `<span class="diff-del">− ${esc(t)}</span>`).join('');
      return `${adds}${dels}<div class="note">Quedó: ${esc(m.tareasDespues || '–')}</div>`;
    }
    if (m.tipo === 'ALTA') return `<span class="diff-add">+ ${esc(m.tareasDespues || m.detalle || '–')}</span>`;
    if (m.tipo === 'BAJA') return `<span class="diff-del">− ${esc(m.tareasAntes || '–')}</span>`;
    const pares = parsearCambiosDetalleABM(m.detalle);
    if (pares.length) {
      const htmlPares = pares.map(p => {
        const vacioA = esValorVacioABM(p.antes);
        const vacioB = esValorVacioABM(p.despues);
        if (vacioA && !vacioB) {
          return `<div><b>${esc(p.campo)}:</b> <span class="diff-add">+ ${esc(p.despues)}</span> <span class="note">(agregado)</span></div>`;
        }
        if (!vacioA && vacioB) {
          return `<div><b>${esc(p.campo)}:</b> <span class="diff-del">− ${esc(p.antes)}</span> <span class="note">(quitado)</span></div>`;
        }
        return `<div><b>${esc(p.campo)}:</b> <span class="diff-del">− ${esc(p.antes)}</span> <span class="diff-add">+ ${esc(p.despues)}</span></div>`;
      }).join('');
      return `${htmlPares}${m.tareasDespues ? `<div class="note">Tarea: ${esc(m.tareasDespues)}</div>` : ''}`;
    }
    return `${esc(m.detalle || '')}${m.tareasDespues ? `<div class="note">Tarea: ${esc(m.tareasDespues)}</div>` : ''}`;
  }

  function celdaPlazoABM(m) {
    if (m.fechaMaxAntes && m.fechaMaxDespues && m.fechaMaxAntes !== m.fechaMaxDespues) {
      return `${C.aDMY(m.fechaMaxAntes)} → <b>${C.aDMY(m.fechaMaxDespues)}</b>`;
    }
    return C.aDMY(m.fechaMaxDespues || m.fechaMaxAntes) || '–';
  }

  function renderPopupResumenABM() {
    const lote = ULTIMO_LOTE_ABM;
    if (!lote || !$('abmPopBody')) return;
    const r = lote.resumen;
    const movs = lote.movimientos || [];
    $('abmPopTitulo').textContent = `Novedades del Padrón Registradas · ${lote.fechaABM}`;
    $('abmPopSub').textContent = `Fecha de ABM: ${lote.fechaABM} · ${movs.length} movimiento(s) guardados`;

    const filtrados = movs.filter(m => {
      if (abmPopTab === 'altas') return m.tipo === 'ALTA';
      if (abmPopTab === 'bajas') return m.tipo === 'BAJA';
      if (abmPopTab === 'tareas') return m.tipo === 'CAMBIO_TAREA';
      if (abmPopTab === 'otras') return m.tipo === 'CAMBIO_PLAZO' || m.tipo === 'MODIFICACION';
      return true;
    });

    let h = `<div class="cards" style="margin:0 0 12px">
      <div class="card ok"><div class="k">Altas registradas</div><div class="v" style="color:var(--ok)">+${fmt(r.altas)}</div><div class="s">nuevas visitas incorporadas</div></div>
      <div class="card bad"><div class="k">Bajas registradas</div><div class="v" style="color:var(--bad)">-${fmt(r.bajas)}</div><div class="s">${r.bajasConGestion ? `<span class="venc">${r.bajasConGestion} tenían gestión</span>` : 'sin gestión previa'}</div></div>
      <div class="card warn"><div class="k">Cambios de tareas</div><div class="v" style="color:#5B21B6">${fmt(r.cambiosTareas)}</div><div class="s">actualizadas manteniendo historial</div></div>
      <div class="card"><div class="k">Otros cambios</div><div class="v">${fmt(r.otrasModificadas)}</div><div class="s">plazos (col. R) u observaciones</div></div>
    </div>`;

    h += `<div class="diff-tabs">
      <button type="button" class="${abmPopTab === 'resumen' ? 'on' : ''}" onclick="App.setAbmPopTab('resumen')">Todos (${movs.length})</button>
      <button type="button" class="${abmPopTab === 'altas' ? 'on' : ''}" onclick="App.setAbmPopTab('altas')">Altas (+${r.altas})</button>
      <button type="button" class="${abmPopTab === 'bajas' ? 'on' : ''}" onclick="App.setAbmPopTab('bajas')">Bajas (-${r.bajas})</button>
      <button type="button" class="${abmPopTab === 'tareas' ? 'on' : ''}" onclick="App.setAbmPopTab('tareas')">Cambios de tareas (${r.cambiosTareas})</button>
      <button type="button" class="${abmPopTab === 'otras' ? 'on' : ''}" onclick="App.setAbmPopTab('otras')">Otros (${r.otrasModificadas})</button>
    </div>`;

    h += `<div style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table class="diff-tbl"><thead><tr>
      <th>Cambio</th><th>CUIT</th><th>Empleador</th><th>Estab (M)</th><th>Ámbito</th><th>Detalle del cambio (antes → ahora)</th><th>Fecha máx. (R)</th><th>Gestión</th>
    </tr></thead><tbody>`;
    if (filtrados.length) {
      filtrados.slice(0, 150).forEach(m => {
        h += `<tr style="cursor:default">
          <td>${pillTipoABM(m)}</td>
          <td>${esc(m.cuit)}</td>
          <td>${esc(m.empleador)}</td>
          <td>${esc(m.nroEstab)}</td>
          <td>${esc(m.ambito)}</td>
          <td>${celdaDetalleABM(m)}</td>
          <td>${celdaPlazoABM(m)}</td>
          <td>${m.teniaGestion && m.teniaGestion !== 'No' ? `<span class="pill p-warn">${esc(m.teniaGestion)}</span>` : '<span class="note">No</span>'}</td>
        </tr>`;
      });
    } else {
      h += '<tr><td colspan="8" class="note" style="padding:18px;text-align:center">No hubo movimientos de este tipo en el listado cargado.</td></tr>';
    }
    h += '</tbody></table></div>';
    $('abmPopBody').innerHTML = h;
  }

  async function aplicarPadron() {
    if (!PADRON_UI || !PADRON_UI.val || !PADRON_UI.val.ok || !PADRON_UI.parsed) return;
    const btn = $('btnAplicarPadron');
    btn.disabled = true;
    mostrarStatusPadron('');
    const finales = construirVisitasFinalesPadron();
    const ahora = new Date();
    const gen = C.hoyISO(ahora) + ' ' + String(ahora.getHours()).padStart(2, '0') + ':' + String(ahora.getMinutes()).padStart(2, '0');
    const usuario = load(LS_USER, '');
    const loteABM = C.construirLoteABM(PADRON_UI.diff, {
      fechaABM: gen,
      archivo: PADRON_UI.archivo,
      usuario: usuario,
      aplicarBajas: !!PADRON_UI.aplicarBajas
    });

    // 1. Migrar IDs en INTENTOS y COLA locales cuando cambió Tareas o Fecha máx.
    (PADRON_UI.diff.migracionesId || []).forEach(m => {
      if (INTENTOS[m.idAnterior] && m.idAnterior !== m.idNuevo) {
        const comb = (INTENTOS[m.idNuevo] || []).concat(INTENTOS[m.idAnterior]);
        const porN = {};
        comb.forEach(x => { porN[x.n] = x; });
        INTENTOS[m.idNuevo] = Object.values(porN).sort((a, b) => a.n - b.n);
        delete INTENTOS[m.idAnterior];
      }
      COLA.forEach(q => { if (q.id === m.idAnterior) q.id = m.idNuevo; });
    });
    save(LS_INT, INTENTOS);
    save(LS_COLA, COLA);

    // 2. Guardar movimientos en el historial ABM local
    if (loteABM.movimientos.length) {
      ABM_LOCAL = ABM_LOCAL || { ts: '', movimientos: [] };
      ABM_LOCAL.movimientos = (ABM_LOCAL.movimientos || []).concat(loteABM.movimientos);
      ABM_LOCAL.ts = ahora.toISOString();
      save(LS_ABM, ABM_LOCAL);
    }

    // 3. Actualizar padrón local inmediatamente
    const nuevoLocal = { generado: gen, ts: ahora.toISOString(), archivo: PADRON_UI.archivo, visitas: finales };
    PADRON_LOCAL = nuevoLocal;
    save(LS_PADRON, PADRON_LOCAL);
    recalcular();
    render();

    // 4. Mostrar el Pop-up de Novedades ABM con Fecha de ABM
    ULTIMO_LOTE_ABM = loteABM;
    abmPopTab = 'resumen';
    renderPopupResumenABM();
    $('dlgPadron').close();
    if ($('dlgResumenABM')) {
      $('abmPopSyncInfo').textContent = PADRON_UI.syncSheets && url()
        ? 'Sincronizando padrón e Historial_ABM con Google Sheets…'
        : `Guardado en la app (${loteABM.movimientos.length} movimiento(s) ABM con fecha ${gen}).`;
      $('dlgResumenABM').showModal();
    }

    // 5. Sincronizar con Google Sheets (General + Bajas_Historico + Visitas emergentes + Historial_ABM)
    if (PADRON_UI.syncSheets && url()) {
      try {
        const res = await post({
          action: 'syncPadron',
          archivo: PADRON_UI.archivo,
          usuario: usuario,
          aplicarBajas: !!PADRON_UI.aplicarBajas,
          registrarEmergentes: !!PADRON_UI.registrarEmergentes,
          mesEmergente: (PADRON_UI.mesEmergente || C.mesEmergenteActual()).trim(),
          migracionesId: PADRON_UI.diff.migracionesId || [],
          movimientosABM: loteABM.movimientos || [],
          filas: PADRON_UI.parsed.filasRaw
        });
        if (res && res.ok) {
          if (res.ts) {
            PADRON_LOCAL.ts = res.ts; save(LS_PADRON, PADRON_LOCAL);
            ABM_LOCAL.ts = res.ts; save(LS_ABM, ABM_LOCAL);
          }
          if ($('abmPopSyncInfo')) {
            $('abmPopSyncInfo').innerHTML = `✅ Guardado en Google Sheets (<code>Historial_ABM</code>: ${res.abmGuardados != null ? res.abmGuardados : loteABM.movimientos.length} mov. · <code>General</code>: ${res.totalFinal} filas).`;
          }
        } else if ($('abmPopSyncInfo')) {
          $('abmPopSyncInfo').innerHTML = '⚠ Guardado en la app; Google Sheets respondió: ' + esc((res && res.error) || 'actualizá el código de Apps Script');
        }
      } catch (e) {
        if ($('abmPopSyncInfo')) {
          $('abmPopSyncInfo').textContent = '⚠ Guardado en la app; sin conexión con Google Sheets en este momento.';
        }
      }
    }
    btn.disabled = false;
  }

  /* ---------- 5. VISTA INDEPENDIENTE: BITÁCORA DE NOVEDADES (HISTORIAL ABM) ---------- */
  function filtrarMovimientosABM() {
    const todos = movimientosABMUnificados();
    const q = C.sinTildes(ABM_F.q).toLowerCase().trim();
    const msSel = ABM_F.meses || [];
    return todos.filter(m => {
      if (msSel.length && msSel.indexOf(mesDeABM(m)) < 0) return false;
      if (ABM_F.lote && (m.loteId || m.fechaABM) !== ABM_F.lote) return false;
      if (ABM_F.tipo) {
        if (ABM_F.tipo === 'OTROS') {
          if (m.tipo !== 'CAMBIO_PLAZO' && m.tipo !== 'MODIFICACION') return false;
        } else if (m.tipo !== ABM_F.tipo) return false;
      }
      if (ABM_F.ambito && m.ambito !== ABM_F.ambito) return false;
      if (q) {
        const h = C.sinTildes([m.fechaABM, m.cuit, m.empleador, m.nroEstab, m.ambito, m.localidad, m.tareasAntes, m.tareasDespues, m.detalle, m.archivo, m.usuario].join(' ')).toLowerCase();
        if (h.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function renderHistorialABM() {
    destruirCharts();
    const todos = movimientosABMUnificados();
    const filtrados = filtrarMovimientosABM();
    const pags = Math.max(1, Math.ceil(filtrados.length / PAGE));
    if (ABM_F.pagina > pags) ABM_F.pagina = pags;
    const sl = filtrados.slice((ABM_F.pagina - 1) * PAGE, ABM_F.pagina * PAGE);

    // Agrupar lotes y meses ABM
    const lotesMap = {};
    todos.forEach(m => {
      const k = m.loteId || m.fechaABM || 'sin_lote';
      if (!lotesMap[k]) lotesMap[k] = { key: k, fechaABM: m.fechaABM || '–', archivo: m.archivo || 'Padrón', count: 0 };
      lotesMap[k].count++;
    });
    const lotes = Object.values(lotesMap).sort((a, b) => String(b.fechaABM).localeCompare(String(a.fechaABM)));
    const mesesDisp = mesesABMDisponibles();
    const msSel = ABM_F.meses || [];
    const ambitosABM = Array.from(new Set(todos.map(m => m.ambito).filter(Boolean))).sort();

    const baseLote = todos.filter(m =>
      (!ABM_F.lote || (m.loteId || m.fechaABM) === ABM_F.lote) &&
      (!msSel.length || msSel.indexOf(mesDeABM(m)) >= 0)
    );
    const nAltas = baseLote.filter(m => m.tipo === 'ALTA').length;
    const nBajas = baseLote.filter(m => m.tipo === 'BAJA').length;
    const nBajasGest = baseLote.filter(m => m.tipo === 'BAJA' && m.teniaGestion && m.teniaGestion !== 'No').length;
    const nTareas = baseLote.filter(m => m.tipo === 'CAMBIO_TAREA').length;
    const nOtros = baseLote.filter(m => m.tipo === 'CAMBIO_PLAZO' || m.tipo === 'MODIFICACION').length;
    const hayFil = !!(ABM_F.lote || ABM_F.tipo || ABM_F.ambito || msSel.length || ABM_F.q);

    let h = `<div class="page-head">
      <div><h1>Bitácora de novedades</h1><div class="sub">Registro cronológico de altas, bajas, cambios de tareas y modificaciones entre listados (sincronizado con hoja <code>Historial_ABM</code>).</div></div>
      <div style="display:flex;gap:8px">
        ${ULTIMO_LOTE_ABM ? '<button type="button" class="btn sec" onclick="App.verUltimoPopupABM()">🔔 Ver último resumen</button>' : ''}
        <button type="button" class="btn" onclick="App.abrirPadron()">📥 Subir nuevo listado</button>
      </div>
    </div>`;

    h += `<div class="cards" style="margin-top:14px">
      <div class="card"><div class="k">Cortes registrados</div><div class="v">${fmt(lotes.length)}</div><div class="s">${lotes.length ? 'último: ' + esc(lotes[0].fechaABM) : 'sin cargas aún'}</div></div>
      <div class="card ok"><div class="k">Altas</div><div class="v" style="color:var(--ok)">+${fmt(nAltas)}</div><div class="s">incorporadas al padrón</div></div>
      <div class="card bad"><div class="k">Bajas</div><div class="v" style="color:var(--bad)">-${fmt(nBajas)}</div><div class="s">${nBajasGest ? `<span class="venc">${fmt(nBajasGest)} tenían gestión/PDF</span>` : 'dadas de baja'}</div></div>
      <div class="card warn"><div class="k">Cambios de tareas</div><div class="v" style="color:#5B21B6">${fmt(nTareas)}</div><div class="s">${nOtros ? `+ ${fmt(nOtros)} cambio(s) de plazo/datos` : 'mismo CUIT + Estab'}</div></div>
    </div>`;

    if (mesesDisp.length) {
      h += `<div class="abm-bar" style="margin-top:8px">
        <span class="abm-lbl">Mes(es) de novedad:</span>
        ${mesesDisp.map(ym => `<span class="chk ${msSel.indexOf(ym) >= 0 ? 'on' : ''}" onclick="App.abmTogMes('${esc(ym)}')"><i></i>${esc(C.labelMes(ym))}</span>`).join('')}
        ${msSel.length ? '<button type="button" class="clear-lnk" onclick="App.abmLimpiarMeses()">todos los meses</button>' : '<span class="note">(todos los meses)</span>'}
      </div>`;
    }

    const segBtn = (k, lbl) => `<button type="button" class="${ABM_F.tipo === k ? 'on' : ''}" onclick="App.abmFiltro('tipo','${k}')">${lbl}</button>`;
    h += `<div class="filters" style="margin-top:6px">
      <div class="seg">
        ${segBtn('', `Todos (${fmt(baseLote.length)})`)}
        ${segBtn('ALTA', `Altas (${fmt(nAltas)})`)}
        ${segBtn('BAJA', `Bajas (${fmt(nBajas)})`)}
        ${segBtn('CAMBIO_TAREA', `Cambios de tareas (${fmt(nTareas)})`)}
        ${segBtn('OTROS', `Plazos / otros (${fmt(nOtros)})`)}
      </div>
      <select class="${ABM_F.lote ? 'act' : ''}" onchange="App.abmFiltro('lote',this.value)">
        <option value="">Fecha ABM / Corte: todos (${lotes.length})</option>
        ${lotes.map(l => `<option value="${esc(l.key)}" ${ABM_F.lote === l.key ? 'selected' : ''}>${esc(l.fechaABM)} (${l.count} mov.)</option>`).join('')}
      </select>
      <select class="${ABM_F.ambito ? 'act' : ''}" onchange="App.abmFiltro('ambito',this.value)">
        <option value="">Ámbito: todos</option>
        ${ambitosABM.map(a => `<option value="${esc(a)}" ${ABM_F.ambito === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}
      </select>
      <input type="search" id="abmSearch" placeholder="Buscar CUIT, empleador, tarea…" value="${esc(ABM_F.q)}" oninput="App.abmBuscar(this.value)">
      ${hayFil ? '<button type="button" class="btn sec sm" onclick="App.abmLimpiar()">Limpiar</button>' : ''}
      <button type="button" class="btn sec sm" style="margin-left:auto" onclick="App.exportarHistorialABM()">⬇ Exportar Bitácora (.csv)</button>
    </div>`;

    h += `<div class="tw"><div style="overflow:auto;max-height:66vh"><table class="grid-op"><thead><tr>
      <th>Fecha ABM</th><th>Cambio</th><th>CUIT</th><th>Empleador</th><th>Estab. (M)</th><th>Ámbito / Localidad</th><th>Detalle del cambio (antes → ahora)</th><th>Fecha máx. (R)</th><th>Gestión previa</th>
    </tr></thead><tbody>`;

    if (sl.length) {
      sl.forEach(m => {
        h += `<tr style="cursor:default">
          <td><b>${esc(m.fechaABM || '–')}</b></td>
          <td>${pillTipoABM(m)}</td>
          <td>${esc(m.cuit)}</td>
          <td class="clip" style="max-width:195px" title="${esc(m.empleador)}">${esc(m.empleador)}</td>
          <td>${esc(m.nroEstab)}</td>
          <td class="clip" style="max-width:155px" title="${esc(m.ambito + ' / ' + m.localidad)}">${esc(m.ambito)} <span class="note">/ ${esc(m.localidad)}</span></td>
          <td style="white-space:normal;min-width:270px;max-width:420px">${celdaDetalleABM(m)}</td>
          <td>${celdaPlazoABM(m)}</td>
          <td>${m.teniaGestion && m.teniaGestion !== 'No' ? `<span class="pill p-warn">${esc(m.teniaGestion)}</span>` : '<span class="note">No</span>'}</td>
        </tr>`;
      });
    } else {
      h += `<tr><td colspan="9" class="note" style="padding:28px;text-align:center">${todos.length ? 'Sin movimientos para los filtros seleccionados.' : 'Todavía no hay movimientos ABM registrados. Al subir un listado nuevo desde "📥 Padrón", las altas, bajas y cambios de tareas quedarán guardados acá con su Fecha de ABM.'}</td></tr>`;
    }
    h += `</tbody></table></div><div class="pager"><span style="margin-right:auto">${fmt(filtrados.length)} movimiento(s)</span><button type="button" class="btn sec sm" onclick="App.abmPag(-1)">‹</button> Página ${ABM_F.pagina} de ${pags} <button type="button" class="btn sec sm" onclick="App.abmPag(1)">›</button></div></div>`;
    $('main').innerHTML = h;
  }

  function exportarHistorialABM() {
    const lista = filtrarMovimientosABM();
    const cols = [
      ['fechaABM', 'Fecha ABM'], ['loteId', 'ID Lote'], ['tipo', 'Tipo'], ['cuit', 'CUIT'],
      ['empleador', 'Empleador'], ['nroEstab', 'Estab (M)'], ['ambito', 'Ambito'], ['localidad', 'Localidad'],
      ['tareasAntes', 'Tareas Antes'], ['tareasDespues', 'Tareas Despues'],
      ['tareasAgregadas', 'Tareas Agregadas'], ['tareasQuitadas', 'Tareas Quitadas'],
      ['fechaMaxAntes', 'Fecha Max Antes'], ['fechaMaxDespues', 'Fecha Max Despues'],
      ['teniaGestion', 'Tenia Gestion'], ['detalle', 'Detalle']
    ];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '\ufeff' + cols.map(c => q(c[1])).join(',') + '\n' + lista.map(m => cols.map(([k]) => {
      if (k === 'fechaMaxAntes' || k === 'fechaMaxDespues') return q(C.aDMY(m[k]));
      return q(m[k]);
    }).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'historial_abm_' + C.hoyISO() + '.csv';
    a.click();
  }

  function restaurarPadronBase() {
    if (!confirm('¿Volver al padrón base empaquetado en datos.js? (No borra tus intentos ni PDFs).')) return;
    localStorage.removeItem(LS_PADRON);
    PADRON_LOCAL = null;
    PADRON_UI = null;
    recalcular();
    render();
    $('dlgPadron').close();
  }

  /* ---------- SINCRONIZACIÓN ---------- */
  const URL_POR_DEFECTO = 'https://script.google.com/macros/s/AKfycbw8JBrmXonEGfn0ypWzXRaVrzuPdi8CNN4sqRVtOFvWpKvu1Jeq5_IRyPXN84lX8xqilQ/exec';
  const url = () => load(LS_URL, '') || URL_POR_DEFECTO;

  async function post(payload) {
    const r = await fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    return r.json();
  }

  async function flush() {
    if (!url() || !COLA.length) return;
    for (const q of COLA.slice()) {
      try {
        const r = await post({ action: 'saveIntento', id: q.id, intento: q.intento, pdfBase64: q.pdfBase64, nombreArchivo: q.nombreArchivo });
        if (!r.ok) { $('sync').textContent = 'Error al enviar: ' + r.error; continue; }
        if (r.adjunto) {
          const a = (INTENTOS[q.id] || []).find(x => x.n === q.intento.n);
          if (a) a.adjunto = r.adjunto;
        }
        COLA = COLA.filter(x => x !== q && !(x.id === q.id && x.intento.n === q.intento.n && x.intento.ts === q.intento.ts));
      } catch (e) { $('sync').textContent = 'Sin conexión con la Web App'; break; }
    }
    save(LS_INT, INTENTOS); save(LS_COLA, COLA); recalcular(); render();
  }

  async function sincronizar(forzarPadron) {
    if (!url()) { $('sync').textContent = 'Configurá la URL de la Web App'; return abrirConfig(); }
    try {
      $('sync').textContent = forzarPadron ? 'Sincronizando padrón e intentos…' : 'Sincronizando…';
      const r = await (await fetch(url() + '?action=getState')).json();
      if (r.ok) {
        if (typeof r.geminiConfigured === 'boolean') geminiActivo = r.geminiConfigured;
        if (Array.isArray(r.preventores)) { PREVENTORES = r.preventores; save(LS_PREV, PREVENTORES); }
        if (r.asignaciones && typeof r.asignaciones === 'object') { ASIG = r.asignaciones; save(LS_ASIG, ASIG); }
        Object.keys(r.intentos).forEach(id => {
          const mapa = {};
          (INTENTOS[id] || []).forEach(x => mapa[x.n] = x);
          r.intentos[id].forEach(b => { if (!COLA.some(q => q.id === id && q.intento.n === b.n)) mapa[b.n] = b; });
          INTENTOS[id] = Object.values(mapa).sort((a, b) => a.n - b.n);
        });
        save(LS_INT, INTENTOS);
        if (forzarPadron || (r.padronUpdatedAt && (!PADRON_LOCAL || !PADRON_LOCAL.ts || r.padronUpdatedAt > PADRON_LOCAL.ts))) {
          try {
            const rp = await (await fetch(url() + '?action=getPadron')).json();
            if (rp && rp.ok && Array.isArray(rp.visitas) && rp.visitas.length) {
              PADRON_LOCAL = { generado: rp.generado || C.hoyISO(), ts: rp.ts || r.padronUpdatedAt || new Date().toISOString(), archivo: 'Google Sheets', visitas: rp.visitas };
              save(LS_PADRON, PADRON_LOCAL);
            }
          } catch (e2) { /* silencioso si backend anterior no tiene getPadron */ }
        }
        if (forzarPadron || (r.abmUpdatedAt && (!ABM_LOCAL || !ABM_LOCAL.ts || r.abmUpdatedAt > ABM_LOCAL.ts))) {
          try {
            const ra = await (await fetch(url() + '?action=getHistorialABM')).json();
            if (ra && ra.ok && Array.isArray(ra.movimientos)) {
              const vistos = {};
              const comb = [];
              ra.movimientos.concat((ABM_LOCAL && ABM_LOCAL.movimientos) || []).forEach(m => {
                const k = claveMovABM(m);
                if (!vistos[k]) { vistos[k] = true; comb.push(m); }
              });
              ABM_LOCAL = { ts: ra.abmUpdatedAt || r.abmUpdatedAt, movimientos: comb };
              save(LS_ABM, ABM_LOCAL);
            }
          } catch (e3) { /* silencioso si backend anterior no tiene getHistorialABM */ }
        }
      }
      await flush();
    } catch (e) { $('sync').textContent = 'No se pudo sincronizar'; }
    recalcular(); render();
  }

  async function enviarGestionLote(items) {
    if (!url() || !items || !items.length) return false;
    try {
      const r = await post({ action: 'saveGestionLote', items, usuario: load(LS_USER, '') });
      if (r && r.ok) {
        if (r.asignaciones && typeof r.asignaciones === 'object') { ASIG = r.asignaciones; save(LS_ASIG, ASIG); }
        return true;
      }
      toast('Error al guardar en Sheets — reintentá con Sincronizar', true);
    } catch (e) {
      toast('Error al guardar en Sheets — reintentá con Sincronizar', true);
    }
    return false;
  }

  async function enviarPreventores() {
    save(LS_PREV, PREVENTORES);
    if (!url()) return false;
    try {
      const r = await post({ action: 'savePreventores', preventores: PREVENTORES });
      if (r && r.ok) {
        if (Array.isArray(r.preventores)) { PREVENTORES = r.preventores; save(LS_PREV, PREVENTORES); }
        return true;
      }
      toast('Error al guardar preventores en Sheets — reintentá con Sincronizar', true);
    } catch (e) {
      toast('Error al guardar preventores en Sheets — reintentá con Sincronizar', true);
    }
    return false;
  }

  function abrirConfig() { $('cfgUrl').value = url(); $('cfgUser').value = load(LS_USER, ''); $('dlgCfg').showModal(); }
  function guardarConfig() { save(LS_URL, $('cfgUrl').value.trim()); save(LS_USER, $('cfgUser').value.trim()); if (OCR) OCR.resetGeminiCache(); $('dlgCfg').close(); sincronizar(); }

  function exportar() {
    const cols = [
      ['id', 'ID'], ['cohorte', 'Cohorte'], ['planificacion', 'Etapa'], ['cuit', 'CUIT'], ['empleador', 'Empleador'],
      ['contrato', 'Contrato'], ['nroEstab', 'Estab (M)'], ['establecimiento', 'Establecimiento'], ['localidad', 'Localidad'],
      ['provincia', 'Provincia'], ['tareas', 'Tareas'], ['fechaMax', 'Fecha Maxima (Col R)'], ['vencida', 'Vencida'],
      ['fechaAgendada', 'Fecha Programada (Preventor)'], ['fechaReal', 'Fecha Real'], ['estado', 'Estado'],
      ['riesgoTxt', 'Potencialmente Fallida'], ['textoObs', 'Observaciones']
    ];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '\ufeff' + cols.map(c => q(c[1])).join(',') + '\n' + filtrar().map(v => cols.map(([k]) => {
      if (k === 'vencida') return q(v.vencida ? 'Si' : 'No');
      if (k === 'riesgoTxt') return q(v.riesgoFallida ? ('Si (' + v.riesgoFallida.nivel + ': ' + v.riesgoFallida.motivo + ')') : 'No');
      return q(v[k]);
    }).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'seguimiento_' + vista + '_' + C.hoyISO() + '.csv'; a.click();
  }

  function resetSubfiltrosLista() {
    Object.assign(F, { sub: '', etiqueta: '', estado: '', mes: '', venc: '', tarea: '', cruceOct: '', errTipo: '', localidad: '', abmSolo: '', abmMeses: [] });
    pagina = 1;
  }

  function limpiarFiltros() {
    resetSubfiltrosLista();
    render();
  }

  function limpiarGlobal() {
    F.cohorte = '';
    F.etapas = ['U', '1', '2'];
    F.ambito = '';
    F.localidad = '';
    F.obsFiltro = '';
    F.q = '';
    LOG.zona = '';
    pagina = 1;
    LOG.pagina = 1;
    render();
  }

  window.App = {
    ir(v) {
      vista = v;
      OP.sel.clear();
      if (VISTAS_MAS.indexOf(v) >= 0) masAbierto = true;
      resetSubfiltrosLista();
      render();
      if ($('main')) $('main').scrollTop = 0;
    },
    togMas() { masAbierto = !masAbierto; renderRail(); },
    irMetaPaso(paso) {
      OP.sel.clear();
      if (paso === 'subir' || paso === 'realizadas') {
        vista = paso;
      } else {
        vista = 'asignar';
        OP.sub = paso || 'sin_asignar';
        OP.pag = 1;
      }
      render();
      if ($('main')) $('main').scrollTop = 0;
    },
    opSub(k) { OP.sub = k; OP.pag = 1; OP.sel.clear(); render(); },
    opF(k, val) {
      OP[k] = val;
      if (k === 'amb') OP.loc = '';
      if (k !== 'rmes') OP.pag = 1;
      render();
    },
    opBuscar(val) {
      F.q = val || '';
      OP.pag = 1;
      if ($('qGlobal')) $('qGlobal').value = F.q;
      clearTimeout(App._opBt);
      App._opBt = setTimeout(() => {
        render(true);
        const f = $('opQ');
        if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      }, 200);
    },
    opPag(d) { OP.pag = Math.max(1, OP.pag + d); render(); },
    opSel(id, checked) { if (checked) OP.sel.add(id); else OP.sel.delete(id); render(); },
    opSelAll(checked) {
      const lista = listaAsignarOp();
      const sl = lista.slice((OP.pag - 1) * 50, OP.pag * 50);
      sl.forEach(v => { if (checked) OP.sel.add(v.id); else OP.sel.delete(v.id); });
      render();
    },
    async opAplicar() {
      const p = $('abPrev').value, f = $('abFecha').value;
      if (!p && !f) return toast('Elegí un preventor o una fecha', true);
      const ids = Array.from(OP.sel);
      const usuario = load(LS_USER, '');
      const items = [];
      const byId = Object.fromEntries(VISITAS.map(v => [v.id, v]));
      ids.forEach(id => {
        const it = { id };
        if (p) { ASIG[id] = p; it.prevId = p; }
        if (f) {
          const v = byId[id];
          const ed = v ? intentoEditable(v) : { n: 1 };
          const nro = ed.n || 1;
          it.fechaAgendada = f;
          it.n = nro;
          const lista = (INTENTOS[id] || []).slice();
          const ex = lista.find(x => x.n === nro);
          if (ex) {
            ex.fechaAgendada = f;
            if (usuario) ex.cargadoPor = usuario;
            ex.ts = new Date().toISOString();
          } else {
            lista.push({ n: nro, fechaAgendada: f, fechaReal: '', resultado: '', motivo: '', reprograma: '', adjunto: '', cargadoPor: usuario, ts: new Date().toISOString() });
          }
          lista.sort((a, b) => a.n - b.n);
          INTENTOS[id] = lista;
        }
        items.push(it);
      });
      if (p) save(LS_ASIG, ASIG);
      if (f) save(LS_INT, INTENTOS);
      OP.sel.clear();
      $('abFecha').value = '';
      recalcular(); render();
      toast(ids.length + ' visita(s) actualizadas');
      enviarGestionLote(items);
    },
    opCancelar() { OP.sel.clear(); render(); },
    subirDrop(files) { agregarArchivosMasiva(files); },
    exportarRealizadasOp,
    prevGuardar() {
      const nom = ($('pNom').value || '').trim();
      if (!nom) return toast('Falta el nombre del preventor', true);
      const zona = ($('pZona').value || '').trim();
      const tel = ($('pTel').value || '').trim();
      if (OP.editPrev) {
        const pr = PREVENTORES.find(x => x.id === OP.editPrev);
        if (pr) Object.assign(pr, { nombre: nom, zona, tel });
        OP.editPrev = null;
      } else {
        PREVENTORES.push({ id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), nombre: nom, zona, tel, activo: true });
      }
      toast('Preventor guardado');
      render();
      enviarPreventores();
    },
    prevEditar(id) { OP.editPrev = id; render(); },
    prevCancelar() { OP.editPrev = null; render(); },
    prevToggle(id) {
      const pr = PREVENTORES.find(x => x.id === id);
      if (!pr) return;
      pr.activo = !(pr.activo !== false);
      render();
      enviarPreventores();
    },
    prevBorrar(id) {
      PREVENTORES = PREVENTORES.filter(x => x.id !== id);
      if (OP.editPrev === id) OP.editPrev = null;
      toast('Preventor eliminado');
      render();
      enviarPreventores();
    },
    prevRapido() {
      const nom = prompt('Nombre y apellido del preventor');
      if (!nom || !nom.trim()) return;
      const p = { id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), nombre: nom.trim(), zona: '', tel: '', activo: true };
      PREVENTORES.push(p);
      if ($('fPrev')) $('fPrev').innerHTML = opcionesPrevHTML(p.id, '— sin asignar —');
      renderRail();
      enviarPreventores();
    },
    irLista(v, optsLista) {
      vista = v;
      resetSubfiltrosLista();
      Object.assign(F, optsLista || {});
      render();
      if ($('main')) $('main').scrollTop = 0;
    },
    sub(s) {
      subTab = s;
      partFiltro = 'all';
      vista = 'metas';
      render();
    },
    setCohorte(c) {
      F.cohorte = c;
      if (vista === 'metas') {
        subTab = c === 'Emergente' ? 'emergentes' : (c === 'Residual' ? 'residuales' : 'consolidado');
        partFiltro = 'all';
      }
      pagina = 1; LOG.pagina = 1;
      render();
    },
    togEtapa(k) {
      const idx = F.etapas.indexOf(k);
      if (idx >= 0) {
        if (F.etapas.length > 1) F.etapas.splice(idx, 1);
      } else {
        F.etapas.push(k);
      }
      pagina = 1; LOG.pagina = 1;
      render();
    },
    todasEtapas() {
      F.etapas = ['U', '1', '2'];
      pagina = 1; LOG.pagina = 1;
      render();
    },
    setAmbito(a) {
      F.ambito = (F.ambito === a) ? '' : a;
      F.localidad = '';
      LOG.zona = '';
      pagina = 1; LOG.pagina = 1;
      render();
    },
    setObsFiltro(val) {
      F.obsFiltro = val || '';
      pagina = 1; LOG.pagina = 1;
      render();
    },
    buscarGlobal(val, forzarInput) {
      F.q = val || '';
      pagina = 1; LOG.pagina = 1;
      render(!forzarInput);
      if (forzarInput && $('qGlobal')) $('qGlobal').focus();
    },
    togAmbitosResumen() { verTodosAmbitosResumen = !verTodosAmbitosResumen; renderResumen(); },
    togTareasResumen() { verTodasTareasResumen = !verTodasTareasResumen; renderResumen(); },
    verEtiqueta(id) {
      resetSubfiltrosLista();
      if (id === 'potencial_fallida') {
        vista = 'pot_fallidas';
      } else {
        F.etiqueta = id;
        const esVenc = /venc/.test(id) && id !== 'vence_mes' && id !== 'vence_prox';
        vista = esVenc ? 'vencidas' : 'todas';
      }
      render();
      if ($('main')) $('main').scrollTop = 0;
    },
    partMes(k) {
      partFiltro = k;
      if (ultimoCP) {
        document.querySelectorAll('#partBtns button').forEach(b => b.classList.toggle('on', b.getAttribute('onclick') === `App.partMes('${k}')`));
        renderChartParticipacion(ultimoCP.cp, ultimoCP.tituloScope);
      }
    },
    toggleMay27(checked) { F.excluirMay27 = !!checked; pagina = 1; recalcular(); render(); },
    verCruceOct() { resetSubfiltrosLista(); F.cohorte = 'Emergente'; F.cruceOct = 'con'; vista = 'todas'; render(); if ($('main')) $('main').scrollTop = 0; },
    verTarea(k) { resetSubfiltrosLista(); F.tarea = k; vista = 'todas'; render(); if ($('main')) $('main').scrollTop = 0; },
    verVencidas(cohorte) { resetSubfiltrosLista(); if (cohorte) F.cohorte = cohorte; vista = 'vencidas'; render(); if ($('main')) $('main').scrollTop = 0; },
    limpiarFiltros,
    limpiarGlobal,
    togAbm(k) {
      if (k === 'activas') {
        F.abmSolo = '';
      } else if (k === 'orig') {
        F.abmSolo = '';
        if (vista === 'todas') F.incOrigTodas = !F.incOrigTodas;
        else F.incOrig = !F.incOrig;
      } else if (k === 'bajas') {
        F.abmSolo = '';
        if (vista === 'todas') F.incBajasTodas = !F.incBajasTodas;
        else F.incBajas = !F.incBajas;
      } else if (k === 'solo_altas') {
        F.abmSolo = (F.abmSolo === 'altas') ? '' : 'altas';
      } else if (k === 'solo_modif') {
        F.abmSolo = (F.abmSolo === 'modif') ? '' : 'modif';
      } else if (k === 'solo_bajas') {
        F.abmSolo = (F.abmSolo === 'bajas') ? '' : 'bajas';
      }
      pagina = 1;
      render();
    },
    togAbmMes(ym) {
      if (!ym) return;
      const i = F.abmMeses.indexOf(ym);
      if (i >= 0) F.abmMeses.splice(i, 1);
      else F.abmMeses.push(ym);
      pagina = 1;
      render();
    },
    limpiarAbmMeses() {
      F.abmMeses = [];
      pagina = 1;
      render();
    },
    f(k, val) { F[k] = val; pagina = 1; render(); },
    pag(d) { pagina = Math.max(1, pagina + d); renderLista(); },
    logTag(id) { LOG.etiqueta = (LOG.etiqueta === id) ? '' : id; LOG.pagina = 1; renderLogistica(); },
    logAmbito(a) { App.setAmbito(a); },
    logZona(k, ambNombre) {
      LOG.zona = (LOG.zona === k) ? '' : k;
      if (LOG.zona && !F.ambito && ambNombre) F.ambito = ambNombre;
      LOG.pagina = 1;
      render();
    },
    logToggleZonas() { LOG.verTodasZonas = !LOG.verTodasZonas; renderLogistica(); },
    logOpt(k, val) { LOG[k] = val; LOG.pagina = 1; renderLogistica(); },
    logBuscar(val) { LOG.q = val; LOG.pagina = 1; renderLogistica(); const i = $('logSearch'); if (i) { i.focus(); i.setSelectionRange(val.length, val.length); } },
    logPag(d) { LOG.pagina = Math.max(1, LOG.pagina + d); renderLogistica(); },
    logLimpiar() { Object.assign(LOG, { etiqueta: '', zona: '', q: '', pagina: 1 }); F.ambito = ''; render(); },
    exportarRutaCSV,
    abrir, guardar, toggleRes, analizarPdfIndividual,
    abrirMasiva, agregarArchivosMasiva, updLote, quitarLote, limpiarMasiva, confirmarLote, verPdfLote,
    abrirPadron, cargarArchivoPadron, cambiarHojaPadron, remapearColumnaPadron, setPadronOpt, aplicarPadron, descargarDiffCSV, descargarDatosJS, restaurarPadronBase,
    verAbmMes(ym) {
      vista = 'abm';
      Object.assign(ABM_F, { lote: '', tipo: '', ambito: '', meses: ym ? [ym] : [], q: '', pagina: 1 });
      render();
      if ($('main')) $('main').scrollTop = 0;
    },
    setAbmPopTab(t) { abmPopTab = t; renderPopupResumenABM(); },
    verUltimoPopupABM() { if (ULTIMO_LOTE_ABM && $('dlgResumenABM')) { renderPopupResumenABM(); $('dlgResumenABM').showModal(); } },
    abmFiltro(k, val) { ABM_F[k] = val; ABM_F.pagina = 1; renderHistorialABM(); },
    abmTogMes(ym) {
      if (!ym) return;
      const i = ABM_F.meses.indexOf(ym);
      if (i >= 0) ABM_F.meses.splice(i, 1);
      else ABM_F.meses.push(ym);
      ABM_F.pagina = 1;
      renderHistorialABM();
    },
    abmLimpiarMeses() { ABM_F.meses = []; ABM_F.pagina = 1; renderHistorialABM(); },
    abmBuscar(val) { ABM_F.q = val; ABM_F.pagina = 1; renderHistorialABM(); const i = $('abmSearch'); if (i) { i.focus(); i.setSelectionRange(val.length, val.length); } },
    abmPag(d) { ABM_F.pagina = Math.max(1, ABM_F.pagina + d); renderHistorialABM(); },
    abmLimpiar() { Object.assign(ABM_F, { lote: '', tipo: '', ambito: '', meses: [], q: '', pagina: 1 }); renderHistorialABM(); },
    exportarHistorialABM,
    abrirNota, actualizarVistaNota, restaurarTextoNota, imprimirNota,
    sincronizar, abrirConfig, guardarConfig, exportar,
    _estado: () => ({ VISITAS, BAJAS_DISCONTINUADAS, ORIGINALES_MODIFICADAS, INTENTOS, COLA, LOTE, PADRON_LOCAL, PADRON_UI, ABM_LOCAL, ULTIMO_LOTE_ABM, PREVENTORES, ASIG, OP, geminiActivo, F, LOG, ABM_F, vista, subTab })
  };
  /* ---------- HINT FLOTANTE DE OBSERVACIONES ---------- */
  function buscarPorIdCualquiera(id) {
    if (!id) return null;
    if (String(id).indexOf('hist|') === 0) return HIST_VISITAS.find(x => x.id === id) || null;
    if (String(id).indexOf('baja|') === 0) return BAJAS_DISCONTINUADAS.find(x => x.id === id) || null;
    if (String(id).indexOf('orig|') === 0) return ORIGINALES_MODIFICADAS.find(x => x.id === id) || null;
    return VISITAS.find(x => x.id === id) || null;
  }

  function ocultarObsTip() {
    const tip = $('obsTip');
    if (tip) tip.style.display = 'none';
  }

  function mostrarObsTip(targetEl) {
    const tip = $('obsTip');
    if (!tip || !targetEl) return;
    const id = targetEl.getAttribute('data-obs-id');
    const v = buscarPorIdCualquiera(id);
    if (!v || (!v.textoObs && !v.riesgoFallida)) { ocultarObsTip(); return; }
    let html = '';
    if (v.riesgoFallida) {
      html += `<div class="ot-risk ${v.riesgoFallida.nivel}">⚠ Potencialmente fallida · ${esc(v.riesgoFallida.motivo)}</div>`;
    }
    const partes = v.partesObs && v.partesObs.length ? v.partesObs : (v.textoObs ? [{ fuente: 'Observaciones', texto: v.textoObs }] : []);
    html += partes.map(p => `<div class="ot-item"><span class="ot-src">${esc(p.fuente)}:</span> ${esc(p.texto)}</div>`).join('');
    const ctcUnicos = Array.from(new Set([v.responsable, v.telefono, v.email].map(x => String(x || '').trim()).filter(Boolean)));
    if (ctcUnicos.length) html += `<div class="ot-ctc">📞 ${esc(ctcUnicos.join(' · '))}</div>`;
    tip.innerHTML = html;
    tip.style.display = 'block';
    if (typeof targetEl.getBoundingClientRect === 'function') {
      const r = targetEl.getBoundingClientRect();
      const tw = tip.offsetWidth || 340, th = tip.offsetHeight || 90;
      const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
      let left = Math.min(vw - tw - 14, Math.max(12, r.left));
      let top = r.bottom + 8;
      if (top + th > vh - 12) top = Math.max(12, r.top - th - 8);
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    }
  }

  if (typeof document.addEventListener === 'function') {
    document.addEventListener('mouseover', e => {
      const el = e.target && e.target.closest ? e.target.closest('[data-obs-id]') : null;
      if (el) mostrarObsTip(el); else ocultarObsTip();
    });
    document.addEventListener('scroll', ocultarObsTip, true);
  }

  window.dlgVisita = $('dlgVisita'); window.dlgCfg = $('dlgCfg'); window.dlgMasiva = $('dlgMasiva'); window.dlgPadron = $('dlgPadron'); window.dlgResumenABM = $('dlgResumenABM'); window.dlgNota = $('dlgNota');
  $('dlgVisita').addEventListener('close', () => {
    if (blobUrlIndividual) { URL.revokeObjectURL(blobUrlIndividual); blobUrlIndividual = ''; }
    $('dlgVisita').classList.remove('wide');
  });

  recalcular(); render();
  if (url()) sincronizar();
})();
