/**
 * Backend API - Crowdfunding Movilidad Académica Panamá (UNIAJC)
 * Vinculado a Google Sheets vía Google Apps Script.
 */

const MASTER_USER_ID = 'cesar';
const DEFAULT_CAMPAIGN_ID = 'panama-uniajc-2027';
const PURGE_GRACE_DAYS = 30;

const SHEET_BOLETAS = 'Boletas';
const SHEET_APORTES = 'Aportes';
const SHEET_CONFIG = 'Config';
const SHEET_GALERIA = 'Galeria';
const SHEET_GANADORES = 'Ganadores';
const SHEET_USUARIOS = 'Usuarios';
const SHEET_CONFIG_USUARIOS = 'ConfigUsuarios';
const SHEET_CAMPANAS = 'Campanas';

const CAMPANAS_HEADERS = [
  'campaign_id',
  'nombre',
  'institucion',
  'estado',           // activa | finalizada | archivada
  'fecha_inicio',     // YYYY-MM-DD
  'fecha_fin',        // YYYY-MM-DD
  'dias_gracia',      // default 30
  'visual_mode',      // mapa | rifa
  'banner_imagen_url',
  'ruta_titulo',
  'hero_pill',
  'config_json',
  'ultima_purga',
  'created_at'
];

const USUARIOS_HEADERS = [
  'user_id',
  'nombre',
  'rol',        // master | profesor | estudiante
  'password',
  'activo',     // true | false
  'whatsapp',
  'notas',
  'created_at',
  'campaign_id'
];

const CONFIG_USUARIOS_HEADERS = [
  'user_id',
  'clave',
  'valor'
];

const STUDENT_ALLOWED_CONFIG_KEYS = [
  'precio_boleta', 'meta_dinero', 'nequi_numero', 'breb_llave', 'nequi_titular', 'whatsapp_numero',
  'titulo_hero', 'subtitulo_hero', 'info_sorteo',
  'aportes_titulo', 'aportes_subtitulo', 'sync_planes_master', 'planes_aportes_json',
  'sec_boletas', 'sec_aportes', 'sec_historia',
  'historia_tag', 'nombres_pareja', 'carrera_pareja', 'foto_pareja_caption',
  'historia_meta1', 'historia_titulo1', 'historia_pareja',
  'historia_meta2', 'historia_titulo2', 'significado_viaje',
  'colombia_imagen_url', 'avion_imagen_url', 'panama_imagen_url', 'foto_pareja_url'
];

const GANADORES_HEADERS = [
  'id',
  'nombre',
  'boleta',
  'premio',
  'fecha_sorteo',
  'resena',
  'fotos_json',
  'created_at',
  'campaign_id'
];

const GALERIA_HEADERS = [
  'id',
  'tipo',        // foto | video
  'url',
  'titulo',
  'descripcion',
  'created_at'
];

const DEFAULT_COUPLE_PHOTO = 'https://raw.githubusercontent.com/cesaraugustogutierrez/panama/main/img/cesar-nathaly-caribe.jpg';

const BOLETAS_HEADERS = [
  'numero',           // 1ra oportunidad (4 cifras)
  'estado',           // disponible | reservada | vendida
  'nombre',
  'celular',
  'precio',
  'metodo_pago',      // Efectivo | Transferencia | Nequi | Otro | ''
  'modalidad_pago',   // Contado | Cuotas | Fecha específica | ''
  'num_cuotas',       // 1 | 2 | 3 | ''
  'monto_pagado',
  'fecha_compromiso', // YYYY-MM-DD
  'fecha_reserva',
  'fecha_pago',
  'notas',
  'updated_at',
  'numero2',          // 2da oportunidad (4 cifras)
  'user_id'           // Propietario de la boleta (ej. cesar, juanperez)
];

const APORTES_HEADERS = [
  'id',
  'nombre',
  'celular',
  'monto',
  'categoria',        // Grupo Día a Día ($50k) | Souvenir Panamá ($100k) | Café Geisha ($300k) | Aporte Libre
  'metodo_pago',      // Nequi | Bre-B | Efectivo | Transferencia
  'estado',           // pendiente | confirmado
  'notas',
  'created_at',
  'user_id'           // Propietario del aporte
];

// Número oficial de Nequi y llave Bre-B protegidos en código (no modificables desde la web ni la hoja Config)
const OFFICIAL_NEQUI_NUMBER = '3188741217';
const OFFICIAL_BREB_KEY = '1116243119';
const OFFICIAL_WHATSAPP_NUMBER = '573188741217';

const DEFAULT_PLANS_JSON = JSON.stringify([
  {
    id: 'plan-1',
    icono: '📲',
    titulo: 'Grupo Día a Día',
    monto: 50000,
    descripcion: 'Te agregamos al grupo exclusivo donde compartiremos fotos, videos y el día a día de toda nuestra experiencia académica en Panamá. (También aplica para quienes compren boleta).',
    destacado: false,
    badge: ''
  },
  {
    id: 'plan-2',
    icono: '🎁',
    titulo: 'Recuerdo de Panamá',
    monto: 100000,
    descripcion: 'Te traemos un souvenir / recuerdo auténtico de Panamá de nuestro viaje, además de tu acceso al grupo exclusivo Día a Día.',
    destacado: false,
    badge: ''
  },
  {
    id: 'plan-3',
    icono: '☕',
    titulo: 'Café Geisha de Panamá',
    monto: 300000,
    descripcion: 'Te traemos el exclusivo café Geisha de Panamá, reconocido mundialmente como uno de los mejores cafés de especialidad, más acceso al grupo Día a Día.',
    destacado: true,
    badge: '⭐ Edición Especial'
  }
]);

const DEFAULT_CONFIG = {
  admin_pin: 'panama2027',
  precio_boleta: '50000',
  meta_dinero: '5000000',
  nequi_numero: OFFICIAL_NEQUI_NUMBER,
  breb_llave: OFFICIAL_BREB_KEY,
  nequi_titular: 'César Augusto Gutiérrez',
  whatsapp_numero: OFFICIAL_WHATSAPP_NUMBER,
  sponsor_nombre: '',
  sponsor_logo_url: '',
  sponsor_web_url: '',
  titulo_hero: '¡Ayúdanos a volar a Panamá!',
  subtitulo_hero: 'Misión Académica y Empresarial Internacional UNIAJC 2027-1',
  nombres_pareja: 'César & Nathaly',
  carrera_pareja: 'Estudiantes de 10mo semestre — Facultad de Ingenierías, UNIAJC',
  historia_pareja: 'Somos una pareja apasionada por la ingeniería, el aprendizaje continuo y los sueños en equipo. Esta movilidad académica a Ciudad de Panamá representa el cierre con broche de oro de nuestra formación profesional en la Institución Universitaria Antonio José Camacho.',
  significado_viaje: 'Participar en la Misión Académica y Empresarial Internacional nos permitirá conocer de cerca el ecosistema logístico, tecnológico y empresarial del Canal de Panamá, fortalecer nuestra visión global y traer nuevos conocimientos para aplicar en nuestra región.',
  info_sorteo: 'Cada boleta incluye 2 oportunidades de números de 4 cifras + acceso al grupo exclusivo del día a día en Panamá.',
  colombia_imagen_url: '',
  avion_imagen_url: '',
  panama_imagen_url: '',
  modo_demo_mapa: 'true',
  sec_boletas: 'true',
  sec_ganadores: 'true',
  sec_aportes: 'true',
  sec_patrocinador_plan: 'true',
  sec_historia: 'true',
  sec_carrusel: 'true',
  sec_mision: 'true',
  sec_terminos: 'true',
  aportes_titulo: '¿Quieres apoyarnos sin comprar boleta?',
  aportes_subtitulo: 'Puedes realizar un aporte voluntario a nuestro Nequi o por llave Bre-B y recibir recompensas especiales de nuestro viaje a Panamá.',
  planes_aportes_json: DEFAULT_PLANS_JSON,
  patrocinador_badge: '📱 Patrocinador Oficial',
  patrocinador_titulo: 'Patrocinador de Contenido · iPhone Pro',
  patrocinador_subtitulo: 'Patrocinio en especie (iPhone de última categoría Pro)',
  patrocinador_descripcion: 'Sabemos la importancia de compartir contenido de alta calidad de toda nuestra experiencia académica y empresarial en Panamá. Por ese motivo buscamos un patrocinador con un iPhone de última categoría Pro para poder grabar y compartir el mejor contenido.',
  patrocinador_beneficios: '🏷️ Tu logo en nuestras páginas de boletas visible durante toda la campaña.\n🎬 Tu logo al final de cada video que publiquemos de la misión.\n📣 Publicación y pauta de un comercial publicitario después de cada publicación del contenido exclusivo.',
  historia_tag: '¿Quién soy?',
  historia_meta1: '👫 Quiénes somos y qué estudiamos',
  historia_titulo1: 'Un sueño compartido',
  historia_meta2: '✈️ Qué significa para nosotros',
  historia_titulo2: 'Por qué ir a Panamá',
  foto_pareja_url: '',
  foto_pareja_caption: '🇨🇴 César & Nathaly · Costa Caribe 2.0 (2026-1)',
  carrusel_titulo: 'Nuestra Movilidad Académica Costa Caribe 2.0 (2026-1)',
  mision_imagen_url: '',
  mision_tag: 'Institución Universitaria Antonio José Camacho',
  mision_titulo: 'Misión Académica y Empresarial Internacional: Panamá 2027 - 1',
  mision_descripcion: '"Tu punto de encuentro con la innovación global." Una experiencia internacional organizada por la UNIAJC para conectar a futuros ingenieros y egresados con la infraestructura logística y empresarial más importante de la región.',
  mision_fecha: 'Martes 25 al domingo 30 de mayo de 2027',
  mision_dirigido: 'Estudiantes de 10mo semestre de la Facultad de Ingenierías y Egresados de la UNIAJC',
  mision_duracion: '6 días — 5 noches en Ciudad de Panamá',
  mision_enfoque: 'Innovación global, logística internacional, Canal de Panamá y visitas empresariales',
  terminos_titulo: 'Términos y Condiciones',
  terminos_subtitulo: 'Conoce los premios que puedes ganar, los días de sorteo y cómo reclamar tu premio con total transparencia.',
  terminos_premios: 'Premio mayor y premios secos por confirmar según el plan oficial de premios de la rifa de movilidad académica (se actualizarán los montos y detalles exactos al recibir la boletería oficial).',
  terminos_sorteos: 'Cada boleta participa con dos (2) oportunidades de números de 4 cifras. Las fechas exactas, lotería de referencia y horarios de los sorteos se publicarán aquí mismo apenas se confirme la programación oficial.',
  terminos_reclamo: 'Para reclamar cualquier premio, la boleta debe estar pagada al 100% antes del sorteo. El ganador se contactará al celular registrado y deberá presentar su documento de identidad y comprobante de pago.',
  terminos_generales: 'Al reservar una boleta en la página, esta queda apartada en estado Amarillo (Reservada). Una vez confirmado el pago total (efectivo, transferencia o Nequi), pasa a estado Verde (Vendida) y queda habilitada para participar en los sorteos.'
};

const SAMPLE_40_PAIRS = [
  ['1428', '6791'], ['0539', '8214'], ['2940', '7365'], ['4182', '9057'], ['3615', '8492'],
  ['0874', '5231'], ['6193', '1748'], ['7520', '3906'], ['8341', '2689'], ['9104', '4572'],
  ['1267', '6830'], ['2495', '7153'], ['3801', '8624'], ['4952', '9318'], ['5076', '0429'],
  ['6318', '1945'], ['7482', '2817'], ['8609', '3594'], ['9723', '4160'], ['0185', '5742'],
  ['1590', '6283'], ['2734', '7901'], ['3146', '8537'], ['4629', '9804'], ['5812', '0365'],
  ['6947', '1208'], ['7053', '2479'], ['8196', '3612'], ['9248', '4753'], ['0671', '5986'],
  ['1835', '6419'], ['2064', '7582'], ['3498', '8120'], ['4710', '9643'], ['5326', '0891'],
  ['6581', '1374'], ['7904', '2658'], ['8427', '3915'], ['9560', '4287'], ['0943', '5176']
];

