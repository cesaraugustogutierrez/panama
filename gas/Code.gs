/**
 * Backend API - Crowdfunding Movilidad Académica Panamá (UNIAJC)
 * Vinculado a Google Sheets vía Google Apps Script.
 */

const SUPER_ADMIN_ID = 'admin';
const LEGACY_MASTER_ID = 'cesar';
const DEFAULT_CAMPAIGN_ID = 'panama-uniajc-2027';
const PURGE_GRACE_DAYS = 30;
const SCHEMA_INIT_VERSION = 'v2026_12_21_v2';
const RIFITY_FAVICON_URL = 'https://raw.githubusercontent.com/cesaraugustogutierrez/panama/main/img/rifity-favicon.png';

const SHEET_BOLETAS = 'Boletas';
const SHEET_APORTES = 'Aportes';
const SHEET_ABONOS = 'Abonos';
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
  'nequi_numero', 'breb_llave', 'nequi_titular', 'whatsapp_numero',
  'nombres_pareja', 'carrera_pareja', 'foto_pareja_caption',
  'historia_pareja', 'significado_viaje',
  'colombia_imagen_url', 'avion_imagen_url', 'panama_imagen_url', 'foto_pareja_url',
  'acudiente_nombre', 'acudiente_consentimiento'
];

const CAMPAIGN_TEMPLATE_KEYS = [
  'tipo_campana', 'modo_menores', 'cantidad_boletas', 'precio_boleta', 'meta_dinero', 'info_sorteo',
  'fecha_sorteo', 'color_primario', 'color_acento', 'ga4_measurement_id',
  'viaticos_upsell_activo', 'viaticos_subtitulo',
  'boletas_tag', 'boletas_titulo', 'boletas_subtitulo', 'boletas_precio_label',
  'titulo_hero', 'subtitulo_hero', 'universidad_logo_url',
  'ciudad_origen', 'origen_lat', 'origen_lng',
  'ciudad_destino', 'destino_lat', 'destino_lng',
  'colombia_imagen_url', 'avion_imagen_url', 'panama_imagen_url', 'modo_demo_mapa',
  'sec_boletas', 'sec_ganadores', 'sec_aportes', 'sec_historia', 'sec_mision', 'sec_terminos',
  'aportes_titulo', 'aportes_subtitulo', 'planes_aportes_json',
  'sponsor_nombre', 'sponsor_logo_url', 'sponsor_web_url',
  'mision_imagen_url', 'mision_tag', 'mision_titulo', 'mision_descripcion',
  'mision_fecha', 'mision_dirigido', 'mision_duracion', 'mision_enfoque', 'mision_destinos', 'mision_destinos_json',
  'terminos_titulo', 'terminos_subtitulo', 'terminos_premios',
  'terminos_sorteos', 'terminos_reclamo', 'terminos_generales',
  'ia_boletas_prompt', 'requisitos_json'
];

