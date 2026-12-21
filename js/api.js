/**
 * Cliente API para conectar con Google Apps Script (Web App).
 * Incluye respaldo local automático si GAS_API_URL aún no ha sido configurada.
 */
window.PanamaAPI = (function () {
  const DEMO_KEY = 'panama_demo_store_v1';

  function getApiUrl() {
    const custom = localStorage.getItem('panama_custom_gas_url');
    return (custom || window.PANAMA_CONFIG.GAS_API_URL || '').trim();
  }

  function isDemoMode() {
    return !getApiUrl();
  }

  // ---- Almacenamiento local para vista previa sin backend ----
  function getDemoStore() {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      try { return JSON.parse(raw); } catch (e) {}
    }
    const initial = {
      pin: 'panama2027',
      config: Object.assign({}, window.PANAMA_CONFIG.DEFAULTS),
      tickets: [],
      donations: [],
      winners: [],
      studentReqStates: {},
      users: [
        {
          user_id: 'admin',
          nombre: 'Administrador Rifity',
          rol: 'master',
          password: 'panama2027',
          activo: 'true',
          whatsapp: '573188741217',
          notas: 'Super Administrador de Rifity',
          created_at: '2026-12-12',
          campaign_id: ''
        },
        {
          user_id: 'cesar',
          nombre: 'César Augusto Gutiérrez',
          rol: 'estudiante',
          password: 'panama2027',
          activo: 'true',
          whatsapp: '573188741217',
          notas: 'Vendedor Panamá 2027',
          created_at: '2026-12-12',
          campaign_id: 'panama-uniajc-2027'
        }
      ],
      campaigns: [{
        campaign_id: 'panama-uniajc-2027',
        nombre: 'Rumbo a Panamá 2027',
        institucion: 'UNIAJC',
        estado: 'activa',
        effective_estado: 'activa',
        fecha_inicio: '',
        fecha_fin: '',
        dias_gracia: 30,
        visual_mode: 'mapa',
        banner_imagen_url: '',
        ruta_titulo: '🌎 Ruta Cali (Colombia) → Ciudad de Panamá',
        hero_pill: '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027',
        config: {},
        ultima_purga: '',
        created_at: '2026-12-12'
      }]
    };
    localStorage.setItem(DEMO_KEY, JSON.stringify(initial));
    return initial;
  }

  function saveDemoStore(store) {
    localStorage.setItem(DEMO_KEY, JSON.stringify(store));
  }

  function parseDemoRequirements(rawJson) {
    let list = [];
    if (Array.isArray(rawJson)) list = rawJson;
    else {
      try {
        const parsed = JSON.parse(String(rawJson || '[]'));
        if (Array.isArray(parsed)) list = parsed;
      } catch (e) { list = []; }
    }
    return list
      .filter((x) => x && typeof x === 'object' && String(x.nombre || '').trim())
      .slice(0, 50)
      .map((item, idx) => ({
        id: String(item.id || ('req-demo-' + idx)).trim(),
        nombre: String(item.nombre || '').trim().slice(0, 140),
        descripcion: String(item.descripcion || '').trim().slice(0, 300),
        requiere_foto: Boolean(item.requiere_foto === true || String(item.requiere_foto || '').toLowerCase() === 'true'),
        fecha_limite: /^\d{4}-\d{2}-\d{2}$/.test(String(item.fecha_limite || '').trim()) ? String(item.fecha_limite).trim() : '',
        monto: Math.max(0, Math.round(Number(item.monto || 0) || 0))
      }));
  }

  function computeDemoReqProgress(reqs, stateMap) {
    const today = new Date().toISOString().slice(0, 10);
    const list = Array.isArray(reqs) ? reqs : [];
    const map = stateMap && typeof stateMap === 'object' ? stateMap : {};
    let completados = 0, vencidos = 0, conFotoPendiente = 0;
    list.forEach((req) => {
      const st = map[req.id] || {};
      const hasPhoto = Boolean(st.foto_url);
      const cumplido = Boolean(st.cumplido) && (!req.requiere_foto || hasPhoto);
      if (cumplido) completados++;
      else {
        if (Boolean(st.cumplido) && req.requiere_foto && !hasPhoto) conFotoPendiente++;
        if (req.fecha_limite && today > req.fecha_limite) vencidos++;
      }
    });
    return {
      total: list.length,
      completados,
      vencidos,
      conFotoPendiente,
      porcentaje: list.length > 0 ? Math.round((completados / list.length) * 1000) / 10 : 0
    };
  }

  function computeLocalStats(store) {
    const cfg = store.config;
    const precioBase = Number(cfg.precio_boleta || 50000);
    let disponibles = 0, reservadas = 0, vendidas = 0;
    let recaudadoEfectivo = 0, recaudadoCuenta = 0, recaudadoBoletas = 0;
    let pendientePorCobrar = 0, valorTotalBoletas = 0;

    store.tickets.forEach((t) => {
      const precio = Number(t.precio || precioBase);
      valorTotalBoletas += precio;
      if (t.estado === 'vendida') vendidas++;
      else if (t.estado === 'reservada') reservadas++;
      else disponibles++;

      let pagado = Number(t.monto_pagado || 0);
      if (t.estado === 'vendida' && pagado === 0) pagado = precio;

      if (pagado > 0) {
        recaudadoBoletas += pagado;
        if ((t.metodo_pago || '').toLowerCase() === 'efectivo') recaudadoEfectivo += pagado;
        else recaudadoCuenta += pagado;
      }
      if (t.estado === 'reservada' || (t.estado === 'vendida' && pagado < precio)) {
        pendientePorCobrar += Math.max(0, precio - pagado);
      }
    });

    let recaudadoAportes = 0, aportesConfirmados = 0, aportesPendientes = 0;
    store.donations.forEach((d) => {
      if (d.estado === 'confirmado') {
        aportesConfirmados++;
        recaudadoAportes += Number(d.monto || 0);
        if ((d.metodo_pago || 'nequi').toLowerCase() === 'efectivo') recaudadoEfectivo += Number(d.monto || 0);
        else recaudadoCuenta += Number(d.monto || 0);
      } else {
        aportesPendientes++;
      }
    });

    const totalBoletas = store.tickets.length;
    const totalRecaudado = recaudadoBoletas + recaudadoAportes;
    const metaConfig = Number(cfg.meta_dinero || 0);
    const metaDinero = metaConfig > 0 ? metaConfig : valorTotalBoletas;
    const faltaMeta = Math.max(0, metaDinero - totalRecaudado);
    const porcentajeAvance = metaDinero > 0
      ? Math.min(100, Math.round((totalRecaudado / metaDinero) * 1000) / 10)
      : 0;

    return {
      totalBoletas, disponibles, reservadas, vendidas, porcentajeAvance,
      recaudadoEfectivo, recaudadoCuenta, recaudadoBoletas, recaudadoAportes,
      totalRecaudado, pendientePorCobrar, valorTotalBoletas, metaDinero, faltaMeta,
      aportesConfirmados, aportesPendientes
    };
  }

  function isDemoSandbox() {
    return window.RIFITY_DEMO_SANDBOX === true;
  }

  let demoSandboxCache = null;

  async function requestGet(params) {
    if (isDemoSandbox() && params && params.action === 'public') {
      if (demoSandboxCache) return JSON.parse(JSON.stringify(demoSandboxCache));
      const url = getApiUrl();
      if (!url) return handleDemoGet(params);
      const search = new URLSearchParams({ action: 'public', u: 'cesar' });
      const res = await fetch(`${url}?${search.toString()}`, { method: 'GET', redirect: 'follow' });
      if (!res.ok) throw new Error('Error cargando vista previa de demostración');
      const data = await res.json();
      if (data && data.ok) demoSandboxCache = data;
      return JSON.parse(JSON.stringify(data));
    }
    const url = getApiUrl();
    if (!url) return handleDemoGet(params);
    const search = new URLSearchParams();
    Object.keys(params || {}).forEach((k) => {
      const v = params[k];
      if (v !== '' && v !== null && v !== undefined) {
        search.set(k, String(v));
      }
    });
    const qs = search.toString();
    const res = await fetch(`${url}?${qs}`, { method: 'GET', redirect: 'follow' });
    if (!res.ok) throw new Error('Error de conexión con Google Sheets');
    return res.json();
  }

  async function requestPost(payload) {
    // Seguridad absoluta: el Modo Demostración NUNCA envía peticiones POST al backend real
    if (isDemoSandbox()) {
      return {
        ok: false,
        demoBlocked: true,
        error: 'Modo demostración: las reservas y registros están deshabilitados para no afectar cuentas reales.'
      };
    }
    const url = getApiUrl();
    if (!url) return handleDemoPost(payload);
    // text/plain evita preflight CORS en Google Apps Script
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Error al enviar datos a Google Sheets');
    return res.json();
  }

  function ensureDemoCampaigns(store) {
    if (!Array.isArray(store.campaigns) || store.campaigns.length === 0) {
      store.campaigns = [{
        campaign_id: 'panama-uniajc-2027',
        nombre: 'Rumbo a Panamá 2027',
        institucion: 'UNIAJC',
        estado: 'activa',
        effective_estado: 'activa',
        fecha_inicio: '',
        fecha_fin: '',
        dias_gracia: 30,
        visual_mode: 'mapa',
        banner_imagen_url: '',
        ruta_titulo: '🌎 Ruta Cali (Colombia) → Ciudad de Panamá',
        hero_pill: '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027',
        config: {},
        ultima_purga: '',
        created_at: '2026-12-12'
      }];
    }
    store.campaigns.forEach((c) => {
      const today = new Date().toISOString().slice(0, 10);
      const expired = Boolean(c.fecha_fin && today > c.fecha_fin);
      let eff = c.estado || 'activa';
      if (eff === 'activa' && expired) eff = 'finalizada';
      c.effective_estado = eff;
      c.is_readonly = eff !== 'activa';
      c.is_purge_due = false;
      c.days_until_purge = null;
    });
  }

  function handleDemoGet(params) {
    const store = getDemoStore();
    store.winners = store.winners || [];
    store.users = store.users || [];
    ensureDemoCampaigns(store);
    const uid = String((params && params.u) || 'cesar').trim().toLowerCase() || 'cesar';
    const userRec = store.users.find((u) => u.user_id === uid);
    const campId = (params && (params.camp || params.c)) || (userRec && userRec.campaign_id) || 'panama-uniajc-2027';
    const camp = store.campaigns.find((c) => c.campaign_id === campId) || store.campaigns[0];
    const tickets = store.tickets.filter((t) => (t.user_id || 'cesar') === uid);
    const cfg = Object.assign({}, store.config, (camp && camp.config) || {}, {
      tenant_id: uid,
      is_master_page: uid === 'cesar',
      creator_whatsapp: '573188741217',
      campaign_id: camp ? camp.campaign_id : 'panama-uniajc-2027',
      campaign_nombre: camp ? camp.nombre : 'Rumbo a Panamá 2027',
      campaign_institucion: camp ? camp.institucion : 'UNIAJC',
      campaign_visual_mode: camp ? (camp.visual_mode || 'mapa') : 'mapa',
      campaign_banner_url: camp ? (camp.banner_imagen_url || '') : '',
      campaign_ruta_titulo: camp ? (camp.ruta_titulo || '') : '',
      campaign_hero_pill: camp ? (camp.hero_pill || '') : '',
      campaign_estado: camp ? camp.effective_estado : 'activa',
      campaign_fecha_fin: camp ? (camp.fecha_fin || '') : '',
      campaign_is_readonly: camp ? Boolean(camp.is_readonly) : false
    });
    const stats = computeLocalStats({ tickets, donations: store.donations.filter((d) => (d.user_id || 'cesar') === uid), config: cfg });
    return Promise.resolve({
      ok: true,
      demo: true,
      tenant_id: uid,
      campaign_id: cfg.campaign_id,
      campaign: camp,
      config: cfg,
      winners: store.winners.filter((w) => (w.campaign_id || 'panama-uniajc-2027') === cfg.campaign_id),
      tickets: tickets.map((t) => ({ numero: t.numero, numero2: t.numero2 || '', numero3: t.numero3 || '', estado: t.estado })),
      stats
    });
  }

  function handleDemoPost(body) {
    const store = getDemoStore();
    store.users = store.users || [{
      user_id: 'cesar', nombre: 'César Augusto Gutiérrez', rol: 'master', password: store.pin || 'panama2027', activo: 'true', whatsapp: '573188741217', notas: '', campaign_id: 'panama-uniajc-2027'
    }];
    ensureDemoCampaigns(store);
    const action = body.action;
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const tenantUid = String(body.u || 'cesar').trim().toLowerCase() || 'cesar';

    if (action === 'reserveTicket') {
      const sellerTickets = store.tickets.filter((x) => (x.user_id || 'cesar') === tenantUid);
      let t = sellerTickets.find((x) => x.numero === String(body.numero));
      let reassignedRandom = false;
      if ((!t || t.estado !== 'disponible') && body.allowRandomFallback) {
        const avail = sellerTickets.filter((x) => x.estado === 'disponible');
        if (!avail.length) return Promise.resolve({ ok: false, error: 'Ya no quedan boletas disponibles.' });
        t = avail[Math.floor(Math.random() * avail.length)];
        reassignedRandom = true;
      }
      if (!t) return Promise.resolve({ ok: false, error: 'Boleta no encontrada.' });
      if (t.estado !== 'disponible') return Promise.resolve({ ok: false, error: 'Esta boleta ya no está disponible.' });
      t.estado = 'reservada';
      t.nombre = body.nombre;
      t.celular = body.celular;
      t.direccion = body.direccion || t.direccion || '';
      t.fecha_reserva = now;
      t.updated_at = now;
      const precio = Number(t.precio || store.config.precio_boleta || 40000);
      const viaticosMonto = Math.max(0, Math.round(Number(body.viaticos_monto || 0) || 0));
      let donation = null;
      if (viaticosMonto >= 1000) {
        const apId = 'AP-' + Math.random().toString(36).slice(2, 10).toUpperCase();
        const cat = String(body.viaticos_categoria || '🍱 Viáticos de viaje').trim();
        store.donations.push({
          id: apId,
          user_id: tenantUid,
          nombre: body.nombre,
          celular: body.celular,
          monto: viaticosMonto,
          categoria: `${cat} (Boleta #${t.numero})`,
          metodo_pago: 'Nequi / Bre-B',
          estado: 'pendiente',
          notas: `Microdonación de viáticos al reservar boleta #${t.numero}`,
          created_at: now
        });
        donation = { id: apId, monto: viaticosMonto, categoria: cat, estado: 'pendiente' };
      }
      saveDemoStore(store);
      return Promise.resolve({
        ok: true,
        reassignedRandom,
        message: `¡Boleta #${t.numero} reservada!`,
        ticket: { numero: t.numero, numero2: t.numero2 || '', numero3: t.numero3 || '', estado: 'reservada', precio },
        donation,
        total_a_pagar: precio + (donation ? viaticosMonto : 0)
      });
    }

    if (action === 'createDonation') {
      const id = 'AP-' + String(Date.now()).slice(-6);
      store.donations.push({
        id,
        user_id: tenantUid,
        nombre: body.nombre,
        celular: body.celular,
        monto: Number(body.monto),
        categoria: body.categoria || 'Aporte Libre',
        metodo_pago: body.metodo_pago || 'Nequi',
        estado: 'pendiente',
        notas: body.notas || '',
        created_at: now
      });
      saveDemoStore(store);
      return Promise.resolve({ ok: true, id, message: '¡Gracias por tu aporte!' });
    }

    const reqUser = String(body.user || 'admin').trim().toLowerCase() || 'admin';
    const userRec = store.users.find((u) => u.user_id === reqUser);
    const hasValidDemoToken = Boolean(body.token && String(body.token).startsWith('demo_tok_') && userRec && userRec.activo !== 'false');

    if (action === 'adminLogin') {
      const valid = userRec && userRec.activo !== 'false' && String(body.pin || '').trim() === String(userRec.password || store.pin);
      return Promise.resolve(valid
        ? {
          ok: true,
          token: 'demo_tok_' + userRec.user_id + '_' + Date.now(),
          user: { user_id: userRec.user_id, nombre: userRec.nombre, rol: userRec.rol, whatsapp: userRec.whatsapp, campaign_id: userRec.campaign_id || '' }
        }
        : { ok: false, error: 'Usuario o contraseña incorrectos.' });
    }

    if (!userRec || userRec.activo === 'false' || (!hasValidDemoToken && String(body.pin || '').trim() !== String(userRec.password || store.pin))) {
      return Promise.resolve({ ok: false, sessionExpired: Boolean(body.token && !body.pin), error: 'No autorizado' });
    }

    if (action === 'getAdminData') {
      store.winners = store.winners || [];
      store.studentReqStates = store.studentReqStates || {};
      const userTickets = store.tickets.filter((t) => (t.user_id || 'cesar') === reqUser);
      const userDonations = store.donations.filter((d) => (d.user_id || 'cesar') === reqUser);
      const userCampId = userRec.campaign_id || 'panama-uniajc-2027';
      const userCamp = store.campaigns.find((c) => c.campaign_id === userCampId) || store.campaigns[0];
      const campReqs = parseDemoRequirements(userCamp && userCamp.config && userCamp.config.requisitos_json);
      const overviewRows = store.users
        .filter((u) => u.rol !== 'profesor')
        .filter((u) => userRec.rol !== 'profesor' || (u.campaign_id || 'panama-uniajc-2027') === userCampId)
        .map((u) => {
          const cid = u.campaign_id || 'panama-uniajc-2027';
          const cObj = store.campaigns.find((c) => c.campaign_id === cid);
          const uReqs = parseDemoRequirements(cObj && cObj.config && cObj.config.requisitos_json);
          const uReqState = store.studentReqStates[u.user_id] || {};
          const reqStats = computeDemoReqProgress(uReqs, uReqState);
          const st = computeLocalStats({
            tickets: store.tickets.filter((t) => (t.user_id || 'cesar') === u.user_id),
            donations: store.donations.filter((d) => (d.user_id || 'cesar') === u.user_id),
            config: store.config
          });
          return Object.assign({
            user_id: u.user_id,
            nombre: u.nombre,
            rol: u.rol,
            activo: u.activo === 'true',
            campaign_id: cid,
            campaign_nombre: cObj ? cObj.nombre : cid,
            whatsapp: u.whatsapp,
            recaudadoTotal: st.totalRecaudado,
            requisitosTotal: reqStats.total,
            requisitosCumplidos: reqStats.completados,
            requisitosVencidos: reqStats.vencidos,
            requisitosConFotoPendiente: reqStats.conFotoPendiente,
            requisitosPct: reqStats.porcentaje,
            requisitosEstado: uReqState
          }, st);
        });
      const publicUser = { user_id: userRec.user_id, nombre: userRec.nombre, rol: userRec.rol, whatsapp: userRec.whatsapp, campaign_id: userCampId };
      const isStudentDemo = userRec.rol === 'estudiante';
      const sameCampUsers = new Set(
        store.users
          .filter((u) => u.rol !== 'master' && u.rol !== 'profesor' && (u.campaign_id || 'panama-uniajc-2027') === userCampId)
          .map((u) => u.user_id)
      );
      const otherNumsSet = new Set();
      store.tickets.forEach((t) => {
        const owner = t.user_id || 'cesar';
        if (!sameCampUsers.has(owner) || owner === reqUser) return;
        [t.numero, t.numero2, t.numero3].filter(Boolean).forEach((n) => otherNumsSet.add(String(n).trim()));
      });
      return Promise.resolve({
        ok: true,
        demo: true,
        user: publicUser,
        currentUser: publicUser,
        campaign: userCamp,
        campaigns: userRec.rol === 'master' ? store.campaigns : [],
        tickets: userTickets,
        campaignOtherNumbers: Array.from(otherNumsSet),
        duplicateAlerts: [],
        donations: userDonations,
        winners: store.winners,
        users: userRec.rol === 'master' ? store.users : [],
        overview: overviewRows,
        requirements: (userRec.rol === 'profesor' || isStudentDemo) ? campReqs : [],
        myRequirementsState: isStudentDemo ? (store.studentReqStates[reqUser] || {}) : {},
        hasPurgeTrigger: false,
        config: Object.assign({}, store.config, (userCamp && userCamp.config) || {}, { tenant_id: reqUser, is_master_page: false, campaign_id: userCampId }),
        stats: computeLocalStats({ tickets: userTickets, donations: userDonations, config: store.config })
      });
    }

    if (action === 'createUser') {
      const uid = String(body.user_id || '').trim().toLowerCase();
      if (!uid || store.users.some((u) => u.user_id === uid)) return Promise.resolve({ ok: false, error: 'Usuario ya existe.' });
      let rol = String(body.rol || 'estudiante').toLowerCase();
      if (rol === 'personal') rol = 'independiente';
      let cid = body.campaign_id || 'panama-uniajc-2027';
      if (rol === 'independiente' && (!body.campaign_id || body.campaign_id === '__auto__')) {
        cid = 'ind-' + uid;
        if (!store.campaigns.some((c) => c.campaign_id === cid)) {
          store.campaigns.push({
            campaign_id: cid,
            nombre: body.campana_nombre || ('Rifa de ' + (body.nombre || uid)),
            institucion: 'Rifa Independiente',
            tipo_campana: 'personal',
            estado: 'activa',
            effective_estado: 'activa',
            fecha_inicio: now.slice(0, 10),
            fecha_fin: body.fecha_fin || '',
            dias_gracia: 30,
            visual_mode: 'rifa',
            banner_imagen_url: '',
            ruta_titulo: '',
            hero_pill: '🎟️ Gran Sorteo · ' + (body.nombre || uid),
            config: { tipo_campana: 'personal', cantidad_boletas: '50', precio_boleta: '20000' },
            ultima_purga: '',
            created_at: now
          });
        }
      }
      store.users.push({ user_id: uid, nombre: body.nombre, rol, password: body.password, activo: body.activo || 'true', whatsapp: body.whatsapp || '', notas: body.notas || '', campaign_id: cid, created_at: now });
      saveDemoStore(store);
      return Promise.resolve({ ok: true, user_id: uid, campaign_id: cid });
    }

    if (action === 'updateUser') {
      const u = store.users.find((x) => x.user_id === body.user_id);
      if (!u) return Promise.resolve({ ok: false, error: 'Usuario no encontrado' });
      Object.assign(u, body);
      saveDemoStore(store);
      return Promise.resolve({ ok: true });
    }

    if (action === 'deleteUser') {
      store.users = store.users.filter((x) => x.user_id !== body.user_id);
      saveDemoStore(store);
      return Promise.resolve({ ok: true });
    }

    if (action === 'saveCampaign') {
      const cid = String(body.campaign_id || '').trim().toLowerCase();
      if (!cid) return Promise.resolve({ ok: false, error: 'ID de campaña inválido.' });
      const idx = store.campaigns.findIndex((c) => c.campaign_id === cid);
      const item = {
        campaign_id: cid,
        nombre: body.nombre || cid,
        institucion: body.institucion || '',
        estado: body.estado || 'activa',
        fecha_inicio: body.fecha_inicio || '',
        fecha_fin: body.fecha_fin || '',
        dias_gracia: Number(body.dias_gracia || 30),
        visual_mode: body.visual_mode || 'mapa',
        banner_imagen_url: body.banner_imagen_url || '',
        ruta_titulo: body.ruta_titulo || '',
        hero_pill: body.hero_pill || '',
        config: body.config || {},
        ultima_purga: idx >= 0 ? (store.campaigns[idx].ultima_purga || '') : '',
        created_at: idx >= 0 ? (store.campaigns[idx].created_at || now) : now
      };
      if (idx >= 0) store.campaigns[idx] = item;
      else store.campaigns.push(item);
      ensureDemoCampaigns(store);
      saveDemoStore(store);
      return Promise.resolve({ ok: true, campaign_id: cid, message: 'Campaña guardada.' });
    }

    if (action === 'saveCampaignTemplate') {
      const cid = String(body.campaign_id || userRec.campaign_id || 'panama-uniajc-2027').trim().toLowerCase();
      const camp = store.campaigns.find((c) => c.campaign_id === cid);
      if (!camp) return Promise.resolve({ ok: false, error: 'Campaña no encontrada.' });
      if (body.visual_mode !== undefined) camp.visual_mode = body.visual_mode;
      if (body.banner_imagen_url !== undefined) camp.banner_imagen_url = body.banner_imagen_url;
      if (body.ruta_titulo !== undefined) camp.ruta_titulo = body.ruta_titulo;
      if (body.hero_pill !== undefined) camp.hero_pill = body.hero_pill;
      camp.config = Object.assign({}, camp.config || {}, body.config || {});
      ensureDemoCampaigns(store);
      saveDemoStore(store);
      return Promise.resolve({ ok: true, campaign_id: cid, message: 'Plantilla guardada.' });
    }

    if (action === 'purgeCampaignData') {
      const cid = String(body.campaign_id || '').trim().toLowerCase();
      const studentSet = {};
      store.users.forEach((u) => {
        if ((u.campaign_id || 'panama-uniajc-2027') === cid && u.user_id !== 'cesar' && u.rol === 'estudiante') {
          studentSet[u.user_id] = true;
        }
      });
      store.tickets = store.tickets.filter((t) => !studentSet[t.user_id]);
      store.donations = store.donations.filter((d) => !studentSet[d.user_id]);
      store.users = store.users.filter((u) => !studentSet[u.user_id]);
      store.winners = (store.winners || []).filter((w) => (w.campaign_id || 'panama-uniajc-2027') !== cid);
      const camp = store.campaigns.find((c) => c.campaign_id === cid);
      if (camp) {
        camp.estado = 'archivada';
        camp.ultima_purga = now;
      }
      saveDemoStore(store);
      return Promise.resolve({ ok: true, message: 'Estudiantes y bases de datos de la campaña purgados.' });
    }

    if (action === 'installPurgeTrigger') {
      return Promise.resolve({ ok: true, hasPurgeTrigger: true, message: 'Trigger simulado en modo local.' });
    }

    if (action === 'uploadCampaignAsset') {
      return Promise.resolve({ ok: true, url: body.base64Data, assetKey: body.assetKey || '' });
    }

    if (action === 'saveCampaignRequirements') {
      const cid = String(body.campaign_id || userRec.campaign_id || 'panama-uniajc-2027').trim().toLowerCase();
      const camp = store.campaigns.find((c) => c.campaign_id === cid);
      if (!camp) return Promise.resolve({ ok: false, error: 'Campaña no encontrada.' });
      const cleanList = parseDemoRequirements(body.requirements);
      camp.config = Object.assign({}, camp.config || {}, { requisitos_json: JSON.stringify(cleanList) });
      saveDemoStore(store);
      return Promise.resolve({ ok: true, campaign_id: cid, requirements: cleanList, message: 'Requisitos guardados.' });
    }

    if (action === 'saveStudentRequirement') {
      store.studentReqStates = store.studentReqStates || {};
      const cid = userRec.campaign_id || 'panama-uniajc-2027';
      const camp = store.campaigns.find((c) => c.campaign_id === cid) || store.campaigns[0];
      const reqs = parseDemoRequirements(camp && camp.config && camp.config.requisitos_json);
      const reqDef = reqs.find((r) => r.id === body.req_id);
      if (!reqDef) return Promise.resolve({ ok: false, error: 'Requisito no encontrado.' });
      const stateMap = store.studentReqStates[reqUser] || {};
      const prev = stateMap[body.req_id] || {};
      const fotoUrl = body.foto_url !== undefined ? String(body.foto_url || '').trim() : String(prev.foto_url || '').trim();
      const cumplido = body.cumplido !== undefined ? Boolean(body.cumplido) : Boolean(prev.cumplido);
      if (reqDef.requiere_foto && cumplido && !fotoUrl) {
        return Promise.resolve({ ok: false, error: 'Este requisito requiere adjuntar una foto de evidencia antes de marcarlo como cumplido.' });
      }
      stateMap[body.req_id] = {
        cumplido,
        foto_url: fotoUrl,
        fecha_cumplimiento: cumplido ? (prev.fecha_cumplimiento || new Date().toISOString().slice(0, 10)) : '',
        nota: body.nota !== undefined ? String(body.nota || '').trim().slice(0, 300) : String(prev.nota || ''),
        observacion_profesor: cumplido ? '' : String(prev.observacion_profesor || '')
      };
      store.studentReqStates[reqUser] = stateMap;
      saveDemoStore(store);
      return Promise.resolve({ ok: true, req_id: body.req_id, itemState: stateMap[body.req_id], myRequirementsState: stateMap, message: 'Requisito actualizado.' });
    }

    if (action === 'uploadRequirementPhoto') {
      store.studentReqStates = store.studentReqStates || {};
      const stateMap = store.studentReqStates[reqUser] || {};
      const prev = stateMap[body.req_id] || {};
      const nextCumplido = body.autoCheck !== false ? true : Boolean(prev.cumplido);
      stateMap[body.req_id] = {
        cumplido: nextCumplido,
        foto_url: body.base64Data || '',
        fecha_cumplimiento: nextCumplido ? (prev.fecha_cumplimiento || new Date().toISOString().slice(0, 10)) : '',
        nota: String(prev.nota || ''),
        observacion_profesor: nextCumplido ? '' : String(prev.observacion_profesor || '')
      };
      store.studentReqStates[reqUser] = stateMap;
      saveDemoStore(store);
      return Promise.resolve({ ok: true, req_id: body.req_id, url: body.base64Data || '', itemState: stateMap[body.req_id], myRequirementsState: stateMap, message: 'Foto guardada.' });
    }

    if (action === 'reviewStudentRequirement') {
      store.studentReqStates = store.studentReqStates || {};
      const stUid = String(body.student_user_id || '').trim().toLowerCase();
      const stateMap = store.studentReqStates[stUid] || {};
      const prev = stateMap[body.req_id] || {};
      if (body.accion === 'observar') {
        stateMap[body.req_id] = {
          cumplido: false,
          foto_url: String(prev.foto_url || ''),
          fecha_cumplimiento: '',
          nota: String(prev.nota || ''),
          observacion_profesor: String(body.observacion || 'Por favor revisa y vuelve a cargar este requisito.').trim()
        };
      } else {
        stateMap[body.req_id] = Object.assign({}, prev, { observacion_profesor: '' });
      }
      store.studentReqStates[stUid] = stateMap;
      saveDemoStore(store);
      return Promise.resolve({ ok: true, student_user_id: stUid, req_id: body.req_id, studentState: stateMap, message: 'Revisión guardada.' });
    }

    if (action === 'getRequirementPhoto') {
      store.studentReqStates = store.studentReqStates || {};
      const stUid = userRec.rol === 'estudiante' ? reqUser : String(body.student_user_id || reqUser).trim().toLowerCase();
      const stateMap = store.studentReqStates[stUid] || {};
      const item = stateMap[body.req_id];
      if (!item || !item.foto_url) return Promise.resolve({ ok: false, error: 'Sin foto adjunta.' });
      return Promise.resolve({ ok: true, dataUrl: item.foto_url });
    }

    if (action === 'addTickets') {
      const precio = Number(body.precio || store.config.precio_boleta || 40000);
      const userCampId = userRec.campaign_id || 'panama-uniajc-2027';
      const sameCampSellers = new Set(
        store.users
          .filter((u) => u.rol !== 'master' && u.rol !== 'profesor' && (u.campaign_id || 'panama-uniajc-2027') === userCampId)
          .map((u) => u.user_id)
      );
      sameCampSellers.add(reqUser);
      const otherUsed = new Set();
      const ownUsed = new Set();
      store.tickets.forEach((t) => {
        const owner = t.user_id || 'cesar';
        if (!sameCampSellers.has(owner)) return;
        [t.numero, t.numero2, t.numero3].filter(Boolean).forEach((x) => {
          if (owner === reqUser) ownUsed.add(String(x).trim());
          else otherUsed.add(String(x).trim());
        });
      });

      let added = 0, skippedOwn = 0, skippedOtherStudents = 0;
      const conflicts = [];
      (body.numeros || []).forEach((n) => {
        const parts = (typeof n === 'object' && n !== null)
          ? [n.numero, n.numero2, n.numero3].map((s) => String(s || '').trim()).filter(Boolean)
          : String(n).trim().split(/[\/\-|]+/).map((s) => s.trim()).filter(Boolean);
        const num = parts[0] || '';
        const num2 = parts[1] || '';
        const num3 = parts[2] || '';
        if (!num) return;
        if ((num2 && num2 === num) || (num3 && (num3 === num || num3 === num2))) { skippedOwn++; return; }
        const hitOther = [num, num2, num3].filter(Boolean).find((x) => otherUsed.has(x));
        if (hitOther) {
          skippedOtherStudents++;
          conflicts.push({ numero: hitOther, boleta: [num, num2, num3].filter(Boolean).join('/'), reason: 'otro_estudiante' });
          return;
        }
        if ([num, num2, num3].filter(Boolean).some((x) => ownUsed.has(x))) {
          skippedOwn++;
          return;
        }
        [num, num2, num3].filter(Boolean).forEach((x) => ownUsed.add(x));
        store.tickets.push({
          numero: num, numero2: num2, numero3: num3, user_id: reqUser, estado: 'disponible', nombre: '', celular: '', direccion: '', precio,
          metodo_pago: '', modalidad_pago: '', num_cuotas: '', monto_pagado: 0,
          fecha_compromiso: '', fecha_reserva: '', fecha_pago: '', notas: '', updated_at: now
        });
        added++;
      });
      const skipped = skippedOwn + skippedOtherStudents;
      if (added === 0 && skippedOtherStudents > 0) {
        return Promise.resolve({
          ok: false,
          added: 0,
          skipped,
          skippedOwn,
          skippedOtherStudents,
          conflicts,
          error: `No se pudo registrar: ${conflicts.slice(0, 5).map((c) => '#' + c.numero).join(', ')} ya está(n) asignado(s) a otro compañero de la campaña.`
        });
      }
      saveDemoStore(store);
      return Promise.resolve({ ok: true, added, skipped, skippedOwn, skippedOtherStudents, conflicts });
    }

    if (action === 'updateTicket') {
      const t = store.tickets.find((x) => x.numero === String(body.numero));
      if (!t) return Promise.resolve({ ok: false, error: 'Boleta no encontrada' });
      if (body.estado === 'disponible' && body.clearBuyer) {
        Object.assign(t, {
          estado: 'disponible', nombre: '', celular: '', direccion: '', metodo_pago: '', modalidad_pago: '',
          num_cuotas: '', monto_pagado: 0, fecha_compromiso: '', fecha_reserva: '', fecha_pago: '', notas: '', updated_at: now
        });
      } else {
        Object.assign(t, {
          numero2: body.numero2 !== undefined ? body.numero2 : (t.numero2 || ''),
          numero3: body.numero3 !== undefined ? body.numero3 : (t.numero3 || ''),
          estado: body.estado ?? t.estado,
          nombre: body.nombre ?? t.nombre,
          celular: body.celular ?? t.celular,
          direccion: body.direccion !== undefined ? body.direccion : (t.direccion || ''),
          precio: body.precio !== undefined ? Number(body.precio) : t.precio,
          metodo_pago: body.metodo_pago ?? t.metodo_pago,
          modalidad_pago: body.modalidad_pago ?? t.modalidad_pago,
          num_cuotas: body.num_cuotas ?? t.num_cuotas,
          monto_pagado: body.monto_pagado !== undefined ? Number(body.monto_pagado) : t.monto_pagado,
          fecha_compromiso: body.fecha_compromiso ?? t.fecha_compromiso,
          fecha_pago: body.fecha_pago ?? t.fecha_pago,
          notas: body.notas ?? t.notas,
          updated_at: now
        });
      }
      saveDemoStore(store);
      return Promise.resolve({ ok: true, message: `Boleta #${t.numero} actualizada.` });
    }

    if (action === 'deleteTicket') {
      store.tickets = store.tickets.filter((x) => x.numero !== String(body.numero));
      saveDemoStore(store);
      return Promise.resolve({ ok: true });
    }

    if (action === 'clearAllTickets') {
      if (body.doubleConfirmed !== true) {
        return Promise.resolve({ ok: false, error: 'Confirmación doble requerida para borrar boletas.' });
      }
      const protectedT = store.tickets.filter((t) => t.estado === 'vendida' || Number(t.monto_pagado || 0) > 0);
      const deletableT = store.tickets.filter((t) => !(t.estado === 'vendida' || Number(t.monto_pagado || 0) > 0));
      if (store.tickets.length === 0) {
        return Promise.resolve({ ok: true, deleted: 0, protectedCount: 0, message: 'No tienes boletas para eliminar.' });
      }
      if (deletableT.length === 0) {
        return Promise.resolve({
          ok: false,
          error: `No se eliminó ninguna boleta porque todas (${protectedT.length}) ya están vendidas o tienen abonos pagados y están protegidas.`
        });
      }
      store.tickets = protectedT;
      saveDemoStore(store);
      let msg = `Se eliminaron ${deletableT.length} boleta(s).`;
      if (protectedT.length > 0) {
        msg += ` Se conservaron ${protectedT.length} boleta(s) vendida(s) o con abonos pagados por seguridad.`;
      }
      return Promise.resolve({ ok: true, deleted: deletableT.length, protectedCount: protectedT.length, message: msg });
    }

    if (action === 'saveDonation') {
      const idx = store.donations.findIndex((x) => x.id === body.id);
      if (idx >= 0) {
        Object.assign(store.donations[idx], body);
      } else {
        store.donations.push({
          id: 'AP-' + String(Date.now()).slice(-6),
          nombre: body.nombre, celular: body.celular, monto: Number(body.monto),
          categoria: body.categoria || 'Aporte Libre', metodo_pago: body.metodo_pago || 'Nequi',
          estado: body.estado || 'confirmado', notas: body.notas || '', created_at: now
        });
      }
      saveDemoStore(store);
      return Promise.resolve({ ok: true });
    }

    if (action === 'deleteDonation') {
      store.donations = store.donations.filter((x) => x.id !== body.id);
      saveDemoStore(store);
      return Promise.resolve({ ok: true });
    }

    if (action === 'updateConfig') {
      if (body.config && body.config.admin_pin) {
        store.pin = String(body.config.admin_pin).trim();
        delete body.config.admin_pin;
      }
      Object.assign(store.config, body.config || {});
      saveDemoStore(store);
      return Promise.resolve({ ok: true });
    }

    if (action === 'uploadPlaneImage') {
      store.config.avion_imagen_url = body.base64Data;
      saveDemoStore(store);
      return Promise.resolve({ ok: true, url: body.base64Data });
    }

    if (action === 'saveWinner') {
      store.winners = store.winners || [];
      const idx = body.id ? store.winners.findIndex((x) => x.id === body.id) : -1;
      const item = {
        id: idx >= 0 ? store.winners[idx].id : ('GAN-' + String(Date.now()).slice(-6)),
        nombre: body.nombre || '',
        boleta: body.boleta || '',
        premio: body.premio || '',
        fecha_sorteo: body.fecha_sorteo || '',
        resena: body.resena || '',
        fotos: Array.isArray(body.fotos) ? body.fotos.filter(Boolean) : [],
        created_at: idx >= 0 ? store.winners[idx].created_at : now
      };
      if (idx >= 0) store.winners[idx] = item;
      else store.winners.push(item);
      saveDemoStore(store);
      return Promise.resolve({ ok: true, id: item.id });
    }

    if (action === 'deleteWinner') {
      store.winners = (store.winners || []).filter((x) => x.id !== body.id);
      saveDemoStore(store);
      return Promise.resolve({ ok: true });
    }

    if (action === 'uploadWinnerPhoto') {
      return Promise.resolve({ ok: true, url: body.base64Data });
    }

    if (action === 'uploadSponsorLogo') {
      store.config.sponsor_logo_url = body.base64Data;
      saveDemoStore(store);
      return Promise.resolve({ ok: true, url: body.base64Data });
    }

    if (action === 'uploadAssetImage') {
      if (body.configKey) {
        store.config[body.configKey] = body.base64Data;
        saveDemoStore(store);
      }
      return Promise.resolve({ ok: true, url: body.base64Data, configKey: body.configKey });
    }

    if (action === 'scanTicketsAI') {
      return Promise.resolve({
        ok: false,
        notConfigured: true,
        error: 'El escaneo con IA requiere conexión con Google Apps Script y Gemini API Key.'
      });
    }

    if (['installBackupTrigger', 'runBackupNow', 'listBackups', 'exportCampaignBackup', 'restoreCampaignBackup'].includes(action)) {
      return Promise.resolve({
        ok: false,
        error: 'Los respaldos en Google Drive y restauración requieren conexión con Google Apps Script.'
      });
    }

    if (action === 'getCampaignReport') {
      const role = userRec ? userRec.rol : 'master';
      if (role !== 'master' && role !== 'profesor') {
        return Promise.resolve({ ok: false, error: 'Solo el Super Admin o Profesor puede generar informes de campaña.' });
      }
      const targetCid = role === 'profesor'
        ? ((userRec && userRec.campaign_id) || 'panama-uniajc-2027')
        : (String(body.campaign_id || '').trim().toLowerCase() || 'panama-uniajc-2027');
      const camp = (store.campaigns || []).find((c) => c.campaign_id === targetCid) || (store.campaigns || [])[0];
      if (!camp) return Promise.resolve({ ok: false, error: 'Campaña no encontrada: ' + targetCid });

      const demoMaskName = (name) => {
        const clean = String(name || '').trim();
        if (!clean) return 'An*****';
        if (clean.length <= 2) return clean + '***';
        return clean.slice(0, 2) + '*'.repeat(Math.min(12, Math.max(4, clean.length - 2)));
      };
      const demoMaskPhone = (phone) => {
        const digits = String(phone || '').replace(/\D/g, '');
        if (!digits) return '********';
        if (digits.length <= 2) return '******' + digits;
        return '*'.repeat(Math.max(6, digits.length - 2)) + digits.slice(-2);
      };

      const sellers = (store.users || []).filter(
        (u) => u.rol !== 'master' && u.rol !== 'profesor' && (u.campaign_id || 'panama-uniajc-2027') === camp.campaign_id
      ).sort((a, b) => String(a.nombre || a.user_id).localeCompare(String(b.nombre || b.user_id), 'es'));

      let sumTotalBoletas = 0, sumVendidas = 0, sumReservadas = 0, sumDisponibles = 0;
      let sumRecBoletas = 0, sumRecAportes = 0, sumTotalRec = 0, sumPend = 0, sumMeta = 0;
      let activeCount = 0, activePctSum = 0;

      const campReqs = parseDemoRequirements(camp.config && camp.config.requisitos_json);
      store.studentReqStates = store.studentReqStates || {};
      const students = sellers.map((u) => {
        const uTickets = (store.tickets || [])
          .filter((t) => (t.user_id || 'cesar') === u.user_id)
          .slice()
          .sort((a, b) => {
            const sa = String(a.numero || '').trim();
            const sb = String(b.numero || '').trim();
            return (/^\d+$/.test(sa) && /^\d+$/.test(sb)) ? Number(sa) - Number(sb) : sa.localeCompare(sb, 'es');
          });
        const uDonations = (store.donations || []).filter((d) => (d.user_id || 'cesar') === u.user_id);
        const uCfg = Object.assign({}, store.config, camp.config || {});
        const st = computeLocalStats({ tickets: uTickets, donations: uDonations, config: uCfg });
        const reqStats = computeDemoReqProgress(campReqs, store.studentReqStates[u.user_id] || {});
        const precioBase = Number(uCfg.precio_boleta || 50000);
        const isActivo = u.activo === 'true';

        const maskedTickets = uTickets.map((t) => {
          const occupied = t.estado === 'vendida' || t.estado === 'reservada';
          const precio = Number(t.precio || 0) > 0 ? Number(t.precio) : precioBase;
          let pagado = Number(t.monto_pagado || 0);
          if (t.estado === 'vendida' && pagado === 0) pagado = precio;
          const saldo = (t.estado === 'reservada' || (t.estado === 'vendida' && pagado < precio))
            ? Math.max(0, precio - pagado)
            : 0;
          return {
            numero: t.numero,
            numero2: t.numero2 || '',
            numero3: t.numero3 || '',
            estado: t.estado || 'disponible',
            comprador_mask: occupied ? demoMaskName(t.nombre) : '—',
            celular_mask: occupied ? demoMaskPhone(t.celular) : '—',
            precio,
            monto_pagado: pagado,
            saldo,
            metodo_pago: occupied ? (t.metodo_pago || '') : '',
            fecha: occupied ? (t.fecha_pago || t.fecha_reserva || '') : ''
          };
        });

        sumTotalBoletas += st.totalBoletas;
        sumVendidas += st.vendidas;
        sumReservadas += st.reservadas;
        sumDisponibles += st.disponibles;
        sumRecBoletas += st.recaudadoBoletas;
        sumRecAportes += st.recaudadoAportes;
        sumTotalRec += st.totalRecaudado;
        sumPend += st.pendientePorCobrar;
        sumMeta += st.metaDinero;
        if (isActivo) {
          activeCount++;
          activePctSum += Math.min(100, Math.max(0, Number(st.porcentajeAvance || 0)));
        }

        return {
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
        };
      });

      const promedioCumplimiento = activeCount > 0 ? Math.round((activePctSum / activeCount) * 10) / 10 : 0;
      const porcentajeGlobalMeta = sumMeta > 0 ? Math.min(100, Math.round((sumTotalRec / sumMeta) * 1000) / 10) : 0;

      return Promise.resolve({
        ok: true,
        report: {
          generated_at: now,
          generated_by: (userRec && userRec.nombre) || reqUser,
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
            vendedoresActivos: activeCount,
            totalBoletas: sumTotalBoletas,
            vendidas: sumVendidas,
            reservadas: sumReservadas,
            disponibles: sumDisponibles,
            recaudadoBoletas: sumRecBoletas,
            recaudadoAportes: sumRecAportes,
            totalRecaudado: sumTotalRec,
            pendientePorCobrar: sumPend,
            metaTotal: sumMeta,
            promedioCumplimiento,
            porcentajeGlobalMeta,
            requisitosTotal: campReqs.length
          },
          students
        }
      });
    }

    return Promise.resolve({ ok: false, error: 'Acción desconocida' });
  }

  function withAuth(auth, extra) {
    const authObj = (auth && typeof auth === 'object')
      ? { user: auth.user || 'admin', pin: auth.pin || '', token: auth.token || '' }
      : { user: 'admin', pin: auth || '', token: '' };
    return Object.assign(authObj, extra || {});
  }

  return {
    isDemoMode,
    getApiUrl,
    getPublicData: (u, c) => {
      const q = { action: 'public' };
      if (u) q.u = u;
      if (c) q.camp = c;
      return requestGet(q);
    },
    reserveTicket: (data) => requestPost(Object.assign({ action: 'reserveTicket' }, data)),
    createDonation: (data) => requestPost(Object.assign({ action: 'createDonation' }, data)),
    adminLogin: (user, pin) => requestPost({ action: 'adminLogin', user: user || 'admin', pin }),
    getAdminData: (auth) => requestPost(withAuth(auth, { action: 'getAdminData' })),
    addTickets: (auth, numeros, precio) => requestPost(withAuth(auth, { action: 'addTickets', numeros, precio })),
    updateTicket: (auth, ticketData) => requestPost(withAuth(auth, Object.assign({ action: 'updateTicket' }, ticketData))),
    deleteTicket: (auth, numero) => requestPost(withAuth(auth, { action: 'deleteTicket', numero })),
    clearAllTickets: (auth, doubleConfirmed) => requestPost(withAuth(auth, { action: 'clearAllTickets', doubleConfirmed: Boolean(doubleConfirmed) })),
    saveDonation: (auth, donationData) => requestPost(withAuth(auth, Object.assign({ action: 'saveDonation' }, donationData))),
    deleteDonation: (auth, id) => requestPost(withAuth(auth, { action: 'deleteDonation', id })),
    updateConfig: (auth, config) => requestPost(withAuth(auth, { action: 'updateConfig', config })),
    uploadPlaneImage: (auth, imgData) => requestPost(withAuth(auth, Object.assign({ action: 'uploadPlaneImage' }, imgData))),
    addGalleryItem: (auth, itemData) => requestPost(withAuth(auth, Object.assign({ action: 'addGalleryItem' }, itemData))),
    deleteGalleryItem: (auth, id) => requestPost(withAuth(auth, { action: 'deleteGalleryItem', id })),
    saveWinner: (auth, winnerData) => requestPost(withAuth(auth, Object.assign({ action: 'saveWinner' }, winnerData))),
    deleteWinner: (auth, id) => requestPost(withAuth(auth, { action: 'deleteWinner', id })),
    uploadWinnerPhoto: (auth, imgData) => requestPost(withAuth(auth, Object.assign({ action: 'uploadWinnerPhoto' }, imgData))),
    uploadSponsorLogo: (auth, imgData) => requestPost(withAuth(auth, Object.assign({ action: 'uploadSponsorLogo' }, imgData))),
    uploadAssetImage: (auth, imgData) => requestPost(withAuth(auth, Object.assign({ action: 'uploadAssetImage' }, imgData))),
    scanTicketsAI: (auth, imgData) => requestPost(withAuth(auth, Object.assign({ action: 'scanTicketsAI' }, imgData))),
    createUser: (auth, userData) => requestPost(withAuth(auth, Object.assign({ action: 'createUser' }, userData))),
    bulkCreateUsers: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'bulkCreateUsers' }, payload || {}))),
    reassignTickets: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'reassignTickets' }, payload || {}))),
    updateUser: (auth, userData) => requestPost(withAuth(auth, Object.assign({ action: 'updateUser' }, userData))),
    deleteUser: (auth, user_id) => requestPost(withAuth(auth, { action: 'deleteUser', user_id })),
    saveCampaign: (auth, campaignData) => requestPost(withAuth(auth, Object.assign({ action: 'saveCampaign' }, campaignData))),
    saveCampaignTemplate: (auth, templateData) => requestPost(withAuth(auth, Object.assign({ action: 'saveCampaignTemplate' }, templateData))),
    purgeCampaignData: (auth, campaign_id) => requestPost(withAuth(auth, { action: 'purgeCampaignData', campaign_id })),
    installPurgeTrigger: (auth) => requestPost(withAuth(auth, { action: 'installPurgeTrigger' })),
    installBackupTrigger: (auth) => requestPost(withAuth(auth, { action: 'installBackupTrigger' })),
    runBackupNow: (auth) => requestPost(withAuth(auth, { action: 'runBackupNow' })),
    listBackups: (auth, campaign_id) => requestPost(withAuth(auth, { action: 'listBackups', campaign_id: campaign_id || '' })),
    exportCampaignBackup: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'exportCampaignBackup' }, payload || {}))),
    restoreCampaignBackup: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'restoreCampaignBackup' }, payload || {}))),
    uploadCampaignAsset: (auth, imgData) => requestPost(withAuth(auth, Object.assign({ action: 'uploadCampaignAsset' }, imgData))),
    getCampaignReport: (auth, campaign_id) => requestPost(withAuth(auth, { action: 'getCampaignReport', campaign_id: campaign_id || '' })),
    saveCampaignRequirements: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'saveCampaignRequirements' }, payload || {}))),
    saveStudentRequirement: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'saveStudentRequirement' }, payload || {}))),
    uploadRequirementPhoto: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'uploadRequirementPhoto' }, payload || {}))),
    reviewStudentRequirement: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'reviewStudentRequirement' }, payload || {}))),
    getRequirementPhoto: (auth, payload) => requestPost(withAuth(auth, Object.assign({ action: 'getRequirementPhoto' }, payload || {})))
  };
})();