/**
 * Inicializa las hojas del libro si no existen.
 * También puedes ejecutarla manualmente desde el editor de Apps Script.
 */
function inicializarHojas() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let shBoletas = ss.getSheetByName(SHEET_BOLETAS);
  if (!shBoletas) {
    shBoletas = ss.insertSheet(SHEET_BOLETAS);
    shBoletas.appendRow(BOLETAS_HEADERS);
    shBoletas.setFrozenRows(1);
    shBoletas.getRange(1, 1, 1, BOLETAS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
    shBoletas.getRange('A:A').setNumberFormat('@');
    shBoletas.getRange('O:O').setNumberFormat('@');
  } else {
    if (shBoletas.getLastColumn() < 15) {
      shBoletas.getRange(1, 15).setValue('numero2')
        .setFontWeight('bold')
        .setBackground('#0A2E7A')
        .setFontColor('#FFFFFF');
      shBoletas.getRange('O:O').setNumberFormat('@');
    }
    if (shBoletas.getLastColumn() < BOLETAS_HEADERS.length) {
      shBoletas.getRange(1, 16).setValue('user_id')
        .setFontWeight('bold')
        .setBackground('#0A2E7A')
        .setFontColor('#FFFFFF');
    }
  }

  let shAportes = ss.getSheetByName(SHEET_APORTES);
  if (!shAportes) {
    shAportes = ss.insertSheet(SHEET_APORTES);
    shAportes.appendRow(APORTES_HEADERS);
    shAportes.setFrozenRows(1);
    shAportes.getRange(1, 1, 1, APORTES_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  } else if (shAportes.getLastColumn() < APORTES_HEADERS.length) {
    shAportes.getRange(1, 10).setValue('user_id')
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  }

  let shConfig = ss.getSheetByName(SHEET_CONFIG);
  if (!shConfig) {
    shConfig = ss.insertSheet(SHEET_CONFIG);
    shConfig.appendRow(['clave', 'valor']);
    shConfig.setFrozenRows(1);
    shConfig.getRange(1, 1, 1, 2)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
    const rows = Object.keys(DEFAULT_CONFIG).map(function (k) {
      return [k, DEFAULT_CONFIG[k]];
    });
    shConfig.getRange(2, 1, rows.length, 2).setValues(rows);
  }

  // Si la hoja de boletas está vacía, sembramos 40 boletas de muestra (2 oportunidades de 4 cifras)
  if (shBoletas.getLastRow() < 2) {
    seedSample40Tickets(shBoletas, getConfigMap(shConfig));
  }

  let shGaleria = ss.getSheetByName(SHEET_GALERIA);
  if (!shGaleria) {
    shGaleria = ss.insertSheet(SHEET_GALERIA);
    shGaleria.appendRow(GALERIA_HEADERS);
    shGaleria.setFrozenRows(1);
    shGaleria.getRange(1, 1, 1, GALERIA_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
    const nowG = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    shGaleria.appendRow([
      'GAL-001',
      'foto',
      DEFAULT_COUPLE_PHOTO,
      'César & Nathaly · Costa Caribe 2.0 (2026-1)',
      'Recuerdo de nuestra experiencia en la Movilidad Académica Costa Caribe 2.0 (2026-1).',
      nowG
    ]);
  }

  let shGanadores = ss.getSheetByName(SHEET_GANADORES);
  if (!shGanadores) {
    shGanadores = ss.insertSheet(SHEET_GANADORES);
    shGanadores.appendRow(GANADORES_HEADERS);
    shGanadores.setFrozenRows(1);
    shGanadores.getRange(1, 1, 1, GANADORES_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  } else if (shGanadores.getLastColumn() < GANADORES_HEADERS.length) {
    shGanadores.getRange(1, GANADORES_HEADERS.length)
      .setValue('campaign_id')
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  }

  let shUsuarios = ss.getSheetByName(SHEET_USUARIOS);
  if (!shUsuarios) {
    shUsuarios = ss.insertSheet(SHEET_USUARIOS);
    shUsuarios.appendRow(USUARIOS_HEADERS);
    shUsuarios.setFrozenRows(1);
    shUsuarios.getRange(1, 1, 1, USUARIOS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  } else if (shUsuarios.getLastColumn() < USUARIOS_HEADERS.length) {
    shUsuarios.getRange(1, USUARIOS_HEADERS.length)
      .setValue('campaign_id')
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  }

  let shCampanas = ss.getSheetByName(SHEET_CAMPANAS);
  if (!shCampanas) {
    shCampanas = ss.insertSheet(SHEET_CAMPANAS);
    shCampanas.appendRow(CAMPANAS_HEADERS);
    shCampanas.setFrozenRows(1);
    shCampanas.getRange(1, 1, 1, CAMPANAS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  }

  // Asegurar que exista siempre la campaña principal de Panamá
  const existingCampanas = getAllCampaigns(shCampanas);
  if (!findCampaign(existingCampanas, DEFAULT_CAMPAIGN_ID)) {
    const nowC = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    shCampanas.appendRow([
      DEFAULT_CAMPAIGN_ID,
      'Rumbo a Panamá 2027',
      'UNIAJC',
      'activa',
      '',
      '',
      PURGE_GRACE_DAYS,
      'mapa',
      '',
      '🌎 Ruta Cali (Colombia) → Ciudad de Panamá',
      '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027',
      '{}',
      '',
      nowC
    ]);
  }

  // Asegurar que el usuario maestro 'cesar' exista siempre en Usuarios
  const currentUsers = getAllUsers(shUsuarios);
  if (!findUser(currentUsers, MASTER_USER_ID)) {
    const masterCfgNow = getConfigMap(shConfig);
    const nowU = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    shUsuarios.appendRow([
      MASTER_USER_ID,
      'César Augusto Gutiérrez',
      'master',
      masterCfgNow.admin_pin || DEFAULT_CONFIG.admin_pin,
      'true',
      OFFICIAL_WHATSAPP_NUMBER,
      'Usuario Maestro (Creador)',
      nowU,
      DEFAULT_CAMPAIGN_ID
    ]);
  }

  let shConfigUsuarios = ss.getSheetByName(SHEET_CONFIG_USUARIOS);
  if (!shConfigUsuarios) {
    shConfigUsuarios = ss.insertSheet(SHEET_CONFIG_USUARIOS);
    shConfigUsuarios.appendRow(CONFIG_USUARIOS_HEADERS);
    shConfigUsuarios.setFrozenRows(1);
    shConfigUsuarios.getRange(1, 1, 1, CONFIG_USUARIOS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  }

  return {
    shBoletas: shBoletas,
    shAportes: shAportes,
    shConfig: shConfig,
    shGaleria: shGaleria,
    shGanadores: shGanadores,
    shUsuarios: shUsuarios,
    shConfigUsuarios: shConfigUsuarios,
    shCampanas: shCampanas
  };
}

function normalizeUserId(raw) {
  var s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (typeof s.normalize === 'function') {
    s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  return s.replace(/[^a-z0-9_-]/g, '');
}

function getAllUsers(shUsuarios) {
  const lastRow = shUsuarios.getLastRow();
  if (lastRow < 2) return [];
  const colCount = Math.min(USUARIOS_HEADERS.length, Math.max(8, shUsuarios.getLastColumn()));
  const values = shUsuarios.getRange(2, 1, lastRow - 1, colCount).getValues();
  const list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var uid = normalizeUserId(row[0]);
    if (!uid) continue;
    list.push({
      rowIndex: i + 2,
      user_id: uid,
      nombre: String(row[1] || ''),
      rol: String(row[2] || 'estudiante').toLowerCase(),
      password: String(row[3] || ''),
      activo: String(row[4] === false || String(row[4]).toLowerCase() === 'false' ? 'false' : 'true'),
      whatsapp: String(row[5] || ''),
      notas: String(row[6] || ''),
      created_at: formatDateCell(row[7]),
      campaign_id: colCount >= 9 ? (normalizeUserId(row[8]) || DEFAULT_CAMPAIGN_ID) : DEFAULT_CAMPAIGN_ID
    });
  }
  return list;
}

function parseYmdDate(ymd) {
  var s = String(ymd || '').trim();
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function getBogotaTodayYmd() {
  return Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
}

function evaluateCampaignLifecycle(camp) {
  var rawEstado = String((camp && camp.estado) || 'activa').toLowerCase();
  var fechaFin = String((camp && camp.fecha_fin) || '').trim();
  var diasGracia = Number(camp && camp.dias_gracia !== '' && camp.dias_gracia !== undefined ? camp.dias_gracia : PURGE_GRACE_DAYS);
  if (isNaN(diasGracia) || diasGracia < 0) diasGracia = PURGE_GRACE_DAYS;

  var todayDt = parseYmdDate(getBogotaTodayYmd());
  var endDt = parseYmdDate(fechaFin);
  var daysSinceEnd = 0;
  var isExpired = false;

  if (endDt && todayDt) {
    daysSinceEnd = Math.floor((todayDt.getTime() - endDt.getTime()) / 86400000);
    isExpired = daysSinceEnd > 0;
  }

  var effectiveStatus = rawEstado;
  if (rawEstado === 'activa' && isExpired) {
    effectiveStatus = 'finalizada';
  }

  var isPurgeDue = false;
  var daysUntilPurge = null;
  if (endDt && todayDt && rawEstado !== 'archivada') {
    var purgeAfter = Math.max(0, diasGracia);
    if (daysSinceEnd >= purgeAfter) {
      isPurgeDue = true;
      daysUntilPurge = 0;
    } else if (daysSinceEnd > 0) {
      daysUntilPurge = Math.max(0, purgeAfter - daysSinceEnd);
    }
  }

  return {
    effectiveStatus: effectiveStatus,
    isExpired: isExpired,
    isPurgeDue: isPurgeDue,
    isReadOnly: effectiveStatus !== 'activa',
    daysSinceEnd: daysSinceEnd,
    daysUntilPurge: daysUntilPurge
  };
}

function getAllCampaigns(shCampanas) {
  const lastRow = shCampanas.getLastRow();
  if (lastRow < 2) return [];
  const values = shCampanas.getRange(2, 1, lastRow - 1, CAMPANAS_HEADERS.length).getValues();
  const list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var cid = normalizeUserId(row[0]);
    if (!cid) continue;
    var cfgOverrides = {};
    try {
      var parsedCfg = JSON.parse(String(row[11] || '{}'));
      if (parsedCfg && typeof parsedCfg === 'object' && !Array.isArray(parsedCfg)) {
        cfgOverrides = parsedCfg;
      }
    } catch (e) {
      cfgOverrides = {};
    }
    var campObj = {
      rowIndex: i + 2,
      campaign_id: cid,
      nombre: String(row[1] || cid),
      institucion: String(row[2] || ''),
      estado: String(row[3] || 'activa').toLowerCase(),
      fecha_inicio: formatDateCell(row[4]),
      fecha_fin: formatDateCell(row[5]),
      dias_gracia: Number(row[6] !== '' && row[6] !== undefined ? row[6] : PURGE_GRACE_DAYS),
      visual_mode: String(row[7] || 'mapa').toLowerCase() === 'rifa' ? 'rifa' : 'mapa',
      banner_imagen_url: String(row[8] || ''),
      ruta_titulo: String(row[9] || ''),
      hero_pill: String(row[10] || ''),
      config: cfgOverrides,
      ultima_purga: formatDateCell(row[12]),
      created_at: formatDateCell(row[13])
    };
    var lc = evaluateCampaignLifecycle(campObj);
    campObj.effective_estado = lc.effectiveStatus;
    campObj.is_expired = lc.isExpired;
    campObj.is_purge_due = lc.isPurgeDue;
    campObj.is_readonly = lc.isReadOnly;
    campObj.days_since_end = lc.daysSinceEnd;
    campObj.days_until_purge = lc.daysUntilPurge;
    list.push(campObj);
  }
  return list;
}

function findCampaign(campaigns, campaignId) {
  const cid = normalizeUserId(campaignId);
  if (!cid) return null;
  for (var i = 0; i < campaigns.length; i++) {
    if (campaigns[i].campaign_id === cid) return campaigns[i];
  }
  return null;
}

function purgeCampaignStudents(sheets, campaignId) {
  const cid = normalizeUserId(campaignId);
  if (!cid) return { ok: false, error: 'Campaña inválida.' };
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const camp = findCampaign(campaigns, cid);
  if (!camp) return { ok: false, error: 'Campaña no encontrada.' };

  const users = getAllUsers(sheets.shUsuarios);
  const studentRows = [];
  const studentSet = {};
  users.forEach(function (u) {
    if (u.campaign_id === cid && u.user_id !== MASTER_USER_ID && u.rol === 'estudiante') {
      studentSet[u.user_id] = true;
      studentRows.push(u.rowIndex);
    }
  });

  var deletedTickets = 0;
  var deletedDonations = 0;
  var deletedConfigs = 0;
  var deletedStudents = 0;
  var deletedWinners = 0;

  // Eliminar Boletas de estudiantes de la campaña (de abajo hacia arriba)
  const tickets = getAllTickets(sheets.shBoletas);
  for (var tIdx = tickets.length - 1; tIdx >= 0; tIdx--) {
    if (studentSet[tickets[tIdx].user_id]) {
      sheets.shBoletas.deleteRow(tickets[tIdx].rowIndex);
      deletedTickets++;
    }
  }

  // Eliminar Aportes de estudiantes de la campaña
  const donations = getAllDonations(sheets.shAportes);
  for (var dIdx = donations.length - 1; dIdx >= 0; dIdx--) {
    if (studentSet[donations[dIdx].user_id]) {
      sheets.shAportes.deleteRow(donations[dIdx].rowIndex);
      deletedDonations++;
    }
  }

  // Eliminar ConfigUsuarios de estudiantes de la campaña
  const cfgLast = sheets.shConfigUsuarios.getLastRow();
  if (cfgLast >= 2) {
    const cfgVals = sheets.shConfigUsuarios.getRange(2, 1, cfgLast - 1, 1).getValues();
    for (var cIdx = cfgVals.length - 1; cIdx >= 0; cIdx--) {
      var rowUid = normalizeUserId(cfgVals[cIdx][0]);
      if (studentSet[rowUid]) {
        sheets.shConfigUsuarios.deleteRow(cIdx + 2);
        deletedConfigs++;
      }
    }
  }

  // Eliminar únicamente usuarios rol 'estudiante' (conserva Maestro, Profesores y la Campaña)
  studentRows.sort(function (a, b) { return b - a; });
  for (var uIdx = 0; uIdx < studentRows.length; uIdx++) {
    sheets.shUsuarios.deleteRow(studentRows[uIdx]);
    deletedStudents++;
  }

  // Eliminar ganadores de esa campaña
  const winners = getAllWinners(sheets.shGanadores, cid);
  for (var wIdx = winners.length - 1; wIdx >= 0; wIdx--) {
    sheets.shGanadores.deleteRow(winners[wIdx].rowIndex);
    deletedWinners++;
  }

  // Conservar fila de Campañas marcada como archivada para reactivar en próximos periodos
  const nowStr = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  sheets.shCampanas.getRange(camp.rowIndex, 4).setValue('archivada');
  sheets.shCampanas.getRange(camp.rowIndex, 13).setValue(nowStr);

  return {
    ok: true,
    campaign_id: cid,
    deletedStudents: deletedStudents,
    deletedTickets: deletedTickets,
    deletedDonations: deletedDonations,
    deletedConfigs: deletedConfigs,
    deletedWinners: deletedWinners,
    message: 'Purga completada para "' + camp.nombre + '": ' + deletedStudents + ' estudiante(s), ' + deletedTickets + ' boleta(s) y ' + deletedDonations + ' aporte(s) eliminados. Campaña archivada y lista para reactivar.'
  };
}

function purgarCampanasVencidas() {
  const sheets = inicializarHojas();
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const results = [];
  campaigns.forEach(function (c) {
    if (c.is_purge_due) {
      results.push(purgeCampaignStudents(sheets, c.campaign_id));
    }
  });
  return results;
}

function hasPurgeTriggerInstalled() {
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === 'purgarCampanasVencidas') return true;
    }
  } catch (e) {}
  return false;
}

function findUser(users, userId) {
  const uid = normalizeUserId(userId);
  for (var i = 0; i < users.length; i++) {
    if (users[i].user_id === uid) return users[i];
  }
  return null;
}

function getUserConfigOverrides(shConfigUsuarios, userId) {
  const uid = normalizeUserId(userId);
  const map = {};
  const lastRow = shConfigUsuarios.getLastRow();
  if (lastRow < 2) return map;
  const values = shConfigUsuarios.getRange(2, 1, lastRow - 1, CONFIG_USUARIOS_HEADERS.length).getValues();
  for (var i = 0; i < values.length; i++) {
    var rUid = normalizeUserId(values[i][0]);
    var key = String(values[i][1] || '').trim();
    if (rUid === uid && key) {
      map[key] = values[i][2] !== undefined && values[i][2] !== null ? String(values[i][2]) : '';
    }
  }
  return map;
}

function saveUserConfigOverrides(shConfigUsuarios, userId, updates) {
  const uid = normalizeUserId(userId);
  const lastRow = shConfigUsuarios.getLastRow();
  const existing = {};
  if (lastRow >= 2) {
    const values = shConfigUsuarios.getRange(2, 1, lastRow - 1, CONFIG_USUARIOS_HEADERS.length).getValues();
    for (var i = 0; i < values.length; i++) {
      var rUid = normalizeUserId(values[i][0]);
      var key = String(values[i][1] || '').trim();
      if (rUid === uid && key) existing[key] = i + 2;
    }
  }
  Object.keys(updates).forEach(function (key) {
    var val = updates[key] !== undefined && updates[key] !== null ? String(updates[key]) : '';
    if (existing[key]) {
      shConfigUsuarios.getRange(existing[key], 3).setValue(val);
    } else {
      shConfigUsuarios.appendRow([uid, key, val]);
    }
  });
}

function getMasterTop3PlansJson(masterCfg) {
  var list = [];
  try {
    var parsed = JSON.parse(String(masterCfg.planes_aportes_json || DEFAULT_PLANS_JSON));
    if (Array.isArray(parsed)) list = parsed;
  } catch (e) {
    list = JSON.parse(DEFAULT_PLANS_JSON);
  }
  if (list.length === 0) list = JSON.parse(DEFAULT_PLANS_JSON);
  return JSON.stringify(list.slice(0, 3));
}

function sanitizeStudentPlansJson(rawJson) {
  var list = [];
  try {
    var parsed = JSON.parse(String(rawJson || '[]'));
    if (Array.isArray(parsed)) list = parsed;
  } catch (e) {
    list = [];
  }
  return JSON.stringify(list.slice(0, 3));
}

function getAllWinners(shGanadores, campaignIdFilter) {
  const lastRow = shGanadores.getLastRow();
  if (lastRow < 2) return [];
  const colCount = Math.min(GANADORES_HEADERS.length, Math.max(8, shGanadores.getLastColumn()));
  const values = shGanadores.getRange(2, 1, lastRow - 1, colCount).getValues();
  const filterCid = campaignIdFilter ? normalizeUserId(campaignIdFilter) : '';
  const list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var id = String(row[0] || '').trim();
    if (!id) continue;
    var rowCid = colCount >= 9 ? (normalizeUserId(row[8]) || DEFAULT_CAMPAIGN_ID) : DEFAULT_CAMPAIGN_ID;
    if (filterCid && rowCid !== filterCid) continue;
    var fotos = [];
    try {
      var parsed = JSON.parse(String(row[6] || '[]'));
      if (Array.isArray(parsed)) {
        fotos = parsed.map(function (u) { return String(u || '').trim(); }).filter(Boolean);
      }
    } catch (e) {
      fotos = [];
    }
    list.push({
      rowIndex: i + 2,
      id: id,
      nombre: String(row[1] || ''),
      boleta: String(row[2] || ''),
      premio: String(row[3] || ''),
      fecha_sorteo: formatDateCell(row[4]),
      resena: String(row[5] || ''),
      fotos: fotos,
      created_at: formatDateCell(row[7]),
      campaign_id: rowCid
    });
  }
  return list;
}

function getAllGallery(shGaleria) {
  const lastRow = shGaleria.getLastRow();
  if (lastRow < 2) return [];
  const values = shGaleria.getRange(2, 1, lastRow - 1, GALERIA_HEADERS.length).getValues();
  const list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var id = String(row[0] || '').trim();
    if (!id) continue;
    list.push({
      rowIndex: i + 2,
      id: id,
      tipo: String(row[1] || 'foto').toLowerCase(),
      url: String(row[2] || '').trim(),
      titulo: String(row[3] || ''),
      descripcion: String(row[4] || ''),
      created_at: formatDateCell(row[5])
    });
  }
  return list;
}

function seedSample40Tickets(shBoletas, cfg) {
  const precio = Number(cfg.precio_boleta || 50000);
  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  const today = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
  const rows = SAMPLE_40_PAIRS.map(function (pair, idx) {
    var estado = 'disponible';
    var nombre = '';
    var celular = '';
    var metodo = '';
    var modalidad = '';
    var cuotas = '';
    var pagado = 0;
    var fechaPago = '';
    var notas = 'Muestra (reemplazar con números reales)';

    if (idx < 12) {
      estado = 'vendida';
      nombre = 'Comprador Demo ' + (idx + 1);
      celular = '30000000' + String(idx + 10);
      metodo = idx % 2 === 0 ? 'Nequi' : 'Efectivo';
      modalidad = 'Contado';
      cuotas = '1';
      pagado = precio;
      fechaPago = today;
    } else if (idx < 18) {
      estado = 'reservada';
      nombre = 'Reserva Demo ' + (idx - 11);
      celular = '31000000' + String(idx + 10);
      modalidad = 'Cuotas';
      cuotas = '2';
    }

    return [
      pair[0], estado, nombre, celular, precio, metodo, modalidad, cuotas,
      pagado, '', estado !== 'disponible' ? now : '', fechaPago, notas, now, pair[1], MASTER_USER_ID
    ];
  });

  shBoletas.getRange(2, 1, rows.length, 1).setNumberFormat('@');
  shBoletas.getRange(2, 15, rows.length, 1).setNumberFormat('@');
  shBoletas.getRange(2, 1, rows.length, BOLETAS_HEADERS.length).setValues(rows);
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getConfigMap(shConfig) {
  const map = Object.assign({}, DEFAULT_CONFIG);
  const lastRow = shConfig.getLastRow();
  if (lastRow < 2) return map;
  const values = shConfig.getRange(2, 1, lastRow - 1, 2).getValues();
  values.forEach(function (row) {
    const key = String(row[0] || '').trim();
    if (key) {
      map[key] = row[1] !== undefined && row[1] !== null ? String(row[1]) : '';
    }
  });
  return map;
}

function saveConfigMap(shConfig, updates) {
  const lastRow = shConfig.getLastRow();
  const existing = {};
  if (lastRow >= 2) {
    const values = shConfig.getRange(2, 1, lastRow - 1, 2).getValues();
    values.forEach(function (row, idx) {
      const k = String(row[0] || '').trim();
      if (k) existing[k] = idx + 2;
    });
  }

  Object.keys(updates).forEach(function (key) {
    const val = updates[key] !== undefined && updates[key] !== null ? String(updates[key]) : '';
    if (existing[key]) {
      shConfig.getRange(existing[key], 2).setValue(val);
    } else {
      shConfig.appendRow([key, val]);
    }
  });
}

function getAllTickets(shBoletas, filterUserId) {
  const lastRow = shBoletas.getLastRow();
  if (lastRow < 2) return [];
  const colCount = Math.min(BOLETAS_HEADERS.length, Math.max(15, shBoletas.getLastColumn()));
  const values = shBoletas.getRange(2, 1, lastRow - 1, colCount).getValues();
  const filterUid = filterUserId ? normalizeUserId(filterUserId) : '';
  const tickets = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var numero = String(row[0] !== undefined && row[0] !== null ? row[0] : '').trim();
    if (!numero) continue;
    var rowUid = colCount >= 16 ? (normalizeUserId(row[15]) || MASTER_USER_ID) : MASTER_USER_ID;
    if (filterUid && rowUid !== filterUid) continue;
    tickets.push({
      rowIndex: i + 2,
      numero: numero,
      numero2: String(row[14] !== undefined && row[14] !== null ? row[14] : '').trim(),
      user_id: rowUid,
      estado: String(row[1] || 'disponible').toLowerCase(),
      nombre: String(row[2] || ''),
      celular: String(row[3] || ''),
      precio: Number(row[4] || 0),
      metodo_pago: String(row[5] || ''),
      modalidad_pago: String(row[6] || ''),
      num_cuotas: String(row[7] || ''),
      monto_pagado: Number(row[8] || 0),
      fecha_compromiso: formatDateCell(row[9]),
      fecha_reserva: formatDateCell(row[10]),
      fecha_pago: formatDateCell(row[11]),
      notas: String(row[12] || ''),
      updated_at: formatDateCell(row[13])
    });
  }
  return tickets;
}

function getAllDonations(shAportes, filterUserId) {
  const lastRow = shAportes.getLastRow();
  if (lastRow < 2) return [];
  const colCount = Math.min(APORTES_HEADERS.length, Math.max(9, shAportes.getLastColumn()));
  const values = shAportes.getRange(2, 1, lastRow - 1, colCount).getValues();
  const filterUid = filterUserId ? normalizeUserId(filterUserId) : '';
  const list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var id = String(row[0] || '').trim();
    if (!id) continue;
    var rowUid = colCount >= 10 ? (normalizeUserId(row[9]) || MASTER_USER_ID) : MASTER_USER_ID;
    if (filterUid && rowUid !== filterUid) continue;
    list.push({
      rowIndex: i + 2,
      id: id,
      nombre: String(row[1] || ''),
      celular: String(row[2] || ''),
      monto: Number(row[3] || 0),
      categoria: String(row[4] || ''),
      metodo_pago: String(row[5] || 'Nequi'),
      estado: String(row[6] || 'pendiente').toLowerCase(),
      notas: String(row[7] || ''),
      created_at: formatDateCell(row[8]),
      user_id: rowUid
    });
  }
  return list;
}

