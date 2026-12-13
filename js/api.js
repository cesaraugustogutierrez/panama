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
      users: [{
        user_id: 'cesar',
        nombre: 'César Augusto Gutiérrez',
        rol: 'master',
        password: 'panama2027',
        activo: 'true',
        whatsapp: '573188741217',
        notas: 'Usuario Maestro (Creador)',
        created_at: '2026-12-12'
      }]
    };
    localStorage.setItem(DEMO_KEY, JSON.stringify(initial));
    return initial;
  }

  function saveDemoStore(store) {
    localStorage.setItem(DEMO_KEY, JSON.stringify(store));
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
    const metaDinero = Number(cfg.meta_dinero || valorTotalBoletas || 0);
    const faltaMeta = Math.max(0, metaDinero - totalRecaudado);
    const porcentajeAvance = totalBoletas > 0 ? Math.round((vendidas / totalBoletas) * 1000) / 10 : 0;

    return {
      totalBoletas, disponibles, reservadas, vendidas, porcentajeAvance,
      recaudadoEfectivo, recaudadoCuenta, recaudadoBoletas, recaudadoAportes,
      totalRecaudado, pendientePorCobrar, valorTotalBoletas, metaDinero, faltaMeta,
      aportesConfirmados, aportesPendientes
    };
  }

  async function requestGet(params) {
    const url = getApiUrl();
    if (!url) return handleDemoGet(params);
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${url}?${qs}`, { method: 'GET', redirect: 'follow' });
    if (!res.ok) throw new Error('Error de conexión con Google Sheets');
    return res.json();
  }

  async function requestPost(payload) {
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

  function handleDemoGet(params) {
    const store = getDemoStore();
    store.winners = store.winners || [];
    store.users = store.users || [];
    const uid = String((params && params.u) || 'cesar').trim().toLowerCase() || 'cesar';
    const tickets = store.tickets.filter((t) => (t.user_id || 'cesar') === uid);
    const cfg = Object.assign({}, store.config, {
      tenant_id: uid,
      is_master_page: uid === 'cesar',
      creator_whatsapp: '573188741217'
    });
    const stats = computeLocalStats({ tickets, donations: store.donations.filter((d) => (d.user_id || 'cesar') === uid), config: cfg });
    return Promise.resolve({
      ok: true,
      demo: true,
      tenant_id: uid,
      config: cfg,
      winners: store.winners,
      tickets: tickets.map((t) => ({ numero: t.numero, numero2: t.numero2 || '', estado: t.estado })),
      stats
    });
  }

  function handleDemoPost(body) {
    const store = getDemoStore();
    store.users = store.users || [{
      user_id: 'cesar', nombre: 'César Augusto Gutiérrez', rol: 'master', password: store.pin || 'panama2027', activo: 'true', whatsapp: '573188741217', notas: ''
    }];
    const action = body.action;
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const tenantUid = String(body.u || 'cesar').trim().toLowerCase() || 'cesar';

    if (action === 'reserveTicket') {
      const t = store.tickets.find((x) => x.numero === String(body.numero) && (x.user_id || 'cesar') === tenantUid);
      if (!t) return Promise.resolve({ ok: false, error: 'Boleta no encontrada.' });
      if (t.estado !== 'disponible') return Promise.resolve({ ok: false, error: 'Esta boleta ya no está disponible.' });
      t.estado = 'reservada';
      t.nombre = body.nombre;
      t.celular = body.celular;
      t.fecha_reserva = now;
      t.updated_at = now;
      saveDemoStore(store);
      return Promise.resolve({ ok: true, message: `¡Boleta #${t.numero} reservada!` });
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

    const reqUser = String(body.user || 'cesar').trim().toLowerCase() || 'cesar';
    const userRec = store.users.find((u) => u.user_id === reqUser);

    if (action === 'adminLogin') {
      const valid = userRec && userRec.activo !== 'false' && String(body.pin || '').trim() === String(userRec.password || store.pin);
      return Promise.resolve(valid
        ? { ok: true, user: { user_id: userRec.user_id, nombre: userRec.nombre, rol: userRec.rol, whatsapp: userRec.whatsapp } }
        : { ok: false, error: 'Usuario o contraseña incorrectos (por defecto: cesar / panama2027)' });
    }

    if (!userRec || userRec.activo === 'false' || String(body.pin || '').trim() !== String(userRec.password || store.pin)) {
      return Promise.resolve({ ok: false, error: 'No autorizado' });
    }

    if (action === 'getAdminData') {
      store.winners = store.winners || [];
      const userTickets = store.tickets.filter((t) => (t.user_id || 'cesar') === reqUser);
      const userDonations = store.donations.filter((d) => (d.user_id || 'cesar') === reqUser);
      const students = store.users.filter((u) => u.rol !== 'profesor').map((u) => {
        const st = computeLocalStats({
          tickets: store.tickets.filter((t) => (t.user_id || 'cesar') === u.user_id),
          donations: store.donations.filter((d) => (d.user_id || 'cesar') === u.user_id),
          config: store.config
        });
        return Object.assign({ user_id: u.user_id, nombre: u.nombre, rol: u.rol, activo: u.activo, whatsapp: u.whatsapp }, st);
      });
      return Promise.resolve({
        ok: true,
        demo: true,
        user: { user_id: userRec.user_id, nombre: userRec.nombre, rol: userRec.rol, whatsapp: userRec.whatsapp },
        tickets: userTickets,
        donations: userDonations,
        winners: store.winners,
        users: userRec.rol === 'master' ? store.users : [],
        overview: { students, summary: { totalEstudiantes: students.length, estudiantesActivos: students.length, totalBoletas: 0, totalVendidas: 0, totalReservadas: 0, totalRecaudado: 0, promedioAvance: 0 } },
        config: Object.assign({}, store.config, { tenant_id: reqUser, is_master_page: reqUser === 'cesar' }),
        stats: computeLocalStats({ tickets: userTickets, donations: userDonations, config: store.config })
      });
    }

    if (action === 'createUser') {
      const uid = String(body.user_id || '').trim().toLowerCase();
      if (!uid || store.users.some((u) => u.user_id === uid)) return Promise.resolve({ ok: false, error: 'Usuario ya existe.' });
      store.users.push({ user_id: uid, nombre: body.nombre, rol: body.rol || 'estudiante', password: body.password, activo: body.activo || 'true', whatsapp: body.whatsapp || '', notas: body.notas || '', created_at: now });
      saveDemoStore(store);
      return Promise.resolve({ ok: true, user_id: uid });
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

    if (action === 'addTickets') {
      const precio = Number(body.precio || store.config.precio_boleta || 50000);
      let added = 0, skipped = 0;
      (body.numeros || []).forEach((n) => {
        const num = String(n).trim();
        if (!num) return;
        if (store.tickets.some((x) => x.numero === num)) { skipped++; return; }
        store.tickets.push({
          numero: num, estado: 'disponible', nombre: '', celular: '', precio,
          metodo_pago: '', modalidad_pago: '', num_cuotas: '', monto_pagado: 0,
          fecha_compromiso: '', fecha_reserva: '', fecha_pago: '', notas: '', updated_at: now
        });
        added++;
      });
      saveDemoStore(store);
      return Promise.resolve({ ok: true, added, skipped });
    }

    if (action === 'updateTicket') {
      const t = store.tickets.find((x) => x.numero === String(body.numero));
      if (!t) return Promise.resolve({ ok: false, error: 'Boleta no encontrada' });
      if (body.estado === 'disponible' && body.clearBuyer) {
        Object.assign(t, {
          estado: 'disponible', nombre: '', celular: '', metodo_pago: '', modalidad_pago: '',
          num_cuotas: '', monto_pagado: 0, fecha_compromiso: '', fecha_reserva: '', fecha_pago: '', notas: '', updated_at: now
        });
      } else {
        Object.assign(t, {
          estado: body.estado ?? t.estado,
          nombre: body.nombre ?? t.nombre,
          celular: body.celular ?? t.celular,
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

    return Promise.resolve({ ok: false, error: 'Acción desconocida' });
  }

  function withAuth(auth, extra) {
    const authObj = (auth && typeof auth === 'object')
      ? { user: auth.user || 'cesar', pin: auth.pin || '' }
      : { user: 'cesar', pin: auth || '' };
    return Object.assign(authObj, extra || {});
  }

  return {
    isDemoMode,
    getApiUrl,
    getPublicData: (u) => requestGet({ action: 'public', u: u || 'cesar' }),
    reserveTicket: (data) => requestPost(Object.assign({ action: 'reserveTicket' }, data)),
    createDonation: (data) => requestPost(Object.assign({ action: 'createDonation' }, data)),
    adminLogin: (user, pin) => requestPost({ action: 'adminLogin', user: user || 'cesar', pin }),
    getAdminData: (auth) => requestPost(withAuth(auth, { action: 'getAdminData' })),
    addTickets: (auth, numeros, precio) => requestPost(withAuth(auth, { action: 'addTickets', numeros, precio })),
    updateTicket: (auth, ticketData) => requestPost(withAuth(auth, Object.assign({ action: 'updateTicket' }, ticketData))),
    deleteTicket: (auth, numero) => requestPost(withAuth(auth, { action: 'deleteTicket', numero })),
    clearAllTickets: (auth) => requestPost(withAuth(auth, { action: 'clearAllTickets' })),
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
    createUser: (auth, userData) => requestPost(withAuth(auth, Object.assign({ action: 'createUser' }, userData))),
    updateUser: (auth, userData) => requestPost(withAuth(auth, Object.assign({ action: 'updateUser' }, userData))),
    deleteUser: (auth, user_id) => requestPost(withAuth(auth, { action: 'deleteUser', user_id }))
  };
})();
