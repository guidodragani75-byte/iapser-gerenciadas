/**
 * Generador de Nota de Gestión de Prevención (Colonia Suiza) por período.
 * Usa exclusivamente visitas cerradas con constancia PDF y reproduce el formato oficial
 * con membrete repetido en todas las páginas, firma y tabla apaisada "Trabajos realizados".
 */
(function (root) {
  'use strict';

  const MESES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function normSort(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function formatearCuit(c) {
    const d = String(c || '').replace(/\D/g, '');
    if (d.length === 11) return d.slice(0, 2) + '-' + d.slice(2, 10) + '-' + d.slice(10);
    return String(c || '').trim();
  }

  function nombreMes(ym) {
    const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return ym || '';
    const idx = parseInt(m[2], 10) - 1;
    return (MESES[idx] || m[2]) + ' ' + m[1];
  }

  function nombreMesDe(ym) {
    const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return ym || '';
    const idx = parseInt(m[2], 10) - 1;
    return (MESES[idx] || m[2]).toLowerCase() + ' de ' + m[1];
  }

  function fechaLarga(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return iso || '';
    const d = parseInt(m[3], 10);
    const mes = MESES[parseInt(m[2], 10) - 1] || m[2];
    return d + ' de ' + mes + ' de ' + m[1];
  }

  function aDMY(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? (m[3] + '/' + m[2] + '/' + m[1]) : (iso || '');
  }

  function limpiarTarea(t) {
    let s = String(t || '').trim();
    s = s.replace(/DDJJ\s*(\+|\/\/)\s*Rar sin formulario asociado\s*(\+|\/\/)\s*RGRL sin formulario asociado/gi, 'DDJJ/RAR/RGRL');
    s = s.replace(/CAPACITACI[ÓO]N\s+B[ÁA]SICA/gi, 'Capacitación');
    s = s.replace(/SEG\.?\s*Incumplimientos\s*RGRL/gi, 'Seg. Incumplimientos RGRL');
    s = s.replace(/VISITA\s+DE\s+OBRA/gi, 'Visita de Obra');
    s = s.replace(/Visita\s+T[ée]cnica/gi, 'Visita Técnica');
    s = s.replace(/VISITA\s+TECNICA/gi, 'Visita Técnica');
    s = s.replace(/SEG\.?\s*PESE/gi, 'Seg. PESE');
    s = s.replace(/SEG\.?\s*AT\.?/gi, 'Seg. Accidente Trabajo');
    s = s.replace(/INV\.?\s*AT\.?/gi, 'Inv. Accidente Trabajo');
    s = s.replace(/INV\.?\s*EP\.?/gi, 'Inv. Enfermedad Profesional');
    s = s.replace(/SEG\.?\s*EP\.?/gi, 'Seg. Enfermedad Profesional');
    s = s.replace(/\s*\/\/\s*/g, ' + ');
    s = s.replace(/\s*\+\s*/g, ' + ');
    s = s.replace(/\s+/g, ' ').trim();
    return s || 'Visita';
  }

  function extraerUrlPdf(v, core) {
    if (!v) return '';
    const u = core && typeof core.ultimoIntento === 'function' ? core.ultimoIntento(v.intentos) : null;
    const cand = (u && u.adjunto) || v.adjuntoHist || (v.cruceOct && v.cruceOct.url) || '';
    const s = String(cand || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function recolectarVisitasConPdf(visitasTodas, histVisitas, core) {
    const vistosUrl = {};
    const out = [];
    const agregar = function (v) {
      if (!v) return;
      const urlPdf = extraerUrlPdf(v, core);
      if (!urlPdf) return;
      const fReal = String(v.fechaReal || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fReal)) return;
      const urlKey = urlPdf.toLowerCase();
      if (vistosUrl[urlKey]) return;
      vistosUrl[urlKey] = true;

      const res = String(v.resultadoActual || '').trim();
      const esEf = res ? /efectiv/i.test(res) : (v.estado === (core && core.ESTADOS && core.ESTADOS.EFECTIVA));

      out.push({
        id: v.id || '',
        fechaReal: fReal,
        mes: fReal.slice(0, 7),
        cuit: formatearCuit(v.cuit),
        empleador: String(v.empleador || '').trim(),
        nroEstab: String(v.nroEstab || '').trim(),
        establecimiento: String(v.establecimiento || (v.nroEstab ? ('Estab. ' + v.nroEstab) : '')).trim(),
        tarea: limpiarTarea(v.tareas),
        localidad: String(v.localidad || '').trim().toUpperCase(),
        provincia: String(v.provincia || v.ambito || '').trim().toUpperCase(),
        esEfectiva: esEf,
        esFallida: !esEf,
        urlPdf: urlPdf
      });
    };

    (visitasTodas || []).forEach(function (v) {
      if (!v.cerradaPorCruceOct) agregar(v);
    });
    (histVisitas || []).forEach(agregar);
    return out;
  }

  function periodosDisponibles(items) {
    const mapa = {};
    (items || []).forEach(function (x) {
      if (!x.mes) return;
      mapa[x.mes] = (mapa[x.mes] || 0) + 1;
    });
    return Object.keys(mapa).sort().reverse().map(function (ym) {
      return { ym: ym, label: nombreMes(ym), count: mapa[ym] };
    });
  }

  function filtrarPorPeriodo(items, opts) {
    opts = opts || {};
    const modo = opts.modo || 'mes';
    return (items || []).filter(function (x) {
      if (modo === 'rango') {
        if (opts.desde && x.fechaReal < opts.desde) return false;
        if (opts.hasta && x.fechaReal > opts.hasta) return false;
        return true;
      }
      return !opts.ym || x.mes === opts.ym;
    }).sort(function (a, b) {
      return normSort(a.provincia).localeCompare(normSort(b.provincia)) ||
        normSort(a.localidad).localeCompare(normSort(b.localidad)) ||
        normSort(a.empleador).localeCompare(normSort(b.empleador)) ||
        a.fechaReal.localeCompare(b.fechaReal);
    });
  }

  function calcularMetricas(items) {
    const arr = items || [];
    let efectivas = 0, fallidas = 0, invAT = 0, invEP = 0, segAT = 0, segEP = 0;
    arr.forEach(function (x) {
      if (x.esEfectiva) efectivas++; else fallidas++;
      const t = x.tarea || '';
      if (/Inv\.\s*Accidente Trabajo/i.test(t)) invAT++;
      if (/Inv\.\s*Enfermedad Profesional/i.test(t)) invEP++;
      if (/Seg\.\s*Accidente Trabajo/i.test(t)) segAT++;
      if (/Seg\.\s*Enfermedad Profesional/i.test(t)) segEP++;
    });
    return {
      total: arr.length,
      efectivas: efectivas,
      fallidas: fallidas,
      invAT: invAT,
      invEP: invEP,
      segAT: segAT,
      segEP: segEP,
      totalSiniestros: invAT + invEP + segAT + segEP
    };
  }

  function textoSiniestrosPlano(m) {
    if (!m.totalSiniestros) return '';
    const partes = [];
    if (m.invAT) partes.push(m.invAT + ' ' + (m.invAT === 1 ? 'investigación de accidente de trabajo (AT)' : 'investigaciones de accidentes de trabajo (AT)'));
    if (m.invEP) partes.push(m.invEP + ' ' + (m.invEP === 1 ? 'investigación de enfermedad profesional (EP)' : 'investigaciones de enfermedades profesionales (EP)'));
    if (m.segAT) partes.push(m.segAT + ' ' + (m.segAT === 1 ? 'seguimiento de accidente de trabajo (AT)' : 'seguimientos de accidentes de trabajo (AT)'));
    if (m.segEP) partes.push(m.segEP + ' ' + (m.segEP === 1 ? 'seguimiento de enfermedad profesional (EP)' : 'seguimientos de enfermedades profesionales (EP)'));
    let lista = '';
    if (partes.length === 1) lista = partes[0];
    else if (partes.length === 2) lista = partes[0] + ' y ' + partes[1];
    else lista = partes.slice(0, -1).join(', ') + ' y ' + partes[partes.length - 1];
    return 'Por otro lado, se gestionaron ' + m.totalSiniestros + ' siniestros, que incluyeron ' + lista + '.';
  }

  function generarTextoCuerpo(items, opts) {
    opts = opts || {};
    const m = calcularMetricas(items);
    const modo = opts.modo || 'mes';
    const periodoTitulo = modo === 'rango'
      ? ('el período ' + aDMY(opts.desde) + ' al ' + aDMY(opts.hasta))
      : nombreMes(opts.ym);
    const periodoEnTexto = modo === 'rango'
      ? ('el período comprendido entre el ' + aDMY(opts.desde) + ' y el ' + aDMY(opts.hasta))
      : nombreMesDe(opts.ym);

    const parrafos = [
      'Estimado cliente:',
      'Por medio de la presente, nos dirigimos a usted con el fin de informarle la gestión de prevención realizada en ' + periodoTitulo + '.',
      'Durante ' + periodoEnTexto + ', se realizaron ' + m.total + ' ' + (m.total === 1 ? 'visita' : 'visitas') +
        ' que incluyeron visitas de obra, seguimiento de incumplimientos RGRL, seguimientos PESE, presentaciones documentales (DDJJ/RAR/RGRL), verosimilitud, capacitaciones básicas, investigaciones de siniestros y fallidas por causas documentadas (obras sin actividad o finalizadas, establecimientos cerrados, domicilios incorrectos o inexistentes y ausencia de personal para la recepción).'
    ];
    const pSin = textoSiniestrosPlano(m);
    if (pSin) parrafos.push(pSin);
    if (m.fallidas > 0) {
      parrafos.push(
        'Téngase en consideración que se observa una gran cantidad de datos erróneos o desactualizados en el sistema (' +
        m.fallidas + ' ' + (m.fallidas === 1 ? 'visita fallida' : 'visitas fallidas') +
        ' sobre el total gestionado), lo que impide tener un mejor porcentaje de visitas efectivas.'
      );
    }
    parrafos.push('Sin otro particular, quedamos a disposición ante cualquier consulta adicional.');
    parrafos.push('Atentamente,');
    return parrafos.join('\n\n');
  }

  function generarHTML(items, opts) {
    opts = opts || {};
    const assets = root.SEG_NOTA_ASSETS || {};
    const m = calcularMetricas(items);
    const modo = opts.modo || 'mes';
    const periodoTitulo = modo === 'rango'
      ? ('el período ' + aDMY(opts.desde) + ' al ' + aDMY(opts.hasta))
      : nombreMes(opts.ym);
    const fechaNota = fechaLarga(opts.fechaISO || (new Date().toISOString().slice(0, 10)));
    const incluirFirma = opts.incluirFirma !== false;
    const firmante = opts.firmante || 'Ing Guido J Dragani';
    const cargo = opts.cargo || 'Gerente de Prevención';
    const empresa = opts.empresa || 'Colonia Suiza';
    const paraImprimir = !!opts.paraImprimir;

    const cuerpoPlano = (typeof opts.textoPersonalizado === 'string' && opts.textoPersonalizado.trim())
      ? opts.textoPersonalizado
      : generarTextoCuerpo(items, opts);

    const cuerpoHtml = cuerpoPlano
      .split(/\r?\n\s*\r?\n/)
      .map(function (p) { return p.trim(); })
      .filter(Boolean)
      .map(function (p) { return '<p>' + esc(p).replace(/\r?\n/g, '<br>') + '</p>'; })
      .join('\n');

    const headerHtml =
      '<div class="doc-header">' +
        '<div class="logo-wrap">' +
          (assets.logo ? '<img src="' + assets.logo + '" alt="CS" style="height:62px;width:auto;" />' : '<strong>CS</strong>') +
        '</div>' +
        '<div class="contact-wrap">' +
          (assets.icons ? '<img src="' + assets.icons + '" alt="" style="height:50px;width:auto;margin-right:6px;" />' : '') +
          '<div class="contact-info">' +
            '<div>Rivadavia 611, CABA</div>' +
            '<div>comercial@colonia-suiza.com</div>' +
            '<div><a href="https://www.colonia-suiza.com" target="_blank">www.colonia-suiza.com</a></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const rowsHtml = (items || []).map(function (x) {
      return '<tr>' +
        '<td class="nowrap">' + esc(x.cuit) + '</td>' +
        '<td>' + esc(x.empleador) + '</td>' +
        '<td class="num nowrap">' + esc(x.nroEstab) + '</td>' +
        '<td>' + esc(x.establecimiento) + '</td>' +
        '<td>' + esc(x.tarea) + '</td>' +
        '<td>' + esc(x.localidad) + '</td>' +
        '<td>' + esc(x.provincia) + '</td>' +
        '<td class="nowrap">' + esc(aDMY(x.fechaReal)) + '</td>' +
      '</tr>';
    }).join('');

    const toolbarHtml = paraImprimir
      ? '<div class="no-print toolbar">' +
          '<span><strong>Nota de Gestión – ' + esc(periodoTitulo) + '</strong> (' + m.total + ' visitas con PDF)</span>' +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>' +
            '<button type="button" class="sec" onclick="window.close()">Cerrar</button>' +
          '</div>' +
        '</div>'
      : '';

    const autoPrintScript = paraImprimir
      ? '<script>window.addEventListener("load", function(){ setTimeout(function(){ window.print(); }, 250); });</script>'
      : '';

    return '<!DOCTYPE html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n' +
      '<title>Nota Gestión de Prevención - ' + esc(periodoTitulo) + '</title>\n' +
      '<style>\n' +
      '  @page { size: A4 portrait; margin: 18mm 20mm 18mm 20mm; }\n' +
      '  @page landscape_page { size: A4 landscape; margin: 10mm 12mm 12mm 12mm; }\n' +
      '  * { box-sizing: border-box; }\n' +
      '  body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 11pt; line-height: 1.48; margin: 0; background: #fff; }\n' +
      '  .toolbar { position: sticky; top: 0; z-index: 10; display: flex; justify-content: space-between; align-items: center; padding: 10px 18px; background: #0f4c5c; color: #fff; font-size: 13px; box-shadow: 0 2px 6px rgba(0,0,0,.15); }\n' +
      '  .toolbar button { background: #fff; color: #0f4c5c; border: 0; border-radius: 6px; padding: 6px 12px; font-weight: 700; cursor: pointer; font-size: 12.5px; }\n' +
      '  .toolbar button.sec { background: rgba(255,255,255,.16); color: #fff; }\n' +
      '  @media screen { .page-wrap { max-width: 1040px; margin: 14px auto; padding: 18px 24px; } }\n' +
      '  @media print { .no-print { display: none !important; } .page-wrap { max-width: none; margin: 0; padding: 0; } }\n' +
      '  .doc-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }\n' +
      '  .contact-wrap { display: flex; align-items: center; }\n' +
      '  .contact-info { font-size: 8.8pt; line-height: 1.5; color: #222; font-weight: 600; }\n' +
      '  .contact-info a { color: #1155cc; text-decoration: underline; }\n' +
      '  .letter-page { page-break-after: always; }\n' +
      '  .date-line { text-align: right; margin-top: 10px; margin-bottom: 28px; font-size: 11pt; }\n' +
      '  .letter-body p { margin: 0 0 14px 0; text-align: left; }\n' +
      '  .signature-block { margin-top: 26px; text-align: right; padding-right: 12px; }\n' +
      '  .signature-img { height: 76px; width: auto; margin-bottom: 6px; display: inline-block; }\n' +
      '  .signature-block .name { font-weight: 700; font-size: 11pt; }\n' +
      '  .signature-block .role { font-size: 10.5pt; color: #333; }\n' +
      '  .table-section { page: landscape_page; }\n' +
      '  @media screen { .table-section { margin-top: 28px; padding-top: 20px; border-top: 2px dashed #cbd5e1; } }\n' +
      '  .section-title { font-size: 11pt; font-weight: 600; text-decoration: underline; margin: 0 0 8px 0; text-align: left; }\n' +
      '  table { width: 100%; border-collapse: collapse; font-size: 7.8pt; line-height: 1.28; }\n' +
      '  thead { display: table-header-group; }\n' +
      '  tr { page-break-inside: avoid; }\n' +
      '  th, td { border: 0.6px solid #bdbdbd; padding: 3.5px 5px; text-align: left; vertical-align: top; }\n' +
      '  tr.repeat-hdr td { border: none; padding: 0 0 6px 0; background: #fff; }\n' +
      '  th { background-color: #f4f4f4; font-weight: 600; color: #222; }\n' +
      '  td.nowrap, th.nowrap { white-space: nowrap; }\n' +
      '  td.num, th.num { text-align: center; }\n' +
      '</style>\n</head>\n<body>\n' +
      toolbarHtml +
      '<div class="page-wrap">\n' +
      '<div class="letter-page">\n' +
        headerHtml +
        '<div class="date-line">Ciudad Autónoma de Buenos Aires, ' + esc(fechaNota) + '</div>\n' +
        '<div class="letter-body">\n' + cuerpoHtml + '\n</div>\n' +
        '<div class="signature-block">\n' +
          (incluirFirma && assets.firma ? '<div><img class="signature-img" src="' + assets.firma + '" alt="Firma" /></div>\n' : '<div style="height:56px"></div>\n') +
          '<div class="name">' + esc(firmante) + '</div>\n' +
          '<div class="role">' + esc(cargo) + '</div>\n' +
          '<div class="role">' + esc(empresa) + '</div>\n' +
        '</div>\n' +
      '</div>\n' +
      '<div class="table-section">\n' +
        '<table>\n' +
          '<thead>' +
            '<tr class="repeat-hdr"><td colspan="8">' + headerHtml + '<div class="section-title">Trabajos realizados:</div></td></tr>' +
            '<tr>' +
              '<th class="nowrap" style="width:10%">CUIT</th>' +
              '<th style="width:20%">Empresa</th>' +
              '<th class="num nowrap" style="width:6%">N° Estab.</th>' +
              '<th style="width:18%">Establecimiento</th>' +
              '<th style="width:19%">Tarea</th>' +
              '<th style="width:11%">Localidad</th>' +
              '<th style="width:9%">Provincia</th>' +
              '<th class="nowrap" style="width:7%">Fecha</th>' +
            '</tr>' +
          '</thead>\n' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="8" style="text-align:center;color:#666;padding:12px">No hay visitas con constancia PDF en el período seleccionado.</td></tr>') + '</tbody>\n' +
        '</table>\n' +
      '</div>\n' +
      '</div>\n' +
      autoPrintScript +
      '</body>\n</html>';
  }

  root.SegNota = {
    formatearCuit: formatearCuit,
    nombreMes: nombreMes,
    fechaLarga: fechaLarga,
    recolectarVisitasConPdf: recolectarVisitasConPdf,
    periodosDisponibles: periodosDisponibles,
    filtrarPorPeriodo: filtrarPorPeriodo,
    calcularMetricas: calcularMetricas,
    generarTextoCuerpo: generarTextoCuerpo,
    generarHTML: generarHTML
  };
})(typeof window !== 'undefined' ? window : globalThis);