function formatDateCell(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'America/Bogota', 'yyyy-MM-dd');
  }
  return String(val);
}

function buildPublicConfig(cfg) {
  const pub = Object.assign({}, cfg);
  delete pub.admin_pin;
  // Siempre forzamos el número oficial y la llave Bre-B protegidos en código para el maestro
  pub.nequi_numero = OFFICIAL_NEQUI_NUMBER;
  pub.breb_llave = OFFICIAL_BREB_KEY;
  pub.creator_whatsapp = OFFICIAL_WHATSAPP_NUMBER;
  pub.tenant_id = MASTER_USER_ID;
  pub.is_master_page = true;
  if (!pub.whatsapp_numero || pub.whatsapp_numero === '573000000000') {
    pub.whatsapp_numero = OFFICIAL_WHATSAPP_NUMBER;
  }
  if (!pub.nombres_pareja || pub.nombres_pareja === 'César y su esposa') {
    pub.nombres_pareja = 'César & Nathaly';
  }
  return pub;
}

function attachCampaignFields(pub, campaign) {
  var c = campaign || {
    campaign_id: DEFAULT_CAMPAIGN_ID,
    nombre: 'Rumbo a Panamá 2027',
    institucion: 'UNIAJC',
    visual_mode: 'mapa',
    banner_imagen_url: '',
    ruta_titulo: '🌎 Ruta Cali (Colombia) → Ciudad de Panamá',
    hero_pill: '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027',
    effective_estado: 'activa',
    fecha_fin: '',
    is_readonly: false,
    days_until_purge: null
  };
  pub.campaign_id = c.campaign_id;
  pub.campaign_nombre = c.nombre || c.campaign_id;
  pub.campaign_institucion = c.institucion || '';
  pub.campaign_visual_mode = c.visual_mode || 'mapa';
  pub.campaign_banner_url = c.banner_imagen_url || '';
  pub.campaign_ruta_titulo = c.ruta_titulo || '🌎 Ruta Cali (Colombia) → Ciudad de Panamá';
  pub.campaign_hero_pill = c.hero_pill || '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027';
  pub.campaign_estado = c.effective_estado || c.estado || 'activa';
  pub.campaign_fecha_fin = c.fecha_fin || '';
  pub.campaign_is_readonly = Boolean(c.is_readonly);
  pub.campaign_days_until_purge = c.days_until_purge !== undefined ? c.days_until_purge : null;
  return pub;
}