function parseCampaignRequirements(rawJson) {
  var list = [];
  if (Array.isArray(rawJson)) {
    list = rawJson;
  } else {
    try {
      var parsed = JSON.parse(String(rawJson || '[]'));
      if (Array.isArray(parsed)) list = parsed;
    } catch (e) {
      list = [];
    }
  }
  var clean = [];
  var seenIds = {};
  for (var i = 0; i < list.length && clean.length < 50; i++) {
    var item = list[i];
    if (!item || typeof item !== 'object') continue;
    var nombre = String(item.nombre || '').trim().slice(0, 140);
    if (!nombre) continue;
    var id = String(item.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id || seenIds[id]) {
      id = 'req-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    }
    seenIds[id] = true;
    var rawDate = String(item.fecha_limite || '').trim();
    var fechaLimite = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
    var reqFoto = item.requiere_foto === true || String(item.requiere_foto || '').toLowerCase() === 'true';
    var montoNum = Number(item.monto || 0);
    var monto = (!isNaN(montoNum) && montoNum > 0) ? Math.round(montoNum) : 0;
    clean.push({
      id: id,
      nombre: nombre,
      descripcion: String(item.descripcion || '').trim().slice(0, 300),
      requiere_foto: reqFoto,
      fecha_limite: fechaLimite,
      monto: monto
    });
  }
  return clean;
}

function parseStudentRequirementsState(rawJson) {
  var obj = {};
  if (rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)) {
    obj = rawJson;
  } else {
    try {
      var parsed = JSON.parse(String(rawJson || '{}'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed;
      }
    } catch (e) {
      obj = {};
    }
  }
  var clean = {};
  Object.keys(obj).forEach(function (k) {
    var item = obj[k];
    if (!item || typeof item !== 'object') return;
    clean[String(k)] = {
      cumplido: Boolean(item.cumplido === true || String(item.cumplido || '').toLowerCase() === 'true'),
      foto_url: String(item.foto_url || '').trim(),
      fecha_cumplimiento: String(item.fecha_cumplimiento || '').trim(),
      nota: String(item.nota || '').trim().slice(0, 300),
      observacion_profesor: String(item.observacion_profesor || '').trim().slice(0, 300)
    };
  });
  return clean;
}

function computeRequirementsProgress(requirements, stateMap, todayYmd) {
  var reqs = Array.isArray(requirements) ? requirements : [];
  var stMap = stateMap && typeof stateMap === 'object' ? stateMap : {};
  var today = todayYmd || getBogotaTodayYmd();
  var total = reqs.length;
  var completados = 0;
  var pendientes = 0;
  var vencidos = 0;
  var conFotoPendiente = 0;
  var observados = 0;

  for (var i = 0; i < reqs.length; i++) {
    var req = reqs[i];
    var st = stMap[req.id] || {};
    var hasPhoto = Boolean(st.foto_url);
    var cumplido = Boolean(st.cumplido) && (!req.requiere_foto || hasPhoto);
    var faltaFoto = Boolean(st.cumplido) && Boolean(req.requiere_foto) && !hasPhoto;
    var vencido = !cumplido && Boolean(req.fecha_limite) && today > req.fecha_limite;
    var observado = !cumplido && Boolean(st.observacion_profesor);

    if (cumplido) {
      completados++;
    } else {
      pendientes++;
      if (faltaFoto) conFotoPendiente++;
      if (vencido) vencidos++;
      if (observado) observados++;
    }
  }

  var porcentaje = total > 0 ? Math.round((completados / total) * 1000) / 10 : 0;
  return {
    total: total,
    completados: completados,
    pendientes: pendientes,
    vencidos: vencidos,
    conFotoPendiente: conFotoPendiente,
    observados: observados,
    porcentaje: porcentaje
  };
}

function getOrCreatePrivateRequirementsRoot() {
  const rootAssets = getOrCreateAssetsFolder();
  const reqRoot = getOrCreateSubfolder(rootAssets, 'Requisitos_Evidencias');
  try {
    reqRoot.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {}
  return reqRoot;
}

function saveDriveRequirementPhoto(base64Data, mimeType, fileName, campaignId, userId) {
  const raw = String(base64Data || '');
  const cleanBase64 = raw.indexOf(',') > -1 ? raw.split(',')[1] : raw;
  const decoded = Utilities.base64Decode(cleanBase64);
  const blob = Utilities.newBlob(
    decoded,
    mimeType || 'image/jpeg',
    fileName || ('req-' + new Date().getTime() + '.jpg')
  );

  const reqRoot = getOrCreatePrivateRequirementsRoot();
  const campFolder = getOrCreateSubfolder(reqRoot, normalizeUserId(campaignId) || DEFAULT_CAMPAIGN_ID);
  const userFolder = getOrCreateSubfolder(campFolder, normalizeUserId(userId) || 'estudiante');
  try {
    campFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    userFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {}
  const file = userFolder.createFile(blob);
  file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  return 'private-drive://' + file.getId();
}

function extractRequirementDriveFileId(rawRef) {
  const clean = String(rawRef || '').trim();
  if (!clean) return '';
  var m = clean.match(/^private-drive:\/\/([a-zA-Z0-9_-]+)$/);
  if (m && m[1]) return m[1];
  m = clean.match(/lh3\.googleusercontent\.com\/d\/([^/?#]+)/);
  if (m && m[1]) return m[1];
  m = clean.match(/drive\.google\.com\/[^?#]*[?&]id=([^&]+)/);
  if (m && m[1]) return m[1];
  m = clean.match(/drive\.google\.com\/file\/d\/([^/?#]+)/);
  if (m && m[1]) return m[1];
  return '';
}

function trashPrivateRequirementFile(prevUrl) {
  const clean = String(prevUrl || '').trim();
  if (clean.indexOf('private-drive://') !== 0) return;
  const fileId = extractRequirementDriveFileId(clean);
  if (!fileId) return;
  try {
    const file = DriveApp.getFileById(fileId);
    const reqRoot = getOrCreatePrivateRequirementsRoot();
    if (file && !file.isTrashed() && isFileInsideBackupRoot(file, reqRoot)) {
      file.setTrashed(true);
    }
  } catch (e) {}
}

const DEFAULT_AI_TICKET_PROMPT = [
  'Eres un lector experto de boletas de rifa colombianas. Analiza cuidadosamente la imagen proporcionada (puede estar vertical, horizontal o rotada 90/180/270 grados, y puede mostrar 1 boleta o varias boletas juntas sobre una superficie).',
  '',
  'ESTRUCTURA EXACTA DE CADA BOLETA FÍSICA:',
  '- La boleta es de papel color azul claro/medio y los números ganadores están impresos en tinta ROJA precedidos por "Nº" (o "No.").',
  '- Cada boleta física tiene DOS secciones con texto orientado de forma PERPENDICULAR entre sí (una sección en sentido vertical y la otra en sentido horizontal):',
  '  1) DESPRENDIBLE (talón izquierdo/lateral): contiene campos "Nombre:", "Dirección", "Debe", "Pagó" y 3 números rojos de 4 dígitos.',
  '  2) CUERPO DE LA BOLETA: contiene título ("Gran Rifa"), descripción del premio, "Valor Bono", fecha del sorteo, "Responsables" y LOS MISMOS 3 números rojos de 4 dígitos repetidos.',
  '',
  'REGLAS OBLIGATORIAS DE EXTRACCIÓN:',
  '1) Por cada boleta física debes devolver EXACTAMENTE 3 oportunidades únicas de 4 dígitos (NUNCA devuelvas 6 números por boleta ni repitas el mismo número dentro de una boleta).',
  '2) Usa la repetición entre desprendible y cuerpo para confirmar cada dígito si alguno se ve borroso, cortado o con sombra. Si en la foto solo se ve el desprendible o solo el cuerpo de una boleta, extrae igualmente sus 3 números rojos.',
  '3) Si hay VARIAS boletas físicas en la misma foto, sepáralas estrictamente una por una usando los bordes de corte o pares desprendible+cuerpo. JAMÁS mezcles números de una boleta con los de otra.',
  '4) IGNORA SIEMPRE cualquier número que NO sea una oportunidad en tinta roja con "Nº", como: valor ("$ 40.000", "40000"), duración ("4", "3"), fechas ("16", "2027"), "3 oportunidades", teléfonos/celulares ("315 447 9776") o números manuscritos.',
  '5) Conserva siempre los ceros a la izquierda (ejemplo: "0539", "0042").',
  '',
  'Devuelve ÚNICAMENTE un JSON válido con esta estructura exacta (sin texto adicional):',
  '{"boletas":[{"numeros":["3001","5922","8753"],"confianza":"alta","nota":""}]}',
  'Si algún dígito es ilegible, usa "?" en su lugar (ej. "30?1"), pon confianza "baja" y explica brevemente en "nota". Si no hay ninguna boleta legible en la foto, devuelve {"boletas":[]}.'
].join('\n');

const ALLOWED_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-pro-latest'
];

function getGeminiConfig() {
  const props = PropertiesService.getScriptProperties();
  const apiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  const rawModel = String(props.getProperty('GEMINI_MODEL') || 'gemini-3.5-flash-lite').trim();
  const model = ALLOWED_GEMINI_MODELS.indexOf(rawModel) !== -1 ? rawModel : 'gemini-3.5-flash-lite';
  return { apiKey: apiKey, model: model };
}

function maskApiKey(key) {
  const clean = String(key || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••';
  return '••••' + clean.slice(-4);
}

function generateTempPassword(len) {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  var out = '';
  var raw = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var targetLen = Math.max(8, Number(len || 12));
  for (var i = 0; i < targetLen; i++) {
    var code = parseInt(raw.substr((i * 2) % (raw.length - 2), 2), 16) || i;
    out += chars.charAt(code % chars.length);
  }
  return out;
}

function generateEntityId(prefix) {
  var shortUuid = Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  return String(prefix || 'ID') + '-' + shortUuid;
}

function getOrCreateAuthPepper() {
  const props = PropertiesService.getScriptProperties();
  var pepper = String(props.getProperty('AUTH_PEPPER') || '').trim();
  if (!pepper) {
    pepper = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('AUTH_PEPPER', pepper);
  }
  return pepper;
}

function isHashedPassword(val) {
  return String(val || '').trim().indexOf('sha256$') === 0;
}

function hashUserPassword(plainPassword, userId) {
  const clean = String(plainPassword || '').trim();
  if (!clean) return '';
  if (isHashedPassword(clean)) return clean;
  const pepper = getOrCreateAuthPepper();
  const payload = pepper + '|' + normalizeUserId(userId) + '|' + clean;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, payload, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < digest.length; i++) {
    var byteVal = digest[i] < 0 ? digest[i] + 256 : digest[i];
    hex += ('0' + byteVal.toString(16)).slice(-2);
  }
  return 'sha256$' + hex;
}

function verifyUserPassword(storedValue, plainInput, userId) {
  const stored = String(storedValue || '').trim();
  const entered = String(plainInput || '').trim();
  if (!stored || !entered) return false;
  if (isHashedPassword(stored)) {
    return stored === hashUserPassword(entered, userId);
  }
  return stored === entered;
}

const SESSION_CACHE_TTL_SECONDS = 1800;

function issueAuthSessionToken(userId) {
  const uid = normalizeUserId(userId);
  if (!uid) return '';
  const token = 'rft_tok_' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  try {
    CacheService.getScriptCache().put('auth_sess_' + token, uid, SESSION_CACHE_TTL_SECONDS);
  } catch (e) {}
  return token;
}

function resolveAuthSessionToken(token) {
  const clean = String(token || '').trim();
  if (!clean || clean.indexOf('rft_tok_') !== 0) return '';
  try {
    const cache = CacheService.getScriptCache();
    const uid = String(cache.get('auth_sess_' + clean) || '').trim();
    if (uid) {
      cache.put('auth_sess_' + clean, uid, SESSION_CACHE_TTL_SECONDS);
      return uid;
    }
  } catch (e) {}
  return '';
}

function getStoredMasterPin(cfg) {
  var propPin = String(PropertiesService.getScriptProperties().getProperty('MASTER_ADMIN_PIN') || '').trim();
  if (propPin) return propPin;
  return String((cfg && cfg.admin_pin) || '').trim();
}

function saveStoredMasterPin(newPin) {
  var clean = String(newPin || '').trim();
  if (!clean) return;
  var hashed = hashUserPassword(clean, SUPER_ADMIN_ID);
  PropertiesService.getScriptProperties().setProperty('MASTER_ADMIN_PIN', hashed);
}

function sanitizeUserForClient(u) {
  if (!u) return u;
  return {
    rowIndex: u.rowIndex,
    user_id: u.user_id,
    nombre: u.nombre,
    rol: u.rol,
    activo: u.activo,
    whatsapp: u.whatsapp,
    notas: u.notas,
    created_at: u.created_at,
    campaign_id: u.campaign_id
  };
}

function getRateLimitCount(key) {
  try {
    return parseInt(CacheService.getScriptCache().get(key) || '0', 10) || 0;
  } catch (e) {
    return 0;
  }
}

function incrementRateLimit(key, ttlSeconds) {
  try {
    var cache = CacheService.getScriptCache();
    var current = parseInt(cache.get(key) || '0', 10) || 0;
    cache.put(key, String(current + 1), Math.max(10, Number(ttlSeconds || 300)));
  } catch (e) {}
}

function clearRateLimit(key) {
  try {
    CacheService.getScriptCache().remove(key);
  } catch (e) {}
}

function checkAndIncrementRateLimit(key, maxCount, ttlSeconds) {
  try {
    var cache = CacheService.getScriptCache();
    var current = parseInt(cache.get(key) || '0', 10) || 0;
    if (current >= maxCount) return { allowed: false, count: current };
    cache.put(key, String(current + 1), Math.max(10, Number(ttlSeconds || 300)));
    return { allowed: true, count: current + 1 };
  } catch (e) {
    return { allowed: true, count: 0 };
  }
}

function withScriptLock(fn, timeoutMs) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(timeoutMs || 25000)) {
    return jsonResponse({
      ok: false,
      error: 'El servidor está atendiendo varias operaciones simultáneas. Intenta de nuevo en unos segundos.'
    });
  }
  try {
    return fn();
  } finally {
    try { SpreadsheetApp.flush(); } catch (e) {}
    lock.releaseLock();
  }
}

/**
 * Ejecuta esta función una sola vez desde el editor de Apps Script
 * para autorizar el permiso de salida HTTP (UrlFetchApp) hacia Gemini.
 */
function autorizarPermisosIA() {
  UrlFetchApp.fetch('https://generativelanguage.googleapis.com/', { muteHttpExceptions: true });
  return 'Permisos de IA autorizados correctamente.';
}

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
  'user_id',          // Propietario de la boleta (ej. cesar, juanperez)
  'numero3',          // 3ra oportunidad (4 cifras)
  'direccion'         // Dirección del comprador (control interno del talonario)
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

const ABONOS_HEADERS = [
  'id',
  'user_id',
  'numero',
  'monto',
  'metodo_pago',
  'fecha',
  'nota',
  'saldo_restante',
  'created_at'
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
    es_libre: false,
    monto_texto: '',
    descripcion: 'Te agregamos al grupo exclusivo donde compartiremos fotos, videos y el día a día de toda nuestra experiencia académica en Panamá. (También aplica para quienes compren boleta).',
    destacado: false,
    badge: ''
  },
  {
    id: 'plan-2',
    icono: '🎁',
    titulo: 'Recuerdo de Panamá',
    monto: 100000,
    es_libre: false,
    monto_texto: '',
    descripcion: 'Te traemos un souvenir / recuerdo auténtico de Panamá de nuestro viaje, además de tu acceso al grupo exclusivo Día a Día.',
    destacado: false,
    badge: ''
  },
  {
    id: 'plan-3',
    icono: '☕',
    titulo: 'Café Geisha de Panamá',
    monto: 300000,
    es_libre: false,
    monto_texto: '',
    descripcion: 'Te traemos el exclusivo café Geisha de Panamá, reconocido mundialmente como uno de los mejores cafés de especialidad, más acceso al grupo Día a Día.',
    destacado: true,
    badge: '⭐ Edición Especial'
  },
  {
    id: 'plan-libre',
    icono: '✨',
    titulo: 'Aporte Libre',
    monto: 0,
    es_libre: true,
    monto_texto: 'Tú eliges',
    descripcion: 'Apóyanos con el valor que nazca de tu corazón. Cada aporte, sin importar el monto, nos acerca un paso más a nuestra meta.',
    destacado: false,
    badge: ''
  }
]);

const DEFAULT_DESTINOS_JSON = JSON.stringify([
  {
    id: 'dest-1',
    titulo: 'Ciudad de Panamá',
    descripcion: 'Recorrido por la capital panameña, su moderno centro financiero, el Casco Antiguo y su papel como hub de negocios de América Latina.',
    foto_url: ''
  },
  {
    id: 'dest-2',
    titulo: 'Canal de Panamá',
    descripcion: 'Una de las obras de ingeniería más importantes del mundo, pieza clave del comercio marítimo internacional y la logística global.',
    foto_url: ''
  },
  {
    id: 'dest-3',
    titulo: 'Esclusas de Miraflores',
    descripcion: 'Observación directa de la operación de las esclusas y el tránsito de buques interoceánicos, junto con su centro de visitantes.',
    foto_url: ''
  },
  {
    id: 'dest-4',
    titulo: 'Universidad Tecnológica de Panamá',
    descripcion: 'Intercambio académico con docentes, estudiantes y laboratorios de ingeniería en la institución tecnológica líder del país.',
    foto_url: ''
  },
  {
    id: 'dest-5',
    titulo: 'Empresas de producción',
    descripcion: 'Visitas técnicas guiadas para conocer procesos productivos, automatización industrial y estándares internacionales de calidad.',
    foto_url: ''
  },
  {
    id: 'dest-6',
    titulo: 'Complejos logísticos y portuarios',
    descripcion: 'Inmersión en operaciones portuarias, zonas francas y cadenas de suministro que conectan el Pacífico con el Atlántico.',
    foto_url: ''
  },
  {
    id: 'dest-7',
    titulo: 'Playa Blanca',
    descripcion: 'Espacio de integración grupal y descanso frente al Pacífico panameño para cerrar con broche de oro la misión académica.',
    foto_url: ''
  }
]);

const DEFAULT_CONFIG = {
  admin_pin: '',
  tipo_campana: 'universidad',
  modo_menores: 'false',
  viaticos_upsell_activo: 'true',
  viaticos_subtitulo: '100% directo para alimentación, hidratación o transporte local durante el viaje.',
  cantidad_boletas: '40',
  precio_boleta: '40000',
  meta_dinero: '4500000',
  nequi_numero: OFFICIAL_NEQUI_NUMBER,
  breb_llave: OFFICIAL_BREB_KEY,
  nequi_titular: 'César Augusto Gutiérrez',
  whatsapp_numero: OFFICIAL_WHATSAPP_NUMBER,
  creator_whatsapp: OFFICIAL_WHATSAPP_NUMBER,
  universidad_logo_url: '',
  ciudad_origen: 'Cali, Colombia',
  origen_lat: '3.4516',
  origen_lng: '-76.532',
  ciudad_destino: 'Ciudad de Panamá',
  destino_lat: '8.9824',
  destino_lng: '-79.5199',
  sponsor_nombre: '',
  sponsor_logo_url: '',
  sponsor_web_url: '',
  titulo_hero: '¡Ayúdanos a volar a Panamá!',
  subtitulo_hero: 'Misión Académica y Empresarial Internacional UNIAJC 2027-1',
  nombres_pareja: 'César & Nathaly',
  carrera_pareja: 'Estudiantes de 10mo semestre — Facultad de Ingenierías, UNIAJC',
  historia_pareja: 'Somos una pareja apasionada por la ingeniería, el aprendizaje continuo y los sueños en equipo. Esta movilidad académica a Ciudad de Panamá representa el cierre con broche de oro de nuestra formación profesional en la Institución Universitaria Antonio José Camacho.',
  significado_viaje: 'Participar en la Misión Académica y Empresarial Internacional nos permitirá conocer de cerca el ecosistema logístico, tecnológico y empresarial del Canal de Panamá, fortalecer nuestra visión global y traer nuevos conocimientos para aplicar en nuestra región.',
  info_sorteo: 'Gran Rifa: Tiquetes a San Andrés (temporada baja) · 3 oportunidades de ganar · Martes 16 de marzo de 2027 (Premio Mayor Lotería de Cruz Roja).',
  boletas_tag: 'Apóyanos con tu boleta',
  boletas_titulo: 'Elige tu boleta de la suerte',
  boletas_subtitulo: 'Cada boleta cuenta con 3 oportunidades de números de 4 cifras. Haz clic en una boleta gris (disponible) para reservarla, o en una amarilla/verde para verificar el titular protegido.',
  boletas_precio_label: 'Valor de cada boleta:',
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
  mision_destinos: 'Ciudad de Panamá, Canal de Panamá, Esclusas de Miraflores, Universidad Tecnológica de Panamá, Empresas de producción, Complejos logísticos y portuarios, Playa Blanca',
  mision_destinos_json: DEFAULT_DESTINOS_JSON,
  terminos_titulo: 'Términos y Condiciones — Gran Rifa: Tiquetes a San Andrés',
  terminos_subtitulo: 'Tiquetes a San Andrés (Para escoger en temporada baja) · Valor del bono: $40.000 COP · 3 oportunidades de ganar.',
  terminos_premios: 'Gran Rifa: Tiquetes a San Andrés (Para escoger en temporada baja).\n\n¿Qué incluye el premio?\n• Dos tiquetes aéreos Cali–San Andrés–Cali (ida y regreso para dos personas).\n• Traslados Hotel–Aeropuerto–Hotel en San Andrés.\n• 4 días y 3 noches de alojamiento.\n• Desayuno y cena diaria.\n• Recorrido a la isla y vuelta en pontón.\n\nNo incluye: Costo de impuesto de ingreso a la isla ni el costo en el muelle.',
  terminos_sorteos: 'Valor del bono: $40.000 COP.\nNúmeros de esta boleta: 3 oportunidades de ganar.\nFecha y modalidad del sorteo: Martes 16 de marzo de 2027, con el Premio Mayor de la Lotería de Cruz Roja.',
  terminos_reclamo: 'Condición: Boleta sin cancelar no participa en el sorteo. Para reclamar el premio, la boleta debe estar pagada al 100% antes del sorteo y presentar documento de identidad y comprobante.\n\nResponsables: Estudiantes que viajan a la Visita Técnica Académica y Carlos Patricio Quiñones (Cel.: 315 447 9776).',
  terminos_generales: 'Al reservar una boleta queda apartada en estado Amarillo (Reservada / Debe). Una vez confirmado el pago total ($40.000 COP), pasa a estado Verde (Vendida / Pagó) y queda habilitada para participar en el sorteo. Campos internos del talonario: Nombre, Dirección y estado Debe / Pagó.'
};

const SAMPLE_40_PAIRS = [
  ['1428', '6791', '3804'], ['0539', '8214', '4917'], ['2940', '7365', '5028'], ['4182', '9057', '6139'], ['3615', '8492', '7240'],
  ['0874', '5231', '1359'], ['6193', '1748', '8460'], ['7520', '3906', '2571'], ['8341', '2689', '9682'], ['9104', '4572', '3793'],
  ['1267', '6830', '4805'], ['2495', '7153', '5916'], ['3801', '8624', '6027'], ['4952', '9318', '7138'], ['5076', '0429', '8249'],
  ['6318', '1945', '9350'], ['7482', '2817', '0461'], ['8609', '3594', '1572'], ['9723', '4160', '2683'], ['0185', '5742', '3794'],
  ['1590', '6283', '4806'], ['2734', '7901', '5917'], ['3146', '8537', '6028'], ['4629', '9804', '7139'], ['5812', '0365', '8240'],
  ['6947', '1208', '9351'], ['7053', '2479', '0462'], ['8196', '3612', '1573'], ['9248', '4753', '2684'], ['0671', '5986', '3795'],
  ['1835', '6419', '4807'], ['2064', '7582', '5918'], ['3498', '8120', '6029'], ['4710', '9643', '7130'], ['5326', '0891', '8241'],
  ['6581', '1374', '9352'], ['7904', '2658', '0463'], ['8427', '3915', '1574'], ['9560', '4287', '2685'], ['0943', '5176', '3796']
];

/**
 * Inicializa las hojas del libro si no existen.
 * También puedes ejecutarla manualmente desde el editor de Apps Script.
 */
function inicializarHojas() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let shBoletas = ss.getSheetByName(SHEET_BOLETAS);
  let shAportes = ss.getSheetByName(SHEET_APORTES);
  let shAbonos = ss.getSheetByName(SHEET_ABONOS);
  let shConfig = ss.getSheetByName(SHEET_CONFIG);
  let shGaleria = ss.getSheetByName(SHEET_GALERIA);
  let shGanadores = ss.getSheetByName(SHEET_GANADORES);
  let shUsuarios = ss.getSheetByName(SHEET_USUARIOS);
  let shConfigUsuarios = ss.getSheetByName(SHEET_CONFIG_USUARIOS);
  let shCampanas = ss.getSheetByName(SHEET_CAMPANAS);

  var schemaReady = false;
  try {
    schemaReady = CacheService.getScriptCache().get('schema_init_ready') === SCHEMA_INIT_VERSION;
  } catch (e) {
    schemaReady = false;
  }

  if (schemaReady && shBoletas && shAportes && shAbonos && shConfig && shGaleria && shGanadores && shUsuarios && shConfigUsuarios && shCampanas) {
    return {
      shBoletas: shBoletas,
      shAportes: shAportes,
      shAbonos: shAbonos,
      shConfig: shConfig,
      shGaleria: shGaleria,
      shGanadores: shGanadores,
      shUsuarios: shUsuarios,
      shConfigUsuarios: shConfigUsuarios,
      shCampanas: shCampanas
    };
  }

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
    shBoletas.getRange('Q:Q').setNumberFormat('@');
  } else {
    if (shBoletas.getLastColumn() < 15) {
      shBoletas.getRange(1, 15).setValue('numero2')
        .setFontWeight('bold')
        .setBackground('#0A2E7A')
        .setFontColor('#FFFFFF');
      shBoletas.getRange('O:O').setNumberFormat('@');
    }
    if (shBoletas.getLastColumn() < 16) {
      shBoletas.getRange(1, 16).setValue('user_id')
        .setFontWeight('bold')
        .setBackground('#0A2E7A')
        .setFontColor('#FFFFFF');
    }
    if (shBoletas.getLastColumn() < 17) {
      shBoletas.getRange(1, 17).setValue('numero3')
        .setFontWeight('bold')
        .setBackground('#0A2E7A')
        .setFontColor('#FFFFFF');
      shBoletas.getRange('Q:Q').setNumberFormat('@');
    }
    if (shBoletas.getLastColumn() < BOLETAS_HEADERS.length) {
      shBoletas.getRange(1, 18).setValue('direccion')
        .setFontWeight('bold')
        .setBackground('#0A2E7A')
        .setFontColor('#FFFFFF');
    }
  }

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

  if (!shAbonos) {
    shAbonos = ss.insertSheet(SHEET_ABONOS);
    shAbonos.appendRow(ABONOS_HEADERS);
    shAbonos.setFrozenRows(1);
    shAbonos.getRange(1, 1, 1, ABONOS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
    shAbonos.getRange('C:C').setNumberFormat('@');
  }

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

  if (!shConfigUsuarios) {
    shConfigUsuarios = ss.insertSheet(SHEET_CONFIG_USUARIOS);
    shConfigUsuarios.appendRow(CONFIG_USUARIOS_HEADERS);
    shConfigUsuarios.setFrozenRows(1);
    shConfigUsuarios.getRange(1, 1, 1, CONFIG_USUARIOS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  }

  if (!shCampanas) {
    shCampanas = ss.insertSheet(SHEET_CAMPANAS);
    shCampanas.appendRow(CAMPANAS_HEADERS);
    shCampanas.setFrozenRows(1);
    shCampanas.getRange(1, 1, 1, CAMPANAS_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0A2E7A')
      .setFontColor('#FFFFFF');
  }

  const masterCfgNow = getConfigMap(shConfig);

  // Asegurar que exista siempre la campaña principal de Panamá y migrar su plantilla si está vacía
  const existingCampanas = getAllCampaigns(shCampanas);
  var defCamp = findCampaign(existingCampanas, DEFAULT_CAMPAIGN_ID);
  if (!defCamp) {
    const nowC = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    const initialTpl = {};
    CAMPAIGN_TEMPLATE_KEYS.forEach(function (k) {
      if (masterCfgNow[k] !== undefined) initialTpl[k] = String(masterCfgNow[k]);
    });
    initialTpl.tipo_campana = 'universidad';
    initialTpl.cantidad_boletas = String(masterCfgNow.cantidad_boletas || '40');
    initialTpl.meta_dinero = String(DEFAULT_CONFIG.meta_dinero || '4500000');
    initialTpl.ciudad_origen = String(masterCfgNow.ciudad_origen || 'Cali, Colombia');
    initialTpl.origen_lat = String(masterCfgNow.origen_lat || '3.4516');
    initialTpl.origen_lng = String(masterCfgNow.origen_lng || '-76.532');
    initialTpl.ciudad_destino = String(masterCfgNow.ciudad_destino || 'Ciudad de Panamá');
    initialTpl.destino_lat = String(masterCfgNow.destino_lat || '8.9824');
    initialTpl.destino_lng = String(masterCfgNow.destino_lng || '-79.5199');
    initialTpl.modo_demo_mapa = 'false';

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
      JSON.stringify(initialTpl),
      '',
      nowC
    ]);
  } else if (!defCamp.config || Object.keys(defCamp.config).length === 0 || !defCamp.config.tipo_campana) {
    const migratedTpl = Object.assign({}, defCamp.config || {});
    CAMPAIGN_TEMPLATE_KEYS.forEach(function (k) {
      if (migratedTpl[k] === undefined && masterCfgNow[k] !== undefined) {
        migratedTpl[k] = String(masterCfgNow[k]);
      }
    });
    migratedTpl.tipo_campana = migratedTpl.tipo_campana || 'universidad';
    migratedTpl.cantidad_boletas = migratedTpl.cantidad_boletas || '40';
    migratedTpl.meta_dinero = migratedTpl.meta_dinero || DEFAULT_CONFIG.meta_dinero || '4500000';
    migratedTpl.ciudad_origen = migratedTpl.ciudad_origen || 'Cali, Colombia';
    migratedTpl.origen_lat = migratedTpl.origen_lat || '3.4516';
    migratedTpl.origen_lng = migratedTpl.origen_lng || '-76.532';
    migratedTpl.ciudad_destino = migratedTpl.ciudad_destino || 'Ciudad de Panamá';
    migratedTpl.destino_lat = migratedTpl.destino_lat || '8.9824';
    migratedTpl.destino_lng = migratedTpl.destino_lng || '-79.5199';
    if (defCamp.config && Object.keys(defCamp.config).length === 0) {
      migratedTpl.modo_demo_mapa = 'false';
    }
    shCampanas.getRange(defCamp.rowIndex, 12).setValue(JSON.stringify(migratedTpl));
  }

  // Asegurar usuario Super Admin ('Admin') y migrar perfil vendedor 'cesar' sin pérdida de datos
  const currentUsers = getAllUsers(shUsuarios);
  const nowU = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  if (!findUser(currentUsers, SUPER_ADMIN_ID)) {
    var initMasterPin = getStoredMasterPin(masterCfgNow) || generateTempPassword(12);
    saveStoredMasterPin(initMasterPin);
    shUsuarios.appendRow([
      'Admin',
      'Administrador Rifity',
      'master',
      hashUserPassword(initMasterPin, SUPER_ADMIN_ID),
      'true',
      masterCfgNow.creator_whatsapp || OFFICIAL_WHATSAPP_NUMBER,
      'Super Administrador de Rifity',
      nowU,
      ''
    ]);
  }

  const legacyCesar = findUser(currentUsers, LEGACY_MASTER_ID);
  if (!legacyCesar) {
    shUsuarios.appendRow([
      LEGACY_MASTER_ID,
      'César Augusto Gutiérrez',
      'estudiante',
      hashUserPassword(generateTempPassword(10), LEGACY_MASTER_ID),
      'true',
      OFFICIAL_WHATSAPP_NUMBER,
      'Vendedor Panamá 2027',
      nowU,
      DEFAULT_CAMPAIGN_ID
    ]);
  } else if (legacyCesar.rol === 'master') {
    const cesarOverrides = getUserConfigOverrides(shConfigUsuarios, LEGACY_MASTER_ID);
    const personalSrc = {
      nequi_numero: OFFICIAL_NEQUI_NUMBER,
      breb_llave: OFFICIAL_BREB_KEY,
      nequi_titular: masterCfgNow.nequi_titular || 'César Augusto Gutiérrez',
      whatsapp_numero: masterCfgNow.whatsapp_numero || OFFICIAL_WHATSAPP_NUMBER,
      nombres_pareja: masterCfgNow.nombres_pareja || 'César & Nathaly',
      carrera_pareja: masterCfgNow.carrera_pareja || '',
      foto_pareja_url: masterCfgNow.foto_pareja_url || '',
      foto_pareja_caption: masterCfgNow.foto_pareja_caption || '',
      historia_pareja: masterCfgNow.historia_pareja || '',
      significado_viaje: masterCfgNow.significado_viaje || '',
      colombia_imagen_url: masterCfgNow.colombia_imagen_url || '',
      avion_imagen_url: masterCfgNow.avion_imagen_url || '',
      panama_imagen_url: masterCfgNow.panama_imagen_url || ''
    };
    const toCopy = {};
    Object.keys(personalSrc).forEach(function (k) {
      if (cesarOverrides[k] === undefined && personalSrc[k] !== undefined) {
        toCopy[k] = personalSrc[k];
      }
    });
    if (Object.keys(toCopy).length > 0) {
      saveUserConfigOverrides(shConfigUsuarios, LEGACY_MASTER_ID, toCopy);
    }
    shUsuarios.getRange(legacyCesar.rowIndex, 3).setValue('estudiante');
    shUsuarios.getRange(legacyCesar.rowIndex, 7).setValue('Vendedor Panamá 2027');
    shUsuarios.getRange(legacyCesar.rowIndex, 9).setValue(DEFAULT_CAMPAIGN_ID);
  }

  // Seed idempotente: cargar términos oficiales Gran Rifa San Andrés ($40.000, 3 oportunidades)
  // en la campaña Panamá 2027 y asegurar cuenta de Profesor para Marco Sinisterra si no existe
  if (masterCfgNow.seed_panama_sanandres_v1 !== 'true') {
    const campsNow = getAllCampaigns(shCampanas);
    const panCamp = findCampaign(campsNow, DEFAULT_CAMPAIGN_ID);
    if (panCamp) {
      const sanAndresPatch = {
        precio_boleta: DEFAULT_CONFIG.precio_boleta,
        info_sorteo: DEFAULT_CONFIG.info_sorteo,
        terminos_titulo: DEFAULT_CONFIG.terminos_titulo,
        terminos_subtitulo: DEFAULT_CONFIG.terminos_subtitulo,
        terminos_premios: DEFAULT_CONFIG.terminos_premios,
        terminos_sorteos: DEFAULT_CONFIG.terminos_sorteos,
        terminos_reclamo: DEFAULT_CONFIG.terminos_reclamo,
        terminos_generales: DEFAULT_CONFIG.terminos_generales
      };
      const mergedPanCfg = Object.assign({}, panCamp.config || {}, sanAndresPatch);
      shCampanas.getRange(panCamp.rowIndex, 12).setValue(JSON.stringify(mergedPanCfg));
    }

    const usersAfter = getAllUsers(shUsuarios);
    var hasPanamaProf = false;
    for (var pu = 0; pu < usersAfter.length; pu++) {
      var usrCheck = usersAfter[pu];
      if ((usrCheck.rol === 'profesor' && usrCheck.campaign_id === DEFAULT_CAMPAIGN_ID) ||
          usrCheck.nombre.toLowerCase().indexOf('marco') !== -1) {
        hasPanamaProf = true;
        break;
      }
    }
    if (!hasPanamaProf) {
      shUsuarios.appendRow([
        'marcosinisterra',
        'Marco Sinisterra',
        'profesor',
        hashUserPassword(generateTempPassword(10), 'marcosinisterra'),
        'true',
        '',
        'Profesor y líder campaña Panamá',
        nowU,
        DEFAULT_CAMPAIGN_ID
      ]);
    }
    saveConfigMap(shConfig, { seed_panama_sanandres_v1: 'true' });
  }

  try {
    CacheService.getScriptCache().put('schema_init_ready', SCHEMA_INIT_VERSION, 21600);
  } catch (e) {}

  return {
    shBoletas: shBoletas,
    shAportes: shAportes,
    shAbonos: shAbonos,
    shConfig: shConfig,
    shGaleria: shGaleria,
    shGanadores: shGanadores,
    shUsuarios: shUsuarios,
    shConfigUsuarios: shConfigUsuarios,
    shCampanas: shCampanas
  };
}

function isIndependentRole(rol) {
  var r = String(rol || '').toLowerCase();
  return r === 'independiente' || r === 'personal';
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
    var rol = String(row[2] || 'estudiante').toLowerCase();
    if (rol === 'personal') rol = 'independiente';
    var uCid = '';
    if (colCount >= 9) {
      uCid = (uid === SUPER_ADMIN_ID || rol === 'master') ? normalizeUserId(row[8]) : (normalizeUserId(row[8]) || DEFAULT_CAMPAIGN_ID);
    } else {
      uCid = (uid === SUPER_ADMIN_ID || rol === 'master') ? '' : DEFAULT_CAMPAIGN_ID;
    }
    list.push({
      rowIndex: i + 2,
      user_id: uid,
      nombre: String(row[1] || ''),
      rol: rol,
      password: String(row[3] || ''),
      activo: String(row[4] === false || String(row[4]).toLowerCase() === 'false' ? 'false' : 'true'),
      whatsapp: String(row[5] || ''),
      notas: String(row[6] || ''),
      created_at: formatDateCell(row[7]),
      campaign_id: uCid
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
    var rawTipo = String(cfgOverrides.tipo_campana || 'universidad').toLowerCase();
    var normalizedTipo = rawTipo === 'personal' ? 'personal' : (rawTipo === 'colegio' ? 'colegio' : 'universidad');
    var modoMenores = normalizedTipo === 'colegio' || String(cfgOverrides.modo_menores || '').toLowerCase() === 'true';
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
      tipo_campana: normalizedTipo,
      modo_menores: modoMenores,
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

function purgePrivateRequirementPhotosFromState(rawStateJson) {
  const stMap = parseStudentRequirementsState(rawStateJson);
  Object.keys(stMap).forEach(function (reqId) {
    if (stMap[reqId] && stMap[reqId].foto_url) {
      trashPrivateRequirementFile(stMap[reqId].foto_url);
    }
  });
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
    if (u.campaign_id === cid && u.user_id !== SUPER_ADMIN_ID && u.rol === 'estudiante') {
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

  // Eliminar Abonos de estudiantes de la campaña
  if (sheets.shAbonos) {
    const abonos = getAllAbonos(sheets.shAbonos);
    for (var abIdx = abonos.length - 1; abIdx >= 0; abIdx--) {
      if (studentSet[abonos[abIdx].user_id]) {
        sheets.shAbonos.deleteRow(abonos[abIdx].rowIndex);
      }
    }
  }

  // Eliminar ConfigUsuarios de estudiantes de la campaña (y limpiar evidencias privadas en Drive)
  const cfgLast = sheets.shConfigUsuarios.getLastRow();
  if (cfgLast >= 2) {
    const cfgVals = sheets.shConfigUsuarios.getRange(2, 1, cfgLast - 1, CONFIG_USUARIOS_HEADERS.length).getValues();
    for (var cIdx = cfgVals.length - 1; cIdx >= 0; cIdx--) {
      var rowUid = normalizeUserId(cfgVals[cIdx][0]);
      if (studentSet[rowUid]) {
        if (String(cfgVals[cIdx][1] || '').trim() === 'requisitos_estado_json') {
          purgePrivateRequirementPhotosFromState(cfgVals[cIdx][2]);
        }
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
  if (!updates) return;
  const keys = Object.keys(updates);
  if (keys.length === 0) return;

  const uid = normalizeUserId(userId);
  const lastRow = shConfigUsuarios.getLastRow();
  const existing = {};
  var values = [];
  if (lastRow >= 2) {
    values = shConfigUsuarios.getRange(2, 1, lastRow - 1, CONFIG_USUARIOS_HEADERS.length).getValues();
    for (var i = 0; i < values.length; i++) {
      var rUid = normalizeUserId(values[i][0]);
      var key = String(values[i][1] || '').trim();
      if (rUid === uid && key) existing[key] = i;
    }
  }

  var minModifiedIdx = -1;
  var maxModifiedIdx = -1;
  const toAppend = [];

  keys.forEach(function (key) {
    var val = updates[key] !== undefined && updates[key] !== null ? String(updates[key]) : '';
    if (existing[key] !== undefined) {
      var idx = existing[key];
      values[idx][2] = val;
      if (minModifiedIdx === -1 || idx < minModifiedIdx) minModifiedIdx = idx;
      if (idx > maxModifiedIdx) maxModifiedIdx = idx;
    } else {
      toAppend.push([uid, key, val]);
    }
  });

  if (minModifiedIdx !== -1) {
    var col3Slice = [];
    for (var r = minModifiedIdx; r <= maxModifiedIdx; r++) {
      col3Slice.push([values[r][2]]);
    }
    shConfigUsuarios.getRange(minModifiedIdx + 2, 3, col3Slice.length, 1).setValues(col3Slice);
  }

  if (toAppend.length > 0) {
    shConfigUsuarios.getRange(shConfigUsuarios.getLastRow() + 1, 1, toAppend.length, CONFIG_USUARIOS_HEADERS.length).setValues(toAppend);
  }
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
  const precio = Number(cfg.precio_boleta || 40000);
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
      pagado, '', estado !== 'disponible' ? now : '', fechaPago, notas, now,
      pair[1] || '', LEGACY_MASTER_ID, pair[2] || '', ''
    ];
  });

  shBoletas.getRange(2, 1, rows.length, 1).setNumberFormat('@');
  shBoletas.getRange(2, 15, rows.length, 1).setNumberFormat('@');
  shBoletas.getRange(2, 17, rows.length, 1).setNumberFormat('@');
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
  if (!updates) return;
  const keys = Object.keys(updates);
  if (keys.length === 0) return;

  const lastRow = shConfig.getLastRow();
  const existing = {};
  var values = [];
  if (lastRow >= 2) {
    values = shConfig.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < values.length; i++) {
      var k = String(values[i][0] || '').trim();
      if (k) existing[k] = i;
    }
  }

  var minModifiedIdx = -1;
  var maxModifiedIdx = -1;
  const toAppend = [];

  keys.forEach(function (key) {
    const val = updates[key] !== undefined && updates[key] !== null ? String(updates[key]) : '';
    if (existing[key] !== undefined) {
      var idx = existing[key];
      values[idx][1] = val;
      if (minModifiedIdx === -1 || idx < minModifiedIdx) minModifiedIdx = idx;
      if (idx > maxModifiedIdx) maxModifiedIdx = idx;
    } else {
      toAppend.push([key, val]);
    }
  });

  if (minModifiedIdx !== -1) {
    var col2Slice = [];
    for (var r = minModifiedIdx; r <= maxModifiedIdx; r++) {
      col2Slice.push([values[r][1]]);
    }
    shConfig.getRange(minModifiedIdx + 2, 2, col2Slice.length, 1).setValues(col2Slice);
  }

  if (toAppend.length > 0) {
    shConfig.getRange(shConfig.getLastRow() + 1, 1, toAppend.length, 2).setValues(toAppend);
  }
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
    var rowUid = colCount >= 16 ? (normalizeUserId(row[15]) || LEGACY_MASTER_ID) : LEGACY_MASTER_ID;
    if (filterUid && rowUid !== filterUid) continue;
    tickets.push({
      rowIndex: i + 2,
      numero: numero,
      numero2: String(row[14] !== undefined && row[14] !== null ? row[14] : '').trim(),
      numero3: colCount >= 17 ? String(row[16] !== undefined && row[16] !== null ? row[16] : '').trim() : '',
      user_id: rowUid,
      estado: String(row[1] || 'disponible').toLowerCase(),
      nombre: String(row[2] || ''),
      celular: String(row[3] || ''),
      direccion: colCount >= 18 ? String(row[17] || '') : '',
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
    var rowUid = colCount >= 10 ? (normalizeUserId(row[9]) || LEGACY_MASTER_ID) : LEGACY_MASTER_ID;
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

function getAllAbonos(shAbonos, filterUserId, filterNumero) {
  if (!shAbonos) return [];
  const lastRow = shAbonos.getLastRow();
  if (lastRow < 2) return [];
  const colCount = Math.min(ABONOS_HEADERS.length, Math.max(8, shAbonos.getLastColumn()));
  const values = shAbonos.getRange(2, 1, lastRow - 1, colCount).getValues();
  const filterUid = filterUserId ? normalizeUserId(filterUserId) : '';
  const filterNum = filterNumero ? sanitizeTicketOpportunity(filterNumero) : '';
  const list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var id = String(row[0] || '').trim();
    if (!id) continue;
    var rowUid = normalizeUserId(row[1]) || LEGACY_MASTER_ID;
    var rowNum = sanitizeTicketOpportunity(row[2]);
    if (filterUid && rowUid !== filterUid) continue;
    if (filterNum && rowNum !== filterNum) continue;
    list.push({
      rowIndex: i + 2,
      id: id,
      user_id: rowUid,
      numero: rowNum,
      monto: Number(row[3] || 0),
      metodo_pago: String(row[4] || ''),
      fecha: formatDateCell(row[5]),
      nota: String(row[6] || ''),
      saldo_restante: Number(row[7] || 0),
      created_at: colCount >= 9 ? formatDateCell(row[8]) : ''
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

function abbreviateMinorPublicName(fullName) {
  var clean = String(fullName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  var parts = clean.split(' ');
  if (parts.length <= 1) return parts[0];
  var first = parts[0];
  var initials = [];
  for (var i = 1; i < parts.length; i++) {
    var token = parts[i].replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ]/g, '');
    if (token) {
      initials.push(token.charAt(0).toUpperCase() + '.');
    }
  }
  return initials.length > 0 ? (first + ' ' + initials.join(' ')) : first;
}

function attachCampaignFields(pub, campaign) {
  var c = campaign || {
    campaign_id: DEFAULT_CAMPAIGN_ID,
    nombre: 'Rumbo a Panamá 2027',
    institucion: 'UNIAJC',
    tipo_campana: 'universidad',
    modo_menores: false,
    visual_mode: 'mapa',
    banner_imagen_url: '',
    ruta_titulo: '🌎 Ruta Cali (Colombia) → Ciudad de Panamá',
    hero_pill: '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027',
    effective_estado: 'activa',
    fecha_fin: '',
    is_readonly: false,
    days_until_purge: null,
    config: {}
  };
  var campCfg = c.config || {};
  var rawTipo = String(campCfg.tipo_campana || c.tipo_campana || 'universidad').toLowerCase();
  var normTipo = rawTipo === 'personal' ? 'personal' : (rawTipo === 'colegio' ? 'colegio' : 'universidad');
  var isMenores = normTipo === 'colegio' ||
    Boolean(c.modo_menores) ||
    String(campCfg.modo_menores || pub.modo_menores || '').toLowerCase() === 'true';

  pub.campaign_id = c.campaign_id;
  pub.campaign_nombre = c.nombre || c.campaign_id;
  pub.campaign_institucion = c.institucion || '';
  pub.campaign_tipo = normTipo;
  pub.modo_menores = isMenores ? 'true' : 'false';
  pub.viaticos_upsell_activo = campCfg.viaticos_upsell_activo !== undefined
    ? String(campCfg.viaticos_upsell_activo)
    : (pub.viaticos_upsell_activo || 'true');
  pub.viaticos_subtitulo = campCfg.viaticos_subtitulo !== undefined
    ? String(campCfg.viaticos_subtitulo)
    : (pub.viaticos_subtitulo || DEFAULT_CONFIG.viaticos_subtitulo);
  pub.campaign_visual_mode = c.visual_mode || 'mapa';
  pub.campaign_banner_url = c.banner_imagen_url || '';
  pub.campaign_ruta_titulo = c.ruta_titulo || pub.campaign_ruta_titulo || ('🌎 Ruta ' + (campCfg.ciudad_origen || 'Cali, Colombia') + ' → ' + (campCfg.ciudad_destino || 'Ciudad de Panamá'));
  pub.campaign_hero_pill = c.hero_pill || '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027';
  pub.campaign_estado = c.effective_estado || c.estado || 'activa';
  pub.campaign_fecha_fin = c.fecha_fin || '';
  pub.campaign_is_readonly = Boolean(c.is_readonly);
  pub.campaign_days_until_purge = c.days_until_purge !== undefined ? c.days_until_purge : null;
  pub.universidad_logo_url = campCfg.universidad_logo_url !== undefined ? String(campCfg.universidad_logo_url) : (pub.universidad_logo_url || '');
  pub.cantidad_boletas = campCfg.cantidad_boletas !== undefined ? String(campCfg.cantidad_boletas) : (pub.cantidad_boletas || '40');
  pub.ciudad_origen = campCfg.ciudad_origen !== undefined ? String(campCfg.ciudad_origen) : (pub.ciudad_origen || 'Cali, Colombia');
  pub.origen_lat = campCfg.origen_lat !== undefined ? String(campCfg.origen_lat) : (pub.origen_lat || '3.4516');
  pub.origen_lng = campCfg.origen_lng !== undefined ? String(campCfg.origen_lng) : (pub.origen_lng || '-76.532');
  pub.ciudad_destino = campCfg.ciudad_destino !== undefined ? String(campCfg.ciudad_destino) : (pub.ciudad_destino || 'Ciudad de Panamá');
  pub.destino_lat = campCfg.destino_lat !== undefined ? String(campCfg.destino_lat) : (pub.destino_lat || '8.9824');
  pub.destino_lng = campCfg.destino_lng !== undefined ? String(campCfg.destino_lng) : (pub.destino_lng || '-79.5199');
  return pub;
}

function sanitizePlansListJson(rawJson, maxCount) {
  var list = [];
  try {
    var parsed = JSON.parse(String(rawJson || '[]'));
    if (Array.isArray(parsed)) list = parsed;
  } catch (e) {
    list = [];
  }
  return JSON.stringify(maxCount ? list.slice(0, maxCount) : list);
}

function buildConfigForUser(sheets, masterCfg, userRecord, campaign, preloadedOverrides) {
  const campaigns = campaign ? [campaign] : getAllCampaigns(sheets.shCampanas);
  const campId = (userRecord && userRecord.campaign_id) ? userRecord.campaign_id : DEFAULT_CAMPAIGN_ID;
  const targetCamp = campaign || findCampaign(campaigns, campId) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  const isCustomCamp = Boolean(targetCamp && targetCamp.campaign_id !== DEFAULT_CAMPAIGN_ID);
  const campLabel = targetCamp ? targetCamp.nombre : 'Rumbo a Panamá 2027';
  const instLabel = targetCamp && targetCamp.institucion ? targetCamp.institucion : '';

  // Base de plantilla de la campaña (heredada de Campanas.config_json)
  const campCfg = Object.assign({}, DEFAULT_CONFIG);
  if (isCustomCamp) {
    campCfg.sponsor_nombre = '';
    campCfg.sponsor_logo_url = '';
    campCfg.sponsor_web_url = '';
    campCfg.universidad_logo_url = '';
    campCfg.mision_imagen_url = '';
    campCfg.mision_tag = instLabel || campLabel;
    campCfg.mision_titulo = campLabel;
    campCfg.mision_descripcion = 'Campaña oficial "' + campLabel + '"' + (instLabel ? ' (' + instLabel + ')' : '') + '.';
    campCfg.mision_fecha = targetCamp.fecha_inicio || '';
    campCfg.mision_dirigido = 'Participantes y comunidad';
    campCfg.mision_duracion = targetCamp.fecha_fin ? ('Hasta ' + targetCamp.fecha_fin) : '';
    campCfg.mision_enfoque = instLabel || campLabel;
    campCfg.mision_destinos = '';
    campCfg.mision_destinos_json = '';
    campCfg.significado_viaje = '';
    campCfg.titulo_hero = '¡Apóyanos en ' + campLabel + '!';
    campCfg.subtitulo_hero = campLabel + (instLabel ? ' · ' + instLabel : '');
    campCfg.aportes_subtitulo = 'Puedes realizar un aporte voluntario para apoyar esta meta en ' + campLabel + '.';
    campCfg.modo_demo_mapa = 'false';
    campCfg.meta_dinero = '';
  }
  if (targetCamp && targetCamp.config) {
    Object.keys(targetCamp.config).forEach(function (k) {
      if (targetCamp.config[k] !== undefined) {
        campCfg[k] = String(targetCamp.config[k]);
      }
    });
  }

  const sellerUid = userRecord ? userRecord.user_id : LEGACY_MASTER_ID;
  const sellerNombre = userRecord ? (userRecord.nombre || sellerUid) : '';
  const sellerWa = userRecord ? (userRecord.whatsapp || '') : '';
  const sellerRol = userRecord ? (userRecord.rol || 'estudiante') : 'estudiante';

  const result = Object.assign({}, campCfg, {
    nequi_numero: '',
    breb_llave: '',
    nequi_titular: sellerNombre,
    whatsapp_numero: sellerWa,
    aportes_titulo: campCfg.aportes_titulo || (isCustomCamp ? ('¿Quieres apoyarme sin comprar boleta?') : DEFAULT_CONFIG.aportes_titulo),
    aportes_subtitulo: campCfg.aportes_subtitulo || DEFAULT_CONFIG.aportes_subtitulo,
    planes_aportes_json: sanitizePlansListJson(campCfg.planes_aportes_json || DEFAULT_PLANS_JSON, 0),
    historia_tag: '¿Quién soy?',
    nombres_pareja: sellerNombre,
    carrera_pareja: instLabel ? ('Participante · ' + instLabel) : (isIndependentRole(sellerRol) ? 'Organizador Independiente' : 'Estudiante participante'),
    historia_meta1: '🎓 Quién soy y cuál es mi meta',
    historia_titulo1: 'Mi objetivo en esta campaña',
    historia_pareja: isCustomCamp
      ? ('Estoy participando activamente en la campaña "' + campLabel + '"' + (instLabel ? ' (' + instLabel + ')' : '') + '. ¡Gracias por tu apoyo!')
      : 'Soy estudiante de la Institución Universitaria Antonio José Camacho y estoy recaudando fondos para participar en la Misión Académica y Empresarial Internacional.',
    historia_meta2: '✨ Qué significa tu apoyo',
    historia_titulo2: isCustomCamp ? ('Sobre ' + campLabel) : 'Por qué participar en esta meta',
    significado_viaje: campCfg.significado_viaje || '',
    foto_pareja_url: '',
    foto_pareja_caption: sellerNombre,
    colombia_imagen_url: campCfg.colombia_imagen_url || '',
    avion_imagen_url: campCfg.avion_imagen_url || '',
    panama_imagen_url: campCfg.panama_imagen_url || '',
    acudiente_nombre: '',
    acudiente_consentimiento: 'false'
  });

  if (userRecord) {
    const overrides = preloadedOverrides !== undefined
      ? preloadedOverrides
      : getUserConfigOverrides(sheets.shConfigUsuarios, userRecord.user_id);
    STUDENT_ALLOWED_CONFIG_KEYS.forEach(function (k) {
      if (overrides[k] !== undefined) {
        if ((k === 'colombia_imagen_url' || k === 'avion_imagen_url' || k === 'panama_imagen_url') && String(overrides[k]).trim() === '') {
          return;
        }
        result[k] = overrides[k];
      }
    });
  }

  var explicitGoal = Number(campCfg.meta_dinero || 0);
  result.meta_dinero = explicitGoal > 0 ? String(Math.round(explicitGoal)) : '';

  result.sec_carrusel = 'false';
  result.sec_patrocinador_plan = 'false';
  result.tenant_id = sellerUid;
  result.tenant_rol = sellerRol;
  result.is_master_page = false;
  result.creator_whatsapp = masterCfg.creator_whatsapp || OFFICIAL_WHATSAPP_NUMBER;
  delete result.admin_pin;
  return attachCampaignFields(result, targetCamp);
}

function buildMasterOverview(sheets, masterCfg, campaignFilter, preloadedUsers, preloadedCampaigns) {
  const users = preloadedUsers || getAllUsers(sheets.shUsuarios);
  const campaigns = preloadedCampaigns || getAllCampaigns(sheets.shCampanas);
  const allTickets = getAllTickets(sheets.shBoletas);
  const allDonations = getAllDonations(sheets.shAportes);
  const allUserConfigs = getAllUserConfigRows(sheets.shConfigUsuarios);
  const filterCid = campaignFilter ? normalizeUserId(campaignFilter) : '';

  const overridesByUser = {};
  allUserConfigs.forEach(function (row) {
    if (!overridesByUser[row.user_id]) overridesByUser[row.user_id] = {};
    overridesByUser[row.user_id][row.clave] = row.valor;
  });

  const campMap = {};
  campaigns.forEach(function (c) { campMap[c.campaign_id] = c; });

  const ticketsByUser = {};
  allTickets.forEach(function (t) {
    var uid = t.user_id || LEGACY_MASTER_ID;
    if (!ticketsByUser[uid]) ticketsByUser[uid] = [];
    ticketsByUser[uid].push(t);
  });

  const donationsByUser = {};
  allDonations.forEach(function (d) {
    var uid = d.user_id || LEGACY_MASTER_ID;
    if (!donationsByUser[uid]) donationsByUser[uid] = [];
    donationsByUser[uid].push(d);
  });

  const list = [];
  const todayYmd = getBogotaTodayYmd();
  users.forEach(function (u) {
    if (u.rol === 'master' || u.rol === 'profesor') return;
    var uCid = u.campaign_id || DEFAULT_CAMPAIGN_ID;
    if (filterCid && uCid !== filterCid) return;
    var uCamp = campMap[uCid] || campMap[DEFAULT_CAMPAIGN_ID] || null;
    var uTickets = ticketsByUser[u.user_id] || [];
    var uDonations = donationsByUser[u.user_id] || [];
    var uOverrides = overridesByUser[u.user_id] || {};
    var uCfg = buildConfigForUser(sheets, masterCfg, u, uCamp, uOverrides);
    var st = computeStats(uTickets, uDonations, uCfg);
    var uReqs = parseCampaignRequirements(uCamp && uCamp.config && uCamp.config.requisitos_json);
    var uReqState = parseStudentRequirementsState(uOverrides.requisitos_estado_json);
    var reqStats = computeRequirementsProgress(uReqs, uReqState, todayYmd);

    list.push({
      user_id: u.user_id,
      nombre: u.nombre,
      rol: u.rol,
      activo: u.activo === 'true',
      campaign_id: uCid,
      campaign_nombre: uCamp ? uCamp.nombre : uCid,
      whatsapp: u.whatsapp || uCfg.whatsapp_numero || '',
      totalBoletas: st.totalBoletas,
      metaBoletas: st.metaBoletas,
      vendidas: st.vendidas,
      reservadas: st.reservadas,
      disponibles: st.disponibles,
      porcentajeAvance: st.porcentajeAvance,
      recaudadoTotal: st.totalRecaudado,
      metaDinero: st.metaDinero,
      pendientePorCobrar: st.pendientePorCobrar,
      aportesConfirmados: st.aportesConfirmados,
      requisitosTotal: reqStats.total,
      requisitosCumplidos: reqStats.completados,
      requisitosVencidos: reqStats.vencidos,
      requisitosConFotoPendiente: reqStats.conFotoPendiente,
      requisitosPct: reqStats.porcentaje,
      requisitosEstado: uReqState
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
  var metaConfig = Number(cfg.meta_dinero || 0);
  var metaDinero = metaConfig > 0 ? metaConfig : valorTotalBoletas;
  var faltaMeta = Math.max(0, metaDinero - totalRecaudado);
  var porcentajeAvance = metaDinero > 0
    ? Math.min(100, Math.round((totalRecaudado / metaDinero) * 1000) / 10)
    : 0;

  return {
    totalBoletas: totalBoletas,
    metaBoletas: totalBoletas,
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
  const entered = String(pin || '').trim();
  const expected = getStoredMasterPin(cfg);
  return verifyUserPassword(expected, entered, SUPER_ADMIN_ID);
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
      return jsonResponse(apiGetPublicData(params.u || '', params.camp || params.c || ''));
    }

    if (params.page === 'admin') {
      const tplAdmin = HtmlService.createTemplateFromFile('Admin');
      tplAdmin.appUrl = ScriptApp.getService().getUrl();
      return tplAdmin.evaluate()
        .setTitle('Rifity · Mi Panel')
        .setFaviconUrl(RIFITY_FAVICON_URL)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
    }

    if (params.page === 'demo') {
      const tplDemo = HtmlService.createTemplateFromFile('Demo');
      tplDemo.appUrl = ScriptApp.getService().getUrl();
      return tplDemo.evaluate()
        .setTitle('Rifity · Demostración Interactiva')
        .setFaviconUrl(RIFITY_FAVICON_URL)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
    }

    if (params.u || params.camp || params.c) {
      const tplIndex = HtmlService.createTemplateFromFile('Index');
      tplIndex.appUrl = ScriptApp.getService().getUrl();
      tplIndex.tenantId = normalizeUserId(params.u) || '';
      tplIndex.campaignId = normalizeUserId(params.camp || params.c) || '';
      return tplIndex.evaluate()
        .setTitle('Rifity · Control de Boletas y Crowdfunding')
        .setFaviconUrl(RIFITY_FAVICON_URL)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
    }

    const tplLanding = HtmlService.createTemplateFromFile('Landing');
    tplLanding.appUrl = ScriptApp.getService().getUrl();
    return tplLanding.evaluate()
      .setTitle('Rifity · Plataforma de Boletas y Crowdfunding')
      .setFaviconUrl(RIFITY_FAVICON_URL)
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
    if (!targetUser || targetUser.activo !== 'true' || targetUser.rol === 'profesor' || targetUser.rol === 'master') {
      return {
        ok: false,
        error: 'Esta cuenta (' + rawU + ') es administrativa o está desactivada y no tiene página pública de boletas.'
      };
    }
    targetCamp = findCampaign(campaigns, targetUser.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  } else if (rawC) {
    targetCamp = findCampaign(campaigns, rawC);
    if (!targetCamp) {
      return { ok: false, error: 'La campaña solicitada (' + rawC + ') no existe.' };
    }
    if (targetCamp.campaign_id === DEFAULT_CAMPAIGN_ID) {
      const legacySeller = findUser(users, LEGACY_MASTER_ID);
      if (legacySeller && legacySeller.activo === 'true' && legacySeller.rol !== 'master' && legacySeller.rol !== 'profesor') {
        targetUser = legacySeller;
      }
    }
    if (!targetUser) {
      for (var ui = 0; ui < users.length; ui++) {
        if (users[ui].campaign_id === targetCamp.campaign_id && users[ui].activo === 'true' && users[ui].rol !== 'profesor' && users[ui].rol !== 'master') {
          targetUser = users[ui];
          break;
        }
      }
    }
  } else {
    targetCamp = findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
    const legacySeller = findUser(users, LEGACY_MASTER_ID);
    if (legacySeller && legacySeller.activo === 'true' && legacySeller.rol !== 'master' && legacySeller.rol !== 'profesor') {
      targetUser = legacySeller;
    } else {
      for (var ui2 = 0; ui2 < users.length; ui2++) {
        if (users[ui2].campaign_id === DEFAULT_CAMPAIGN_ID && users[ui2].activo === 'true' && users[ui2].rol !== 'profesor' && users[ui2].rol !== 'master') {
          targetUser = users[ui2];
          break;
        }
      }
    }
  }

  if (!targetUser || targetUser.activo !== 'true' || targetUser.rol === 'profesor' || targetUser.rol === 'master') {
    return { ok: false, error: 'Esta campaña aún no tiene un vendedor activo publicado.' };
  }

  if (targetCamp && targetCamp.effective_estado === 'archivada') {
    return { ok: false, error: 'Esta campaña (' + targetCamp.nombre + ') se encuentra archivada actualmente.' };
  }

  const cid = targetCamp ? targetCamp.campaign_id : DEFAULT_CAMPAIGN_ID;
  const uid = targetUser.user_id;
  const pubCfg = buildConfigForUser(sheets, masterCfg, targetUser, targetCamp);
  if (pubCfg.modo_menores === 'true') {
    pubCfg.nombres_pareja = abbreviateMinorPublicName(pubCfg.nombres_pareja || targetUser.nombre);
    pubCfg.foto_pareja_caption = abbreviateMinorPublicName(pubCfg.foto_pareja_caption || targetUser.nombre);
    if (pubCfg.acudiente_nombre && String(pubCfg.acudiente_nombre).trim()) {
      pubCfg.nequi_titular = String(pubCfg.acudiente_nombre).trim();
    }
  }
  const tickets = getAllTickets(sheets.shBoletas, uid);
  const donations = getAllDonations(sheets.shAportes, uid);
  const gallery = [];
  const winners = pubCfg.sec_ganadores !== 'false' ? getAllWinners(sheets.shGanadores, cid) : [];
  const stats = computeStats(tickets, donations, pubCfg);
  delete pubCfg.meta_dinero;
  delete pubCfg.requisitos_json;
  delete pubCfg.acudiente_consentimiento;

  return {
    ok: true,
    tenant_id: uid,
    campaign_id: cid,
    campaign: targetCamp ? {
      campaign_id: targetCamp.campaign_id,
      nombre: targetCamp.nombre,
      institucion: targetCamp.institucion,
      tipo_campana: targetCamp.tipo_campana || 'universidad',
      modo_menores: Boolean(targetCamp.modo_menores),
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
        numero3: t.numero3 || '',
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

function sanitizeTicketOpportunity(rawVal) {
  return String(rawVal !== undefined && rawVal !== null ? rawVal : '')
    .replace(/["'<>\/\\|&\r\n\t]/g, '')
    .trim()
    .slice(0, 16);
}

function getCampaignTicketUsage(sheets, campaignId, currentUid, excludeOwnPrimaryNumero, preloadedUsers, preloadedTickets) {
  const cid = normalizeUserId(campaignId) || DEFAULT_CAMPAIGN_ID;
  const normCurrentUid = currentUid ? normalizeUserId(currentUid) : '';
  const excludePrimary = excludeOwnPrimaryNumero ? sanitizeTicketOpportunity(excludeOwnPrimaryNumero) : '';
  const allUsers = preloadedUsers || getAllUsers(sheets.shUsuarios);
  const allTickets = preloadedTickets || getAllTickets(sheets.shBoletas);

  const sellerMap = {};
  allUsers.forEach(function (u) {
    if (u.rol === 'master' || u.rol === 'profesor') return;
    if ((u.campaign_id || DEFAULT_CAMPAIGN_ID) === cid) {
      sellerMap[u.user_id] = u.nombre || u.user_id;
    }
  });
  if (normCurrentUid && !sellerMap[normCurrentUid]) {
    sellerMap[normCurrentUid] = normCurrentUid;
  }

  const occurrencesByNumber = {};
  const ownUsed = {};
  const otherStudentsUsed = {};

  allTickets.forEach(function (t) {
    const ownerUid = t.user_id || LEGACY_MASTER_ID;
    if (!sellerMap[ownerUid]) return;
    const primaryNum = sanitizeTicketOpportunity(t.numero);
    if (normCurrentUid && excludePrimary && ownerUid === normCurrentUid && primaryNum === excludePrimary) {
      return;
    }

    const rowSeen = {};
    const opps = [primaryNum, sanitizeTicketOpportunity(t.numero2), sanitizeTicketOpportunity(t.numero3)];
    for (var i = 0; i < opps.length; i++) {
      var num = opps[i];
      if (!num || rowSeen[num]) continue;
      rowSeen[num] = true;

      if (!occurrencesByNumber[num]) occurrencesByNumber[num] = [];
      occurrencesByNumber[num].push({
        user_id: ownerUid,
        nombre: sellerMap[ownerUid] || ownerUid,
        boleta: primaryNum,
        estado: t.estado || 'disponible'
      });

      if (normCurrentUid && ownerUid === normCurrentUid) {
        ownUsed[num] = true;
      } else {
        if (!otherStudentsUsed[num]) {
          otherStudentsUsed[num] = {
            user_id: ownerUid,
            nombre: sellerMap[ownerUid] || ownerUid,
            boleta: primaryNum
          };
        }
      }
    }
  });

  const duplicateAlerts = [];
  Object.keys(occurrencesByNumber).forEach(function (num) {
    if (occurrencesByNumber[num].length > 1) {
      duplicateAlerts.push({
        numero: num,
        owners: occurrencesByNumber[num]
      });
    }
  });
  duplicateAlerts.sort(function (a, b) {
    return String(a.numero).localeCompare(String(b.numero), 'es', { numeric: true });
  });

  return {
    ownUsed: ownUsed,
    otherStudentsUsed: otherStudentsUsed,
    otherNumbersList: Object.keys(otherStudentsUsed),
    duplicateAlerts: duplicateAlerts
  };
}

function authenticateRequest(sheets, masterCfg, body) {
  const rawTok = String((body && body.token) || '').trim();
  const pass = String((body && body.pin) || '').trim();

  if (rawTok) {
    const tokUid = resolveAuthSessionToken(rawTok);
    if (tokUid) {
      const tokUsers = getAllUsers(sheets.shUsuarios);
      const tokUser = findUser(tokUsers, tokUid);
      if (tokUser && tokUser.activo === 'true') {
        return { ok: true, user: tokUser, users: tokUsers, viaToken: true };
      }
      if (!pass) {
        return {
          ok: false,
          sessionExpired: true,
          error: 'Esta cuenta fue desactivada. Contacta al administrador.'
        };
      }
    } else if (!pass) {
      return {
        ok: false,
        sessionExpired: true,
        error: 'Tu sesión expiró por seguridad. Inicia sesión nuevamente.'
      };
    }
  }

  const uid = normalizeUserId(body && body.user) || SUPER_ADMIN_ID;
  if (getRateLimitCount('login_fail_' + uid) >= 10) {
    return { ok: false, error: 'Demasiados intentos fallidos para este usuario. Espera 2 minutos e intenta de nuevo.' };
  }

  const users = getAllUsers(sheets.shUsuarios);
  const user = findUser(users, uid);

  if (!user) {
    incrementRateLimit('login_fail_' + uid, 120);
    return { ok: false, error: 'Usuario o contraseña incorrectos.' };
  }
  if (user.activo !== 'true') {
    return { ok: false, error: 'Esta cuenta está desactivada. Contacta al administrador.' };
  }

  var valid = verifyUserPassword(user.password, pass, uid);
  if (!valid && uid === SUPER_ADMIN_ID) {
    valid = validatePin(masterCfg, pass);
  }
  if (!valid) {
    incrementRateLimit('login_fail_' + uid, 120);
    return { ok: false, error: 'Usuario o contraseña incorrectos.' };
  }

  clearRateLimit('login_fail_' + uid);

  // Migración transparente a SHA-256 si la contraseña almacenada aún estaba en texto plano
  if (pass && !isHashedPassword(user.password)) {
    try {
      const upgradedHash = hashUserPassword(pass, uid);
      sheets.shUsuarios.getRange(user.rowIndex, 4).setValue(upgradedHash);
      user.password = upgradedHash;
      if (uid === SUPER_ADMIN_ID) {
        saveStoredMasterPin(pass);
        saveConfigMap(sheets.shConfig, { admin_pin: upgradedHash });
      }
    } catch (e) {}
  }

  return { ok: true, user: user, users: users };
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
      const sessionToken = issueAuthSessionToken(auth.user.user_id);
      return jsonResponse({
        ok: true,
        token: sessionToken,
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
      return jsonResponse({
        ok: false,
        sessionExpired: Boolean(auth.sessionExpired),
        error: auth.error
      });
    }

    const activeUser = auth.user;
    const isMaster = activeUser.rol === 'master';
    const isProfessor = activeUser.rol === 'profesor';
    const isPersonal = isIndependentRole(activeUser.rol);
    const isStudent = activeUser.rol === 'estudiante';

    if (action === 'getAdminData') {
      const campaigns = getAllCampaigns(sheets.shCampanas);
      const userCamp = findCampaign(campaigns, activeUser.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
      const publicUser = {
        user_id: activeUser.user_id,
        nombre: activeUser.nombre,
        rol: isPersonal ? 'independiente' : activeUser.rol,
        whatsapp: activeUser.whatsapp,
        campaign_id: isMaster ? '' : (activeUser.campaign_id || DEFAULT_CAMPAIGN_ID)
      };

      if (isMaster) {
        const gemCfg = getGeminiConfig();
        const masterProps = PropertiesService.getScriptProperties();
        return jsonResponse({
          ok: true,
          user: publicUser,
          currentUser: publicUser,
          campaigns: campaigns,
          users: (auth.users || getAllUsers(sheets.shUsuarios)).map(sanitizeUserForClient),
          hasPurgeTrigger: hasPurgeTriggerInstalled(),
          hasBackupTrigger: hasBackupTriggerInstalled(),
          lastBackupAt: masterProps.getProperty('LAST_BACKUP_AT') || '',
          backupFolderUrl: masterProps.getProperty('BACKUP_FOLDER_URL') || '',
          config: {
            creator_whatsapp: cfg.creator_whatsapp || OFFICIAL_WHATSAPP_NUMBER,
            gemini_configured: Boolean(gemCfg.apiKey),
            gemini_key_mask: maskApiKey(gemCfg.apiKey),
            gemini_model: gemCfg.model,
            ia_boletas_prompt: cfg.ia_boletas_prompt || '',
            default_ia_boletas_prompt: DEFAULT_AI_TICKET_PROMPT
          }
        });
      }

      if (isProfessor) {
        const allUsers = auth.users || getAllUsers(sheets.shUsuarios);
        const campStudents = allUsers.filter(function (u) {
          return u.campaign_id === publicUser.campaign_id && u.rol === 'estudiante';
        }).map(sanitizeUserForClient);
        const profTicketUsage = getCampaignTicketUsage(sheets, publicUser.campaign_id, '', '', allUsers);
        return jsonResponse({
          ok: true,
          user: publicUser,
          currentUser: publicUser,
          campaign: userCamp,
          users: campStudents,
          overview: buildMasterOverview(sheets, cfg, publicUser.campaign_id, allUsers, campaigns),
          duplicateAlerts: profTicketUsage.duplicateAlerts,
          winners: getAllWinners(sheets.shGanadores, publicUser.campaign_id),
          requirements: parseCampaignRequirements(userCamp && userCamp.config && userCamp.config.requisitos_json),
          config: {}
        });
      }

      const gemCfgSeller = getGeminiConfig();
      const sellerOverrides = getUserConfigOverrides(sheets.shConfigUsuarios, activeUser.user_id);
      const userCfg = buildConfigForUser(sheets, cfg, activeUser, userCamp, sellerOverrides);
      userCfg.ai_scan_enabled = Boolean(gemCfgSeller.apiKey);
      const allBoletasForUsage = getAllTickets(sheets.shBoletas);
      const tickets = allBoletasForUsage.filter(function (t) { return t.user_id === activeUser.user_id; });
      const sellerTicketUsage = getCampaignTicketUsage(
        sheets,
        publicUser.campaign_id,
        activeUser.user_id,
        '',
        auth.users,
        allBoletasForUsage
      );
      const donations = getAllDonations(sheets.shAportes, activeUser.user_id);
      const abonos = getAllAbonos(sheets.shAbonos, activeUser.user_id);
      const stats = computeStats(tickets, donations, userCfg);

      return jsonResponse({
        ok: true,
        user: publicUser,
        currentUser: publicUser,
        campaign: userCamp,
        tickets: tickets,
        abonos: abonos,
        campaignOtherNumbers: sellerTicketUsage.otherNumbersList,
        donations: donations,
        winners: isPersonal ? getAllWinners(sheets.shGanadores, publicUser.campaign_id) : [],
        requirements: isStudent ? parseCampaignRequirements(userCamp && userCamp.config && userCamp.config.requisitos_json) : [],
        myRequirementsState: isStudent ? parseStudentRequirementsState(sellerOverrides.requisitos_estado_json) : {},
        config: userCfg,
        stats: stats
      });
    }

    // ---- PERMISOS POR ROL ----
    if ([
      'saveCampaign', 'purgeCampaignData', 'installPurgeTrigger',
      'installBackupTrigger', 'runBackupNow', 'listBackups', 'exportCampaignBackup', 'restoreCampaignBackup'
    ].indexOf(action) !== -1 && !isMaster) {
      return jsonResponse({ ok: false, error: 'Acción reservada únicamente para el Super Admin.' });
    }
    if (action === 'saveCampaignTemplate' && !isMaster && !isProfessor && !isPersonal) {
      return jsonResponse({ ok: false, error: 'Solo el Super Admin, Profesor o dueño de Rifa Personal puede editar la plantilla.' });
    }
    if (action === 'uploadCampaignAsset' && !isMaster && !isProfessor && !isPersonal) {
      return jsonResponse({ ok: false, error: 'No tienes permiso para subir imágenes de campaña.' });
    }
    if (action === 'getCampaignReport' && !isMaster && !isProfessor) {
      return jsonResponse({ ok: false, error: 'Solo el Super Admin o Profesor puede generar informes de campaña.' });
    }
    if (['saveCampaignRequirements', 'reviewStudentRequirement'].indexOf(action) !== -1) {
      if (!isMaster && !isProfessor) {
        return jsonResponse({ ok: false, error: 'Solo el Super Admin o Profesor puede gestionar los requisitos de la movilidad.' });
      }
      if (isProfessor) {
        const profCampsReq = getAllCampaigns(sheets.shCampanas);
        const profCampReq = findCampaign(profCampsReq, activeUser.campaign_id);
        if (profCampReq && profCampReq.tipo_campana === 'personal') {
          return jsonResponse({ ok: false, error: 'Las campañas personales no utilizan formulario de requisitos grupales.' });
        }
      }
    }
    if (['saveStudentRequirement', 'uploadRequirementPhoto'].indexOf(action) !== -1 && !isStudent) {
      return jsonResponse({ ok: false, error: 'Esta acción es exclusiva para cuentas de estudiante.' });
    }
    if (action === 'getRequirementPhoto' && !isMaster && !isProfessor && !isStudent) {
      return jsonResponse({ ok: false, error: 'No tienes permiso para consultar documentos de requisitos.' });
    }
    if (['createUser', 'bulkCreateUsers', 'reassignTickets', 'updateUser', 'deleteUser'].indexOf(action) !== -1) {
      if (!isMaster && !isProfessor) {
        return jsonResponse({ ok: false, error: 'No tienes permiso para administrar usuarios o boletas del grupo.' });
      }
      if (isProfessor) {
        const profCamps = getAllCampaigns(sheets.shCampanas);
        const profCamp = findCampaign(profCamps, activeUser.campaign_id);
        if (profCamp && profCamp.tipo_campana === 'personal') {
          return jsonResponse({ ok: false, error: 'Las campañas personales no permiten administrar múltiples vendedores.' });
        }
      }
    }
    if (['saveWinner', 'deleteWinner', 'uploadWinnerPhoto'].indexOf(action) !== -1 && !isMaster && !isProfessor && !isPersonal) {
      return jsonResponse({ ok: false, error: 'Solo el Administrador o Profesor puede gestionar ganadores.' });
    }
    if (['addTickets', 'updateTicket', 'deleteTicket', 'clearAllTickets', 'saveDonation', 'deleteDonation', 'uploadPlaneImage', 'uploadAssetImage', 'scanTicketsAI'].indexOf(action) !== -1) {
      if (isMaster || isProfessor) {
        return jsonResponse({ ok: false, error: 'Esta acción es exclusiva de los perfiles vendedores (Estudiante o Rifa Personal).' });
      }
    }
    if (['addGalleryItem', 'deleteGalleryItem', 'uploadSponsorLogo'].indexOf(action) !== -1 && !isMaster) {
      return jsonResponse({ ok: false, error: 'Acción reservada únicamente para el Super Admin.' });
    }

    if (action === 'createUser') {
      return handleCreateUser(sheets, body, activeUser);
    }
    if (action === 'bulkCreateUsers') {
      return handleBulkCreateUsers(sheets, body, activeUser);
    }
    if (action === 'reassignTickets') {
      return handleReassignTickets(sheets, body, activeUser);
    }
    if (action === 'updateUser') {
      return handleUpdateUser(sheets, body, activeUser);
    }
    if (action === 'deleteUser') {
      return handleDeleteUser(sheets, body, activeUser);
    }
    if (action === 'saveCampaign') {
      return handleSaveCampaign(sheets, body);
    }
    if (action === 'saveCampaignTemplate') {
      return handleSaveCampaignTemplate(sheets, body, activeUser);
    }
    if (action === 'purgeCampaignData') {
      return handlePurgeCampaignData(sheets, body);
    }
    if (action === 'installPurgeTrigger') {
      return handleInstallPurgeTrigger();
    }
    if (action === 'installBackupTrigger') {
      return handleInstallBackupTrigger();
    }
    if (action === 'runBackupNow') {
      return handleRunBackupNow();
    }
    if (action === 'listBackups') {
      return handleListBackups(body);
    }
    if (action === 'exportCampaignBackup') {
      return handleExportCampaignBackup(sheets, body);
    }
    if (action === 'restoreCampaignBackup') {
      return handleRestoreCampaignBackup(sheets, body);
    }
    if (action === 'uploadCampaignAsset') {
      return handleUploadCampaignAsset(sheets, body, activeUser);
    }
    if (action === 'getCampaignReport') {
      return handleGetCampaignReport(sheets, cfg, body, activeUser);
    }
    if (action === 'saveCampaignRequirements') {
      return handleSaveCampaignRequirements(sheets, body, activeUser);
    }
    if (action === 'saveStudentRequirement') {
      return handleSaveStudentRequirement(sheets, body, activeUser);
    }
    if (action === 'uploadRequirementPhoto') {
      return handleUploadRequirementPhoto(sheets, body, activeUser);
    }
    if (action === 'reviewStudentRequirement') {
      return handleReviewStudentRequirement(sheets, body, activeUser);
    }
    if (action === 'getRequirementPhoto') {
      return handleGetRequirementPhoto(sheets, body, activeUser);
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
      return handleClearAllTickets(sheets, body, activeUser);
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
      return handleSaveWinner(sheets, body, activeUser);
    }

    if (action === 'deleteWinner') {
      return handleDeleteWinner(sheets, body, activeUser);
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

    if (action === 'scanTicketsAI') {
      return handleScanTicketsAI(sheets, cfg, body, activeUser);
    }

    return jsonResponse({ ok: false, error: 'Acción POST no reconocida: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function handleReserveTicket(sheets, cfg, body) {
  const rawNumeros = Array.isArray(body.numeros) ? body.numeros : (body.numero ? [body.numero] : []);
  const requestedList = [];
  const seenReq = {};
  for (var ri = 0; ri < rawNumeros.length && requestedList.length < 5; ri++) {
    var cleanNum = sanitizeTicketOpportunity(rawNumeros[ri]);
    if (cleanNum && !seenReq[cleanNum]) {
      seenReq[cleanNum] = true;
      requestedList.push(cleanNum);
    }
  }
  const nombre = String(body.nombre || '').trim().slice(0, 120);
  const celular = String(body.celular || '').trim().slice(0, 30);
  const direccion = String(body.direccion || '').trim().slice(0, 180);
  const uid = normalizeUserId(body.u) || LEGACY_MASTER_ID;
  const phoneDigits = celular.replace(/\D/g, '');
  const allowRandomFallback = body.allowRandomFallback === true || String(body.allowRandomFallback).toLowerCase() === 'true';

  const rawViaticos = Number(body.viaticos_monto || 0);
  const viaticosMonto = (!isNaN(rawViaticos) && rawViaticos > 0) ? Math.round(rawViaticos) : 0;
  const viaticosCategoria = String(body.viaticos_categoria || '🍱 Viáticos de viaje').trim().slice(0, 80) || '🍱 Viáticos de viaje';

  if (requestedList.length === 0 || nombre.length < 2 || phoneDigits.length < 7) {
    return jsonResponse({ ok: false, error: 'Debes ingresar al menos una boleta, nombre completo y celular válido.' });
  }
  if (viaticosMonto > 0 && (viaticosMonto < 1000 || viaticosMonto > 50000000)) {
    return jsonResponse({ ok: false, error: 'El aporte adicional para viáticos debe estar entre $1.000 y $50.000.000 COP.' });
  }

  const users = getAllUsers(sheets.shUsuarios);
  const owner = findUser(users, uid);
  if (!owner || owner.activo !== 'true' || owner.rol === 'profesor' || owner.rol === 'master') {
    return jsonResponse({ ok: false, error: 'Esta página de boletas no está activa.' });
  }
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const ownerCamp = findCampaign(campaigns, owner.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  if (ownerCamp && ownerCamp.is_readonly) {
    return jsonResponse({ ok: false, error: 'Esta campaña ha finalizado y ya no acepta nuevas reservas.' });
  }
  const ownerCfg = buildConfigForUser(sheets, cfg, owner, ownerCamp);

  var rlPhone = checkAndIncrementRateLimit('rl_res_p_' + phoneDigits.slice(-10), 6, 600);
  var rlSeller = checkAndIncrementRateLimit('rl_res_u_' + uid, 15, 300);
  var rlGlobal = checkAndIncrementRateLimit('rl_res_global', 50, 300);
  if (!rlPhone.allowed || !rlSeller.allowed || !rlGlobal.allowed) {
    return jsonResponse({
      ok: false,
      error: 'Has realizado demasiadas reservas seguidas. Por favor espera unos minutos o contáctanos por WhatsApp.'
    });
  }

  // Nota: por política de negocio, las reservas ('reservada') NO expiran por tiempo; se gestionan por teléfono/WhatsApp.
  return withScriptLock(function () {
    const tickets = getAllTickets(sheets.shBoletas, uid);
    const byNum = {};
    const availPool = [];
    for (var i = 0; i < tickets.length; i++) {
      byNum[tickets[i].numero] = tickets[i];
      if (tickets[i].estado === 'disponible') availPool.push(tickets[i]);
    }

    const targets = [];
    const chosenSet = {};
    var reassignedRandom = false;

    for (var q = 0; q < requestedList.length; q++) {
      var reqNum = requestedList[q];
      var found = byNum[reqNum] || null;
      if (found && found.estado === 'disponible' && !chosenSet[found.numero]) {
        targets.push(found);
        chosenSet[found.numero] = true;
      } else if (allowRandomFallback) {
        var remaining = availPool.filter(function (t) { return !chosenSet[t.numero]; });
        if (remaining.length > 0) {
          var pick = remaining[Math.floor(Math.random() * remaining.length)];
          targets.push(pick);
          chosenSet[pick.numero] = true;
          reassignedRandom = true;
        }
      } else if (!found) {
        return jsonResponse({ ok: false, error: 'La boleta #' + reqNum + ' no existe.' });
      } else {
        return jsonResponse({ ok: false, error: 'La boleta #' + reqNum + ' ya fue reservada o vendida. Por favor elige otra disponible.' });
      }
    }

    if (targets.length === 0) {
      return jsonResponse({ ok: false, error: '¡Lo sentimos! Ya no quedan boletas disponibles en este momento.' });
    }

    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    const defaultPrice = Number(ownerCfg.precio_boleta || 40000);
    var totalBoletasPrecio = 0;
    const reservedTickets = [];
    const reservedNumsLabel = targets.map(function (t) { return '#' + t.numero; }).join(', ');

    var donationObj = null;
    if (viaticosMonto >= 1000) {
      const apId = generateEntityId('AP');
      const catLabel = viaticosCategoria + ' (' + (targets.length > 1 ? 'Boletas ' : 'Boleta ') + reservedNumsLabel + ')';
      sheets.shAportes.appendRow([
        apId,
        nombre,
        celular,
        viaticosMonto,
        catLabel,
        'Nequi / Bre-B',
        'pendiente',
        'Microdonación de viáticos al reservar ' + reservedNumsLabel,
        now,
        uid
      ]);
      donationObj = {
        id: apId,
        monto: viaticosMonto,
        categoria: viaticosCategoria,
        estado: 'pendiente'
      };
    }

    for (var ti = 0; ti < targets.length; ti++) {
      var target = targets[ti];
      var precio = target.precio > 0 ? target.precio : defaultPrice;
      totalBoletasPrecio += precio;
      var notaReserva = target.notas || (targets.length > 1 ? 'Reserva múltiple (' + targets.length + ' boletas) desde la web' : 'Reservada desde la web');
      if (donationObj && ti === 0) {
        notaReserva += ' · +$' + viaticosMonto + ' viáticos (' + donationObj.id + ')';
      }
      var rowValues = [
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
        notaReserva,
        now,
        target.numero2 || '',
        uid,
        target.numero3 || '',
        direccion || target.direccion || ''
      ];
      sheets.shBoletas.getRange(target.rowIndex, 1, 1, BOLETAS_HEADERS.length).setValues([rowValues]);
      reservedTickets.push({
        numero: target.numero,
        numero2: target.numero2 || '',
        numero3: target.numero3 || '',
        estado: 'reservada',
        precio: precio
      });
    }

    const msgBase = reservedTickets.length > 1
      ? ('¡' + reservedTickets.length + ' boletas (' + reservedNumsLabel + ') reservadas con éxito!')
      : ('¡Boleta ' + [reservedTickets[0].numero, reservedTickets[0].numero2, reservedTickets[0].numero3].filter(Boolean).join(' / ') + ' reservada con éxito!');

    return jsonResponse({
      ok: true,
      reassignedRandom: reassignedRandom,
      count: reservedTickets.length,
      message: msgBase + (donationObj ? ' Tu aporte adicional de viáticos también quedó registrado.' : ''),
      ticket: reservedTickets[0],
      tickets: reservedTickets,
      donation: donationObj,
      total_boletas: totalBoletasPrecio,
      total_a_pagar: totalBoletasPrecio + (donationObj ? viaticosMonto : 0)
    });
  }, 25000);
}

function handleCreateDonation(sheets, body) {
  const nombre = String(body.nombre || '').trim();
  const celular = String(body.celular || '').trim();
  const monto = Number(body.monto || 0);
  const categoria = String(body.categoria || 'Aporte Libre').trim();
  const metodoPago = String(body.metodo_pago || 'Nequi').trim() || 'Nequi';
  const notas = String(body.notas || '').trim();
  const uid = normalizeUserId(body.u) || LEGACY_MASTER_ID;
  const phoneDigits = celular.replace(/\D/g, '');

  if (nombre.length < 2 || phoneDigits.length < 7 || isNaN(monto) || monto < 1000 || monto > 50000000) {
    return jsonResponse({ ok: false, error: 'Ingresa tu nombre, celular válido y un monto entre $1.000 y $50.000.000.' });
  }

  const users = getAllUsers(sheets.shUsuarios);
  const owner = findUser(users, uid);
  if (!owner || owner.activo !== 'true' || owner.rol === 'profesor' || owner.rol === 'master') {
    return jsonResponse({ ok: false, error: 'Esta página de aportes no está activa.' });
  }
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const ownerCamp = findCampaign(campaigns, owner.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID);
  if (ownerCamp && ownerCamp.is_readonly) {
    return jsonResponse({ ok: false, error: 'Esta campaña ha finalizado y ya no acepta nuevos aportes.' });
  }

  var rlPhone = checkAndIncrementRateLimit('rl_don_p_' + phoneDigits.slice(-10), 3, 600);
  var rlSeller = checkAndIncrementRateLimit('rl_don_u_' + uid, 10, 300);
  var rlGlobal = checkAndIncrementRateLimit('rl_don_global', 30, 300);
  if (!rlPhone.allowed || !rlSeller.allowed || !rlGlobal.allowed) {
    return jsonResponse({
      ok: false,
      error: 'Has registrado varios aportes seguidos. Por favor espera unos minutos antes de enviar otro.'
    });
  }

  return withScriptLock(function () {
    const id = generateEntityId('AP');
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
  }, 25000);
}

function handleAddTickets(sheets, cfg, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : LEGACY_MASTER_ID;
  const cid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
  const userCfg = buildConfigForUser(sheets, cfg, activeUser);
  const rawList = Array.isArray(body.numeros) ? body.numeros : [];
  const isStudent = !activeUser || activeUser.rol === 'estudiante';
  const precio = isStudent
    ? Number(userCfg.precio_boleta || 50000)
    : Number(body.precio || userCfg.precio_boleta || 50000);

  if (rawList.length === 0) {
    return jsonResponse({ ok: false, error: 'No se recibieron números de boletas.' });
  }

  return withScriptLock(function () {
    const usage = getCampaignTicketUsage(sheets, cid, uid);
    const seenInBatch = {};
    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    const toInsert = [];
    const conflicts = [];
    var skippedOwn = 0;
    var skippedOtherStudents = 0;
    var skippedInvalid = 0;

    rawList.forEach(function (item) {
      var num1 = '';
      var num2 = '';
      var num3 = '';
      if (typeof item === 'object' && item !== null) {
        num1 = sanitizeTicketOpportunity(item.numero);
        num2 = sanitizeTicketOpportunity(item.numero2);
        num3 = sanitizeTicketOpportunity(item.numero3);
      } else {
        var parts = String(item || '').trim().split(/[\/\-|]+/).map(function (s) {
          return sanitizeTicketOpportunity(s);
        }).filter(Boolean);
        num1 = parts[0] || '';
        num2 = parts[1] || '';
        num3 = parts[2] || '';
      }
      if (!num1) {
        skippedInvalid++;
        return;
      }

      // Verificar que una misma boleta no repita oportunidades entre sí
      if ((num2 && num2 === num1) || (num3 && (num3 === num1 || num3 === num2))) {
        skippedInvalid++;
        if (conflicts.length < 25) {
          conflicts.push({
            numero: num1,
            boleta: [num1, num2, num3].filter(Boolean).join('/'),
            reason: 'misma_boleta'
          });
        }
        return;
      }

      const opps = [num1, num2, num3].filter(Boolean);
      var hitOther = '';
      var hitOwn = '';
      for (var oi = 0; oi < opps.length; oi++) {
        var n = opps[oi];
        if (usage.otherStudentsUsed[n]) {
          hitOther = n;
          break;
        }
        if (usage.ownUsed[n] || seenInBatch[n]) {
          hitOwn = n;
        }
      }

      if (hitOther) {
        skippedOtherStudents++;
        if (conflicts.length < 25) {
          conflicts.push({
            numero: hitOther,
            boleta: opps.join('/'),
            reason: 'otro_estudiante'
          });
        }
        return;
      }

      if (hitOwn) {
        skippedOwn++;
        return;
      }

      opps.forEach(function (n) { seenInBatch[n] = true; });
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
        uid,
        num3,
        ''
      ]);
    });

    const totalSkipped = skippedOwn + skippedOtherStudents + skippedInvalid;

    if (toInsert.length === 0 && skippedOtherStudents > 0) {
      const sampleNums = conflicts
        .filter(function (c) { return c.reason === 'otro_estudiante'; })
        .slice(0, 5)
        .map(function (c) { return '#' + c.numero; })
        .join(', ');
      return jsonResponse({
        ok: false,
        added: 0,
        skipped: totalSkipped,
        skippedOwn: skippedOwn,
        skippedOtherStudents: skippedOtherStudents,
        conflicts: conflicts,
        error: 'No se pudo registrar: ' + (skippedOtherStudents === 1 ? 'el número ' : 'los números ') +
          sampleNums + ' ya está(n) asignado(s) a otro compañero de la campaña y ningún número puede repetirse.'
      });
    }

    if (toInsert.length > 0) {
      const startRow = sheets.shBoletas.getLastRow() + 1;
      const range = sheets.shBoletas.getRange(startRow, 1, toInsert.length, BOLETAS_HEADERS.length);
      sheets.shBoletas.getRange(startRow, 1, toInsert.length, 1).setNumberFormat('@');
      sheets.shBoletas.getRange(startRow, 15, toInsert.length, 1).setNumberFormat('@');
      sheets.shBoletas.getRange(startRow, 17, toInsert.length, 1).setNumberFormat('@');
      range.setValues(toInsert);
    }

    return jsonResponse({
      ok: true,
      added: toInsert.length,
      skipped: totalSkipped,
      skippedOwn: skippedOwn,
      skippedOtherStudents: skippedOtherStudents,
      conflicts: conflicts
    });
  }, 25000);
}

function handleUpdateTicket(sheets, cfg, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : LEGACY_MASTER_ID;
  const cid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
  const userCfg = buildConfigForUser(sheets, cfg, activeUser);
  const numero = sanitizeTicketOpportunity(body.numero);
  if (!numero) return jsonResponse({ ok: false, error: 'Número de boleta requerido.' });

  return withScriptLock(function () {
    const allTickets = getAllTickets(sheets.shBoletas);
    const tickets = allTickets.filter(function (t) { return t.user_id === uid; });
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
    const isStudent = !activeUser || activeUser.rol === 'estudiante';
    const fixedPrice = Number(userCfg.precio_boleta || 50000);
    const precio = isStudent
      ? fixedPrice
      : (body.precio !== undefined && body.precio !== '' ? Number(body.precio) : (target.precio || fixedPrice));

    var nombre = body.nombre !== undefined ? String(body.nombre) : target.nombre;
    var celular = body.celular !== undefined ? String(body.celular) : target.celular;
    var direccion = body.direccion !== undefined ? String(body.direccion) : (target.direccion || '');
    var metodo = body.metodo_pago !== undefined ? String(body.metodo_pago) : target.metodo_pago;
    var modalidad = body.modalidad_pago !== undefined ? String(body.modalidad_pago) : target.modalidad_pago;
    var numCuotas = body.num_cuotas !== undefined ? String(body.num_cuotas) : target.num_cuotas;
    const prevPagado = Number(target.monto_pagado || 0);
    const abonoNuevoRaw = Number(body.registrar_abono_monto || 0);
    const abonoNuevo = (!isNaN(abonoNuevoRaw) && abonoNuevoRaw > 0) ? Math.round(abonoNuevoRaw) : 0;
    const abonoNota = String(body.registrar_abono_nota || '').trim().slice(0, 180);
    var montoPagado = abonoNuevo > 0
      ? (prevPagado + abonoNuevo)
      : (body.monto_pagado !== undefined && body.monto_pagado !== '' ? Number(body.monto_pagado) : prevPagado);
    var finalEstado = estado;
    if (abonoNuevo > 0 && montoPagado >= precio && finalEstado === 'reservada') {
      finalEstado = 'vendida';
    }
    var fechaCompromiso = body.fecha_compromiso !== undefined ? String(body.fecha_compromiso) : target.fecha_compromiso;
    var fechaReserva = target.fecha_reserva || (finalEstado === 'reservada' ? now : '');
    var fechaPago = body.fecha_pago !== undefined ? String(body.fecha_pago) : target.fecha_pago;
    var notas = body.notas !== undefined ? String(body.notas) : target.notas;
    var numero2 = body.numero2 !== undefined ? sanitizeTicketOpportunity(body.numero2) : sanitizeTicketOpportunity(target.numero2);
    var numero3 = body.numero3 !== undefined ? sanitizeTicketOpportunity(body.numero3) : sanitizeTicketOpportunity(target.numero3);

    if ((numero2 && numero2 === target.numero) || (numero3 && (numero3 === target.numero || numero3 === numero2))) {
      return jsonResponse({ ok: false, error: 'Una boleta no puede repetir el mismo número entre sus 3 oportunidades.' });
    }

    const usage = getCampaignTicketUsage(sheets, cid, uid, target.numero, null, allTickets);
    const candidateOpps = [target.numero, numero2, numero3].filter(Boolean);
    for (var ci = 0; ci < candidateOpps.length; ci++) {
      var cand = candidateOpps[ci];
      if (usage.otherStudentsUsed[cand]) {
        return jsonResponse({
          ok: false,
          error: 'El número #' + cand + ' ya está asignado a otro compañero de la campaña y no puede repetirse.'
        });
      }
      if (usage.ownUsed[cand]) {
        return jsonResponse({
          ok: false,
          error: 'El número #' + cand + ' ya está registrado en otra de tus propias boletas.'
        });
      }
    }

    if (finalEstado === 'disponible' && body.clearBuyer) {
      nombre = '';
      celular = '';
      direccion = '';
      metodo = '';
      modalidad = '';
      numCuotas = '';
      montoPagado = 0;
      fechaCompromiso = '';
      fechaReserva = '';
      fechaPago = '';
      notas = '';
    } else if (finalEstado === 'vendida' && (!fechaPago)) {
      fechaPago = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
    }

    // Registrar movimiento en libro de Abonos cuando aumenta monto_pagado
    var abonoRegistrado = null;
    if (finalEstado !== 'disponible' && sheets.shAbonos) {
      var deltaAbono = abonoNuevo > 0 ? abonoNuevo : Math.round(montoPagado - prevPagado);
      if (deltaAbono > 0) {
        var abId = generateEntityId('AB');
        var saldoRestante = Math.max(0, precio - montoPagado);
        var abFecha = fechaPago || getBogotaTodayYmd();
        var abNotaFinal = abonoNota || (saldoRestante === 0 ? 'Pago completo / cierre de saldo' : 'Abono parcial registrado');
        sheets.shAbonos.appendRow([
          abId,
          uid,
          target.numero,
          deltaAbono,
          metodo || 'Sin especificar',
          abFecha,
          abNotaFinal,
          saldoRestante,
          now
        ]);
        abonoRegistrado = {
          id: abId,
          numero: target.numero,
          monto: deltaAbono,
          metodo_pago: metodo || 'Sin especificar',
          fecha: abFecha,
          nota: abNotaFinal,
          saldo_restante: saldoRestante
        };
      }
    }

    const rowValues = [
      target.numero,
      finalEstado,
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
      uid,
      numero3,
      direccion
    ];

    sheets.shBoletas.getRange(target.rowIndex, 1, 1, BOLETAS_HEADERS.length).setValues([rowValues]);
    return jsonResponse({
      ok: true,
      abono: abonoRegistrado,
      message: abonoRegistrado
        ? ('Boleta #' + numero + ' actualizada · Abono de $' + abonoRegistrado.monto + ' registrado.')
        : ('Boleta #' + numero + ' actualizada.')
    });
  }, 25000);
}

function handleClearAllTickets(sheets, body, activeUser) {
  if (!body || body.doubleConfirmed !== true) {
    return jsonResponse({ ok: false, error: 'Confirmación doble requerida para borrar boletas.' });
  }
  const uid = activeUser ? activeUser.user_id : LEGACY_MASTER_ID;
  return withScriptLock(function () {
    const tickets = getAllTickets(sheets.shBoletas, uid);
    if (tickets.length === 0) {
      return jsonResponse({ ok: true, deleted: 0, protectedCount: 0, message: 'No tienes boletas para eliminar.' });
    }
    const protectedTickets = [];
    const deletableTickets = [];
    for (var i = 0; i < tickets.length; i++) {
      var t = tickets[i];
      if (t.estado === 'vendida' || Number(t.monto_pagado || 0) > 0) {
        protectedTickets.push(t);
      } else {
        deletableTickets.push(t);
      }
    }
    if (deletableTickets.length === 0) {
      return jsonResponse({
        ok: false,
        error: 'No se eliminó ninguna boleta porque todas (' + protectedTickets.length + ') ya están vendidas o tienen abonos pagados y están protegidas.'
      });
    }
    for (var j = deletableTickets.length - 1; j >= 0; j--) {
      sheets.shBoletas.deleteRow(deletableTickets[j].rowIndex);
    }
    var msg = 'Se eliminaron ' + deletableTickets.length + ' boleta(s).';
    if (protectedTickets.length > 0) {
      msg += ' Se conservaron ' + protectedTickets.length + ' boleta(s) vendida(s) o con abonos pagados por seguridad.';
    }
    return jsonResponse({
      ok: true,
      deleted: deletableTickets.length,
      protectedCount: protectedTickets.length,
      message: msg
    });
  }, 25000);
}

function handleDeleteTicket(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : LEGACY_MASTER_ID;
  const numero = String(body.numero || '').trim();
  return withScriptLock(function () {
    const tickets = getAllTickets(sheets.shBoletas, uid);
    for (var i = 0; i < tickets.length; i++) {
      if (tickets[i].numero === numero) {
        sheets.shBoletas.deleteRow(tickets[i].rowIndex);
        return jsonResponse({ ok: true, message: 'Boleta #' + numero + ' eliminada.' });
      }
    }
    return jsonResponse({ ok: false, error: 'Boleta no encontrada.' });
  }, 25000);
}

function handleSaveDonation(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : LEGACY_MASTER_ID;
  return withScriptLock(function () {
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

    const newId = generateEntityId('AP');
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
  }, 25000);
}

function handleDeleteDonation(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : LEGACY_MASTER_ID;
  const id = String(body.id || '').trim();
  return withScriptLock(function () {
    const donations = getAllDonations(sheets.shAportes, uid);
    for (var i = 0; i < donations.length; i++) {
      if (donations[i].id === id) {
        sheets.shAportes.deleteRow(donations[i].rowIndex);
        return jsonResponse({ ok: true, message: 'Aporte eliminado.' });
      }
    }
    return jsonResponse({ ok: false, error: 'Aporte no encontrado.' });
  }, 25000);
}

function handleUpdateConfig(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : SUPER_ADMIN_ID;
  const updates = body.config || {};
  const rol = activeUser ? activeUser.rol : 'estudiante';

  return withScriptLock(function () {
    if (rol === 'master') {
      const filtered = {};
      if (updates.creator_whatsapp !== undefined) {
        filtered.creator_whatsapp = String(updates.creator_whatsapp).trim();
      }
      if (updates.ia_boletas_prompt !== undefined) {
        filtered.ia_boletas_prompt = String(updates.ia_boletas_prompt || '').trim();
      }
      if (updates.admin_pin !== undefined && String(updates.admin_pin).trim() !== '') {
        filtered.admin_pin = hashUserPassword(String(updates.admin_pin).trim(), SUPER_ADMIN_ID);
      }
      if (Object.keys(filtered).length > 0) {
        saveConfigMap(sheets.shConfig, filtered);
      }
      const props = PropertiesService.getScriptProperties();
      if (updates.clear_gemini_api_key === true || String(updates.clear_gemini_api_key) === 'true') {
        props.deleteProperty('GEMINI_API_KEY');
      } else if (updates.gemini_api_key !== undefined && String(updates.gemini_api_key).trim() !== '') {
        props.setProperty('GEMINI_API_KEY', String(updates.gemini_api_key).trim());
      }
      if (updates.gemini_model !== undefined) {
        const m = String(updates.gemini_model || '').trim();
        if (ALLOWED_GEMINI_MODELS.indexOf(m) !== -1) {
          props.setProperty('GEMINI_MODEL', m);
        }
      }
      if (filtered.admin_pin) {
        saveStoredMasterPin(String(updates.admin_pin).trim());
        const users = getAllUsers(sheets.shUsuarios);
        const mUser = findUser(users, SUPER_ADMIN_ID);
        if (mUser) {
          sheets.shUsuarios.getRange(mUser.rowIndex, 4).setValue(filtered.admin_pin);
        }
      }
      return jsonResponse({ ok: true, message: 'Configuración de plataforma guardada.' });
    }

    if (rol === 'profesor') {
      if (updates.admin_pin && String(updates.admin_pin).trim() !== '') {
        const usersList = getAllUsers(sheets.shUsuarios);
        const pUser = findUser(usersList, uid);
        if (pUser) {
          sheets.shUsuarios.getRange(pUser.rowIndex, 4).setValue(hashUserPassword(String(updates.admin_pin).trim(), uid));
        }
        return jsonResponse({ ok: true, message: 'Contraseña actualizada.' });
      }
      return jsonResponse({ ok: true, message: 'Sin cambios pendientes.' });
    }

    // Vendedores (estudiante o personal): solo sus datos personales, Nequi/Bre-B/WhatsApp y "¿Quién soy?"
    const sellerUpdates = {};
    STUDENT_ALLOWED_CONFIG_KEYS.forEach(function (k) {
      if (updates[k] !== undefined) {
        sellerUpdates[k] = String(updates[k]);
      }
    });

    if (rol === 'estudiante') {
      const campaignsForStudent = getAllCampaigns(sheets.shCampanas);
      const stCamp = findCampaign(campaignsForStudent, (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID);
      if (stCamp && stCamp.modo_menores) {
        const prevOverrides = getUserConfigOverrides(sheets.shConfigUsuarios, uid);
        const effAcudiente = (sellerUpdates.acudiente_nombre !== undefined ? sellerUpdates.acudiente_nombre : (prevOverrides.acudiente_nombre || '')).trim();
        const effConsent = (sellerUpdates.acudiente_consentimiento !== undefined ? sellerUpdates.acudiente_consentimiento : (prevOverrides.acudiente_consentimiento || 'false')).toLowerCase() === 'true';
        const hasPaymentOrWa = Boolean(
          String(sellerUpdates.nequi_numero || prevOverrides.nequi_numero || '').trim() ||
          String(sellerUpdates.breb_llave || prevOverrides.breb_llave || '').trim() ||
          String(sellerUpdates.whatsapp_numero || prevOverrides.whatsapp_numero || '').trim()
        );
        if (hasPaymentOrWa && (!effAcudiente || !effConsent)) {
          return jsonResponse({
            ok: false,
            error: 'En campañas de Colegio / Menores es obligatorio registrar el nombre del acudiente o tesorería adulta responsable y marcar su autorización.'
          });
        }
      }
    }

    saveUserConfigOverrides(sheets.shConfigUsuarios, uid, sellerUpdates);

    if (updates.admin_pin && String(updates.admin_pin).trim() !== '') {
      const usersList = getAllUsers(sheets.shUsuarios);
      const sUser = findUser(usersList, uid);
      if (sUser) {
        sheets.shUsuarios.getRange(sUser.rowIndex, 4).setValue(hashUserPassword(String(updates.admin_pin).trim(), uid));
      }
    }
    return jsonResponse({ ok: true, message: 'Tu perfil y datos de pago han sido guardados.' });
  }, 25000);
}

function getOrCreateAssetsFolder() {
  const props = PropertiesService.getScriptProperties();
  const cachedId = String(props.getProperty('ASSETS_FOLDER_ID') || '').trim();
  if (cachedId) {
    try {
      const existing = DriveApp.getFolderById(cachedId);
      if (existing && !existing.isTrashed()) return existing;
    } catch (e) {}
  }

  const folderName = 'Panama_Crowdfunding_Assets';
  const lock = LockService.getScriptLock();
  const locked = lock.tryLock(10000);
  try {
    if (locked) {
      const recheckId = String(props.getProperty('ASSETS_FOLDER_ID') || '').trim();
      if (recheckId) {
        try {
          const existing2 = DriveApp.getFolderById(recheckId);
          if (existing2 && !existing2.isTrashed()) return existing2;
        } catch (e) {}
      }
    }
    const folders = DriveApp.getFoldersByName(folderName);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
    props.setProperty('ASSETS_FOLDER_ID', folder.getId());
    return folder;
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

function saveDriveAsset(base64Data, mimeType, fileName) {
  const raw = String(base64Data || '');
  const cleanBase64 = raw.indexOf(',') > -1 ? raw.split(',')[1] : raw;
  const decoded = Utilities.base64Decode(cleanBase64);
  const blob = Utilities.newBlob(decoded, mimeType || 'image/jpeg', fileName || ('asset-' + new Date().getTime() + '.jpg'));

  const folder = getOrCreateAssetsFolder();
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
  if (!activeUser || activeUser.rol === 'master' || activeUser.rol === 'profesor') {
    return jsonResponse({ ok: false, error: 'Usa la plantilla de campaña para imágenes administrativas.' });
  }

  const url = saveDriveAsset(base64Data, mimeType, fileName);
  return withScriptLock(function () {
    saveUserConfigOverrides(sheets.shConfigUsuarios, activeUser.user_id, { avion_imagen_url: url });
    return jsonResponse({ ok: true, url: url, message: 'Imagen del avión actualizada.' });
  }, 25000);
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

  return withScriptLock(function () {
    const id = generateEntityId('GAL');
    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    sheets.shGaleria.appendRow([id, tipo, url, titulo, descripcion, now]);

    return jsonResponse({ ok: true, id: id, url: url, message: 'Elemento agregado a la galería.' });
  }, 25000);
}

function handleDeleteGalleryItem(sheets, body) {
  const id = String(body.id || '').trim();
  return withScriptLock(function () {
    const list = getAllGallery(sheets.shGaleria);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        sheets.shGaleria.deleteRow(list[i].rowIndex);
        return jsonResponse({ ok: true, message: 'Elemento eliminado de la galería.' });
      }
    }
    return jsonResponse({ ok: false, error: 'Elemento no encontrado.' });
  }, 25000);
}

function handleSaveWinner(sheets, body, activeUser) {
  const isMaster = activeUser && activeUser.rol === 'master';
  const nombre = String(body.nombre || '').trim();
  const premio = String(body.premio || '').trim();
  const boleta = String(body.boleta || '').trim();
  const fechaSorteo = String(body.fecha_sorteo || '').trim();
  const resena = String(body.resena || '').trim();
  const fotos = Array.isArray(body.fotos)
    ? body.fotos.map(function (u) { return String(u || '').trim(); }).filter(Boolean)
    : [];
  const campaignId = isMaster
    ? (normalizeUserId(body.campaign_id) || DEFAULT_CAMPAIGN_ID)
    : ((activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID);

  if (!nombre || !premio) {
    return jsonResponse({ ok: false, error: 'Ingresa el nombre del ganador y el premio.' });
  }

  return withScriptLock(function () {
    const fotosJson = JSON.stringify(fotos);
    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    const id = String(body.id || '').trim();

    if (id) {
      const list = getAllWinners(sheets.shGanadores);
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          const w = list[i];
          if (!isMaster && w.campaign_id !== campaignId) {
            return jsonResponse({ ok: false, error: 'No puedes editar ganadores de otra campaña.' });
          }
          sheets.shGanadores.getRange(w.rowIndex, 1, 1, GANADORES_HEADERS.length).setValues([[
            w.id, nombre, boleta, premio, fechaSorteo, resena, fotosJson, w.created_at || now, campaignId
          ]]);
          return jsonResponse({ ok: true, id: w.id, message: 'Ganador actualizado correctamente.' });
        }
      }
    }

    const newId = generateEntityId('GAN');
    sheets.shGanadores.appendRow([newId, nombre, boleta, premio, fechaSorteo, resena, fotosJson, now, campaignId]);
    return jsonResponse({ ok: true, id: newId, message: 'Ganador publicado correctamente.' });
  }, 25000);
}

function handleDeleteWinner(sheets, body, activeUser) {
  const isMaster = activeUser && activeUser.rol === 'master';
  const myCid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
  const id = String(body.id || '').trim();
  return withScriptLock(function () {
    const list = getAllWinners(sheets.shGanadores);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        if (!isMaster && list[i].campaign_id !== myCid) {
          return jsonResponse({ ok: false, error: 'No puedes eliminar ganadores de otra campaña.' });
        }
        sheets.shGanadores.deleteRow(list[i].rowIndex);
        return jsonResponse({ ok: true, message: 'Ganador eliminado.' });
      }
    }
    return jsonResponse({ ok: false, error: 'Ganador no encontrado.' });
  }, 25000);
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
  return withScriptLock(function () {
    saveConfigMap(sheets.shConfig, { sponsor_logo_url: url });
    return jsonResponse({ ok: true, url: url, message: 'Logo del patrocinador actualizado.' });
  }, 25000);
}

function handleUploadAssetImage(sheets, body, activeUser) {
  if (!activeUser || activeUser.rol === 'master' || activeUser.rol === 'profesor') {
    return jsonResponse({ ok: false, error: 'Solo los perfiles vendedores suben imágenes personales.' });
  }
  const allowedSellerKeys = [
    'colombia_imagen_url',
    'avion_imagen_url',
    'panama_imagen_url',
    'foto_pareja_url'
  ];
  const configKey = String(body.configKey || '').trim();
  if (allowedSellerKeys.indexOf(configKey) === -1) {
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
  return withScriptLock(function () {
    saveUserConfigOverrides(sheets.shConfigUsuarios, activeUser.user_id, updateObj);
    return jsonResponse({ ok: true, url: url, configKey: configKey, message: 'Imagen actualizada correctamente.' });
  }, 25000);
}

function handleCreateUser(sheets, body, activeUser) {
  const isProf = activeUser && activeUser.rol === 'profesor';
  const uid = normalizeUserId(body.user_id);
  const nombre = String(body.nombre || '').trim();
  var rol = isProf ? 'estudiante' : String(body.rol || 'estudiante').toLowerCase();
  if (rol === 'personal') rol = 'independiente';
  const password = String(body.password || '').trim();
  const activo = body.activo === false || String(body.activo).toLowerCase() === 'false' ? 'false' : 'true';
  const whatsapp = String(body.whatsapp || '').trim();
  const notas = String(body.notas || '').trim();
  var campaignId = isProf
    ? ((activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID)
    : (normalizeUserId(body.campaign_id) || '');

  if (!uid || uid.length < 3) {
    return jsonResponse({ ok: false, error: 'El usuario debe tener al menos 3 caracteres (solo letras minúsculas, números, - o _).' });
  }
  if (!nombre || !password) {
    return jsonResponse({ ok: false, error: 'Ingresa el nombre completo y una contraseña.' });
  }
  if (rol !== 'estudiante' && rol !== 'profesor' && rol !== 'independiente') {
    return jsonResponse({ ok: false, error: 'Rol inválido. Usa "estudiante", "profesor" o "independiente".' });
  }

  return withScriptLock(function () {
    const users = getAllUsers(sheets.shUsuarios);
    if (findUser(users, uid)) {
      return jsonResponse({ ok: false, error: 'El usuario "' + uid + '" ya existe. Elige otro identificador.' });
    }

    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    if (!isProf && rol === 'independiente') {
      if (!campaignId || campaignId === '__auto__' || campaignId === 'auto') {
        campaignId = normalizeUserId('ind-' + uid) || ('ind-' + uid);
      }
      const campaigns = getAllCampaigns(sheets.shCampanas);
      if (!findCampaign(campaigns, campaignId)) {
        const campTitle = String(body.campana_nombre || ('Rifa de ' + nombre)).trim();
        const fechaFin = String(body.fecha_fin || '').trim();
        const indepTpl = {
          tipo_campana: 'personal',
          cantidad_boletas: '50',
          precio_boleta: '20000',
          titulo_hero: '¡Participa en ' + campTitle + '!',
          subtitulo_hero: 'Elige tu número de la suerte y apóyame en tiempo real',
          sec_boletas: 'true',
          sec_aportes: 'true',
          sec_ganadores: 'true',
          sec_historia: 'true',
          sec_mision: 'false',
          sec_terminos: 'true',
          modo_demo_mapa: 'false'
        };
        sheets.shCampanas.appendRow([
          campaignId,
          campTitle,
          'Rifa Independiente',
          'activa',
          getBogotaTodayYmd(),
          fechaFin,
          PURGE_GRACE_DAYS,
          'rifa',
          '',
          '🎟️ ' + campTitle,
          '🎟️ Gran Sorteo · ' + nombre,
          JSON.stringify(indepTpl),
          '',
          now
        ]);
      }
    } else if (!campaignId) {
      campaignId = DEFAULT_CAMPAIGN_ID;
    }

    const hashedPassword = hashUserPassword(password, uid);
    sheets.shUsuarios.appendRow([uid, nombre, rol, hashedPassword, activo, whatsapp, notas, now, campaignId]);
    return jsonResponse({ ok: true, user_id: uid, campaign_id: campaignId, message: 'Usuario "' + uid + '" creado correctamente.' });
  }, 25000);
}

function handleBulkCreateUsers(sheets, body, activeUser) {
  const isProf = activeUser && activeUser.rol === 'profesor';
  const rawList = Array.isArray(body.students) ? body.students : [];
  if (rawList.length === 0) {
    return jsonResponse({ ok: false, error: 'Envía al menos un estudiante para crear.' });
  }
  if (rawList.length > 100) {
    return jsonResponse({ ok: false, error: 'Puedes importar máximo 100 estudiantes por lote.' });
  }
  const campaignId = isProf
    ? ((activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID)
    : (normalizeUserId(body.campaign_id) || DEFAULT_CAMPAIGN_ID);

  return withScriptLock(function () {
    const users = getAllUsers(sheets.shUsuarios);
    const takenIds = {};
    users.forEach(function (u) { takenIds[u.user_id] = true; });
    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    const created = [];
    const skipped = [];
    const rowsToAdd = [];

    for (var i = 0; i < rawList.length; i++) {
      var item = rawList[i] || {};
      var nombre = String(item.nombre || '').trim().slice(0, 120);
      if (nombre.length < 2) {
        skipped.push({ row: i + 1, nombre: nombre || '(vacío)', reason: 'Nombre inválido o vacío.' });
        continue;
      }
      var whatsapp = String(item.whatsapp || '').trim().slice(0, 30);
      var notas = String(item.notas || 'Importado en lote').trim().slice(0, 180);

      var baseUid = normalizeUserId(item.user_id || '');
      if (!baseUid || baseUid.length < 3) {
        var slug = nombre
          .toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '');
        baseUid = (slug || ('est' + (i + 1))).slice(0, 18);
        if (baseUid.length < 3) baseUid = baseUid + '001';
      }
      var finalUid = baseUid;
      var suffix = 2;
      while (takenIds[finalUid]) {
        finalUid = baseUid.slice(0, 16) + suffix;
        suffix++;
      }
      takenIds[finalUid] = true;

      var rawPass = String(item.password || '').trim();
      if (!rawPass) {
        var waDigits = whatsapp.replace(/\D/g, '');
        rawPass = waDigits.length >= 4 ? ('rft' + waDigits.slice(-4)) : generateTempPassword(6);
      }
      var hashed = hashUserPassword(rawPass, finalUid);
      rowsToAdd.push([finalUid, nombre, 'estudiante', hashed, 'true', whatsapp, notas, now, campaignId]);
      created.push({
        user_id: finalUid,
        nombre: nombre,
        password: rawPass,
        whatsapp: whatsapp,
        campaign_id: campaignId
      });
    }

    if (rowsToAdd.length > 0) {
      const startRow = Math.max(2, sheets.shUsuarios.getLastRow() + 1);
      sheets.shUsuarios.getRange(startRow, 1, rowsToAdd.length, USUARIOS_HEADERS.length).setValues(rowsToAdd);
    }

    return jsonResponse({
      ok: true,
      created: created,
      skipped: skipped,
      message: 'Se crearon ' + created.length + ' estudiante(s)' + (skipped.length ? (' · ' + skipped.length + ' omitido(s).') : '.')
    });
  }, 25000);
}

function handleReassignTickets(sheets, body, activeUser) {
  const isProf = activeUser && activeUser.rol === 'profesor';
  const fromUid = normalizeUserId(body.from_user_id);
  const toUid = normalizeUserId(body.to_user_id);
  const mode = String(body.mode || 'all').toLowerCase();
  const specificList = Array.isArray(body.numeros) ? body.numeros.map(sanitizeTicketOpportunity).filter(Boolean) : [];

  if (!fromUid || !toUid || fromUid === toUid) {
    return jsonResponse({ ok: false, error: 'Selecciona dos estudiantes distintos (origen y destino).' });
  }

  return withScriptLock(function () {
    const users = getAllUsers(sheets.shUsuarios);
    const fromUser = findUser(users, fromUid);
    const toUser = findUser(users, toUid);
    if (!fromUser || !toUser) {
      return jsonResponse({ ok: false, error: 'Estudiante origen o destino no encontrado.' });
    }
    if (fromUser.rol === 'master' || fromUser.rol === 'profesor' || toUser.rol === 'master' || toUser.rol === 'profesor') {
      return jsonResponse({ ok: false, error: 'Solo se pueden reasignar boletas entre perfiles vendedores.' });
    }
    const fromCid = fromUser.campaign_id || DEFAULT_CAMPAIGN_ID;
    const toCid = toUser.campaign_id || DEFAULT_CAMPAIGN_ID;
    if (fromCid !== toCid) {
      return jsonResponse({ ok: false, error: 'Ambos estudiantes deben pertenecer a la misma campaña.' });
    }
    if (isProf && fromCid !== ((activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID)) {
      return jsonResponse({ ok: false, error: 'Solo puedes reasignar boletas dentro de tu propia campaña.' });
    }

    const fromTickets = getAllTickets(sheets.shBoletas, fromUid);
    const specificSet = {};
    specificList.forEach(function (n) { specificSet[n] = true; });
    const movable = fromTickets.filter(function (t) {
      if (t.estado !== 'disponible') return false;
      if (mode === 'selected' && specificList.length > 0) {
        return Boolean(specificSet[t.numero]);
      }
      return true;
    });

    if (movable.length === 0) {
      return jsonResponse({ ok: false, error: 'El estudiante origen no tiene boletas disponibles (grises) que cumplan el criterio.' });
    }

    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
    const movedNumbers = [];
    for (var i = 0; i < movable.length; i++) {
      var tk = movable[i];
      sheets.shBoletas.getRange(tk.rowIndex, 14).setValue(now);
      sheets.shBoletas.getRange(tk.rowIndex, 16).setValue(toUid);
      movedNumbers.push(tk.numero);
    }

    return jsonResponse({
      ok: true,
      movedCount: movedNumbers.length,
      movedNumbers: movedNumbers,
      message: 'Se reasignaron ' + movedNumbers.length + ' boleta(s) disponible(s) de ' + (fromUser.nombre || fromUid) + ' a ' + (toUser.nombre || toUid) + '.'
    });
  }, 25000);
}

function handleUpdateUser(sheets, body, activeUser) {
  const isProf = activeUser && activeUser.rol === 'profesor';
  const uid = normalizeUserId(body.user_id);
  if (!uid) return jsonResponse({ ok: false, error: 'Usuario requerido.' });

  return withScriptLock(function () {
    const users = getAllUsers(sheets.shUsuarios);
    const target = findUser(users, uid);
    if (!target) return jsonResponse({ ok: false, error: 'Usuario no encontrado.' });

    if (isProf) {
      const profCid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
      if (target.rol !== 'estudiante' || target.campaign_id !== profCid) {
        return jsonResponse({ ok: false, error: 'Solo puedes administrar estudiantes de tu propia campaña.' });
      }
    }

    const isSuperAdminRow = uid === SUPER_ADMIN_ID;
    const nombre = body.nombre !== undefined ? String(body.nombre).trim() : target.nombre;
    var rol = body.rol !== undefined ? String(body.rol).toLowerCase() : target.rol;
    if (rol === 'personal') rol = 'independiente';
    if (isSuperAdminRow) rol = 'master';
    else if (isProf) rol = 'estudiante';
    else if (rol !== 'estudiante' && rol !== 'profesor' && rol !== 'independiente') rol = target.rol;

    const hasNewPassword = body.password !== undefined && String(body.password).trim() !== '';
    const rawNewPassword = hasNewPassword ? String(body.password).trim() : '';
    const password = hasNewPassword
      ? hashUserPassword(rawNewPassword, target.user_id)
      : target.password;
    const activo = isSuperAdminRow
      ? 'true'
      : (body.activo !== undefined
        ? (body.activo === false || String(body.activo).toLowerCase() === 'false' ? 'false' : 'true')
        : target.activo);
    const whatsapp = body.whatsapp !== undefined ? String(body.whatsapp).trim() : target.whatsapp;
    const notas = body.notas !== undefined ? String(body.notas).trim() : target.notas;
    const campaignId = isSuperAdminRow
      ? ''
      : (isProf
        ? target.campaign_id
        : (body.campaign_id !== undefined ? (normalizeUserId(body.campaign_id) || DEFAULT_CAMPAIGN_ID) : (target.campaign_id || DEFAULT_CAMPAIGN_ID)));

    sheets.shUsuarios.getRange(target.rowIndex, 1, 1, USUARIOS_HEADERS.length).setValues([[
      target.user_id, nombre, rol, password, activo, whatsapp, notas, target.created_at || '', campaignId
    ]]);

    if (isSuperAdminRow && hasNewPassword) {
      saveStoredMasterPin(rawNewPassword);
      saveConfigMap(sheets.shConfig, { admin_pin: password });
    }

    return jsonResponse({ ok: true, message: 'Usuario "' + uid + '" actualizado.' });
  }, 25000);
}

function handleDeleteUser(sheets, body, activeUser) {
  const isProf = activeUser && activeUser.rol === 'profesor';
  const uid = normalizeUserId(body.user_id);
  if (!uid || uid === SUPER_ADMIN_ID) {
    return jsonResponse({ ok: false, error: 'No se puede eliminar al Super Administrador.' });
  }
  return withScriptLock(function () {
    const users = getAllUsers(sheets.shUsuarios);
    const target = findUser(users, uid);
    if (!target) return jsonResponse({ ok: false, error: 'Usuario no encontrado.' });

    if (isProf) {
      const profCid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
      if (target.rol !== 'estudiante' || target.campaign_id !== profCid) {
        return jsonResponse({ ok: false, error: 'Solo puedes eliminar estudiantes de tu propia campaña.' });
      }
    }

    // Limpiar en cascada boletas, aportes y configuraciones/evidencias del usuario eliminado
    const userTickets = getAllTickets(sheets.shBoletas, uid);
    for (var ti = userTickets.length - 1; ti >= 0; ti--) {
      sheets.shBoletas.deleteRow(userTickets[ti].rowIndex);
    }

    const userDonations = getAllDonations(sheets.shAportes, uid);
    for (var di = userDonations.length - 1; di >= 0; di--) {
      sheets.shAportes.deleteRow(userDonations[di].rowIndex);
    }

    if (sheets.shAbonos) {
      const userAbonos = getAllAbonos(sheets.shAbonos, uid);
      for (var ai = userAbonos.length - 1; ai >= 0; ai--) {
        sheets.shAbonos.deleteRow(userAbonos[ai].rowIndex);
      }
    }

    const userCfgRows = getAllUserConfigRows(sheets.shConfigUsuarios).filter(function (r) {
      return r.user_id === uid;
    });
    for (var ci = userCfgRows.length - 1; ci >= 0; ci--) {
      if (userCfgRows[ci].clave === 'requisitos_estado_json') {
        purgePrivateRequirementPhotosFromState(userCfgRows[ci].valor);
      }
      sheets.shConfigUsuarios.deleteRow(userCfgRows[ci].rowIndex);
    }

    sheets.shUsuarios.deleteRow(target.rowIndex);
    return jsonResponse({ ok: true, message: 'Usuario "' + uid + '" y sus registros asociados fueron eliminados.' });
  }, 25000);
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
  const rawTipoCamp = String(body.tipo_campana || 'universidad').toLowerCase();
  const tipoCampana = rawTipoCamp === 'personal' ? 'personal' : (rawTipoCamp === 'colegio' ? 'colegio' : 'universidad');

  if (!cid || cid.length < 3) {
    return jsonResponse({ ok: false, error: 'El ID de campaña debe tener al menos 3 caracteres (ej. icesi-2027).' });
  }
  if (!nombre) {
    return jsonResponse({ ok: false, error: 'Ingresa el nombre de la campaña.' });
  }

  var cfgOverrides = {};
  if (body.config && typeof body.config === 'object' && !Array.isArray(body.config)) {
    cfgOverrides = Object.assign({}, body.config);
  } else if (body.config_json) {
    try { cfgOverrides = JSON.parse(String(body.config_json)); } catch (e) { cfgOverrides = {}; }
  }
  cfgOverrides.tipo_campana = tipoCampana;
  if (tipoCampana === 'colegio') {
    cfgOverrides.modo_menores = 'true';
  } else if (body.modo_menores !== undefined) {
    cfgOverrides.modo_menores = (body.modo_menores === true || String(body.modo_menores).toLowerCase() === 'true') ? 'true' : 'false';
  }

  return withScriptLock(function () {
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
        bannerUrl || existing.banner_imagen_url || '',
        rutaTitulo || existing.ruta_titulo || '',
        heroPill || existing.hero_pill || '',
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
  }, 25000);
}

function handleSaveCampaignTemplate(sheets, body, activeUser) {
  const isMaster = activeUser && activeUser.rol === 'master';
  const cid = isMaster
    ? (normalizeUserId(body.campaign_id) || DEFAULT_CAMPAIGN_ID)
    : ((activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID);

  return withScriptLock(function () {
    const campaigns = getAllCampaigns(sheets.shCampanas);
    const existing = findCampaign(campaigns, cid);
    if (!existing) {
      return jsonResponse({ ok: false, error: 'Campaña no encontrada: ' + cid });
    }

    const visualMode = body.visual_mode !== undefined
      ? (String(body.visual_mode).toLowerCase() === 'rifa' ? 'rifa' : 'mapa')
      : existing.visual_mode;
    const bannerUrl = body.banner_imagen_url !== undefined ? String(body.banner_imagen_url).trim() : existing.banner_imagen_url;
    const rutaTitulo = body.ruta_titulo !== undefined ? String(body.ruta_titulo).trim() : existing.ruta_titulo;
    const heroPill = body.hero_pill !== undefined ? String(body.hero_pill).trim() : existing.hero_pill;

    const mergedCfg = Object.assign({}, existing.config || {});
    const incomingCfg = (body.config && typeof body.config === 'object' && !Array.isArray(body.config)) ? body.config : {};
    CAMPAIGN_TEMPLATE_KEYS.forEach(function (k) {
      if (k === 'tipo_campana' && !isMaster) return;
      if (incomingCfg[k] !== undefined) {
        var valStr = String(incomingCfg[k]).trim();
        if (k === 'color_primario' || k === 'color_acento') {
          valStr = /^#[0-9A-Fa-f]{6}$/.test(valStr) ? valStr.toUpperCase() : '';
        } else if (k === 'ga4_measurement_id') {
          valStr = /^G-[A-Z0-9]{4,16}$/i.test(valStr) ? valStr.toUpperCase() : '';
        } else if (k === 'fecha_sorteo') {
          valStr = /^\d{4}-\d{2}-\d{2}$/.test(valStr) ? valStr : '';
        } else {
          valStr = String(incomingCfg[k]);
        }
        mergedCfg[k] = valStr;
      }
    });

    sheets.shCampanas.getRange(existing.rowIndex, 1, 1, CAMPANAS_HEADERS.length).setValues([[
      existing.campaign_id,
      existing.nombre,
      existing.institucion,
      existing.estado,
      existing.fecha_inicio,
      existing.fecha_fin,
      existing.dias_gracia,
      visualMode,
      bannerUrl,
      rutaTitulo,
      heroPill,
      JSON.stringify(mergedCfg),
      existing.ultima_purga || '',
      existing.created_at || ''
    ]]);

    return jsonResponse({ ok: true, campaign_id: existing.campaign_id, message: 'Plantilla de "' + existing.nombre + '" guardada para toda la campaña.' });
  }, 25000);
}

function handlePurgeCampaignData(sheets, body) {
  const cid = normalizeUserId(body.campaign_id);
  return withScriptLock(function () {
    return jsonResponse(purgeCampaignStudents(sheets, cid));
  }, 20000);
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

function handleUploadCampaignAsset(sheets, body, activeUser) {
  const isMaster = activeUser && activeUser.rol === 'master';
  const allowedKeys = [
    'banner_imagen_url',
    'mision_imagen_url',
    'sponsor_logo_url',
    'universidad_logo_url',
    'colombia_imagen_url',
    'avion_imagen_url',
    'panama_imagen_url',
    'destino_imagen_url'
  ];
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

  if (assetKey === 'destino_imagen_url') {
    return jsonResponse({ ok: true, url: url, assetKey: assetKey, message: 'Foto del destino subida.' });
  }

  const cid = isMaster
    ? normalizeUserId(body.campaign_id)
    : ((activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID);
  if (cid) {
    return withScriptLock(function () {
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
      return jsonResponse({ ok: true, url: url, assetKey: assetKey, message: 'Imagen de plantilla subida.' });
    }, 25000);
  }

  return jsonResponse({ ok: true, url: url, assetKey: assetKey, message: 'Imagen de plantilla subida.' });
}

function handleScanTicketsAI(sheets, cfg, body, activeUser) {
  const gemCfg = getGeminiConfig();
  if (!gemCfg.apiKey) {
    return jsonResponse({
      ok: false,
      notConfigured: true,
      error: 'El escaneo con IA aún no está activado. El Super Admin debe configurar la Gemini API Key en Plataforma.'
    });
  }

  const rawBase64 = String(body.base64Data || '').trim();
  const cleanBase64 = rawBase64.indexOf(',') > -1 ? rawBase64.split(',')[1] : rawBase64;
  const mimeType = String(body.mimeType || 'image/jpeg').trim() || 'image/jpeg';

  if (!cleanBase64) {
    return jsonResponse({ ok: false, error: 'No se recibió ninguna imagen para analizar.' });
  }

  const campaigns = getAllCampaigns(sheets.shCampanas);
  const userCamp = activeUser
    ? (findCampaign(campaigns, activeUser.campaign_id) || findCampaign(campaigns, DEFAULT_CAMPAIGN_ID))
    : null;
  const promptText = String(
    (userCamp && userCamp.config && userCamp.config.ia_boletas_prompt) ||
    cfg.ia_boletas_prompt ||
    DEFAULT_AI_TICKET_PROMPT
  ).trim() || DEFAULT_AI_TICKET_PROMPT;

  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(gemCfg.model) +
    ':generateContent?key=' +
    encodeURIComponent(gemCfg.apiKey);

  const payloadObj = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: promptText },
          {
            inline_data: {
              mime_type: mimeType,
              data: cleanBase64
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  var resp;
  try {
    resp = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payloadObj),
      muteHttpExceptions: true
    });
  } catch (fetchErr) {
    const msg = String(fetchErr && fetchErr.message ? fetchErr.message : fetchErr);
    if (/permission|urlfetchapp|script\.external_request/i.test(msg)) {
      return jsonResponse({
        ok: false,
        error: 'Falta autorizar el permiso de salida HTTP en Apps Script. Abre Code.gs y ejecuta una vez la función "autorizarPermisosIA".'
      });
    }
    return jsonResponse({ ok: false, error: 'Error conectando con Gemini: ' + msg });
  }

  const code = resp.getResponseCode();
  const respText = resp.getContentText();

  if (code === 429) {
    return jsonResponse({
      ok: false,
      rateLimited: true,
      error: 'Límite temporal de peticiones de Gemini alcanzado. Reintentando en unos segundos...'
    });
  }

  if (code >= 400) {
    var apiErrMsg = 'HTTP ' + code;
    try {
      const errJson = JSON.parse(respText);
      if (errJson && errJson.error && errJson.error.message) {
        apiErrMsg = errJson.error.message;
      }
    } catch (e) {}
    return jsonResponse({ ok: false, error: 'Error de Gemini (' + code + '): ' + apiErrMsg });
  }

  var parsedResp;
  try {
    parsedResp = JSON.parse(respText);
  } catch (e) {
    return jsonResponse({ ok: false, error: 'Respuesta inválida de Gemini.' });
  }

  const parts = (parsedResp && parsedResp.candidates && parsedResp.candidates[0] &&
    parsedResp.candidates[0].content && parsedResp.candidates[0].content.parts) || [];
  var rawModelText = '';
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] && parts[i].text) rawModelText += parts[i].text;
  }

  rawModelText = String(rawModelText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  var extracted;
  try {
    extracted = JSON.parse(rawModelText);
  } catch (e) {
    const jsonMatch = rawModelText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        extracted = JSON.parse(jsonMatch[0]);
      } catch (e2) {
        extracted = null;
      }
    }
  }

  const rawTickets = (extracted && Array.isArray(extracted.boletas))
    ? extracted.boletas
    : (Array.isArray(extracted) ? extracted : []);

  const sanitized = [];
  for (var t = 0; t < rawTickets.length; t++) {
    const item = rawTickets[t] || {};
    const rawNums = Array.isArray(item.numeros)
      ? item.numeros
      : (typeof item === 'string' ? item.split(/[\/\-|,;\s]+/) : []);

    const uniqueNums = [];
    const seenInTicket = {};
    for (var n = 0; n < rawNums.length; n++) {
      const cleaned = String(rawNums[n] || '').replace(/[^0-9?]/g, '').trim();
      if (!cleaned) continue;
      if (seenInTicket[cleaned]) continue;
      seenInTicket[cleaned] = true;
      uniqueNums.push(cleaned);
      if (uniqueNums.length >= 3) break;
    }

    if (uniqueNums.length === 0) continue;

    while (uniqueNums.length < 3) {
      uniqueNums.push('');
    }

    const allValid4 = uniqueNums.every(function (num) { return /^\d{4}$/.test(num); });
    var conf = String(item.confianza || 'alta').toLowerCase();
    if (conf !== 'alta' && conf !== 'media' && conf !== 'baja') conf = 'media';
    var nota = String(item.nota || '').trim();

    if (!allValid4) {
      conf = 'baja';
      if (!nota) nota = 'Falta completar o confirmar algún dígito de 4 cifras.';
    }

    sanitized.push({
      numeros: uniqueNums,
      confianza: conf,
      nota: nota
    });
  }

  return jsonResponse({
    ok: true,
    boletas: sanitized,
    model: gemCfg.model
  });
}

// ============================================================
// BLOQUE 2: RESPALDOS AUTOMÁTICOS Y RESTAURACIÓN POR CAMPAÑA
// ============================================================

const BACKUP_ROOT_FOLDER_NAME = 'Rifity_Backups';
const BACKUP_RETENTION_DAYS = 30;

function getOrCreateSubfolder(parent, name) {
  var iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

function getOrCreateBackupFolders() {
  var props = PropertiesService.getScriptProperties();
  var rootId = String(props.getProperty('BACKUP_ROOT_FOLDER_ID') || '').trim();
  var root = null;
  if (rootId) {
    try {
      var existing = DriveApp.getFolderById(rootId);
      if (existing && !existing.isTrashed()) root = existing;
    } catch (e) {
      root = null;
    }
  }
  if (!root) {
    var iter = DriveApp.getFoldersByName(BACKUP_ROOT_FOLDER_NAME);
    root = iter.hasNext() ? iter.next() : DriveApp.createFolder(BACKUP_ROOT_FOLDER_NAME);
    props.setProperty('BACKUP_ROOT_FOLDER_ID', root.getId());
  }
  props.setProperty('BACKUP_FOLDER_URL', root.getUrl());
  var completos = getOrCreateSubfolder(root, 'Completos');
  var porCampana = getOrCreateSubfolder(root, 'PorCampana');
  return { root: root, completos: completos, porCampana: porCampana };
}

function getAllUserConfigRows(shConfigUsuarios) {
  const lastRow = shConfigUsuarios.getLastRow();
  if (lastRow < 2) return [];
  const values = shConfigUsuarios.getRange(2, 1, lastRow - 1, CONFIG_USUARIOS_HEADERS.length).getValues();
  const list = [];
  for (var i = 0; i < values.length; i++) {
    var uid = normalizeUserId(values[i][0]);
    var clave = String(values[i][1] || '').trim();
    if (!uid || !clave) continue;
    list.push({
      rowIndex: i + 2,
      user_id: uid,
      clave: clave,
      valor: values[i][2] !== undefined && values[i][2] !== null ? String(values[i][2]) : ''
    });
  }
  return list;
}

function buildCampaignBackupSnapshotFromData(campaignObj, allUsers, allUserConfigs, allTickets, allDonations, allWinners, exportedAt) {
  const cid = normalizeUserId(campaignObj && campaignObj.campaign_id);
  const campUsers = allUsers.filter(function (u) {
    return u.rol !== 'master' && (u.campaign_id || DEFAULT_CAMPAIGN_ID) === cid;
  });
  const userSet = {};
  campUsers.forEach(function (u) { userSet[u.user_id] = true; });

  const campUserConfigs = allUserConfigs.filter(function (row) { return Boolean(userSet[row.user_id]); });
  const campTickets = allTickets.filter(function (t) { return Boolean(userSet[t.user_id]); });
  const campDonations = allDonations.filter(function (d) { return Boolean(userSet[d.user_id]); });
  const campWinners = allWinners.filter(function (w) { return (w.campaign_id || DEFAULT_CAMPAIGN_ID) === cid; });

  return {
    schema_version: 1,
    exported_at: exportedAt || Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss'),
    campaign_id: cid,
    campaign: campaignObj ? {
      campaign_id: campaignObj.campaign_id,
      nombre: campaignObj.nombre,
      institucion: campaignObj.institucion,
      estado: campaignObj.estado,
      fecha_inicio: campaignObj.fecha_inicio,
      fecha_fin: campaignObj.fecha_fin,
      dias_gracia: campaignObj.dias_gracia,
      visual_mode: campaignObj.visual_mode,
      banner_imagen_url: campaignObj.banner_imagen_url,
      ruta_titulo: campaignObj.ruta_titulo,
      hero_pill: campaignObj.hero_pill,
      config: campaignObj.config || {},
      ultima_purga: campaignObj.ultima_purga || '',
      created_at: campaignObj.created_at || ''
    } : null,
    users: campUsers.map(function (u) {
      return {
        user_id: u.user_id,
        nombre: u.nombre,
        rol: u.rol,
        password: u.password,
        activo: u.activo,
        whatsapp: u.whatsapp,
        notas: u.notas,
        created_at: u.created_at,
        campaign_id: u.campaign_id
      };
    }),
    user_configs: campUserConfigs.map(function (c) {
      return { user_id: c.user_id, clave: c.clave, valor: c.valor };
    }),
    tickets: campTickets.map(function (t) {
      return {
        numero: t.numero,
        numero2: t.numero2,
        numero3: t.numero3 || '',
        user_id: t.user_id,
        estado: t.estado,
        nombre: t.nombre,
        celular: t.celular,
        direccion: t.direccion || '',
        precio: t.precio,
        metodo_pago: t.metodo_pago,
        modalidad_pago: t.modalidad_pago,
        num_cuotas: t.num_cuotas,
        monto_pagado: t.monto_pagado,
        fecha_compromiso: t.fecha_compromiso,
        fecha_reserva: t.fecha_reserva,
        fecha_pago: t.fecha_pago,
        notas: t.notas,
        updated_at: t.updated_at
      };
    }),
    donations: campDonations.map(function (d) {
      return {
        id: d.id,
        nombre: d.nombre,
        celular: d.celular,
        monto: d.monto,
        categoria: d.categoria,
        metodo_pago: d.metodo_pago,
        estado: d.estado,
        notas: d.notas,
        created_at: d.created_at,
        user_id: d.user_id
      };
    }),
    winners: campWinners.map(function (w) {
      return {
        id: w.id,
        nombre: w.nombre,
        boleta: w.boleta,
        premio: w.premio,
        fecha_sorteo: w.fecha_sorteo,
        resena: w.resena,
        fotos: w.fotos || [],
        created_at: w.created_at,
        campaign_id: w.campaign_id
      };
    })
  };
}

function buildCampaignBackupSnapshot(sheets, campaignId) {
  const cid = normalizeUserId(campaignId) || DEFAULT_CAMPAIGN_ID;
  const campaigns = getAllCampaigns(sheets.shCampanas);
  const camp = findCampaign(campaigns, cid);
  const allUsers = getAllUsers(sheets.shUsuarios);
  const allUserConfigs = getAllUserConfigRows(sheets.shConfigUsuarios);
  const allTickets = getAllTickets(sheets.shBoletas);
  const allDonations = getAllDonations(sheets.shAportes);
  const allWinners = getAllWinners(sheets.shGanadores);
  return buildCampaignBackupSnapshotFromData(camp, allUsers, allUserConfigs, allTickets, allDonations, allWinners);
}

function purgeOldBackupFilesInFolder(folder, retentionDays) {
  var days = Math.max(1, Number(retentionDays || BACKUP_RETENTION_DAYS));
  var cutoffMs = Date.now() - (days * 24 * 60 * 60 * 1000);
  var trashed = 0;
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    if (f.getDateCreated().getTime() < cutoffMs) {
      f.setTrashed(true);
      trashed++;
    }
  }
  return trashed;
}

function ejecutarRespaldoDiario() {
  var stamp = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd_HHmmss');
  var displayNow = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, error: 'El servidor está ocupado. Intenta generar el respaldo en unos segundos.' };
  }

  var ssId = '';
  var snapshots = [];
  try {
    const sheets = inicializarHojas();
    ssId = SpreadsheetApp.getActiveSpreadsheet().getId();
    const campaigns = getAllCampaigns(sheets.shCampanas);
    const allUsers = getAllUsers(sheets.shUsuarios);
    const allUserConfigs = getAllUserConfigRows(sheets.shConfigUsuarios);
    const allTickets = getAllTickets(sheets.shBoletas);
    const allDonations = getAllDonations(sheets.shAportes);
    const allWinners = getAllWinners(sheets.shGanadores);

    campaigns.forEach(function (camp) {
      snapshots.push(buildCampaignBackupSnapshotFromData(
        camp, allUsers, allUserConfigs, allTickets, allDonations, allWinners, displayNow
      ));
    });
  } finally {
    lock.releaseLock();
  }

  const folders = getOrCreateBackupFolders();
  const fullFileName = 'Rifity_Completo_' + stamp;
  DriveApp.getFileById(ssId).makeCopy(fullFileName, folders.completos);

  snapshots.forEach(function (snap) {
    var campFolder = getOrCreateSubfolder(folders.porCampana, snap.campaign_id);
    var jsonFileName = snap.campaign_id + '_' + stamp + '.json';
    campFolder.createFile(jsonFileName, JSON.stringify(snap, null, 2), MimeType.PLAIN_TEXT);
  });

  var purgedOldFiles = purgeOldBackupFilesInFolder(folders.completos, BACKUP_RETENTION_DAYS);
  var subFolders = folders.porCampana.getFolders();
  while (subFolders.hasNext()) {
    purgedOldFiles += purgeOldBackupFilesInFolder(subFolders.next(), BACKUP_RETENTION_DAYS);
  }

  const props = PropertiesService.getScriptProperties();
  props.setProperty('LAST_BACKUP_AT', displayNow);
  props.setProperty('LAST_BACKUP_SUMMARY', snapshots.length + ' campaña(s) respaldadas');

  return {
    ok: true,
    timestamp: displayNow,
    fullFileName: fullFileName,
    campaignsBackedUp: snapshots.length,
    purgedOldFiles: purgedOldFiles,
    folderUrl: folders.root.getUrl(),
    message: 'Respaldo completado: copia completa + ' + snapshots.length + ' campaña(s) guardadas en Drive.'
  };
}

function hasBackupTriggerInstalled() {
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === 'ejecutarRespaldoDiario') return true;
    }
  } catch (e) {}
  return false;
}

function handleInstallBackupTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'ejecutarRespaldoDiario') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('ejecutarRespaldoDiario')
    .timeBased()
    .everyDays(1)
    .atHour(2)
    .create();
  return jsonResponse({
    ok: true,
    hasBackupTrigger: true,
    message: 'Respaldo automático diario activado (2:00 a. m., retención 30 días en Google Drive).'
  });
}

function handleRunBackupNow() {
  return jsonResponse(ejecutarRespaldoDiario());
}

function isFileInsideBackupRoot(file, rootFolder) {
  if (!file || !rootFolder) return false;
  var rootId = rootFolder.getId();
  var queue = [];
  var parents = file.getParents();
  while (parents.hasNext()) queue.push(parents.next());
  var hops = 0;
  while (queue.length > 0 && hops < 20) {
    var folder = queue.shift();
    hops++;
    if (folder.getId() === rootId) return true;
    var p = folder.getParents();
    while (p.hasNext()) queue.push(p.next());
  }
  return false;
}

function handleListBackups(body) {
  const folders = getOrCreateBackupFolders();
  const cid = body && body.campaign_id ? normalizeUserId(body.campaign_id) : '';
  const campaignBackups = [];

  function collectJsonFiles(folder, campLabel) {
    var files = folder.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      if (f.isTrashed()) continue;
      if (f.getName().toLowerCase().indexOf('.json') === -1) continue;
      campaignBackups.push({
        fileId: f.getId(),
        name: f.getName(),
        campaign_id: campLabel,
        created_at: Utilities.formatDate(f.getDateCreated(), 'America/Bogota', 'yyyy-MM-dd HH:mm'),
        created_ms: f.getDateCreated().getTime(),
        size: f.getSize()
      });
    }
  }

  if (cid) {
    var subIter = folders.porCampana.getFoldersByName(cid);
    if (subIter.hasNext()) collectJsonFiles(subIter.next(), cid);
  } else {
    var allSubs = folders.porCampana.getFolders();
    while (allSubs.hasNext()) {
      var sub = allSubs.next();
      collectJsonFiles(sub, sub.getName());
    }
  }

  campaignBackups.sort(function (a, b) { return b.created_ms - a.created_ms; });

  const fullBackups = [];
  var fullFiles = folders.completos.getFiles();
  while (fullFiles.hasNext()) {
    var ff = fullFiles.next();
    if (ff.isTrashed()) continue;
    fullBackups.push({
      fileId: ff.getId(),
      name: ff.getName(),
      created_at: Utilities.formatDate(ff.getDateCreated(), 'America/Bogota', 'yyyy-MM-dd HH:mm'),
      created_ms: ff.getDateCreated().getTime()
    });
  }
  fullBackups.sort(function (a, b) { return b.created_ms - a.created_ms; });

  const props = PropertiesService.getScriptProperties();
  return jsonResponse({
    ok: true,
    hasBackupTrigger: hasBackupTriggerInstalled(),
    lastBackupAt: props.getProperty('LAST_BACKUP_AT') || '',
    folderUrl: folders.root.getUrl(),
    campaignBackups: campaignBackups.slice(0, 30),
    fullBackups: fullBackups.slice(0, 10)
  });
}

function handleExportCampaignBackup(sheets, body) {
  const fileId = String((body && body.fileId) || '').trim();
  if (fileId) {
    const folders = getOrCreateBackupFolders();
    const file = DriveApp.getFileById(fileId);
    if (!isFileInsideBackupRoot(file, folders.root)) {
      return jsonResponse({ ok: false, error: 'Archivo fuera de la carpeta de respaldos.' });
    }
    return jsonResponse({
      ok: true,
      fileName: file.getName(),
      jsonText: file.getBlob().getDataAsString('UTF-8')
    });
  }

  const cid = normalizeUserId(body && body.campaign_id) || DEFAULT_CAMPAIGN_ID;
  const snap = buildCampaignBackupSnapshot(sheets, cid);
  if (!snap.campaign) {
    return jsonResponse({ ok: false, error: 'Campaña no encontrada: ' + cid });
  }
  const stamp = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd_HHmm');
  return jsonResponse({
    ok: true,
    fileName: cid + '_backup_' + stamp + '.json',
    jsonText: JSON.stringify(snap, null, 2)
  });
}

function deleteRowsDescending(sheet, rowIndices) {
  rowIndices.sort(function (a, b) { return b - a; });
  for (var i = 0; i < rowIndices.length; i++) {
    sheet.deleteRow(rowIndices[i]);
  }
}

function appendTicketRowsBatch(shBoletas, ticketRows) {
  if (!ticketRows || ticketRows.length === 0) return;
  const startRow = shBoletas.getLastRow() + 1;
  shBoletas.getRange(startRow, 1, ticketRows.length, 1).setNumberFormat('@');
  shBoletas.getRange(startRow, 15, ticketRows.length, 1).setNumberFormat('@');
  shBoletas.getRange(startRow, 17, ticketRows.length, 1).setNumberFormat('@');
  shBoletas.getRange(startRow, 1, ticketRows.length, BOLETAS_HEADERS.length).setValues(ticketRows);
}

function handleRestoreCampaignBackup(sheets, body) {
  var rawJson = String((body && body.backupJson) || '').trim();
  const fileId = String((body && body.fileId) || '').trim();
  const folders = getOrCreateBackupFolders();

  if (fileId) {
    var driveFile;
    try {
      driveFile = DriveApp.getFileById(fileId);
    } catch (e) {
      return jsonResponse({ ok: false, error: 'No se pudo abrir el archivo de respaldo en Drive.' });
    }
    if (!isFileInsideBackupRoot(driveFile, folders.root)) {
      return jsonResponse({ ok: false, error: 'Archivo no pertenece a la carpeta de respaldos.' });
    }
    rawJson = driveFile.getBlob().getDataAsString('UTF-8');
  }

  if (!rawJson) {
    return jsonResponse({ ok: false, error: 'Selecciona un respaldo de Drive o sube un archivo .json válido.' });
  }

  var snap;
  try {
    snap = JSON.parse(rawJson);
  } catch (e) {
    return jsonResponse({ ok: false, error: 'El archivo JSON de respaldo está dañado o no tiene formato válido.' });
  }

  if (!snap || !snap.schema_version || !snap.campaign_id || !Array.isArray(snap.tickets) || !Array.isArray(snap.donations)) {
    return jsonResponse({ ok: false, error: 'El respaldo JSON no corresponde a una estructura válida de Rifity.' });
  }

  const cid = normalizeUserId(snap.campaign_id);
  const targetUid = body && body.target_user_id ? normalizeUserId(body.target_user_id) : '';
  if (targetUid === SUPER_ADMIN_ID) {
    return jsonResponse({ ok: false, error: 'No se puede restaurar sobre el Super Administrador.' });
  }

  // Respaldo preventivo automático antes de sobrescribir nada
  var preRestoreFile = '';
  try {
    var preSnap = buildCampaignBackupSnapshot(sheets, cid);
    var stamp = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd_HHmmss');
    var campFolder = getOrCreateSubfolder(folders.porCampana, cid);
    preRestoreFile = 'PRE_RESTORE_' + cid + '_' + stamp + '.json';
    campFolder.createFile(preRestoreFile, JSON.stringify(preSnap, null, 2), MimeType.PLAIN_TEXT);
  } catch (preErr) {
    return jsonResponse({ ok: false, error: 'No se pudo crear el respaldo preventivo previo a restaurar: ' + preErr.message });
  }

  return withScriptLock(function () {
    const snapUsers = Array.isArray(snap.users) ? snap.users : [];
    const snapUserConfigs = Array.isArray(snap.user_configs) ? snap.user_configs : [];
    const snapTickets = snap.tickets;
    const snapDonations = snap.donations;
    const snapWinners = Array.isArray(snap.winners) ? snap.winners : [];
    const now = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');

    if (targetUid) {
      const hasUserInSnap = snapUsers.some(function (u) { return normalizeUserId(u.user_id) === targetUid; }) ||
        snapTickets.some(function (t) { return normalizeUserId(t.user_id) === targetUid; }) ||
        snapDonations.some(function (d) { return normalizeUserId(d.user_id) === targetUid; });
      if (!hasUserInSnap) {
        return jsonResponse({ ok: false, error: 'El usuario "' + targetUid + '" no existe en el respaldo seleccionado.' });
      }

      const curUsers = getAllUsers(sheets.shUsuarios);
      if (!findUser(curUsers, targetUid)) {
        const uSnap = snapUsers.filter(function (u) { return normalizeUserId(u.user_id) === targetUid; })[0];
        if (uSnap) {
          sheets.shUsuarios.appendRow([
            targetUid,
            String(uSnap.nombre || targetUid),
            String(uSnap.rol || 'estudiante'),
            hashUserPassword(String(uSnap.password || generateTempPassword(10)), targetUid),
            String(uSnap.activo || 'true'),
            String(uSnap.whatsapp || ''),
            String(uSnap.notas || ''),
            String(uSnap.created_at || now),
            cid
          ]);
        }
      }

      deleteRowsDescending(
        sheets.shConfigUsuarios,
        getAllUserConfigRows(sheets.shConfigUsuarios)
          .filter(function (r) { return r.user_id === targetUid; })
          .map(function (r) { return r.rowIndex; })
      );
      const cfgRows = snapUserConfigs
        .filter(function (c) { return normalizeUserId(c.user_id) === targetUid; })
        .map(function (c) { return [targetUid, String(c.clave || ''), String(c.valor || '')]; });
      if (cfgRows.length > 0) {
        sheets.shConfigUsuarios.getRange(sheets.shConfigUsuarios.getLastRow() + 1, 1, cfgRows.length, CONFIG_USUARIOS_HEADERS.length).setValues(cfgRows);
      }

      deleteRowsDescending(
        sheets.shBoletas,
        getAllTickets(sheets.shBoletas, targetUid).map(function (t) { return t.rowIndex; })
      );
      const tRows = snapTickets
        .filter(function (t) { return normalizeUserId(t.user_id) === targetUid; })
        .map(function (t) {
          return [
            String(t.numero || ''),
            String(t.estado || 'disponible'),
            String(t.nombre || ''),
            String(t.celular || ''),
            Number(t.precio || 0),
            String(t.metodo_pago || ''),
            String(t.modalidad_pago || ''),
            String(t.num_cuotas || ''),
            Number(t.monto_pagado || 0),
            String(t.fecha_compromiso || ''),
            String(t.fecha_reserva || ''),
            String(t.fecha_pago || ''),
            String(t.notas || ''),
            String(t.updated_at || now),
            String(t.numero2 || ''),
            targetUid,
            String(t.numero3 || ''),
            String(t.direccion || '')
          ];
        });
      appendTicketRowsBatch(sheets.shBoletas, tRows);

      deleteRowsDescending(
        sheets.shAportes,
        getAllDonations(sheets.shAportes, targetUid).map(function (d) { return d.rowIndex; })
      );
      const dRows = snapDonations
        .filter(function (d) { return normalizeUserId(d.user_id) === targetUid; })
        .map(function (d) {
          return [
            String(d.id || ''),
            String(d.nombre || ''),
            String(d.celular || ''),
            Number(d.monto || 0),
            String(d.categoria || 'Aporte Libre'),
            String(d.metodo_pago || 'Nequi'),
            String(d.estado || 'pendiente'),
            String(d.notas || ''),
            String(d.created_at || now),
            targetUid
          ];
        });
      if (dRows.length > 0) {
        sheets.shAportes.getRange(sheets.shAportes.getLastRow() + 1, 1, dRows.length, APORTES_HEADERS.length).setValues(dRows);
      }

      return jsonResponse({
        ok: true,
        preRestoreFile: preRestoreFile,
        restored: { users: 1, tickets: tRows.length, donations: dRows.length, winners: 0 },
        message: 'Usuario "' + targetUid + '" restaurado (' + tRows.length + ' boletas, ' + dRows.length + ' aportes). Respaldo previo: ' + preRestoreFile
      });
    }

    // Restauración completa de la campaña
    if (snap.campaign) {
      const sc = snap.campaign;
      const curCampaigns = getAllCampaigns(sheets.shCampanas);
      const existingCamp = findCampaign(curCampaigns, cid);
      const campRow = [
        cid,
        String(sc.nombre || cid),
        String(sc.institucion || ''),
        String(sc.estado || 'activa'),
        String(sc.fecha_inicio || ''),
        String(sc.fecha_fin || ''),
        sc.dias_gracia !== undefined ? Number(sc.dias_gracia) : PURGE_GRACE_DAYS,
        String(sc.visual_mode || 'mapa'),
        String(sc.banner_imagen_url || ''),
        String(sc.ruta_titulo || ''),
        String(sc.hero_pill || ''),
        JSON.stringify(sc.config || {}),
        String(sc.ultima_purga || ''),
        String(sc.created_at || now)
      ];
      if (existingCamp) {
        sheets.shCampanas.getRange(existingCamp.rowIndex, 1, 1, CAMPANAS_HEADERS.length).setValues([campRow]);
      } else {
        sheets.shCampanas.appendRow(campRow);
      }
    }

    const curUsersAll = getAllUsers(sheets.shUsuarios);
    const affectedUsers = {};
    const curUserRowsToDelete = [];
    curUsersAll.forEach(function (u) {
      if (u.rol !== 'master' && (u.campaign_id || DEFAULT_CAMPAIGN_ID) === cid) {
        affectedUsers[u.user_id] = true;
        curUserRowsToDelete.push(u.rowIndex);
      }
    });
    snapUsers.forEach(function (u) {
      var suid = normalizeUserId(u.user_id);
      if (suid && suid !== SUPER_ADMIN_ID && String(u.rol || '').toLowerCase() !== 'master') {
        affectedUsers[suid] = true;
      }
    });

    // Evitar colisión si un user_id del respaldo existía previamente
    curUsersAll.forEach(function (u) {
      if (affectedUsers[u.user_id] && curUserRowsToDelete.indexOf(u.rowIndex) === -1 && u.rol !== 'master') {
        curUserRowsToDelete.push(u.rowIndex);
      }
    });
    deleteRowsDescending(sheets.shUsuarios, curUserRowsToDelete);

    const userRows = snapUsers
      .filter(function (u) {
        var suid = normalizeUserId(u.user_id);
        return suid && suid !== SUPER_ADMIN_ID && String(u.rol || '').toLowerCase() !== 'master';
      })
      .map(function (u) {
        return [
          normalizeUserId(u.user_id),
          String(u.nombre || ''),
          String(u.rol || 'estudiante'),
          hashUserPassword(String(u.password || generateTempPassword(10)), normalizeUserId(u.user_id)),
          String(u.activo || 'true'),
          String(u.whatsapp || ''),
          String(u.notas || ''),
          String(u.created_at || now),
          cid
        ];
      });
    if (userRows.length > 0) {
      sheets.shUsuarios.getRange(sheets.shUsuarios.getLastRow() + 1, 1, userRows.length, USUARIOS_HEADERS.length).setValues(userRows);
    }

    deleteRowsDescending(
      sheets.shConfigUsuarios,
      getAllUserConfigRows(sheets.shConfigUsuarios)
        .filter(function (r) { return Boolean(affectedUsers[r.user_id]); })
        .map(function (r) { return r.rowIndex; })
    );
    const cfgRowsAll = snapUserConfigs
      .filter(function (c) { return Boolean(affectedUsers[normalizeUserId(c.user_id)]); })
      .map(function (c) { return [normalizeUserId(c.user_id), String(c.clave || ''), String(c.valor || '')]; });
    if (cfgRowsAll.length > 0) {
      sheets.shConfigUsuarios.getRange(sheets.shConfigUsuarios.getLastRow() + 1, 1, cfgRowsAll.length, CONFIG_USUARIOS_HEADERS.length).setValues(cfgRowsAll);
    }

    deleteRowsDescending(
      sheets.shBoletas,
      getAllTickets(sheets.shBoletas)
        .filter(function (t) { return Boolean(affectedUsers[t.user_id]); })
        .map(function (t) { return t.rowIndex; })
    );
    const ticketRowsAll = snapTickets
      .filter(function (t) { return Boolean(affectedUsers[normalizeUserId(t.user_id)]); })
      .map(function (t) {
        return [
          String(t.numero || ''),
          String(t.estado || 'disponible'),
          String(t.nombre || ''),
          String(t.celular || ''),
          Number(t.precio || 0),
          String(t.metodo_pago || ''),
          String(t.modalidad_pago || ''),
          String(t.num_cuotas || ''),
          Number(t.monto_pagado || 0),
          String(t.fecha_compromiso || ''),
          String(t.fecha_reserva || ''),
          String(t.fecha_pago || ''),
          String(t.notas || ''),
          String(t.updated_at || now),
          String(t.numero2 || ''),
          normalizeUserId(t.user_id),
          String(t.numero3 || ''),
          String(t.direccion || '')
        ];
      });
    appendTicketRowsBatch(sheets.shBoletas, ticketRowsAll);

    deleteRowsDescending(
      sheets.shAportes,
      getAllDonations(sheets.shAportes)
        .filter(function (d) { return Boolean(affectedUsers[d.user_id]); })
        .map(function (d) { return d.rowIndex; })
    );
    const donationRowsAll = snapDonations
      .filter(function (d) { return Boolean(affectedUsers[normalizeUserId(d.user_id)]); })
      .map(function (d) {
        return [
          String(d.id || ''),
          String(d.nombre || ''),
          String(d.celular || ''),
          Number(d.monto || 0),
          String(d.categoria || 'Aporte Libre'),
          String(d.metodo_pago || 'Nequi'),
          String(d.estado || 'pendiente'),
          String(d.notas || ''),
          String(d.created_at || now),
          normalizeUserId(d.user_id)
        ];
      });
    if (donationRowsAll.length > 0) {
      sheets.shAportes.getRange(sheets.shAportes.getLastRow() + 1, 1, donationRowsAll.length, APORTES_HEADERS.length).setValues(donationRowsAll);
    }

    deleteRowsDescending(
      sheets.shGanadores,
      getAllWinners(sheets.shGanadores, cid).map(function (w) { return w.rowIndex; })
    );
    const winnerRowsAll = snapWinners.map(function (w) {
      return [
        String(w.id || ''),
        String(w.nombre || ''),
        String(w.boleta || ''),
        String(w.premio || ''),
        String(w.fecha_sorteo || ''),
        String(w.resena || ''),
        JSON.stringify(Array.isArray(w.fotos) ? w.fotos : []),
        String(w.created_at || now),
        cid
      ];
    });
    if (winnerRowsAll.length > 0) {
      sheets.shGanadores.getRange(sheets.shGanadores.getLastRow() + 1, 1, winnerRowsAll.length, GANADORES_HEADERS.length).setValues(winnerRowsAll);
    }

    return jsonResponse({
      ok: true,
      preRestoreFile: preRestoreFile,
      restored: {
        users: userRows.length,
        tickets: ticketRowsAll.length,
        donations: donationRowsAll.length,
        winners: winnerRowsAll.length
      },
      message: 'Campaña "' + cid + '" restaurada (' + userRows.length + ' usuarios, ' + ticketRowsAll.length + ' boletas, ' + donationRowsAll.length + ' aportes). Respaldo previo: ' + preRestoreFile
    });
  }, 25000);
}

/**
 * Genera el informe general de una campaña y el detalle por estudiante
 * con compradores enmascarados (2 primeras letras + ***, celular *** + últimos 2 dígitos).
 */
function handleGetCampaignReport(sheets, masterCfg, body, activeUser) {
  const isProf = activeUser && activeUser.rol === 'profesor';
  const targetCid = isProf
    ? (normalizeUserId(activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID)
    : (normalizeUserId(body && body.campaign_id) || DEFAULT_CAMPAIGN_ID);

  const campaigns = getAllCampaigns(sheets.shCampanas);
  const camp = findCampaign(campaigns, targetCid);
  if (!camp) {
    return jsonResponse({ ok: false, error: 'Campaña no encontrada: ' + targetCid });
  }

  const allUsers = getAllUsers(sheets.shUsuarios);
  const allTickets = getAllTickets(sheets.shBoletas);
  const allDonations = getAllDonations(sheets.shAportes);
  const allUserConfigs = getAllUserConfigRows(sheets.shConfigUsuarios);

  const overridesByUser = {};
  allUserConfigs.forEach(function (row) {
    if (!overridesByUser[row.user_id]) overridesByUser[row.user_id] = {};
    overridesByUser[row.user_id][row.clave] = row.valor;
  });

  const ticketsByUser = {};
  allTickets.forEach(function (t) {
    var uid = t.user_id || LEGACY_MASTER_ID;
    if (!ticketsByUser[uid]) ticketsByUser[uid] = [];
    ticketsByUser[uid].push(t);
  });

  const donationsByUser = {};
  allDonations.forEach(function (d) {
    var uid = d.user_id || LEGACY_MASTER_ID;
    if (!donationsByUser[uid]) donationsByUser[uid] = [];
    donationsByUser[uid].push(d);
  });

  const sellers = allUsers.filter(function (u) {
    return u.rol !== 'master' && u.rol !== 'profesor' && (u.campaign_id || DEFAULT_CAMPAIGN_ID) === targetCid;
  });

  sellers.sort(function (a, b) {
    return String(a.nombre || a.user_id).localeCompare(String(b.nombre || b.user_id), 'es');
  });

  const students = [];
  const campReqs = parseCampaignRequirements(camp.config && camp.config.requisitos_json);
  const todayYmd = getBogotaTodayYmd();
  var sumTotalBoletas = 0;
  var sumVendidas = 0;
  var sumReservadas = 0;
  var sumDisponibles = 0;
  var sumRecaudadoBoletas = 0;
  var sumRecaudadoAportes = 0;
  var sumTotalRecaudado = 0;
  var sumPendientePorCobrar = 0;
  var sumMetaTotal = 0;
  var activeSellersCount = 0;
  var activePctSum = 0;

  sellers.forEach(function (u) {
    var uTickets = (ticketsByUser[u.user_id] || []).slice();
    uTickets.sort(function (a, b) {
      var sa = String(a.numero || '').trim();
      var sb = String(b.numero || '').trim();
      if (/^\d+$/.test(sa) && /^\d+$/.test(sb)) {
        return Number(sa) - Number(sb);
      }
      return sa.localeCompare(sb, 'es');
    });

    var uDonations = donationsByUser[u.user_id] || [];
    var uOverrides = overridesByUser[u.user_id] || {};
    var uCfg = buildConfigForUser(sheets, masterCfg, u, camp, uOverrides);
    var st = computeStats(uTickets, uDonations, uCfg);
    var uReqState = parseStudentRequirementsState(uOverrides.requisitos_estado_json);
    var reqStats = computeRequirementsProgress(campReqs, uReqState, todayYmd);
    var precioBase = Number(uCfg.precio_boleta || 50000);
    var isActivo = u.activo === 'true';

    var maskedTickets = uTickets.map(function (t) {
      var occupied = t.estado === 'vendida' || t.estado === 'reservada';
      var precio = Number(t.precio || 0) > 0 ? Number(t.precio) : precioBase;
      var pagado = Number(t.monto_pagado || 0);
      if (t.estado === 'vendida' && pagado === 0) pagado = precio;
      var saldo = (t.estado === 'reservada' || (t.estado === 'vendida' && pagado < precio))
        ? Math.max(0, precio - pagado)
        : 0;
      return {
        numero: t.numero,
        numero2: t.numero2 || '',
        numero3: t.numero3 || '',
        estado: t.estado || 'disponible',
        comprador_mask: occupied ? maskName(t.nombre) : '—',
        celular_mask: occupied ? maskPhone(t.celular) : '—',
        precio: precio,
        monto_pagado: pagado,
        saldo: saldo,
        metodo_pago: occupied ? (t.metodo_pago || '') : '',
        fecha: occupied ? (t.fecha_pago || t.fecha_reserva || '') : ''
      };
    });

    sumTotalBoletas += Number(st.totalBoletas || 0);
    sumVendidas += Number(st.vendidas || 0);
    sumReservadas += Number(st.reservadas || 0);
    sumDisponibles += Number(st.disponibles || 0);
    sumRecaudadoBoletas += Number(st.recaudadoBoletas || 0);
    sumRecaudadoAportes += Number(st.recaudadoAportes || 0);
    sumTotalRecaudado += Number(st.totalRecaudado || 0);
    sumPendientePorCobrar += Number(st.pendientePorCobrar || 0);
    sumMetaTotal += Number(st.metaDinero || 0);

    if (isActivo) {
      activeSellersCount++;
      activePctSum += Math.min(100, Math.max(0, Number(st.porcentajeAvance || 0)));
    }

    students.push({
      user_id: u.user_id,
      nombre: u.nombre || u.user_id,
      rol: u.rol,
      activo: isActivo,
      totalBoletas: st.totalBoletas,
      vendidas: st.vendidas,
      reservadas: st.reservadas,
      disponibles: st.disponibles,
      porcentajeAvance: st.porcentajeAvance,
      recaudadoBoletas: st.recaudadoBoletas,
      recaudadoAportes: st.recaudadoAportes,
      recaudadoTotal: st.totalRecaudado,
      metaDinero: st.metaDinero,
      pendientePorCobrar: st.pendientePorCobrar,
      aportesConfirmados: st.aportesConfirmados,
      requisitosTotal: reqStats.total,
      requisitosCumplidos: reqStats.completados,
      requisitosVencidos: reqStats.vencidos,
      requisitosPct: reqStats.porcentaje,
      tickets: maskedTickets
    });
  });

  var promedioCumplimiento = activeSellersCount > 0
    ? Math.round((activePctSum / activeSellersCount) * 10) / 10
    : 0;
  var porcentajeGlobalMeta = sumMetaTotal > 0
    ? Math.min(100, Math.round((sumTotalRecaudado / sumMetaTotal) * 1000) / 10)
    : 0;

  return jsonResponse({
    ok: true,
    report: {
      generated_at: Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm'),
      generated_by: activeUser.nombre || activeUser.user_id,
      campaign: {
        campaign_id: camp.campaign_id,
        nombre: camp.nombre,
        institucion: camp.institucion || '',
        tipo_campana: camp.tipo_campana || 'universidad',
        estado: camp.effective_estado || camp.estado || 'activa',
        fecha_inicio: camp.fecha_inicio || '',
        fecha_fin: camp.fecha_fin || ''
      },
      summary: {
        totalVendedores: students.length,
        vendedoresActivos: activeSellersCount,
        totalBoletas: sumTotalBoletas,
        vendidas: sumVendidas,
        reservadas: sumReservadas,
        disponibles: sumDisponibles,
        recaudadoBoletas: sumRecaudadoBoletas,
        recaudadoAportes: sumRecaudadoAportes,
        totalRecaudado: sumTotalRecaudado,
        pendientePorCobrar: sumPendientePorCobrar,
        metaTotal: sumMetaTotal,
        promedioCumplimiento: promedioCumplimiento,
        porcentajeGlobalMeta: porcentajeGlobalMeta,
        requisitosTotal: campReqs.length
      },
      students: students
    }
  });
}

function handleSaveCampaignRequirements(sheets, body, activeUser) {
  const isMaster = activeUser && activeUser.rol === 'master';
  const cid = isMaster
    ? (normalizeUserId(body && body.campaign_id) || DEFAULT_CAMPAIGN_ID)
    : ((activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID);
  const cleanList = parseCampaignRequirements(body && body.requirements);

  return withScriptLock(function () {
    const campaigns = getAllCampaigns(sheets.shCampanas);
    const existing = findCampaign(campaigns, cid);
    if (!existing) {
      return jsonResponse({ ok: false, error: 'Campaña no encontrada: ' + cid });
    }
    const mergedCfg = Object.assign({}, existing.config || {});
    mergedCfg.requisitos_json = JSON.stringify(cleanList);
    sheets.shCampanas.getRange(existing.rowIndex, 12).setValue(JSON.stringify(mergedCfg));
    return jsonResponse({
      ok: true,
      campaign_id: existing.campaign_id,
      requirements: cleanList,
      message: 'Requisitos de movilidad guardados correctamente.'
    });
  }, 25000);
}

function handleSaveStudentRequirement(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : '';
  const cid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
  const reqId = String((body && body.req_id) || '').trim();
  if (!uid || !reqId) {
    return jsonResponse({ ok: false, error: 'Identificador de requisito requerido.' });
  }

  const campaigns = getAllCampaigns(sheets.shCampanas);
  const camp = findCampaign(campaigns, cid);
  const reqs = parseCampaignRequirements(camp && camp.config && camp.config.requisitos_json);
  var reqDef = null;
  for (var i = 0; i < reqs.length; i++) {
    if (reqs[i].id === reqId) {
      reqDef = reqs[i];
      break;
    }
  }
  if (!reqDef) {
    return jsonResponse({ ok: false, error: 'El requisito seleccionado ya no existe en la campaña.' });
  }

  return withScriptLock(function () {
    const overrides = getUserConfigOverrides(sheets.shConfigUsuarios, uid);
    const stateMap = parseStudentRequirementsState(overrides.requisitos_estado_json);
    const prev = stateMap[reqId] || {};

    const prevFotoUrl = String(prev.foto_url || '').trim();
    // Solo permitir conservar la evidencia actual o limpiarla (''); nuevas fotos deben subir por uploadRequirementPhoto
    const fotoUrl = (body && body.foto_url === '')
      ? ''
      : prevFotoUrl;

    const cumplido = (body && body.cumplido !== undefined)
      ? Boolean(body.cumplido === true || String(body.cumplido).toLowerCase() === 'true')
      : Boolean(prev.cumplido);

    if (reqDef.requiere_foto && cumplido && !fotoUrl) {
      return jsonResponse({
        ok: false,
        error: 'Este requisito requiere adjuntar una foto de evidencia antes de marcarlo como cumplido.'
      });
    }

    if (prevFotoUrl && !fotoUrl) {
      trashPrivateRequirementFile(prevFotoUrl);
    }

    const nextNota = (body && body.nota !== undefined)
      ? String(body.nota || '').trim().slice(0, 300)
      : String(prev.nota || '').trim();

    const todayYmd = getBogotaTodayYmd();
    stateMap[reqId] = {
      cumplido: cumplido,
      foto_url: fotoUrl,
      fecha_cumplimiento: cumplido ? (prev.fecha_cumplimiento || todayYmd) : '',
      nota: nextNota,
      observacion_profesor: cumplido ? '' : String(prev.observacion_profesor || '').trim()
    };

    saveUserConfigOverrides(sheets.shConfigUsuarios, uid, {
      requisitos_estado_json: JSON.stringify(stateMap)
    });

    return jsonResponse({
      ok: true,
      req_id: reqId,
      itemState: stateMap[reqId],
      myRequirementsState: stateMap,
      message: cumplido ? ('Requisito "' + reqDef.nombre + '" marcado como cumplido.') : 'Requisito actualizado.'
    });
  }, 25000);
}

function handleUploadRequirementPhoto(sheets, body, activeUser) {
  const uid = activeUser ? activeUser.user_id : '';
  const cid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
  const reqId = String((body && body.req_id) || '').trim();
  const base64Data = String((body && body.base64Data) || '').trim();

  if (!uid || !reqId) {
    return jsonResponse({ ok: false, error: 'Identificador de requisito requerido.' });
  }
  if (!base64Data) {
    return jsonResponse({ ok: false, error: 'No se recibió la fotografía de evidencia.' });
  }

  const campaigns = getAllCampaigns(sheets.shCampanas);
  const camp = findCampaign(campaigns, cid);
  const reqs = parseCampaignRequirements(camp && camp.config && camp.config.requisitos_json);
  var reqDef = null;
  for (var i = 0; i < reqs.length; i++) {
    if (reqs[i].id === reqId) {
      reqDef = reqs[i];
      break;
    }
  }
  if (!reqDef) {
    return jsonResponse({ ok: false, error: 'El requisito seleccionado ya no existe en la campaña.' });
  }

  const mimeType = String(body.mimeType || 'image/jpeg').trim() || 'image/jpeg';
  const fileName = String(body.fileName || (uid + '-' + reqId + '-' + new Date().getTime() + '.jpg'));
  const url = saveDriveRequirementPhoto(base64Data, mimeType, fileName, cid, uid);

  return withScriptLock(function () {
    const overrides = getUserConfigOverrides(sheets.shConfigUsuarios, uid);
    const stateMap = parseStudentRequirementsState(overrides.requisitos_estado_json);
    const prev = stateMap[reqId] || {};
    const prevFotoUrl = String(prev.foto_url || '').trim();
    const autoCheck = body.autoCheck !== false && String(body.autoCheck).toLowerCase() !== 'false';
    const nextCumplido = autoCheck ? true : Boolean(prev.cumplido);
    const todayYmd = getBogotaTodayYmd();

    stateMap[reqId] = {
      cumplido: nextCumplido,
      foto_url: url,
      fecha_cumplimiento: nextCumplido ? (prev.fecha_cumplimiento || todayYmd) : '',
      nota: String(prev.nota || '').trim(),
      observacion_profesor: nextCumplido ? '' : String(prev.observacion_profesor || '').trim()
    };

    saveUserConfigOverrides(sheets.shConfigUsuarios, uid, {
      requisitos_estado_json: JSON.stringify(stateMap)
    });

    if (prevFotoUrl && prevFotoUrl !== url) {
      trashPrivateRequirementFile(prevFotoUrl);
    }

    return jsonResponse({
      ok: true,
      req_id: reqId,
      url: url,
      itemState: stateMap[reqId],
      myRequirementsState: stateMap,
      message: 'Foto de evidencia guardada en bóveda privada.'
    });
  }, 25000);
}

function handleGetRequirementPhoto(sheets, body, activeUser) {
  const isMaster = activeUser && activeUser.rol === 'master';
  const isProfessor = activeUser && activeUser.rol === 'profesor';
  const isStudent = activeUser && activeUser.rol === 'estudiante';
  const reqId = String((body && body.req_id) || '').trim();

  if (!reqId) {
    return jsonResponse({ ok: false, error: 'Identificador de requisito requerido.' });
  }

  const requestedUid = normalizeUserId((body && body.student_user_id) || '');
  const targetUid = isStudent ? activeUser.user_id : (requestedUid || activeUser.user_id);
  if (isStudent && requestedUid && requestedUid !== activeUser.user_id) {
    return jsonResponse({ ok: false, error: 'No tienes permiso para acceder a evidencias de otro estudiante.' });
  }

  const users = getAllUsers(sheets.shUsuarios);
  const targetUser = findUser(users, targetUid);
  if (!targetUser) {
    return jsonResponse({ ok: false, error: 'Estudiante no encontrado.' });
  }

  if (isProfessor) {
    const profCid = normalizeUserId(activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
    if ((targetUser.campaign_id || DEFAULT_CAMPAIGN_ID) !== profCid) {
      return jsonResponse({ ok: false, error: 'No tienes permiso para consultar documentos de otra campaña.' });
    }
  } else if (!isMaster && !isStudent) {
    return jsonResponse({ ok: false, error: 'Acceso denegado.' });
  }

  const overrides = getUserConfigOverrides(sheets.shConfigUsuarios, targetUid);
  const stateMap = parseStudentRequirementsState(overrides.requisitos_estado_json);
  const item = stateMap[reqId];
  if (!item || !item.foto_url) {
    return jsonResponse({ ok: false, error: 'Este requisito no tiene fotografía adjunta.' });
  }

  const rawRef = String(item.foto_url || '').trim();
  if (rawRef.indexOf('data:image/') === 0) {
    return jsonResponse({ ok: true, dataUrl: rawRef });
  }

  const fileId = extractRequirementDriveFileId(rawRef);
  if (!fileId) {
    return jsonResponse({ ok: false, error: 'Referencia de evidencia no válida.' });
  }

  try {
    const file = DriveApp.getFileById(fileId);
    if (!file || file.isTrashed()) {
      return jsonResponse({ ok: false, error: 'El archivo de evidencia ya no existe en Google Drive.' });
    }
    const reqRoot = getOrCreatePrivateRequirementsRoot();
    const assetsRoot = getOrCreateAssetsFolder();
    const inReqVault = isFileInsideBackupRoot(file, reqRoot);
    const inLegacyAssets = !inReqVault && isFileInsideBackupRoot(file, assetsRoot);
    if (!inReqVault && !inLegacyAssets) {
      return jsonResponse({ ok: false, error: 'Archivo fuera de la bóveda de requisitos autorizada.' });
    }
    if (inLegacyAssets) {
      try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
    }

    const blob = file.getBlob();
    const mime = String(blob.getContentType() || 'image/jpeg').toLowerCase();
    if (mime.indexOf('image/') !== 0) {
      return jsonResponse({ ok: false, error: 'El archivo almacenado no es una imagen válida.' });
    }
    const b64 = Utilities.base64Encode(blob.getBytes());
    return jsonResponse({
      ok: true,
      req_id: reqId,
      student_user_id: targetUid,
      dataUrl: 'data:' + mime + ';base64,' + b64
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: 'No se pudo cargar la evidencia privada: ' + err.message });
  }
}

function handleReviewStudentRequirement(sheets, body, activeUser) {
  const isMaster = activeUser && activeUser.rol === 'master';
  const profCid = (activeUser && activeUser.campaign_id) || DEFAULT_CAMPAIGN_ID;
  const studentUid = normalizeUserId(body && body.student_user_id);
  const reqId = String((body && body.req_id) || '').trim();
  const accion = String((body && body.accion) || 'observar').trim().toLowerCase();

  if (!studentUid || !reqId) {
    return jsonResponse({ ok: false, error: 'Estudiante y requisito son obligatorios.' });
  }
  if (accion !== 'observar' && accion !== 'limpiar') {
    return jsonResponse({ ok: false, error: 'Acción de revisión inválida.' });
  }

  return withScriptLock(function () {
    const users = getAllUsers(sheets.shUsuarios);
    const student = findUser(users, studentUid);
    if (!student || student.rol !== 'estudiante') {
      return jsonResponse({ ok: false, error: 'Estudiante no encontrado.' });
    }
    if (!isMaster && (student.campaign_id || DEFAULT_CAMPAIGN_ID) !== profCid) {
      return jsonResponse({ ok: false, error: 'No tienes permiso para revisar estudiantes de otra campaña.' });
    }

    const overrides = getUserConfigOverrides(sheets.shConfigUsuarios, studentUid);
    const stateMap = parseStudentRequirementsState(overrides.requisitos_estado_json);
    const prev = stateMap[reqId] || {};

    if (accion === 'observar') {
      var obs = String((body && body.observacion) || '').trim().slice(0, 300);
      if (!obs) obs = 'Por favor revisa y vuelve a cargar este requisito.';
      stateMap[reqId] = {
        cumplido: false,
        foto_url: String(prev.foto_url || '').trim(),
        fecha_cumplimiento: '',
        nota: String(prev.nota || '').trim(),
        observacion_profesor: obs
      };
    } else {
      stateMap[reqId] = {
        cumplido: Boolean(prev.cumplido),
        foto_url: String(prev.foto_url || '').trim(),
        fecha_cumplimiento: String(prev.fecha_cumplimiento || '').trim(),
        nota: String(prev.nota || '').trim(),
        observacion_profesor: ''
      };
    }

    saveUserConfigOverrides(sheets.shConfigUsuarios, studentUid, {
      requisitos_estado_json: JSON.stringify(stateMap)
    });

    return jsonResponse({
      ok: true,
      student_user_id: studentUid,
      req_id: reqId,
      studentState: stateMap,
      message: accion === 'observar'
        ? 'Requisito observado y devuelto al estudiante para corrección.'
        : 'Observación eliminada.'
    });
  }, 25000);
}