function buildConfigForUser(sheets, masterCfg, userRecord, campaign) {
  const campaigns = campaign ? [campaign] : getAllCampaigns(sheets.shCampanas);
  const campId = userRecord && userRecord.campaign_id ? userRecord.campaign_id : DEFAULT_CAMPAIGN_ID;
  const targetCamp = campaign || findCampaign(campaigns, campId) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);

  // Mezclar overrides de la campaña (plantilla independiente para campañas distintas de Panamá)
  const effectiveCampCfg = Object.assign({}, masterCfg);
  if (targetCamp && targetCamp.campaign_id !== DEFAULT_CAMPAIGN_ID) {
    effectiveCampCfg.sponsor_nombre = '';
    effectiveCampCfg.sponsor_logo_url = '';
    effectiveCampCfg.sponsor_web_url = '';
    effectiveCampCfg.mision_imagen_url = '';
    if (targetCamp.config) {
      Object.keys(targetCamp.config).forEach(function (k) {
        if (targetCamp.config[k] !== undefined && String(targetCamp.config[k]).trim() !== '') {
          effectiveCampCfg[k] = String(targetCamp.config[k]);
        }
      });
    }
  }

  if (!userRecord || userRecord.user_id === MASTER_USER_ID) {
    return attachCampaignFields(buildPublicConfig(effectiveCampCfg), targetCamp);
  }

  const isCustomCamp = targetCamp && targetCamp.campaign_id !== DEFAULT_CAMPAIGN_ID;
  const campLabel = targetCamp ? targetCamp.nombre : 'Panamá 2027';
  const instLabel = targetCamp && targetCamp.institucion ? targetCamp.institucion : 'UNIAJC';
  const masterPlans3 = getMasterTop3PlansJson(effectiveCampCfg);

  const studentDefaults = Object.assign({}, DEFAULT_CONFIG, {
    precio_boleta: effectiveCampCfg.precio_boleta || DEFAULT_CONFIG.precio_boleta,
    nequi_numero: 'xxx xxx xxxx',
    breb_llave: 'xxxxxxxxxx',
    nequi_titular: userRecord.nombre || '',
    whatsapp_numero: userRecord.whatsapp || '',
    titulo_hero: isCustomCamp ? ('¡Apóyame en ' + campLabel + '!') : '¡Ayúdame a volar a Panamá!',
    subtitulo_hero: effectiveCampCfg.subtitulo_hero || (isCustomCamp ? (campLabel + (instLabel ? ' · ' + instLabel : '')) : DEFAULT_CONFIG.subtitulo_hero),
    aportes_titulo: '¿Quieres apoyarme sin comprar boleta?',
    aportes_subtitulo: isCustomCamp
      ? ('Puedes realizar un aporte voluntario para apoyarme en ' + campLabel + '.')
      : 'Puedes realizar un aporte voluntario y recibir recompensas especiales de mi viaje a Panamá.',
    sync_planes_master: 'true',
    planes_aportes_json: masterPlans3,
    sec_boletas: 'true',
    sec_aportes: 'true',
    sec_historia: 'true',
    historia_tag: '¿Quién soy?',
    nombres_pareja: userRecord.nombre || userRecord.user_id,
    carrera_pareja: isCustomCamp ? ('Participante · ' + (instLabel || campLabel)) : 'Estudiante — Facultad de Ingenierías, UNIAJC',
    historia_meta1: '🎓 Quién soy y cuál es mi meta',
    historia_titulo1: 'Mi objetivo en esta campaña',
    historia_pareja: isCustomCamp
      ? ('Estoy participando activamente en la campaña "' + campLabel + '"' + (instLabel ? ' (' + instLabel + ')' : '') + '. ¡Gracias por tu apoyo!')
      : 'Soy estudiante de la Institución Universitaria Antonio José Camacho y estoy recaudando fondos para participar en la Misión Académica y Empresarial Internacional a Ciudad de Panamá 2027-1.',
    historia_meta2: '✨ Qué significa tu apoyo',
    historia_titulo2: isCustomCamp ? ('Sobre ' + campLabel) : 'Por qué ir a Panamá',
    significado_viaje: effectiveCampCfg.significado_viaje || DEFAULT_CONFIG.significado_viaje,
    foto_pareja_url: '',
    foto_pareja_caption: userRecord.nombre || '',
    colombia_imagen_url: '',
    avion_imagen_url: '',
    panama_imagen_url: '',
    info_sorteo: effectiveCampCfg.info_sorteo || DEFAULT_CONFIG.info_sorteo
  });

  const overrides = getUserConfigOverrides(sheets.shConfigUsuarios, userRecord.user_id);
  STUDENT_ALLOWED_CONFIG_KEYS.forEach(function (k) {
    if (overrides[k] !== undefined) {
      studentDefaults[k] = overrides[k];
    }
  });

  // Planes: sincronizados con los 3 del Maestro/Campaña o personalizados (máximo 3)
  if (studentDefaults.sync_planes_master !== 'false') {
    studentDefaults.planes_aportes_json = masterPlans3;
  } else {
    studentDefaults.planes_aportes_json = sanitizeStudentPlansJson(studentDefaults.planes_aportes_json);
  }
  studentDefaults.master_plans_json = masterPlans3;

  // Campos institucionales y privilegios exclusivos del usuario Maestro (César) / Campaña
  const lockedMasterKeys = [
    'sponsor_nombre', 'sponsor_logo_url', 'sponsor_web_url',
    'mision_imagen_url', 'mision_tag', 'mision_titulo', 'mision_descripcion',
    'mision_fecha', 'mision_dirigido', 'mision_duracion', 'mision_enfoque',
    'terminos_titulo', 'terminos_subtitulo', 'terminos_premios',
    'terminos_sorteos', 'terminos_reclamo', 'terminos_generales'
  ];
  lockedMasterKeys.forEach(function (k) {
    studentDefaults[k] = effectiveCampCfg[k] !== undefined ? effectiveCampCfg[k] : DEFAULT_CONFIG[k];
  });

  studentDefaults.sec_mision = 'true';
  studentDefaults.sec_terminos = 'true';
  studentDefaults.sec_ganadores = effectiveCampCfg.sec_ganadores !== 'false' ? 'true' : 'false';
  studentDefaults.sec_carrusel = 'false';
  studentDefaults.sec_patrocinador_plan = 'false';
  studentDefaults.modo_demo_mapa = 'false';
  studentDefaults.tenant_id = userRecord.user_id;
  studentDefaults.is_master_page = false;
  studentDefaults.creator_whatsapp = OFFICIAL_WHATSAPP_NUMBER;
  delete studentDefaults.admin_pin;
  return attachCampaignFields(studentDefaults, targetCamp);
}

function buildMasterOverview(sheets, masterCfg, campaignFilter) {
  const users = getAllUsers(sheets.shUsuarios);
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const allTickets = getAllTickets(sheets.shBoletas);
  const allDonations = getAllDonations(sheets.shAportes);
  const filterCid = campaignFilter ? normalizeUserId(campaignFilter) : '';

  const campMap = {};
  campaigns.forEach(function (c) { campMap[c.campaign_id] = c; });

  const ticketsByUser = {};
  allTickets.forEach(function (t) {
    var uid = t.user_id || MASTER_USER_ID;
    if (!ticketsByUser[uid]) ticketsByUser[uid] = [];
    ticketsByUser[uid].push(t);
  });

  const donationsByUser = {};
  allDonations.forEach(function (d) {
    var uid = d.user_id || MASTER_USER_ID;
    if (!donationsByUser[uid]) donationsByUser[uid] = [];
    donationsByUser[uid].push(d);
  });

  const list = [];
  users.forEach(function (u) {
    if (u.rol === 'profesor') return;
    var uCid = u.campaign_id || DEFAULT_CAMPAIGN_ID;
    if (filterCid && uCid !== filterCid) return;
    var uCamp = campMap[uCid] || campMap[DEFAULT_CAMPAIGN_ID] || null;
    var uTickets = ticketsByUser[u.user_id] || [];
    var uDonations = donationsByUser[u.user_id] || [];
    var uCfg = buildConfigForUser(sheets, masterCfg, u, uCamp);
    var st = computeStats(uTickets, uDonations, uCfg);

    list.push({
      user_id: u.user_id,
      nombre: u.nombre,
      rol: u.rol,
      activo: u.activo === 'true',
      campaign_id: uCid,
      campaign_nombre: uCamp ? uCamp.nombre : uCid,
      whatsapp: u.whatsapp || uCfg.whatsapp_numero || '',
      totalBoletas: st.totalBoletas,
      vendidas: st.vendidas,
      reservadas: st.reservadas,
      disponibles: st.disponibles,
      porcentajeAvance: st.porcentajeAvance,
      recaudadoTotal: st.totalRecaudado,
      metaDinero: st.metaDinero,
      pendientePorCobrar: st.pendientePorCobrar,
      aportesConfirmados: st.aportesConfirmados
    });
  });

  return list;
}

function computeStats(tickets, donations, cfg) {
  var totalBoletas = tickets.length;
  var disponibles = 0;
  var reservadas = 0;
  var vendidas = 0;
  var recaudadoEfectivo = 0;
  var recaudadoCuenta = 0;
  var recaudadoBoletas = 0;
  var pendientePorCobrar = 0;
  var valorTotalBoletas = 0;
  var precioBase = Number(cfg.precio_boleta || 50000);

  tickets.forEach(function (t) {
    var precio = t.precio > 0 ? t.precio : precioBase;
    valorTotalBoletas += precio;

    if (t.estado === 'vendida') {
      vendidas++;
    } else if (t.estado === 'reservada') {
      reservadas++;
    } else {
      disponibles++;
    }

    var pagado = Number(t.monto_pagado || 0);
    if (t.estado === 'vendida' && pagado === 0) {
      pagado = precio;
    }

    if (pagado > 0) {
      recaudadoBoletas += pagado;
      var metodo = (t.metodo_pago || '').toLowerCase();
      if (metodo === 'efectivo') {
        recaudadoEfectivo += pagado;
      } else {
        recaudadoCuenta += pagado;
      }
    }

    if (t.estado === 'reservada' || (t.estado === 'vendida' && pagado < precio)) {
      var saldo = Math.max(0, precio - pagado);
      pendientePorCobrar += saldo;
    }
  });

  var recaudadoAportes = 0;
  var aportesConfirmados = 0;
  var aportesPendientes = 0;

  donations.forEach(function (d) {
    if (d.estado === 'confirmado') {
      aportesConfirmados++;
      recaudadoAportes += Number(d.monto || 0);
      var metodo = (d.metodo_pago || 'nequi').toLowerCase();
      if (metodo === 'efectivo') {
        recaudadoEfectivo += Number(d.monto || 0);
      } else {
        recaudadoCuenta += Number(d.monto || 0);
      }
    } else {
      aportesPendientes++;
    }
  });

  var totalRecaudado = recaudadoBoletas + recaudadoAportes;
  var metaDinero = Number(cfg.meta_dinero || valorTotalBoletas || 0);
  var faltaMeta = Math.max(0, metaDinero - totalRecaudado);
  var porcentajeAvance = totalBoletas > 0 ? Math.round((vendidas / totalBoletas) * 1000) / 10 : 0;

  return {
    totalBoletas: totalBoletas,
    disponibles: disponibles,
    reservadas: reservadas,
    vendidas: vendidas,
    porcentajeAvance: porcentajeAvance,
    recaudadoEfectivo: recaudadoEfectivo,
    recaudadoCuenta: recaudadoCuenta,
    recaudadoBoletas: recaudadoBoletas,
    recaudadoAportes: recaudadoAportes,
    totalRecaudado: totalRecaudado,
    pendientePorCobrar: pendientePorCobrar,
    valorTotalBoletas: valorTotalBoletas,
    metaDinero: metaDinero,
    faltaMeta: faltaMeta,
    aportesConfirmados: aportesConfirmados,
    aportesPendientes: aportesPendientes
  };
}

function validatePin(cfg, pin) {
  return String(pin || '').trim() === String(cfg.admin_pin || DEFAULT_CONFIG.admin_pin).trim();
}

/**
 * Helper para incluir archivos HTML (CSS / JS) dentro de las plantillas de Apps Script.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * GET endpoint
 * - Sin parámetros -> Página pública de Crowdfunding (Index.html)
 * - ?page=admin    -> Panel de Administración (Admin.html)
 * - ?action=public -> API JSON (para GitHub Pages si se usa después)
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};

    if (params.action === 'public') {
      return jsonResponse(apiGetPublicData(params.u || '', params.c || ''));
    }

    if (params.page === 'admin') {
      const tplAdmin = HtmlService.createTemplateFromFile('Admin');
      tplAdmin.appUrl = ScriptApp.getService().getUrl();
      return tplAdmin.evaluate()
        .setTitle('Rifity · Panel de Administración')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
    }

    if (params.u || params.c) {
      const tplIndex = HtmlService.createTemplateFromFile('Index');
      tplIndex.appUrl = ScriptApp.getService().getUrl();
      tplIndex.tenantId = normalizeUserId(params.u) || '';
      tplIndex.campaignId = normalizeUserId(params.c) || '';
      return tplIndex.evaluate()
        .setTitle('Rifity · Control de Boletas y Crowdfunding')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
    }

    const tplLanding = HtmlService.createTemplateFromFile('Landing');
    tplLanding.appUrl = ScriptApp.getService().getUrl();
    return tplLanding.evaluate()
      .setTitle('Rifity · Plataforma de Boletas y Crowdfunding')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
  } catch (err) {
    return HtmlService.createHtmlOutput('<h3>Error cargando la aplicación</h3><p>' + err.message + '</p>');
  }
}

/* ==========================================================================
   Funciones directas para google.script.run (Web App de Apps Script)
   ========================================================================== */
function maskName(name) {
  var clean = String(name || '').trim();
  if (!clean) return 'An*****';
  if (clean.length <= 2) return clean + '***';
  return clean.slice(0, 2) + '*'.repeat(Math.min(12, Math.max(4, clean.length - 2)));
}

function maskPhone(phone) {
  var digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '********';
  if (digits.length <= 2) return '******' + digits;
  var last2 = digits.slice(-2);
  return '*'.repeat(Math.max(6, digits.length - 2)) + last2;
}

function apiGetPublicData(uParam, cParam) {
  const sheets = inicializarHojas();
  const masterCfg = getConfigMap(sheets.shConfig);
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const users = getAllUsers(sheets.shUsuarios);

  var rawU = normalizeUserId(uParam);
  var rawC = normalizeUserId(cParam);
  var targetUser = null;
  var targetCamp = null;

  if (rawU) {
    targetUser = findUser(users, rawU);
    if (!targetUser || targetUser.activo !== 'true' || targetUser.rol === 'profesor') {
      return {
        ok: false,
        error: 'Esta página de boletas (' + rawU + ') no existe o está desactivada.'
      };
    }
    targetCamp = findCampaign(campaigns, targetUser.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  } else if (rawC) {
    targetCamp = findCampaign(campaigns, rawC);
    if (!targetCamp) {
      return { ok: false, error: 'La campaña solicitada (' + rawC + ') no existe.' };
    }
    if (targetCamp.campaign_id === DEFAULT_CAMPAIGN_ID) {
      targetUser = findUser(users, MASTER_USER_ID);
    } else {
      for (var ui = 0; ui < users.length; ui++) {
        if (users[ui].campaign_id === targetCamp.campaign_id && users[ui].activo === 'true' && users[ui].rol !== 'profesor') {
          targetUser = users[ui];
          break;
        }
      }
      if (!targetUser) targetUser = findUser(users, MASTER_USER_ID);
    }
  } else {
    targetUser = findUser(users, MASTER_USER_ID);
    targetCamp = findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  }

  if (!targetUser || targetUser.activo !== 'true' || targetUser.rol === 'profesor') {
    return { ok: false, error: 'Esta página de boletas no está activa.' };
  }

  if (targetCamp && targetCamp.effective_estado === 'archivada') {
    return { ok: false, error: 'Esta campaña (' + targetCamp.nombre + ') se encuentra archivada actualmente.' };
  }

  const cid = targetCamp ? targetCamp.campaign_id : DEFAULT_CAMPAIGN_ID;
  const uid = targetUser.user_id;
  const pubCfg = buildConfigForUser(sheets, masterCfg, targetUser, targetCamp);
  const isCampShowcaseOnly = Boolean(!rawU && rawC && rawC !== DEFAULT_CAMPAIGN_ID && targetUser.user_id === MASTER_USER_ID);
  const tickets = isCampShowcaseOnly ? [] : getAllTickets(sheets.shBoletas, uid);
  const donations = isCampShowcaseOnly ? [] : getAllDonations(sheets.shAportes, uid);
  const gallery = (uid === MASTER_USER_ID && cid === DEFAULT_CAMPAIGN_ID) ? getAllGallery(sheets.shGaleria) : [];
  const winners = pubCfg.sec_ganadores !== 'false' ? getAllWinners(sheets.shGanadores, cid) : [];
  const stats = computeStats(tickets, donations, pubCfg);

  return {
    ok: true,
    tenant_id: uid,
    campaign_id: cid,
    campaign: targetCamp ? {
      campaign_id: targetCamp.campaign_id,
      nombre: targetCamp.nombre,
      institucion: targetCamp.institucion,
      estado: targetCamp.effective_estado,
      fecha_fin: targetCamp.fecha_fin,
      visual_mode: targetCamp.visual_mode,
      is_readonly: targetCamp.is_readonly,
      days_until_purge: targetCamp.days_until_purge
    } : null,
    config: pubCfg,
    gallery: gallery,
    winners: winners,
    tickets: tickets.map(function (t) {
      var occupied = t.estado === 'reservada' || t.estado === 'vendida';
      return {
        numero: t.numero,
        numero2: t.numero2,
        estado: t.estado,
        nombre_mask: occupied ? maskName(t.nombre) : '',
        celular_mask: occupied ? maskPhone(t.celular) : ''
      };
    }),
    stats: {
      totalBoletas: stats.totalBoletas,
      disponibles: stats.disponibles,
      reservadas: stats.reservadas,
      vendidas: stats.vendidas,
      porcentajeAvance: stats.porcentajeAvance,
      aportesConfirmados: stats.aportesConfirmados
    }
  };
}

function authenticateRequest(sheets, masterCfg, body) {
  const uid = normalizeUserId(body.user) || MASTER_USER_ID;
  const pass = String(body.pin || '').trim();
  const users = getAllUsers(sheets.shUsuarios);
  const user = findUser(users, uid);

  if (!user) {
    return { ok: false, error: 'Usuario "' + uid + '" no encontrado.' };
  }
  if (user.activo !== 'true') {
    return { ok: false, error: 'Esta cuenta está desactivada. Contacta al administrador.' };
  }
  var valid = pass !== '' && pass === String(user.password || '').trim();
  if (!valid && uid === MASTER_USER_ID) {
    valid = validatePin(masterCfg, pass);
  }
  if (!valid) {
    return { ok: false, error: 'Usuario o contraseña incorrectos.' };
  }
  return { ok: true, user: user };
}

function apiDispatch(payload) {
  const fakeEvent = { postData: { contents: JSON.stringify(payload || {}) } };
  const output = doPost(fakeEvent);
  return JSON.parse(output.getContent());
}

/**
 * POST endpoint (acepta JSON en e.postData.contents)
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action || '';
    const sheets = inicializarHojas();
    const cfg = getConfigMap(sheets.shConfig);

    // ---- ACCIONES PÚBLICAS ----
    if (action === 'reserveTicket') {
      return handleReserveTicket(sheets, cfg, body);
    }
    if (action === 'createDonation') {
      return handleCreateDonation(sheets, body);
    }

    // ---- AUTENTICACIÓN MULTI-USUARIO ----
    const auth = authenticateRequest(sheets, cfg, body);
    if (action === 'adminLogin') {
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error });
      return jsonResponse({
        ok: true,
        user: {
          user_id: auth.user.user_id,
          nombre: auth.user.nombre,
          rol: auth.user.rol,
          whatsapp: auth.user.whatsapp,
          campaign_id: auth.user.campaign_id || DEFAULT_CAMPAIGN_ID
        }
      });
    }

    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error });
    }

    const activeUser = auth.user;
    const isMaster = activeUser.rol === 'master';
    const isProfessor = activeUser.rol === 'profesor';

    if (action === 'getAdminData') {
      const campaigns = getAllCampaigns(sheets.shCampanas);
      const userCamp = findCampaign(campaigns, activeUser.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
      const publicUser = {
        user_id: activeUser.user_id,
        nombre: activeUser.nombre,
        rol: activeUser.rol,
        whatsapp: activeUser.whatsapp,
        campaign_id: activeUser.campaign_id || DEFAULT_CAMPAIGN_ID
      };

      if (isProfessor) {
        return jsonResponse({
          ok: true,
          user: publicUser,
          currentUser: publicUser,
          campaign: userCamp,
          overview: buildMasterOverview(sheets, cfg, publicUser.campaign_id)
        });
      }

      const userCfg = buildConfigForUser(sheets, cfg, activeUser, userCamp);
      const tickets = getAllTickets(sheets.shBoletas, activeUser.user_id);
      const donations = getAllDonations(sheets.shAportes, activeUser.user_id);
      const stats = computeStats(tickets, donations, userCfg);
      const campPlansSrc = Object.assign({}, cfg, (userCamp && userCamp.campaign_id !== DEFAULT_CAMPAIGN_ID && userCamp.config) ? userCamp.config : {});
      var masterPlansParsed = [];
      try {
        masterPlansParsed = JSON.parse(getMasterTop3PlansJson(campPlansSrc));
      } catch (eMp) { masterPlansParsed = []; }

      const payload = {
        ok: true,
        user: publicUser,
        currentUser: publicUser,
        campaign: userCamp,
        masterPlans: masterPlansParsed,
        tickets: tickets,
        donations: donations,
        gallery: isMaster ? getAllGallery(sheets.shGaleria) : [],
        winners: isMaster ? getAllWinners(sheets.shGanadores) : [],
        config: userCfg,
        stats: stats
      };
      if (isMaster) {
        payload.campaigns = campaigns;
        payload.users = getAllUsers(sheets.shUsuarios);
        payload.overview = buildMasterOverview(sheets, cfg, null);
        payload.hasPurgeTrigger = hasPurgeTriggerInstalled();
      }
      return jsonResponse(payload);
    }

    // El rol Profesor es estrictamente de solo lectura
    if (isProfessor) {
      return jsonResponse({ ok: false, error: 'Tu cuenta de Profesor es de solo lectura.' });
    }

    // ---- ACCIONES EXCLUSIVAS DEL USUARIO MAESTRO ----
    const masterOnlyActions = [
      'createUser', 'updateUser', 'deleteUser',
      'saveCampaign', 'purgeCampaignData', 'installPurgeTrigger', 'uploadCampaignAsset',
      'addGalleryItem', 'deleteGalleryItem',
      'saveWinner', 'deleteWinner', 'uploadWinnerPhoto', 'uploadSponsorLogo'
    ];
    if (masterOnlyActions.indexOf(action) !== -1 && !isMaster) {
      return jsonResponse({ ok: false, error: 'Acción reservada únicamente para el usuario maestro.' });
    }

    if (action === 'createUser') {
      return handleCreateUser(sheets, body);
    }
    if (action === 'updateUser') {
      return handleUpdateUser(sheets, body);
    }
    if (action === 'deleteUser') {
      return handleDeleteUser(sheets, body);
    }
    if (action === 'saveCampaign') {
      return handleSaveCampaign(sheets, body);
    }
    if (action === 'purgeCampaignData') {
      return handlePurgeCampaignData(sheets, body);
    }
    if (action === 'installPurgeTrigger') {
      return handleInstallPurgeTrigger();
    }
    if (action === 'uploadCampaignAsset') {
      return handleUploadCampaignAsset(sheets, body);
    }

    if (action === 'addTickets') {
      return handleAddTickets(sheets, cfg, body, activeUser);
    }

    if (action === 'updateTicket') {
      return handleUpdateTicket(sheets, cfg, body, activeUser);
    }

    if (action === 'deleteTicket') {
      return handleDeleteTicket(sheets, body, activeUser);
    }

    if (action === 'clearAllTickets') {
      return handleClearAllTickets(sheets, activeUser);
    }

    if (action === 'saveDonation') {
      return handleSaveDonation(sheets, body, activeUser);
    }

    if (action === 'deleteDonation') {
      return handleDeleteDonation(sheets, body, activeUser);
    }

    if (action === 'updateConfig') {
      return handleUpdateConfig(sheets, body, activeUser);
    }

    if (action === 'uploadPlaneImage') {
      return handleUploadPlaneImage(sheets, body, activeUser);
    }

    if (action === 'addGalleryItem') {
      return handleAddGalleryItem(sheets, body);
    }

    if (action === 'deleteGalleryItem') {
      return handleDeleteGalleryItem(sheets, body);
    }

    if (action === 'saveWinner') {
      return handleSaveWinner(sheets, body);
    }

    if (action === 'deleteWinner') {
      return handleDeleteWinner(sheets, body);
    }

    if (action === 'uploadWinnerPhoto') {
      return handleUploadWinnerPhoto(body);
    }

    if (action === 'uploadSponsorLogo') {
      return handleUploadSponsorLogo(sheets, body);
    }

    if (action === 'uploadAssetImage') {
      return handleUploadAssetImage(sheets, body, activeUser);
    }

    return jsonResponse({ ok: false, error: 'Acción POST no reconocida: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function handleReserveTicket(sheets, cfg, body) {
  const numero = String(body.numero || '').trim();
  const nombre = String(body.nombre || '').trim();
  const celular = String(body.celular || '').trim();
  const uid = normalizeUserId(body.u) || MASTER_USER_ID;

  if (!numero || !nombre || !celular) {
    return jsonResponse({ ok: false, error: 'Debes ingresar número de boleta, nombre y celular.' });
  }

  const users = getAllUsers(sheets.shUsuarios);
  const owner = findUser(users, uid);
  if (!owner || owner.activo !== 'true' || owner.rol === 'profesor') {
    return jsonResponse({ ok: false, error: 'Esta página de boletas no está activa.' });
  }
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const ownerCamp = findCampaign(campaigns, owner.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  if (ownerCamp && ownerCamp.is_readonly) {
    return jsonResponse({ ok: false, error: 'Esta campaña ha finalizado y ya no acepta nuevas reservas.' });
  }
  const ownerCfg = buildConfigForUser(sheets, cfg, owner, ownerCamp);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const tickets = getAllTickets(sheets.shBoletas, uid);
    var target = null;
    for (var i = 0; i < tickets.length; i++) {
      if (tickets[i].numero === numero) {
        target = tickets[i];
        break;
      }
    }
    if (!target) {
      return jsonResponse({ ok: false, error: 'La boleta #' + numero + ' no existe.' });
    }
    if (target.estado !== 'disponible') {
      return jsonResponse({ ok: false, error: 'La boleta #' + numero + ' ya fue reservada o vendida.' });
    }

    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    const precio = target.precio > 0 ? target.precio : Number(ownerCfg.precio_boleta || 50000);
    const rowValues = [
      target.numero,
      'reservada',
      nombre,
      celular,
      precio,
      target.metodo_pago || '',
      target.modalidad_pago || '',
      target.num_cuotas || '',
      target.monto_pagado || 0,
      target.fecha_compromiso || '',
      now,
      target.fecha_pago || '',
      target.notas || 'Reservada desde la web',
      now,
      target.numero2 || '',
      uid
    ];
    sheets.shBoletas.getRange(target.rowIndex, 1, 1, BOLETAS_HEADERS.length).setValues([rowValues]);

    return jsonResponse({
      ok: true,
      message: '¡Boleta ' + numero + (target.numero2 ? ' / ' + target.numero2 : '') + ' reservada con éxito!',
      ticket: { numero: numero, numero2: target.numero2 || '', estado: 'reservada' }
    });
  } finally {
    lock.releaseLock();
  }
}

function handleCreateDonation(sheets, body) {
  const nombre = String(body.nombre || '').trim();
  const celular = String(body.celular || '').trim();
  const monto = Number(body.monto || 0);
  const categoria = String(body.categoria || 'Aporte Libre').trim();
  const metodoPago = String(body.metodo_pago || 'Nequi').trim() || 'Nequi';
  const notas = String(body.notas || '').trim();
  const uid = normalizeUserId(body.u) || MASTER_USER_ID;

  if (!nombre || !celular || monto <= 0) {
    return jsonResponse({ ok: false, error: 'Ingresa tu nombre, celular y un monto válido.' });
  }

  const users = getAllUsers(sheets.shUsuarios);
  const owner = findUser(users, uid);
  if (!owner || owner.activo !== 'true' || owner.rol === 'profesor') {
    return jsonResponse({ ok: false, error: 'Esta página de aportes no está activa.' });
  }
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const ownerCamp = findCampaign(campaigns, owner.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  if (ownerCamp && ownerCamp.is_readonly) {
    return jsonResponse({ ok: false, error: 'Esta campaña ha finalizado y ya no acepta nuevos aportes.' });
  }

  const id = 'AP-' + new Date().getTime().toString().slice(-6);
  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  sheets.shAportes.appendRow([
    id,
    nombre,
    celular,
    monto,
    categoria,
    metodoPago,
    'pendiente',
    notas,
    now,
    uid
  ]);

  return jsonResponse({ ok: true, id: id, message: '¡Gracias por registrar tu aporte!' });
}

function handleAddTickets(sheets, cfg, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : MASTER_USER_ID;
  const userCfg = buildConfigForUser(sheets, cfg, activeUser);
  const rawList = Array.isArray(body.numeros) ? body.numeros : [];
  const precio = Number(body.precio || userCfg.precio_boleta || 50000);

  if (rawList.length === 0) {
    return jsonResponse({ ok: false, error: 'No se recibieron números de boletas.' });
  }

  const existingTickets = getAllTickets(sheets.shBoletas, uid);
  const existingSet = {};
  existingTickets.forEach(function (t) { existingSet[t.numero] = true; });

  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  const toInsert = [];
  var skipped = 0;

  rawList.forEach(function (item) {
    var num1 = '';
    var num2 = '';
    if (typeof item === 'object' && item !== null) {
      num1 = String(item.numero || '').trim();
      num2 = String(item.numero2 || '').trim();
    } else {
      var parts = String(item || '').trim().split(/[\/\-|]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      num1 = parts[0] || '';
      num2 = parts[1] || '';
    }
    if (!num1) return;
    if (existingSet[num1]) {
      skipped++;
      return;
    }
    existingSet[num1] = true;
    toInsert.push([
      num1,
      'disponible',
      '',
      '',
      precio,
      '',
      '',
      '',
      0,
      '',
      '',
      '',
      '',
      now,
      num2,
      uid
    ]);
  });

  if (toInsert.length > 0) {
    const startRow = sheets.shBoletas.getLastRow() + 1;
    const range = sheets.shBoletas.getRange(startRow, 1, toInsert.length, BOLETAS_HEADERS.length);
    sheets.shBoletas.getRange(startRow, 1, toInsert.length, 1).setNumberFormat('@');
    sheets.shBoletas.getRange(startRow, 15, toInsert.length, 1).setNumberFormat('@');
    range.setValues(toInsert);
  }

  return jsonResponse({
    ok: true,
    added: toInsert.length,
    skipped: skipped
  });
}

function handleUpdateTicket(sheets, cfg, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : MASTER_USER_ID;
  const userCfg = buildConfigForUser(sheets, cfg, activeUser);
  const numero = String(body.numero || '').trim();
  if (!numero) return jsonResponse({ ok: false, error: 'Número de boleta requerido.' });

  const tickets = getAllTickets(sheets.shBoletas, uid);
  var target = null;
  for (var i = 0; i < tickets.length; i++) {
    if (tickets[i].numero === numero) {
      target = tickets[i];
      break;
    }
  }
  if (!target) return jsonResponse({ ok: false, error: 'Boleta no encontrada.' });

  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  const estado = String(body.estado || target.estado).toLowerCase();
  const precio = body.precio !== undefined && body.precio !== '' ? Number(body.precio) : (target.precio || Number(userCfg.precio_boleta || 50000));

  var nombre = body.nombre !== undefined ? String(body.nombre) : target.nombre;
  var celular = body.celular !== undefined ? String(body.celular) : target.celular;
  var metodo = body.metodo_pago !== undefined ? String(body.metodo_pago) : target.metodo_pago;
  var modalidad = body.modalidad_pago !== undefined ? String(body.modalidad_pago) : target.modalidad_pago;
  var numCuotas = body.num_cuotas !== undefined ? String(body.num_cuotas) : target.num_cuotas;
  var montoPagado = body.monto_pagado !== undefined && body.monto_pagado !== '' ? Number(body.monto_pagado) : target.monto_pagado;
  var fechaCompromiso = body.fecha_compromiso !== undefined ? String(body.fecha_compromiso) : target.fecha_compromiso;
  var fechaReserva = target.fecha_reserva || (estado === 'reservada' ? now : '');
  var fechaPago = body.fecha_pago !== undefined ? String(body.fecha_pago) : target.fecha_pago;
  var notas = body.notas !== undefined ? String(body.notas) : target.notas;
  var numero2 = body.numero2 !== undefined ? String(body.numero2).trim() : (target.numero2 || '');

  if (estado === 'disponible' && body.clearBuyer) {
    nombre = '';
    celular = '';
    metodo = '';
    modalidad = '';
    numCuotas = '';
    montoPagado = 0;
    fechaCompromiso = '';
    fechaReserva = '';
    fechaPago = '';
    notas = '';
  } else if (estado === 'vendida' && (!fechaPago)) {
    fechaPago = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
  }

  const rowValues = [
    target.numero,
    estado,
    nombre,
    celular,
    precio,
    metodo,
    modalidad,
    numCuotas,
    montoPagado,
    fechaCompromiso,
    fechaReserva,
    fechaPago,
    notas,
    now,
    numero2,
    uid
  ];

  sheets.shBoletas.getRange(target.rowIndex, 1, 1, BOLETAS_HEADERS.length).setValues([rowValues]);
  return jsonResponse({ ok: true, message: 'Boleta #' + numero + ' actualizada.' });
}

function handleClearAllTickets(sheets, activeUser) {
  const uid = activeUser ? activeUser.user_id : MASTER_USER_ID;
  const tickets = getAllTickets(sheets.shBoletas, uid);
  for (var i = tickets.length - 1; i >= 0; i--) {
    sheets.shBoletas.deleteRow(tickets[i].rowIndex);
  }
  return jsonResponse({ ok: true, message: 'Se eliminaron todas tus boletas (' + tickets.length + '). Ya puedes cargar tus números reales.' });
}

function handleDeleteTicket(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : MASTER_USER_ID;
  const numero = String(body.numero || '').trim();
  const tickets = getAllTickets(sheets.shBoletas, uid);
  for (var i = 0; i < tickets.length; i++) {
    if (tickets[i].numero === numero) {
      sheets.shBoletas.deleteRow(tickets[i].rowIndex);
      return jsonResponse({ ok: true, message: 'Boleta #' + numero + ' eliminada.' });
    }
  }
  return jsonResponse({ ok: false, error: 'Boleta no encontrada.' });
}

function handleSaveDonation(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : MASTER_USER_ID;
  const donations = getAllDonations(sheets.shAportes, uid);
  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  const id = String(body.id || '').trim();

  if (id) {
    for (var i = 0; i < donations.length; i++) {
      if (donations[i].id === id) {
        const d = donations[i];
        const rowValues = [
          d.id,
          body.nombre !== undefined ? String(body.nombre) : d.nombre,
          body.celular !== undefined ? String(body.celular) : d.celular,
          body.monto !== undefined ? Number(body.monto) : d.monto,
          body.categoria !== undefined ? String(body.categoria) : d.categoria,
          body.metodo_pago !== undefined ? String(body.metodo_pago) : d.metodo_pago,
          body.estado !== undefined ? String(body.estado).toLowerCase() : d.estado,
          body.notas !== undefined ? String(body.notas) : d.notas,
          d.created_at || now,
          uid
        ];
        sheets.shAportes.getRange(d.rowIndex, 1, 1, APORTES_HEADERS.length).setValues([rowValues]);
        return jsonResponse({ ok: true, message: 'Aporte actualizado.' });
      }
    }
  }

  const newId = 'AP-' + new Date().getTime().toString().slice(-6);
  sheets.shAportes.appendRow([
    newId,
    String(body.nombre || '').trim(),
    String(body.celular || '').trim(),
    Number(body.monto || 0),
    String(body.categoria || 'Aporte Libre').trim(),
    String(body.metodo_pago || 'Nequi').trim(),
    String(body.estado || 'confirmado').toLowerCase(),
    String(body.notas || '').trim(),
    now,
    uid
  ]);
  return jsonResponse({ ok: true, id: newId, message: 'Aporte registrado.' });
}

function handleDeleteDonation(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : MASTER_USER_ID;
  const id = String(body.id || '').trim();
  const donations = getAllDonations(sheets.shAportes, uid);
  for (var i = 0; i < donations.length; i++) {
    if (donations[i].id === id) {
      sheets.shAportes.deleteRow(donations[i].rowIndex);
      return jsonResponse({ ok: true, message: 'Aporte eliminado.' });
    }
  }
  return jsonResponse({ ok: false, error: 'Aporte no encontrado.' });
}

function handleUpdateConfig(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : MASTER_USER_ID;
  const updates = body.config || {};
  const isMaster = !activeUser || activeUser.rol === 'master';

  if (isMaster) {
    const allowedKeys = Object.keys(DEFAULT_CONFIG);
    const filtered = {};
    allowedKeys.forEach(function (k) {
      if (updates[k] !== undefined) {
        if (k === 'nequi_numero' || k === 'breb_llave') return; // Protegido para maestro
        if (k === 'admin_pin' && String(updates[k]).trim() === '') return;
        filtered[k] = String(updates[k]);
      }
    });
    saveConfigMap(sheets.shConfig, filtered);
    if (filtered.admin_pin) {
      const users = getAllUsers(sheets.shUsuarios);
      const mUser = findUser(users, MASTER_USER_ID);
      if (mUser) {
        sheets.shUsuarios.getRange(mUser.rowIndex, 4).setValue(filtered.admin_pin);
      }
    }
    return jsonResponse({ ok: true, message: 'Configuración guardada.' });
  }

  // Estudiante: solo claves permitidas y máximo 3 planes propios
  const studentUpdates = {};
  STUDENT_ALLOWED_CONFIG_KEYS.forEach(function (k) {
    if (updates[k] !== undefined) {
      studentUpdates[k] = k === 'planes_aportes_json'
        ? sanitizeStudentPlansJson(updates[k])
        : String(updates[k]);
    }
  });
  saveUserConfigOverrides(sheets.shConfigUsuarios, uid, studentUpdates);

  if (updates.admin_pin && String(updates.admin_pin).trim() !== '') {
    const usersList = getAllUsers(sheets.shUsuarios);
    const sUser = findUser(usersList, uid);
    if (sUser) {
      sheets.shUsuarios.getRange(sUser.rowIndex, 4).setValue(String(updates.admin_pin).trim());
    }
  }
  return jsonResponse({ ok: true, message: 'Tu configuración ha sido guardada.' });
}

function saveDriveAsset(base64Data, mimeType, fileName) {
  const raw = String(base64Data || '');
  const cleanBase64 = raw.indexOf(',') > -1 ? raw.split(',')[1] : raw;
  const decoded = Utilities.base64Decode(cleanBase64);
  const blob = Utilities.newBlob(decoded, mimeType || 'image/jpeg', fileName || ('asset-' + new Date().getTime() + '.jpg'));

  const folderName = 'Panama_Crowdfunding_Assets';
  const folders = DriveApp.getFoldersByName(folderName);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://lh3.googleusercontent.com/d/' + file.getId();
}

/**
 * Sube la imagen 1000x1000 px del avión a Google Drive (pública por enlace)
 * y guarda su URL directa en la hoja Config.
 */
function handleUploadPlaneImage(sheets, body, activeUser) {
  const base64Data = String(body.base64Data || '');
  const mimeType = String(body.mimeType || 'image/png');
  const fileName = String(body.fileName || 'avion-panama-1000x1000.png');

  if (!base64Data) {
    return jsonResponse({ ok: false, error: 'No se recibió imagen.' });
  }

  const url = saveDriveAsset(base64Data, mimeType, fileName);
  if (!activeUser || activeUser.rol === 'master') {
    saveConfigMap(sheets.shConfig, { avion_imagen_url: url });
  } else {
    saveUserConfigOverrides(sheets.shConfigUsuarios, activeUser.user_id, { avion_imagen_url: url });
  }
  return jsonResponse({ ok: true, url: url, message: 'Imagen del avión actualizada.' });
}

function handleAddGalleryItem(sheets, body) {
  const tipo = String(body.tipo || 'foto').toLowerCase();
  const titulo = String(body.titulo || '').trim();
  const descripcion = String(body.descripcion || '').trim();
  var url = String(body.url || '').trim();

  if (body.base64Data) {
    url = saveDriveAsset(
      body.base64Data,
      String(body.mimeType || 'image/jpeg'),
      String(body.fileName || ('galeria-' + new Date().getTime() + '.jpg'))
    );
  }

  if (!url) {
    return jsonResponse({ ok: false, error: 'Debes subir una foto o ingresar una URL válida.' });
  }

  const id = 'GAL-' + new Date().getTime().toString().slice(-6);
  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  sheets.shGaleria.appendRow([id, tipo, url, titulo, descripcion, now]);

  return jsonResponse({ ok: true, id: id, url: url, message: 'Elemento agregado a la galería.' });
}

function handleDeleteGalleryItem(sheets, body) {
  const id = String(body.id || '').trim();
  const list = getAllGallery(sheets.shGaleria);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) {
      sheets.shGaleria.deleteRow(list[i].rowIndex);
      return jsonResponse({ ok: true, message: 'Elemento eliminado de la galería.' });
    }
  }
  return jsonResponse({ ok: false, error: 'Elemento no encontrado.' });
}

function handleSaveWinner(sheets, body) {
  const nombre = String(body.nombre || '').trim();
  const premio = String(body.premio || '').trim();
  const boleta = String(body.boleta || '').trim();
  const fechaSorteo = String(body.fecha_sorteo || '').trim();
  const resena = String(body.resena || '').trim();
  const fotos = Array.isArray(body.fotos)
    ? body.fotos.map(function (u) { return String(u || '').trim(); }).filter(Boolean)
    : [];
  const campaignId = normalizeUserId(body.campaign_id) || DEFAULT_CAMPAIGN_ID;

  if (!nombre || !premio) {
    return jsonResponse({ ok: false, error: 'Ingresa el nombre del ganador y el premio.' });
  }

  const fotosJson = JSON.stringify(fotos);
  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  const id = String(body.id || '').trim();

  if (id) {
    const list = getAllWinners(sheets.shGanadores);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        const w = list[i];
        sheets.shGanadores.getRange(w.rowIndex, 1, 1, GANADORES_HEADERS.length).setValues([[
          w.id, nombre, boleta, premio, fechaSorteo, resena, fotosJson, w.created_at || now, campaignId
        ]]);
        return jsonResponse({ ok: true, id: w.id, message: 'Ganador actualizado correctamente.' });
      }
    }
  }

  const newId = 'GAN-' + new Date().getTime().toString().slice(-6);
  sheets.shGanadores.appendRow([newId, nombre, boleta, premio, fechaSorteo, resena, fotosJson, now, campaignId]);
  return jsonResponse({ ok: true, id: newId, message: 'Ganador publicado correctamente.' });
}

function handleDeleteWinner(sheets, body) {
  const id = String(body.id || '').trim();
  const list = getAllWinners(sheets.shGanadores);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) {
      sheets.shGanadores.deleteRow(list[i].rowIndex);
      return jsonResponse({ ok: true, message: 'Ganador eliminado.' });
    }
  }
  return jsonResponse({ ok: false, error: 'Ganador no encontrado.' });
}

function handleUploadWinnerPhoto(body) {
  const base64Data = String(body.base64Data || '');
  if (!base64Data) {
    return jsonResponse({ ok: false, error: 'No se recibió fotografía.' });
  }
  const url = saveDriveAsset(
    base64Data,
    String(body.mimeType || 'image/jpeg'),
    String(body.fileName || ('ganador-' + new Date().getTime() + '.jpg'))
  );
  return jsonResponse({ ok: true, url: url, message: 'Foto del ganador subida.' });
}

function handleUploadSponsorLogo(sheets, body) {
  const base64Data = String(body.base64Data || '');
  if (!base64Data) {
    return jsonResponse({ ok: false, error: 'No se recibió imagen del logo.' });
  }
  const url = saveDriveAsset(
    base64Data,
    String(body.mimeType || 'image/png'),
    String(body.fileName || ('sponsor-logo-' + new Date().getTime() + '.png'))
  );
  saveConfigMap(sheets.shConfig, { sponsor_logo_url: url });
  return jsonResponse({ ok: true, url: url, message: 'Logo del patrocinador actualizado.' });
}

function handleUploadAssetImage(sheets, body, activeUser) {
  const isMaster = !activeUser || activeUser.rol === 'master';
  const allowedMasterKeys = [
    'colombia_imagen_url',
    'avion_imagen_url',
    'panama_imagen_url',
    'sponsor_logo_url',
    'foto_pareja_url',
    'mision_imagen_url'
  ];
  const allowedStudentKeys = [
    'colombia_imagen_url',
    'avion_imagen_url',
    'panama_imagen_url',
    'foto_pareja_url'
  ];
  const allowed = isMaster ? allowedMasterKeys : allowedStudentKeys;
  const configKey = String(body.configKey || '').trim();
  if (allowed.indexOf(configKey) === -1) {
    return jsonResponse({ ok: false, error: 'Clave de imagen no permitida para tu perfil: ' + configKey });
  }
  const base64Data = String(body.base64Data || '');
  if (!base64Data) {
    return jsonResponse({ ok: false, error: 'No se recibió imagen.' });
  }
  const url = saveDriveAsset(
    base64Data,
    String(body.mimeType || 'image/png'),
    String(body.fileName || (configKey + '-' + new Date().getTime() + '.png'))
  );
  const updateObj = {};
  updateObj[configKey] = url;
  if (isMaster) {
    saveConfigMap(sheets.shConfig, updateObj);
  } else {
    saveUserConfigOverrides(sheets.shConfigUsuarios, activeUser.user_id, updateObj);
  }
  return jsonResponse({ ok: true, url: url, configKey: configKey, message: 'Imagen actualizada correctamente.' });
}

function handleCreateUser(sheets, body) {
  const uid = normalizeUserId(body.user_id);
  const nombre = String(body.nombre || '').trim();
  const rol = String(body.rol || 'estudiante').toLowerCase();
  const password = String(body.password || '').trim();
  const activo = body.activo === false || String(body.activo).toLowerCase() === 'false' ? 'false' : 'true';
  const whatsapp = String(body.whatsapp || '').trim();
  const notas = String(body.notas || '').trim();
  const campaignId = normalizeUserId(body.campaign_id) || DEFAULT_CAMPAIGN_ID;

  if (!uid || uid.length < 3) {
    return jsonResponse({ ok: false, error: 'El usuario debe tener al menos 3 caracteres (solo letras minúsculas, números, - o _).' });
  }
  if (!nombre || !password) {
    return jsonResponse({ ok: false, error: 'Ingresa el nombre completo y una contraseña.' });
  }
  if (rol !== 'estudiante' && rol !== 'profesor') {
    return jsonResponse({ ok: false, error: 'Rol inválido. Usa "estudiante" o "profesor".' });
  }

  const users = getAllUsers(sheets.shUsuarios);
  if (findUser(users, uid)) {
    return jsonResponse({ ok: false, error: 'El usuario "' + uid + '" ya existe. Elige otro identificador.' });
  }

  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  sheets.shUsuarios.appendRow([uid, nombre, rol, password, activo, whatsapp, notas, now, campaignId]);
  return jsonResponse({ ok: true, user_id: uid, message: 'Usuario "' + uid + '" creado correctamente.' });
}

function handleUpdateUser(sheets, body) {
  const uid = normalizeUserId(body.user_id);
  if (!uid) return jsonResponse({ ok: false, error: 'Usuario requerido.' });

  const users = getAllUsers(sheets.shUsuarios);
  const target = findUser(users, uid);
  if (!target) return jsonResponse({ ok: false, error: 'Usuario no encontrado.' });

  const isMasterRow = uid === MASTER_USER_ID;
  const nombre = body.nombre !== undefined ? String(body.nombre).trim() : target.nombre;
  var rol = body.rol !== undefined ? String(body.rol).toLowerCase() : target.rol;
  if (isMasterRow) rol = 'master';
  else if (rol !== 'estudiante' && rol !== 'profesor') rol = target.rol;

  const password = body.password !== undefined && String(body.password).trim() !== ''
    ? String(body.password).trim()
    : target.password;
  const activo = isMasterRow
    ? 'true'
    : (body.activo !== undefined
      ? (body.activo === false || String(body.activo).toLowerCase() === 'false' ? 'false' : 'true')
      : target.activo);
  const whatsapp = body.whatsapp !== undefined ? String(body.whatsapp).trim() : target.whatsapp;
  const notas = body.notas !== undefined ? String(body.notas).trim() : target.notas;
  const campaignId = isMasterRow
    ? DEFAULT_CAMPAIGN_ID
    : (body.campaign_id !== undefined ? (normalizeUserId(body.campaign_id) || DEFAULT_CAMPAIGN_ID) : (target.campaign_id || DEFAULT_CAMPAIGN_ID));

  sheets.shUsuarios.getRange(target.rowIndex, 1, 1, USUARIOS_HEADERS.length).setValues([[
    target.user_id, nombre, rol, password, activo, whatsapp, notas, target.created_at || '', campaignId
  ]]);

  if (isMasterRow && password) {
    saveConfigMap(sheets.shConfig, { admin_pin: password });
  }

  return jsonResponse({ ok: true, message: 'Usuario "' + uid + '" actualizado.' });
}

function handleDeleteUser(sheets, body) {
  const uid = normalizeUserId(body.user_id);
  if (!uid || uid === MASTER_USER_ID) {
    return jsonResponse({ ok: false, error: 'No se puede eliminar al usuario maestro.' });
  }
  const users = getAllUsers(sheets.shUsuarios);
  const target = findUser(users, uid);
  if (!target) return jsonResponse({ ok: false, error: 'Usuario no encontrado.' });

  sheets.shUsuarios.deleteRow(target.rowIndex);
  return jsonResponse({ ok: true, message: 'Usuario "' + uid + '" eliminado.' });
}

function handleSaveCampaign(sheets, body) {
  const cid = normalizeUserId(body.campaign_id);
  const nombre = String(body.nombre || '').trim();
  const institucion = String(body.institucion || '').trim();
  const estadoRaw = String(body.estado || 'activa').toLowerCase();
  const estado = (estadoRaw === 'finalizada' || estadoRaw === 'archivada') ? estadoRaw : 'activa';
  const fechaInicio = String(body.fecha_inicio || '').trim();
  const fechaFin = String(body.fecha_fin || '').trim();
  const diasGracia = Number(body.dias_gracia !== '' && body.dias_gracia !== undefined ? body.dias_gracia : PURGE_GRACE_DAYS);
  const visualMode = String(body.visual_mode || 'mapa').toLowerCase() === 'rifa' ? 'rifa' : 'mapa';
  const bannerUrl = String(body.banner_imagen_url || '').trim();
  const rutaTitulo = String(body.ruta_titulo || '').trim();
  const heroPill = String(body.hero_pill || '').trim();

  if (!cid || cid.length < 3) {
    return jsonResponse({ ok: false, error: 'El ID de campaña debe tener al menos 3 caracteres (ej. icesi-2027).' });
  }
  if (!nombre) {
    return jsonResponse({ ok: false, error: 'Ingresa el nombre de la campaña.' });
  }

  var cfgOverrides = {};
  if (body.config && typeof body.config === 'object' && !Array.isArray(body.config)) {
    cfgOverrides = body.config;
  } else if (body.config_json) {
    try { cfgOverrides = JSON.parse(String(body.config_json)); } catch (e) { cfgOverrides = {}; }
  }

  const campaigns = getAllCampaigns(sheets.shCampanas);
  const existing = findCampaign(campaigns, cid);
  const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');

  if (existing) {
    const mergedCfg = Object.assign({}, existing.config || {}, cfgOverrides);
    sheets.shCampanas.getRange(existing.rowIndex, 1, 1, CAMPANAS_HEADERS.length).setValues([[
      cid,
      nombre,
      institucion,
      estado,
      fechaInicio,
      fechaFin,
      isNaN(diasGracia) ? PURGE_GRACE_DAYS : diasGracia,
      visualMode,
      bannerUrl,
      rutaTitulo,
      heroPill,
      JSON.stringify(mergedCfg),
      existing.ultima_purga || '',
      existing.created_at || now
    ]]);
    return jsonResponse({ ok: true, campaign_id: cid, message: 'Campaña "' + nombre + '" actualizada.' });
  }

  sheets.shCampanas.appendRow([
    cid,
    nombre,
    institucion,
    estado,
    fechaInicio,
    fechaFin,
    isNaN(diasGracia) ? PURGE_GRACE_DAYS : diasGracia,
    visualMode,
    bannerUrl,
    rutaTitulo,
    heroPill,
    JSON.stringify(cfgOverrides),
    '',
    now
  ]);
  return jsonResponse({ ok: true, campaign_id: cid, message: 'Campaña "' + nombre + '" creada correctamente.' });
}

function handlePurgeCampaignData(sheets, body) {
  const cid = normalizeUserId(body.campaign_id);
  return jsonResponse(purgeCampaignStudents(sheets, cid));
}

function handleInstallPurgeTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'purgarCampanasVencidas') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('purgarCampanasVencidas')
    .timeBased()
    .everyDays(1)
    .atHour(3)
    .create();
  return jsonResponse({
    ok: true,
    hasPurgeTrigger: true,
    message: 'Limpieza automática diaria activada (3:00 a. m.). Se eliminarán vendedores 30 días después del cierre de cada campaña sin borrar la campaña.'
  });
}

function handleUploadCampaignAsset(sheets, body) {
  const allowedKeys = ['banner_imagen_url', 'mision_imagen_url', 'sponsor_logo_url'];
  const assetKey = String(body.assetKey || '').trim();
  if (allowedKeys.indexOf(assetKey) === -1) {
    return jsonResponse({ ok: false, error: 'Tipo de imagen de campaña inválido: ' + assetKey });
  }
  const base64Data = String(body.base64Data || '');
  if (!base64Data) {
    return jsonResponse({ ok: false, error: 'No se recibió imagen.' });
  }
  const url = saveDriveAsset(
    base64Data,
    String(body.mimeType || 'image/jpeg'),
    String(body.fileName || ('camp-' + assetKey + '-' + new Date().getTime() + '.jpg'))
  );

  const cid = normalizeUserId(body.campaign_id);
  if (cid) {
    const campaigns = getAllCampaigns(sheets.shCampanas);
    const existing = findCampaign(campaigns, cid);
    if (existing) {
      if (assetKey === 'banner_imagen_url') {
        sheets.shCampanas.getRange(existing.rowIndex, 9).setValue(url);
      } else {
        const mergedCfg = Object.assign({}, existing.config || {});
        mergedCfg[assetKey] = url;
        sheets.shCampanas.getRange(existing.rowIndex, 12).setValue(JSON.stringify(mergedCfg));
      }
    }
  }

  return jsonResponse({ ok: true, url: url, assetKey: assetKey, message: 'Imagen de plantilla subida.' });
}
