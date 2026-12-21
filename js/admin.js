/**
 * Lógica del Panel de Administración Multi-Rol (admin.html)
 * Roles:
 *  - master (Super Admin 'admin'): Campañas, Usuarios, Seguimiento Global, Plantillas, Ganadores y Plataforma
 *  - profesor: Seguimiento de su campaña, Gestión de estudiantes de su grupo, Plantilla de campaña y Ganadores
 *  - personal: Boletas, Aportes, Plantilla de su rifa, Ganadores y Mi Perfil
 *  - estudiante: Mis Boletas (números asignados al valor oficial), Mis Aportes y Mi Perfil / Pagos
 */
(function () {
  let adminAuth = {
    user: sessionStorage.getItem('panama_admin_user') || '',
    pin: '',
    token: sessionStorage.getItem('panama_admin_token') || ''
  };
  sessionStorage.removeItem('panama_admin_pin');
  const privateReqPhotoCache = new Map();
  let currentUser = null;
  let hasSetInitialTab = false;
  let recentPasswords = {};
  let adminData = {
    tickets: [],
    abonos: [],
    campaignOtherNumbers: [],
    duplicateAlerts: [],
    donations: [],
    winners: [],
    users: [],
    campaigns: [],
    campaign: null,
    overview: [],
    requirements: [],
    myRequirementsState: {},
    config: {},
    stats: {}
  };
  let currentWinnerPhotos = [];
  let currentPlans = [];
  let currentDestinos = [];
  let currentRequirements = [];
  let activeDetailStudentId = '';
  let defaultAiPromptText = '';
  let aiScannedRows = [];
  let aiScanRunning = false;
  let aiScanAborted = false;
  let refreshAiResultsHook = null;

  const SESSION_IDLE_LIMIT_MS = 15 * 60 * 1000; // 15 minutos
  const SESSION_IDLE_WARN_MS = 14 * 60 * 1000;  // aviso al minuto 14
  const SESSION_ACTIVITY_KEY = 'panama_admin_last_activity';
  let sessionIdleInterval = null;
  let sessionIdleListenersAttached = false;
  let sessionIdleWarningShown = false;
  let lastActivityWriteMs = 0;

  function getLastSessionActivity() {
    return Number(sessionStorage.getItem(SESSION_ACTIVITY_KEY) || 0);
  }

  function isSessionIdleExpired() {
    const last = getLastSessionActivity();
    return last > 0 && (Date.now() - last >= SESSION_IDLE_LIMIT_MS);
  }

  function hasActiveAdminCredentials() {
    return Boolean(adminAuth && (adminAuth.token || adminAuth.pin));
  }

  function touchSessionActivity(force) {
    if (!hasActiveAdminCredentials()) return;
    const now = Date.now();
    if (!force && (now - lastActivityWriteMs < 3000)) return;
    sessionStorage.setItem(SESSION_ACTIVITY_KEY, String(now));
    lastActivityWriteMs = now;
    sessionIdleWarningShown = false;
  }

  function stopSessionIdleMonitor() {
    if (sessionIdleInterval) {
      clearInterval(sessionIdleInterval);
      sessionIdleInterval = null;
    }
    sessionIdleWarningShown = false;
  }

  function forceIdleLogout(customMessage) {
    stopSessionIdleMonitor();
    clearAdminSession();
    hasSetInitialTab = false;
    document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
    const adminAppEl = document.getElementById('adminApp');
    if (adminAppEl) adminAppEl.style.display = 'none';
    const loginScreenEl = document.getElementById('loginScreen');
    if (loginScreenEl) loginScreenEl.style.display = 'flex';
    const pinInputEl = document.getElementById('pinInput');
    if (pinInputEl) pinInputEl.value = '';
    const errEl = document.getElementById('loginError');
    if (errEl) {
      errEl.textContent = customMessage || '⏱️ Tu sesión se cerró automáticamente por seguridad tras 15 minutos de inactividad. Vuelve a iniciar sesión.';
      errEl.style.display = 'block';
    }
  }

  function checkSessionIdle() {
    if (!hasActiveAdminCredentials()) return;
    const last = getLastSessionActivity();
    if (!last) {
      touchSessionActivity(true);
      return;
    }
    const elapsed = Date.now() - last;
    if (elapsed >= SESSION_IDLE_LIMIT_MS) {
      forceIdleLogout();
      return;
    }
    if (elapsed >= SESSION_IDLE_WARN_MS && !sessionIdleWarningShown) {
      sessionIdleWarningShown = true;
      showToast('⚠️ Tu sesión se cerrará en 1 minuto por inactividad.');
    }
  }

  function onUserActivity() {
    if (!hasActiveAdminCredentials()) return;
    if (isSessionIdleExpired()) {
      forceIdleLogout();
      return;
    }
    touchSessionActivity(false);
  }

  function onVisibilityOrFocus() {
    if (document.visibilityState === 'visible') {
      checkSessionIdle();
    }
  }

  function startSessionIdleMonitor() {
    touchSessionActivity(true);
    if (!sessionIdleListenersAttached) {
      ['pointerdown', 'mousedown', 'keydown', 'touchstart', 'scroll', 'mousemove'].forEach((evt) => {
        window.addEventListener(evt, onUserActivity, { passive: true });
      });
      document.addEventListener('visibilitychange', onVisibilityOrFocus);
      window.addEventListener('focus', onVisibilityOrFocus);
      sessionIdleListenersAttached = true;
    }
    if (sessionIdleInterval) clearInterval(sessionIdleInterval);
    sessionIdleInterval = setInterval(checkSessionIdle, 15000);
  }

  function saveAdminSession(user, secret, isToken) {
    const cleanUser = String(user || 'admin').trim().toLowerCase();
    const cleanSecret = String(secret || '').trim();
    if (isToken && cleanSecret) {
      adminAuth = { user: cleanUser, pin: '', token: cleanSecret };
      sessionStorage.setItem('panama_admin_token', cleanSecret);
    } else {
      adminAuth = { user: cleanUser, pin: cleanSecret, token: '' };
      sessionStorage.removeItem('panama_admin_token');
    }
    sessionStorage.removeItem('panama_admin_pin');
    sessionStorage.setItem('panama_admin_user', cleanUser);
    const now = Date.now();
    sessionStorage.setItem(SESSION_ACTIVITY_KEY, String(now));
    lastActivityWriteMs = now;
    sessionIdleWarningShown = false;
  }

  function clearAdminSession() {
    stopSessionIdleMonitor();
    privateReqPhotoCache.clear();
    adminAuth = { user: '', pin: '', token: '' };
    currentUser = null;
    sessionStorage.removeItem('panama_admin_user');
    sessionStorage.removeItem('panama_admin_pin');
    sessionStorage.removeItem('panama_admin_token');
    sessionStorage.removeItem(SESSION_ACTIVITY_KEY);
    lastActivityWriteMs = 0;
  }

  function isMasterRole() {
    return currentUser && currentUser.rol === 'master';
  }

  function isProfRole() {
    return currentUser && currentUser.rol === 'profesor';
  }

  function isIndependentRole() {
    return currentUser && (currentUser.rol === 'independiente' || currentUser.rol === 'personal');
  }

  function isSellerRole() {
    return currentUser && (currentUser.rol === 'estudiante' || isIndependentRole());
  }

  function getPublicBaseHref() {
    const publicBase = (window.PANAMA_CONFIG && window.PANAMA_CONFIG.PUBLIC_SITE_URL)
      ? window.PANAMA_CONFIG.PUBLIC_SITE_URL.replace(/\/+$/, '')
      : '';
    if (publicBase) return publicBase + '/';
    const viewBtn = document.getElementById('btnViewPublicPage');
    if (viewBtn && !viewBtn.dataset.baseHref) {
      viewBtn.dataset.baseHref = viewBtn.getAttribute('href') || 'campana.html';
    }
    return (viewBtn && viewBtn.dataset.baseHref) ? viewBtn.dataset.baseHref : 'campana.html';
  }

  function getPublicPageUrl(uid) {
    const base = getPublicBaseHref();
    const id = String(uid || (currentUser && currentUser.user_id) || 'cesar').trim().toLowerCase() || 'cesar';
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'u=' + encodeURIComponent(id);
  }

  function getCampaignShareUrl(cid) {
    const base = getPublicBaseHref();
    if (!cid) return base;
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'camp=' + encodeURIComponent(cid);
  }

  function getAdminShareUrl() {
    const publicBase = (window.PANAMA_CONFIG && window.PANAMA_CONFIG.PUBLIC_SITE_URL)
      ? window.PANAMA_CONFIG.PUBLIC_SITE_URL.replace(/\/+$/, '')
      : '';
    if (publicBase) return publicBase + '/admin.html';
    return window.location.href.split('?')[0];
  }

  function switchTab(tabId) {
    let activeBtn = null;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const isMatch = b.dataset.tab === tabId;
      b.classList.toggle('active', isMatch);
      if (isMatch) activeBtn = b;
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === tabId);
    });
    if (activeBtn && window.innerWidth <= 768 && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCOP(val) {
    return '$' + Number(val || 0).toLocaleString('es-CO');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function openModal(id) { document.getElementById(id).classList.add('open'); }
  function closeModal(id) { document.getElementById(id).classList.remove('open'); }

  function extractDriveFileId(url) {
    const clean = String(url || '').trim();
    let m = clean.match(/lh3\.googleusercontent\.com\/d\/([^/?#]+)/);
    if (m && m[1]) return m[1];
    m = clean.match(/drive\.google\.com\/[^?#]*[?&]id=([^&]+)/);
    if (m && m[1]) return m[1];
    m = clean.match(/drive\.google\.com\/file\/d\/([^/?#]+)/);
    if (m && m[1]) return m[1];
    return '';
  }

  function applySafeImageSrc(imgEl, url) {
    if (!imgEl) return;
    const cleanUrl = String(url || '').trim();
    imgEl.referrerPolicy = 'no-referrer';
    delete imgEl.dataset.fallbackTried;
    if (!cleanUrl) {
      imgEl.onerror = null;
      imgEl.src = '';
      return;
    }
    const driveId = extractDriveFileId(cleanUrl);
    if (driveId) {
      imgEl.onerror = function () {
        if (imgEl.dataset.fallbackTried === '1') return;
        imgEl.dataset.fallbackTried = '1';
        const isLh3 = cleanUrl.indexOf('lh3.googleusercontent.com') !== -1;
        imgEl.src = isLh3
          ? ('https://drive.google.com/thumbnail?id=' + encodeURIComponent(driveId) + '&sz=w1000')
          : ('https://lh3.googleusercontent.com/d/' + encodeURIComponent(driveId));
      };
    } else {
      imgEl.onerror = null;
    }
    imgEl.src = cleanUrl;
  }

  function setPreviewImageWithPlaceholder(imgId, phId, url, emptyText) {
    const img = document.getElementById(imgId);
    const ph = document.getElementById(phId);
    if (!img) return;
    if (url && String(url).trim()) {
      applySafeImageSrc(img, String(url).trim());
      img.style.display = 'block';
      if (ph) ph.style.display = 'none';
    } else {
      applySafeImageSrc(img, '');
      img.style.display = 'none';
      if (ph) {
        if (emptyText) ph.textContent = emptyText;
        ph.style.display = 'block';
      }
    }
  }

  function getCampaignLabel(cid) {
    const id = cid || 'panama-uniajc-2027';
    const list = Array.isArray(adminData.campaigns) ? adminData.campaigns : [];
    const found = list.find((c) => c.campaign_id === id);
    if (found) return found.nombre || id;
    if (adminData.campaign && adminData.campaign.campaign_id === id) return adminData.campaign.nombre || id;
    return id === 'panama-uniajc-2027' ? 'Rumbo a Panamá 2027' : id;
  }

  function getEditableCampaign() {
    if (isMasterRole()) {
      const list = Array.isArray(adminData.campaigns) ? adminData.campaigns : [];
      const sel = document.getElementById('tplCampaignSelect');
      const cid = (sel && sel.value) || 'panama-uniajc-2027';
      return list.find((c) => c.campaign_id === cid) || list[0] || adminData.campaign || null;
    }
    return adminData.campaign || null;
  }

  function applyRoleUI(user) {
    currentUser = user || { user_id: 'Admin', nombre: 'Administrador Rifity', rol: 'master' };
    const isMaster = isMasterRole();
    const isProf = isProfRole();
    const isIndep = isIndependentRole();
    const isSeller = isSellerRole();
    const isStudent = isSeller && !isIndep;

    document.title = (currentUser.nombre || currentUser.user_id) + ' · Rifity';

    const badge = document.getElementById('adminUserBadge');
    if (badge) {
      const icon = isMaster ? '👑 ' : (isProf ? '👩‍🏫 ' : (isIndep ? '👤 ' : '🎓 '));
      const roleTag = isMaster ? 'Super Admin' : (isProf ? 'Profesor' : (isIndep ? 'Independiente' : 'Estudiante'));
      badge.textContent = icon + (currentUser.nombre || currentUser.user_id) + ' · ' + roleTag;
    }

    const viewBtn = document.getElementById('btnViewPublicPage');
    if (viewBtn) {
      if (isMaster) {
        viewBtn.href = getPublicBaseHref();
        viewBtn.textContent = '🌎 Ver Rifity';
      } else if (isProf) {
        viewBtn.href = getCampaignShareUrl(currentUser.campaign_id);
        viewBtn.textContent = '🌎 Ver campaña';
      } else {
        viewBtn.href = getPublicPageUrl(currentUser.user_id);
        viewBtn.textContent = '🌎 Ver mi página';
      }
    }

    const copyBtn = document.getElementById('btnCopyPublicLink');
    if (copyBtn) {
      copyBtn.style.display = isMaster ? 'none' : 'inline-flex';
      copyBtn.textContent = isProf ? '🔗 Copiar enlace campaña' : '🔗 Copiar mi enlace';
    }

    const saasGrid = document.getElementById('adminSaaSGrid');
    if (saasGrid) saasGrid.style.display = isMaster ? 'grid' : 'none';

    const finGrid = document.getElementById('financeGrid');
    if (finGrid) finGrid.style.display = isSeller ? 'grid' : 'none';

    const setDisplay = (id, show, disp) => {
      const el = document.getElementById(id);
      if (el) el.style.display = show ? (disp || '') : 'none';
    };

    const campIsPersonal = Boolean(adminData.campaign && adminData.campaign.tipo_campana === 'personal');
    const canManageUsers = isMaster || (isProf && !campIsPersonal);
    const canUseRequirements = (isProf && !campIsPersonal) || isStudent;

    setDisplay('tabBtnMaestro', isProf);
    setDisplay('tabBtnRequisitos', canUseRequirements);
    setDisplay('tabBtnCampanas', isMaster);
    setDisplay('tabBtnUsuarios', canManageUsers);
    setDisplay('tabBtnPlantilla', isProf || isIndep);
    setDisplay('tabBtnGanadores', isProf || isIndep);
    setDisplay('tabBtnBoletas', isSeller);
    setDisplay('tabBtnAportes', isSeller);
    setDisplay('tabBtnConfig', true);

    const reqTabBtn = document.getElementById('tabBtnRequisitos');
    if (reqTabBtn && isProf) {
      reqTabBtn.textContent = '📋 Requisitos';
    }
    setDisplay('profRequirementsPanel', isProf && !campIsPersonal, 'block');
    setDisplay('studentRequirementsPanel', isStudent, 'block');
    setDisplay('studentProfileReqCard', isStudent && currentRequirements.length > 0, 'flex');

    const cfgBtn = document.getElementById('tabBtnConfig');
    if (cfgBtn) {
      cfgBtn.textContent = isMaster ? '⚙️ Plataforma' : (isProf ? '🔐 Mi Cuenta' : '⚙️ Mi Perfil y Pagos');
    }
    const tplBtn = document.getElementById('tabBtnPlantilla');
    if (tplBtn) {
      tplBtn.textContent = isIndep ? '🎨 Mi Rifa (Plantilla)' : '🎨 Plantilla del Grupo';
    }
    const usrBtn = document.getElementById('tabBtnUsuarios');
    if (usrBtn) {
      usrBtn.textContent = isProf ? '🎓 Estudiantes' : '👥 Clientes';
    }

    setDisplay('masterOverviewCard', isProf, 'block');
    setDisplay('masterCampaignsCard', isMaster, 'block');
    setDisplay('masterUsersCard', canManageUsers, 'block');
    setDisplay('profCampaignBanner', isProf, 'block');
    setDisplay('sellerProfilePanel', isSeller, 'block');
    setDisplay('platformConfigPanel', isMaster, 'block');
    setDisplay('profAccountPanel', isProf, 'block');
    setDisplay('studentLockedNotice', isStudent, 'block');

    document.querySelectorAll('[data-master-only="true"]').forEach((el) => {
      el.style.display = isMaster ? '' : 'none';
    });

    // Ajustes específicos de Usuarios para Profesor vs Super Admin
    setDisplay('usrRolGroup', isMaster, 'block');
    setDisplay('usrCampaignGroup', isMaster, 'block');
    const uFormTitle = document.getElementById('userFormTitle');
    const uFormSub = document.getElementById('userFormSubtitle');
    if (uFormTitle && document.getElementById('usrEditMode').value === 'create') {
      uFormTitle.textContent = isProf
        ? '🎓 Crear / Administrar Estudiantes de mi Campaña'
        : '👥 Crear / Administrar Clientes (Profesores e Independientes)';
    }
    if (uFormSub) {
      uFormSub.textContent = isProf
        ? 'Crea las cuentas de los estudiantes de tu grupo, genera sus contraseñas y envíales su enlace por WhatsApp.'
        : 'Crea cuentas de Profesor (para campañas grupales) o Independientes (se les crea automáticamente su rifa personal), y envía los accesos por WhatsApp.';
    }
    syncUserRoleFormFields();

    // Bloqueo de precios de boleta para estudiantes (definidos en la plantilla del profesor)
    const lockPrice = isStudent;
    ['bulkPrice', 'rangePrice', 'etPrecio'].forEach((pid) => {
      const inp = document.getElementById(pid);
      if (!inp) return;
      inp.readOnly = lockPrice;
      inp.style.background = lockPrice ? '#F1F5F9' : '';
      inp.style.color = lockPrice ? '#475569' : '';
      inp.style.cursor = lockPrice ? 'not-allowed' : '';
    });

    const defaultTab = isMaster ? 'tabCampanas' : (isProf ? 'tabMaestro' : 'tabBoletas');
    if (!hasSetInitialTab) {
      hasSetInitialTab = true;
      switchTab(defaultTab);
    } else {
      const activeBtn = document.querySelector('.tab-btn.active');
      if (!activeBtn || activeBtn.style.display === 'none') {
        switchTab(defaultTab);
      }
    }
  }

  function renderFinance() {
    const s = adminData.stats || {};
    document.getElementById('finTotal').textContent = formatCOP(s.totalRecaudado);
    document.getElementById('finTotalSub').textContent =
      'Boletas: ' + formatCOP(s.recaudadoBoletas) + ' · Aportes: ' + formatCOP(s.recaudadoAportes);
    document.getElementById('finEfectivo').textContent = formatCOP(s.recaudadoEfectivo);
    document.getElementById('finCuenta').textContent = formatCOP(s.recaudadoCuenta);
    document.getElementById('finPendiente').textContent = formatCOP(s.pendientePorCobrar);
    document.getElementById('finFalta').textContent = formatCOP(s.faltaMeta);
    const metaTxt = Number(s.metaDinero || 0) > 0 ? ('Meta: ' + formatCOP(s.metaDinero) + ' · ') : '';
    document.getElementById('finBoletasSub').textContent =
      metaTxt + (s.porcentajeAvance || 0) + '% · ' + (s.vendidas || 0) + ' / ' + Number(s.totalBoletas || 0) + ' boletas';
  }

  function renderTicketQuotaBanner() {
    const banner = document.getElementById('studentTicketQuotaBanner');
    if (!banner || !isSellerRole()) return;
    const c = adminData.config || {};
    const precio = Number(c.precio_boleta || 50000);
    const metaDin = Number((adminData.stats && adminData.stats.metaDinero) || c.meta_dinero || 0);
    const loaded = (adminData.tickets || []).length;
    const campName = (adminData.campaign && adminData.campaign.nombre) || c.campaign_nombre || 'tu campaña';
    banner.innerHTML =
      '<div>🎟️ <strong>' + escapeHtml(campName) + ':</strong> Tienes <strong>' + loaded + '</strong> boleta(s) cargadas</div>' +
      '<div>💵 Boleta: <strong>' + formatCOP(precio) + ' COP</strong>' +
      (metaDin > 0 ? (' · 🎯 Meta viaje: <strong>' + formatCOP(metaDin) + ' COP</strong>') : '') + '</div>';
    banner.style.display = 'flex';
  }

  function formatWhatsAppPhone(rawPhone) {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    if (digits.length < 7) return '';
    if (digits.length === 10 && digits.charAt(0) === '3') return '57' + digits;
    return digits;
  }

  function buildTicketReceiptWaUrl(ticket) {
    if (!ticket) return '';
    const waDigits = formatWhatsAppPhone(ticket.celular);
    if (!waDigits) return '';
    const nums = [ticket.numero, ticket.numero2, ticket.numero3]
      .map((x) => String(x || '').trim())
      .filter(Boolean);
    const numsList = nums.map((n, idx) => (idx + 1) + '. ' + n).join('\n');
    const precio = Number(ticket.precio || (adminData.config && adminData.config.precio_boleta) || 40000);
    const pagado = Number(ticket.monto_pagado || 0);
    const isFullPaid = (ticket.estado === 'vendida' && (pagado === 0 || pagado >= precio)) || (precio > 0 && pagado >= precio);
    const effectivePaid = (ticket.estado === 'vendida' && pagado === 0) ? precio : pagado;
    const saldo = Math.max(0, precio - effectivePaid);
    const winnersUrl = getPublicPageUrl() + '#ganadores';
    const buyerName = String(ticket.nombre || '').trim();

    let paymentLine = '';
    if (isFullPaid) {
      paymentLine = 'Confirmamos el pago total de tu boleta (' + formatCOP(effectivePaid || precio) + ').';
    } else if (effectivePaid > 0) {
      paymentLine = 'Confirmamos tu abono de ' + formatCOP(effectivePaid) + ' (saldo pendiente: ' + formatCOP(saldo) +
        (ticket.fecha_compromiso ? (', compromiso: ' + ticket.fecha_compromiso) : '') + ').';
    } else {
      paymentLine = 'Confirmamos la reserva de tu boleta (valor: ' + formatCOP(precio) +
        (ticket.fecha_compromiso ? (', fecha compromiso: ' + ticket.fecha_compromiso) : '') + ').';
    }

    const numsHeader = nums.length === 3
      ? 'Los tres números de tu sorteo son:'
      : (nums.length > 1 ? 'Los números de tu sorteo son:' : 'El número de tu sorteo es:');

    const msg =
      'Hola' + (buyerName ? (' *' + buyerName + '*') : '') + ', gracias por apoyarme 🙌\n' +
      paymentLine + '\n\n' +
      numsHeader + '\n' +
      numsList + '\n\n' +
      'Una vez tengamos ganador será publicado en nuestra sección de ganadores:\n' +
      winnersUrl;

    return 'https://wa.me/' + waDigits + '?text=' + encodeURIComponent(msg);
  }

  function renderTicketsTable() {
    const tbody = document.getElementById('adminTicketsBody');
    if (!tbody) return;
    const filter = document.getElementById('adminTicketFilter').value;
    const q = document.getElementById('adminTicketSearch').value.trim().toLowerCase();
    const precioBase = Number(adminData.config.precio_boleta || 40000);

    const rows = (adminData.tickets || []).filter((t) => {
      const precio = Number(t.precio || precioBase);
      const pagado = Number(t.monto_pagado || 0);
      const saldo = Math.max(0, precio - pagado);

      if (filter === 'saldo') {
        if (!(t.estado === 'reservada' || (t.estado === 'vendida' && saldo > 0))) return false;
      } else if (filter !== 'all' && t.estado !== filter) {
        return false;
      }

      if (q) {
        const hay = (t.numero + ' ' + (t.numero2 || '') + ' ' + (t.numero3 || '') + ' ' + t.nombre + ' ' + t.celular + ' ' + (t.direccion || '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="td-empty" style="text-align:center;color:var(--text-muted);padding:26px;">No hay boletas para mostrar. Usa el formulario superior para cargar tus números.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((t) => {
      const precio = Number(t.precio || precioBase);
      const pagado = Number(t.monto_pagado || 0);
      const saldo = Math.max(0, precio - pagado);
      const modText = t.modalidad_pago
        ? (t.modalidad_pago + (t.num_cuotas ? ' (' + t.num_cuotas + 'c)' : ''))
        : '—';
      const statusLabel = t.estado === 'reservada'
        ? 'Reservada · Debe'
        : (t.estado === 'vendida' ? 'Vendida · Pagó' : 'Disponible');

      return (
        '<tr>' +
          '<td data-label="Boleta"><div><strong>' + escapeHtml(t.numero) + '</strong>' +
            (t.numero2 ? '<div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(t.numero2) + '</div>' : '') +
            (t.numero3 ? '<div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(t.numero3) + '</div>' : '') +
          '</div></td>' +
          '<td data-label="Estado"><span class="badge badge-' + escapeHtml(t.estado) + '">' + escapeHtml(statusLabel) + '</span></td>' +
          '<td data-label="Comprador"><div><div><strong>' + escapeHtml(t.nombre || '—') + '</strong></div>' +
            '<div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(t.celular || '') + '</div>' +
            (t.direccion ? '<div style="font-size:0.75rem;color:var(--text-muted);">📍 ' + escapeHtml(t.direccion) + '</div>' : '') +
          '</div></td>' +
          '<td data-label="Método">' + escapeHtml(t.metodo_pago || '—') + '</td>' +
          '<td data-label="Modalidad / Cuotas">' + escapeHtml(modText) + '</td>' +
          '<td data-label="Pagado / Saldo"><div><div style="font-weight:700;color:#15803D;">' + formatCOP(pagado) + '</div>' +
            (saldo > 0 && t.estado !== 'disponible' ? '<div style="font-size:0.76rem;color:#B45309;">Falta: ' + formatCOP(saldo) + '</div>' : '') +
          '</div></td>' +
          '<td data-label="Compromiso">' + escapeHtml(t.fecha_compromiso || '—') + '</td>' +
          '<td class="td-actions"><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            (t.estado !== 'disponible' && formatWhatsAppPhone(t.celular)
              ? '<button type="button" class="btn btn-success btn-sm btn-wa-ticket" data-num="' + escapeHtml(t.numero) + '" title="Enviar comprobante y números por WhatsApp">💬 WA</button>'
              : '') +
            '<button class="btn btn-ghost btn-sm btn-edit-ticket" data-num="' + escapeHtml(t.numero) + '">✏️ Editar</button>' +
            '<button class="btn btn-danger btn-sm btn-del-ticket" data-num="' + escapeHtml(t.numero) + '">🗑️</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderDonationsTable() {
    const tbody = document.getElementById('adminDonationsBody');
    if (!tbody) return;
    const list = adminData.donations || [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="td-empty" style="text-align:center;color:var(--text-muted);padding:26px;">Aún no hay aportes voluntarios registrados.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map((d) =>
      '<tr>' +
        '<td data-label="ID"><code>' + escapeHtml(d.id) + '</code></td>' +
        '<td data-label="Persona"><div><div><strong>' + escapeHtml(d.nombre) + '</strong></div>' +
          '<div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(d.celular || '') + '</div></div></td>' +
        '<td data-label="Categoría">' + escapeHtml(d.categoria || 'Aporte Libre') + '</td>' +
        '<td data-label="Monto"><strong>' + formatCOP(d.monto) + '</strong></td>' +
        '<td data-label="Método">' + escapeHtml(d.metodo_pago || 'Nequi') + '</td>' +
        '<td data-label="Estado"><span class="badge badge-' + escapeHtml(d.estado) + '">' + escapeHtml(d.estado) + '</span></td>' +
        '<td data-label="Notas" style="max-width:180px;">' + escapeHtml(d.notas || '—') + '</td>' +
        '<td class="td-actions"><div style="display:flex;gap:6px;">' +
          (d.estado !== 'confirmado' ? '<button class="btn btn-success btn-sm btn-confirm-don" data-id="' + escapeHtml(d.id) + '">✓</button>' : '') +
          '<button class="btn btn-ghost btn-sm btn-edit-don" data-id="' + escapeHtml(d.id) + '">✏️</button>' +
          '<button class="btn btn-danger btn-sm btn-del-don" data-id="' + escapeHtml(d.id) + '">🗑️</button>' +
        '</div></td>' +
      '</tr>'
    ).join('');
  }

  function renderSellerPlansSummary() {
    const box = document.getElementById('sellerPlansPreview');
    if (!box) return;
    const c = adminData.config || {};
    const plans = parseRewardPlans(c.planes_aportes_json, false);
    if (plans.length === 0) {
      box.innerHTML = '<div style="color:var(--text-muted);font-size:0.86rem;">No hay planes configurados en la campaña.</div>';
      return;
    }
    box.innerHTML = plans.map((p) => {
      const isFree = Boolean(p.es_libre || Number(p.monto || 0) <= 0);
      const amtLabel = isFree ? ('✨ ' + escapeHtml(p.monto_texto || 'Tú eliges')) : (formatCOP(p.monto) + ' COP');
      return (
        '<div class="synced-preview-item">' +
          '<div class="synced-preview-top"><span>' + escapeHtml(p.icono || '✨') + '</span><strong>' + escapeHtml(p.titulo || '') + '</strong></div>' +
          '<div class="synced-preview-amt">' + amtLabel + '</div>' +
          '<div class="synced-preview-desc">' + escapeHtml(p.descripcion || '') + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderWinnerPhotosPreview() {
    const box = document.getElementById('winPhotosPreview');
    if (!box) return;
    if (currentWinnerPhotos.length === 0) {
      box.innerHTML = '<span style="font-size:0.84rem;color:var(--text-muted);">Aún no has agregado fotos para este ganador.</span>';
      return;
    }
    box.innerHTML = currentWinnerPhotos.map((url, idx) =>
      '<div class="winner-photo-thumb">' +
        '<img src="' + escapeHtml(url) + '" alt="Foto ' + (idx + 1) + '" />' +
        '<button type="button" class="winner-photo-remove" data-remove-wphoto="' + idx + '" title="Quitar foto">&times;</button>' +
      '</div>'
    ).join('');
  }

  function resetWinnerForm() {
    const form = document.getElementById('winnerForm');
    if (form) form.reset();
    document.getElementById('winId').value = '';
    const winCampEl = document.getElementById('winCampaign');
    if (winCampEl && winCampEl.options.length > 0) winCampEl.value = 'panama-uniajc-2027';
    document.getElementById('winnerFormTitle').textContent = '🏆 Publicar Ganador del Sorteo';
    document.getElementById('btnSaveWinner').textContent = '💾 Guardar y publicar ganador';
    document.getElementById('btnCancelWinnerEdit').style.display = 'none';
    currentWinnerPhotos = [];
    renderWinnerPhotosPreview();
  }

  function renderWinnersTable() {
    const tbody = document.getElementById('adminWinnersBody');
    if (!tbody) return;
    const list = adminData.winners || [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="td-empty" style="text-align:center;color:var(--text-muted);padding:22px;">Aún no hay ganadores publicados. La sección pública permanece oculta hasta que publiques el primero.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map((w) => {
      const photos = Array.isArray(w.fotos) ? w.fotos : [];
      const thumb = photos.length > 0
        ? '<img src="' + escapeHtml(photos[0]) + '" alt="" style="width:72px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />'
        : '<div style="width:72px;height:52px;border-radius:8px;background:#FEF3C7;color:#92400E;display:flex;align-items:center;justify-content:center;font-size:1.3rem;">🏆</div>';
      return '<tr>' +
        '<td data-label="Foto">' + thumb + '</td>' +
        '<td data-label="Ganador / Boleta"><div><div><strong>' + escapeHtml(w.nombre) + '</strong></div><div style="font-size:0.78rem;color:var(--text-muted);">' + (w.boleta ? 'Boleta #' + escapeHtml(w.boleta) : '—') + '</div></div></td>' +
        '<td data-label="Premio / Fecha"><div><div><strong>' + escapeHtml(w.premio) + '</strong></div><div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(w.fecha_sorteo || '—') + ' · ' + escapeHtml(getCampaignLabel(w.campaign_id)) + '</div></div></td>' +
        '<td data-label="Reseña y Fotos" style="max-width:260px;"><div><div>' + escapeHtml(w.resena || '—') + '</div><div style="font-size:0.76rem;color:var(--uniajc-blue);font-weight:700;">' + photos.length + ' foto(s)</div></div></td>' +
        '<td class="td-actions"><div style="display:flex;gap:6px;">' +
          '<button class="btn btn-ghost btn-sm btn-edit-win" data-id="' + escapeHtml(w.id) + '">✏️</button>' +
          '<button class="btn btn-danger btn-sm btn-del-win" data-id="' + escapeHtml(w.id) + '">🗑️</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  function compressPhotoForGallery(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Error leyendo archivo'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagen no válida'));
        img.onload = () => {
          const maxDim = 1400;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function compressPhotoForAI(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Error leyendo archivo'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagen no válida'));
        img.onload = () => {
          const maxDim = 1600;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const base64Data = canvas.toDataURL('image/jpeg', 0.86);

          const thumbMax = 180;
          const tScale = Math.min(1, thumbMax / Math.max(img.width, img.height));
          const tw = Math.max(1, Math.round(img.width * tScale));
          const th = Math.max(1, Math.round(img.height * tScale));
          const tCanvas = document.createElement('canvas');
          tCanvas.width = tw;
          tCanvas.height = th;
          tCanvas.getContext('2d').drawImage(img, 0, 0, tw, th);
          const thumbUrl = tCanvas.toDataURL('image/jpeg', 0.72);

          resolve({ base64Data, thumbUrl, previewUrl: base64Data });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function compressSponsorLogo(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Error leyendo archivo'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagen no válida'));
        img.onload = () => {
          const maxDim = 800;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/png'));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Error leyendo archivo'));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }

  function loadImageFromSrc(src, withCors) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (withCors && !String(src || '').startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.onload = () => resolve(img);
      img.src = src;
    });
  }

  function normalizeImageTo1000(file) {
    return readFileAsDataUrl(file)
      .then((dataUrl) => loadImageFromSrc(dataUrl, false))
      .then((img) => {
        const canvas = document.createElement('canvas');
        canvas.width = 1000;
        canvas.height = 1000;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, 1000, 1000);
        const scale = Math.min(1000 / img.width, 1000 / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (1000 - dw) / 2, (1000 - dh) / 2, dw, dh);
        return canvas.toDataURL('image/png');
      });
  }

  function buildFrameShapePath(ctx, shape, cx, cy, R) {
    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.closePath();
      return;
    }
    if (shape === 'star6' || shape === 'star5') {
      const points = shape === 'star6' ? 6 : 5;
      const innerRatio = shape === 'star6' ? 0.56 : 0.48;
      const total = points * 2;
      for (let i = 0; i < total; i++) {
        const rad = i % 2 === 0 ? R : R * innerRatio;
        const angle = -Math.PI / 2 + (i * Math.PI) / points;
        const px = cx + Math.cos(angle) * rad;
        const py = cy + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      return;
    }
    if (shape === 'hexagon') {
      for (let i = 0; i < 6; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 3;
        const px = cx + Math.cos(angle) * R;
        const py = cy + Math.sin(angle) * R;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      return;
    }
    if (shape === 'rounded') {
      const s = R * 0.94;
      const cr = R * 0.34;
      const x = cx - s;
      const y = cy - s;
      const w = s * 2;
      const h = s * 2;
      ctx.moveTo(x + cr, y);
      ctx.lineTo(x + w - cr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
      ctx.lineTo(x + w, y + h - cr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
      ctx.lineTo(x + cr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
      ctx.lineTo(x, y + cr);
      ctx.quadraticCurveTo(x, y, x + cr, y);
      ctx.closePath();
    }
  }

  function renderFramedImageToCanvas(canvas, img, state, logicalSize, dpr) {
    const scaleDpr = dpr || 1;
    canvas.width = Math.round(logicalSize * scaleDpr);
    canvas.height = Math.round(logicalSize * scaleDpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scaleDpr, 0, 0, scaleDpr, 0, 0);
    ctx.clearRect(0, 0, logicalSize, logicalSize);
    if (!img || !img.width || !img.height) return;

    const cx = logicalSize / 2;
    const cy = logicalSize / 2;
    const shape = state.shape || 'circle';
    const zoom = Math.max(0.5, Math.min(3.0, Number(state.zoom || 1)));
    const ox = (Number(state.offsetX || 0)) * logicalSize;
    const oy = (Number(state.offsetY || 0)) * logicalSize;

    if (shape === 'none') {
      const baseScale = Math.min((logicalSize * 0.94) / img.width, (logicalSize * 0.94) / img.height);
      const s = baseScale * zoom;
      const dw = img.width * s;
      const dh = img.height * s;
      ctx.drawImage(img, cx + ox - dw / 2, cy + oy - dh / 2, dw, dh);
      return;
    }

    const borderPx = Math.max(0, Math.min(45, Number(state.borderWidth != null ? state.borderWidth : 18)));
    const lw = borderPx * (logicalSize / 1000);
    const margin = lw / 2 + logicalSize * 0.04;
    const R = Math.max(20, logicalSize / 2 - margin);
    const borderColor = state.borderColor || '#FFFFFF';

    ctx.save();
    ctx.shadowColor = 'rgba(7, 24, 58, 0.42)';
    ctx.shadowBlur = logicalSize * 0.032;
    ctx.shadowOffsetY = logicalSize * 0.014;
    ctx.fillStyle = borderPx > 0 ? borderColor : '#FFFFFF';
    buildFrameShapePath(ctx, shape, cx, cy, R);
    ctx.fill();
    ctx.restore();

    ctx.save();
    buildFrameShapePath(ctx, shape, cx, cy, R);
    ctx.clip();
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(0, 0, logicalSize, logicalSize);
    const baseScale = Math.max((R * 2) / img.width, (R * 2) / img.height);
    const s = baseScale * zoom;
    const dw = img.width * s;
    const dh = img.height * s;
    ctx.drawImage(img, cx + ox - dw / 2, cy + oy - dh / 2, dw, dh);
    ctx.restore();

    if (lw > 0) {
      ctx.save();
      buildFrameShapePath(ctx, shape, cx, cy, R);
      ctx.lineWidth = lw;
      ctx.strokeStyle = borderColor;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
  }

  function exportFramedDataUrl(img, state) {
    const outCanvas = document.createElement('canvas');
    renderFramedImageToCanvas(outCanvas, img, state, 1000, 1);
    return outCanvas.toDataURL('image/png');
  }

  function getDefaultFreePlan() {
    return {
      id: 'plan-libre',
      icono: '✨',
      titulo: 'Aporte Libre',
      monto: 0,
      es_libre: true,
      monto_texto: 'Tú eliges',
      descripcion: 'Apóyanos con el valor que nazca de tu corazón. Cada aporte, sin importar el monto, nos acerca un paso más a nuestra meta.',
      destacado: false,
      badge: ''
    };
  }

  function normalizeRewardPlan(p, idx) {
    const montoNum = Number((p && p.monto) || 0);
    const esLibre = Boolean((p && p.es_libre === true) || String((p && p.es_libre) || '').toLowerCase() === 'true' || montoNum <= 0);
    return {
      id: String((p && p.id) || ('plan-' + (idx + 1))).trim(),
      icono: String((p && p.icono) || '✨').trim() || '✨',
      titulo: String((p && p.titulo) || '').trim(),
      monto: esLibre ? 0 : Math.max(0, Math.round(montoNum)),
      es_libre: esLibre,
      monto_texto: String((p && p.monto_texto) || '').trim() || (esLibre ? 'Tú eliges' : ''),
      descripcion: String((p && p.descripcion) || '').trim(),
      destacado: Boolean(p && p.destacado),
      badge: String((p && p.badge) || '').trim()
    };
  }

  function parseRewardPlans(rawJson, allowDefaultFallback) {
    try {
      const parsed = JSON.parse(String(rawJson || '[]'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        const hasEsLibreKey = parsed.some((p) => p && typeof p === 'object' && Object.prototype.hasOwnProperty.call(p, 'es_libre'));
        const mapped = parsed.map((p, idx) => normalizeRewardPlan(p, idx));
        if (!hasEsLibreKey && !mapped.some((p) => p.es_libre)) {
          mapped.push(getDefaultFreePlan());
        }
        return mapped;
      }
    } catch (e) {}
    if (allowDefaultFallback === false) return [];
    try {
      const defs = JSON.parse(window.PANAMA_CONFIG.DEFAULTS.planes_aportes_json || '[]');
      if (Array.isArray(defs) && defs.length > 0) {
        return defs.map((p, idx) => normalizeRewardPlan(p, idx));
      }
    } catch (e2) {}
    return [getDefaultFreePlan()];
  }

  function parseMissionDestinations(cfg, allowDefaultFallback) {
    const normalizeList = (arr) => arr
      .filter((item) => item && typeof item === 'object' && String(item.titulo || '').trim())
      .map((item, idx) => ({
        id: String(item.id || ('dest-' + (idx + 1))).trim(),
        titulo: String(item.titulo || '').trim().slice(0, 120),
        descripcion: String(item.descripcion || '').trim().slice(0, 500),
        foto_url: String(item.foto_url || '').trim()
      }));

    if (cfg && cfg.mision_destinos_json !== undefined && String(cfg.mision_destinos_json).trim() !== '') {
      try {
        const parsed = JSON.parse(String(cfg.mision_destinos_json));
        if (Array.isArray(parsed)) return normalizeList(parsed);
      } catch (e) {}
    }

    const getDefaultDestinos = () => {
      try {
        const parsed = JSON.parse(window.PANAMA_CONFIG.DEFAULTS.mision_destinos_json || '[]');
        if (Array.isArray(parsed)) return normalizeList(parsed);
      } catch (e) {}
      return [];
    };

    if (cfg && cfg.mision_destinos && String(cfg.mision_destinos).trim()) {
      const rawNames = String(cfg.mision_destinos).split(',').map((s) => s.trim()).filter(Boolean);
      const defaults = allowDefaultFallback ? getDefaultDestinos() : [];
      const defaultMap = {};
      defaults.forEach((d) => { defaultMap[d.titulo.toLowerCase()] = d; });
      return rawNames.map((name, idx) => {
        const hit = defaultMap[name.toLowerCase()];
        return {
          id: hit ? hit.id : ('dest-leg-' + (idx + 1)),
          titulo: name.slice(0, 120),
          descripcion: hit ? hit.descripcion : '',
          foto_url: hit ? hit.foto_url : ''
        };
      });
    }

    if (allowDefaultFallback) return getDefaultDestinos();
    return [];
  }

  function syncDonationCategoryOptions() {
    const sel = document.getElementById('edCategoria');
    if (!sel) return;
    const prev = sel.value;
    const plansSrc = isSellerRole()
      ? parseRewardPlans((adminData.config && adminData.config.planes_aportes_json) || '[]', true)
      : currentPlans;
    let hasFreeOpt = false;
    let opts = plansSrc.map((p) => {
      const isFree = Boolean(p.es_libre || Number(p.monto || 0) <= 0);
      if (isFree) {
        hasFreeOpt = true;
        const label = p.titulo || 'Aporte Libre';
        return '<option value="' + escapeHtml(label) + '">' + escapeHtml(label) + '</option>';
      }
      const label = (p.titulo || 'Plan') + ' ($' + Number(p.monto || 0).toLocaleString('es-CO') + ')';
      return '<option value="' + escapeHtml(label) + '">' + escapeHtml(label) + '</option>';
    }).join('');
    if (!hasFreeOpt) opts += '<option value="Aporte Libre">Aporte Libre</option>';
    sel.innerHTML = opts;
    if (prev) {
      const hasPrev = Array.from(sel.options).some((o) => o.value === prev);
      if (!hasPrev) {
        const extra = document.createElement('option');
        extra.value = prev;
        extra.textContent = prev;
        sel.insertBefore(extra, sel.lastChild);
      }
      sel.value = prev;
    }
  }

  function populateCampaignSelects() {
    const list = (Array.isArray(adminData.campaigns) && adminData.campaigns.length)
      ? adminData.campaigns
      : [{ campaign_id: 'panama-uniajc-2027', nombre: 'Rumbo a Panamá 2027', institucion: 'UNIAJC' }];

    const ovSel = document.getElementById('ovCampaignFilter');
    if (ovSel) {
      const prev = ovSel.value || 'all';
      ovSel.innerHTML = '<option value="all">Todas las campañas</option>' + list.map((c) =>
        '<option value="' + escapeHtml(c.campaign_id) + '">' + escapeHtml(c.nombre) + (c.institucion ? ' (' + escapeHtml(c.institucion) + ')' : '') + '</option>'
      ).join('');
      if (Array.from(ovSel.options).some((o) => o.value === prev)) ovSel.value = prev;
    }

    ['usrCampaign', 'winCampaign', 'tplCampaignSelect', 'backupCampaignSelect'].forEach((elId) => {
      const sel = document.getElementById(elId);
      if (!sel) return;
      const prev = sel.value || 'panama-uniajc-2027';
      sel.innerHTML = list.map((c) =>
        '<option value="' + escapeHtml(c.campaign_id) + '">' + escapeHtml(c.nombre) + (c.institucion ? ' · ' + escapeHtml(c.institucion) : '') + '</option>'
      ).join('');
      if (Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
    });
  }

  function populateCityPresets() {
    const cities = Array.isArray(window.RIFITY_CITIES) ? window.RIFITY_CITIES : [];
    const grouped = {};
    cities.forEach((ct) => {
      const g = ct.group || 'Otras';
      if (!grouped[g]) grouped[g] = [];
      grouped[g].push(ct);
    });
    const optsHtml =
      '<option value="">— Seleccionar ciudad del catálogo —</option>' +
      Object.keys(grouped).map((grp) =>
        '<optgroup label="' + escapeHtml(grp) + '">' +
        grouped[grp].map((ct) =>
          '<option value="' + escapeHtml(ct.id) + '">' + escapeHtml(ct.name) + '</option>'
        ).join('') +
        '</optgroup>'
      ).join('') +
      '<option value="custom">✏️ Otra ciudad (coordenadas manuales)</option>';

    ['tplOriginCityPreset', 'tplDestCityPreset'].forEach((selId) => {
      const sel = document.getElementById(selId);
      if (sel && sel.options.length <= 1) {
        sel.innerHTML = optsHtml;
      }
    });
  }

  function matchCityPreset(lat, lng, name) {
    const cities = Array.isArray(window.RIFITY_CITIES) ? window.RIFITY_CITIES : [];
    const nLat = Number(lat);
    const nLng = Number(lng);
    const byCoords = cities.find((c) => Math.abs(c.lat - nLat) < 0.05 && Math.abs(c.lng - nLng) < 0.05);
    if (byCoords) return byCoords.id;
    const clean = String(name || '').trim().toLowerCase();
    const byName = cities.find((c) => c.name.toLowerCase() === clean);
    return byName ? byName.id : 'custom';
  }

  function resetCampaignForm() {
    const form = document.getElementById('campaignForm');
    if (form) form.reset();
    document.getElementById('campEditMode').value = 'create';
    document.getElementById('campId').readOnly = false;
    document.getElementById('campId').style.background = '';
    document.getElementById('campTipo').value = 'universidad';
    document.getElementById('campEstado').value = 'activa';
    document.getElementById('campDiasGracia').value = '30';
    document.getElementById('campaignFormTitle').textContent = '🚀 Crear y Administrar Campañas (Universidad / Rifa Personal)';
    document.getElementById('btnSaveCampaign').textContent = '💾 Crear campaña';
    document.getElementById('btnCancelCampaignEdit').style.display = 'none';
  }

  function renderMasterCampaignsTable() {
    const tbody = document.getElementById('masterCampaignsBody');
    if (!tbody) return;
    const list = Array.isArray(adminData.campaigns) ? adminData.campaigns : [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="td-empty" style="text-align:center;color:var(--text-muted);padding:20px;">No hay campañas creadas.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map((c) => {
      const eff = c.effective_estado || c.estado || 'activa';
      let stBadge = '<span class="badge badge-vendida">🟢 Activa</span>';
      if (eff === 'finalizada') {
        const dLeft = c.days_until_purge != null ? (' · Purga en ' + c.days_until_purge + 'd') : '';
        stBadge = '<span class="badge badge-reservada">🏁 Finalizada' + dLeft + '</span>';
      } else if (eff === 'archivada') {
        stBadge = '<span class="badge badge-disponible">📦 Archivada</span>';
      }
      const isPers = c.tipo_campana === 'personal';
      const isCol = c.tipo_campana === 'colegio' || Boolean(c.modo_menores);
      const tipoBadge = isPers ? '👤 Personal' : (isCol ? '🏫 Colegio' : '🎓 Universidad');
      const modeBadge = c.visual_mode === 'rifa' ? '🖼️ Banner' : '✈️ Mapa';
      const datesText = (c.fecha_inicio || 'Sin inicio') + ' → ' + (c.fecha_fin || 'Sin límite');
      const purgeNote = c.ultima_purga ? ('<div style="font-size:0.74rem;color:var(--text-muted);">Últ. purga: ' + escapeHtml(c.ultima_purga) + '</div>') : '';
      const campUrl = getCampaignShareUrl(c.campaign_id);

      return (
        '<tr>' +
          '<td data-label="ID / Tipo"><div><strong>' + escapeHtml(c.campaign_id) + '</strong><div style="font-size:0.75rem;color:var(--text-muted);">' + tipoBadge + ' · ' + modeBadge + '</div></div></td>' +
          '<td data-label="Campaña / Institución"><div><strong>' + escapeHtml(c.nombre) + '</strong><div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(c.institucion || '—') + '</div></div></td>' +
          '<td data-label="Vigencia"><div><div style="font-size:0.82rem;">' + escapeHtml(datesText) + '</div><div style="font-size:0.74rem;color:var(--text-muted);">+' + Number(c.dias_gracia != null ? c.dias_gracia : 30) + ' días post-cierre</div></div></td>' +
          '<td data-label="Estado / Purga"><div>' + stBadge + purgeNote + '</div></td>' +
          '<td class="td-actions"><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<a href="' + escapeHtml(campUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Abrir campaña">🌎</a>' +
            '<button type="button" class="btn btn-primary btn-sm btn-report-camp" data-id="' + escapeHtml(c.campaign_id) + '" title="Generar informe PDF de la campaña">📄 PDF</button>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-edit-camp" data-id="' + escapeHtml(c.campaign_id) + '" title="Editar vigencia y datos">✏️</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-purge-camp" data-id="' + escapeHtml(c.campaign_id) + '" title="Purgar estudiantes y bases de datos (conserva la campaña)">🧹</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderAdminSaaSKpis() {
    const camps = Array.isArray(adminData.campaigns) ? adminData.campaigns : [];
    const users = Array.isArray(adminData.users) ? adminData.users : [];
    const activeGroupCamps = camps.filter((c) => (c.effective_estado || c.estado) === 'activa' && c.tipo_campana !== 'personal');
    const totalGroupCamps = camps.filter((c) => c.tipo_campana !== 'personal');
    const activeProfs = users.filter((u) => u.rol === 'profesor' && u.activo === 'true');
    const activeIndep = users.filter((u) => (u.rol === 'independiente' || u.rol === 'personal') && u.activo === 'true');

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('saasCampanasActivas', activeGroupCamps.length);
    setTxt('saasCampanasSub', totalGroupCamps.length + ' campañas grupales registradas');
    setTxt('saasProfesores', activeProfs.length);
    setTxt('saasProfesoresSub', 'Coordinadores de grupo activos');
    setTxt('saasIndependientes', activeIndep.length);
    setTxt('saasIndepSub', 'Rifas personales activas');
  }

  function syncUserRoleFormFields() {
    const rolEl = document.getElementById('usrRol');
    const modeEl = document.getElementById('usrEditMode');
    const extraBox = document.getElementById('usrIndepExtraFields');
    const campBox = document.getElementById('usrCampaignGroup');
    if (!rolEl || !extraBox || !campBox) return;
    if (!isMasterRole()) {
      extraBox.style.display = 'none';
      campBox.style.display = 'none';
      return;
    }
    const isInd = rolEl.value === 'independiente';
    const isCreate = !modeEl || modeEl.value === 'create';
    extraBox.style.display = (isInd && isCreate) ? 'grid' : 'none';
    campBox.style.display = (isInd && isCreate) ? 'none' : 'block';
  }

  function renderMasterOverview() {
    const list = Array.isArray(adminData.overview) ? adminData.overview : [];
    const campFilterEl = document.getElementById('ovCampaignFilter');
    const filterEl = document.getElementById('ovFilter');
    const sortEl = document.getElementById('ovSort');
    const searchEl = document.getElementById('ovSearch');
    const tbody = document.getElementById('masterOverviewBody');
    if (!tbody) return;

    const campVal = (isMasterRole() && campFilterEl) ? campFilterEl.value : 'all';
    const campaignScoped = campVal === 'all'
      ? list
      : list.filter((x) => (x.campaign_id || 'panama-uniajc-2027') === campVal);

    const activeSellers = campaignScoped.filter((x) => x.activo && x.rol !== 'profesor' && x.rol !== 'master');
    const totalBoletas = campaignScoped.reduce((acc, x) => acc + Number(x.totalBoletas || 0), 0);
    const totalVendidas = campaignScoped.reduce((acc, x) => acc + Number(x.vendidas || 0), 0);
    const avgPct = activeSellers.length > 0
      ? Math.round((activeSellers.reduce((acc, x) => acc + Math.min(100, Math.max(0, Number(x.porcentajeAvance || 0))), 0) / activeSellers.length) * 10) / 10
      : 0;
    const totalRec = campaignScoped.reduce((acc, x) => acc + Number(x.recaudadoTotal || 0), 0);

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('ovEstudiantes', activeSellers.length);
    setTxt('ovTotalBoletas', totalBoletas);
    setTxt('ovVendidas', totalVendidas);
    setTxt('ovPromedio', avgPct + '%');
    setTxt('ovRecaudado', formatCOP(totalRec));

    const fVal = filterEl ? filterEl.value : 'all';
    const sVal = sortEl ? sortEl.value : 'pct_desc';
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';

    const filtered = campaignScoped.filter((u) => {
      if (fVal === 'con_ventas' && !(Number(u.porcentajeAvance || 0) > 0)) return false;
      if (fVal === 'sin_ventas' && Number(u.porcentajeAvance || 0) > 0) return false;
      if (fVal === 'inactivos' && u.activo) return false;
      if (q) {
        const hay = (String(u.nombre || '') + ' ' + String(u.user_id || '') + ' ' + String(u.campaign_nombre || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sVal === 'pct_asc') return (a.porcentajeAvance || 0) - (b.porcentajeAvance || 0);
      if (sVal === 'recaudado_desc') return (b.recaudadoTotal || 0) - (a.recaudadoTotal || 0);
      if (sVal === 'nombre_asc') return String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es');
      return (b.porcentajeAvance || 0) - (a.porcentajeAvance || 0);
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" class="td-empty" style="text-align:center;color:var(--text-muted);padding:24px;">No hay vendedores que coincidan con el filtro.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((u) => {
      const pct = Math.min(100, Math.max(0, Number(u.porcentajeAvance || 0)));
      const fillCls = pct >= 70 ? 'ov-fill-high' : (pct >= 30 ? 'ov-fill-mid' : 'ov-fill-low');
      const roleLabel = (u.rol === 'personal' || u.rol === 'independiente') ? 'Independiente' : 'Estudiante';
      const roleCls = 'role-badge role-badge-' + escapeHtml(u.rol || 'estudiante');
      const statusHtml = u.activo
        ? '<span class="badge badge-vendida">Activo</span>'
        : '<span class="badge badge-disponible">Inactivo</span>';
      const pubUrl = getPublicPageUrl(u.user_id);
      const waDigits = String(u.whatsapp || '').replace(/\D/g, '');
      const boletasDisplay = String(Number(u.totalBoletas || 0));
      const waMsg = encodeURIComponent(
        'Hola ' + (u.nombre || u.user_id) + '! Te escribimos desde el seguimiento de Rifity. Llevas un ' + pct + '% de avance hacia tu meta (' + (u.vendidas || 0) + ' boletas vendidas). ¿Cómo podemos apoyarte?'
      );
      const waBtn = waDigits
        ? '<a href="https://wa.me/' + escapeHtml(waDigits) + '?text=' + waMsg + '" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm">💬</a>'
        : '';

      const reqTotal = Number(u.requisitosTotal || 0);
      const reqDone = Number(u.requisitosCumplidos || 0);
      const reqOver = Number(u.requisitosVencidos || 0);
      let reqCellHtml = '<span style="color:var(--text-muted);font-size:0.82rem;">—</span>';
      if (reqTotal > 0) {
        const reqBadgeCls = reqOver > 0 ? 'req-chip-danger' : (reqDone >= reqTotal ? 'req-chip-ok' : 'req-chip-warn');
        reqCellHtml = '<button type="button" class="req-chip ' + reqBadgeCls + ' btn-ov-req-detail" data-id="' + escapeHtml(u.user_id) + '" style="cursor:pointer;border:none;" title="Ver detalle y fotos de requisitos">📋 ' + reqDone + '/' + reqTotal + (reqOver > 0 ? ' ⚠️' : '') + '</button>';
      }

      return (
        '<tr>' +
          '<td data-label="Vendedor / Rol"><div><strong>' + escapeHtml(u.nombre || u.user_id) + '</strong><div><span class="' + roleCls + '">' + roleLabel + '</span></div></div></td>' +
          '<td data-label="Usuario"><code>?u=' + escapeHtml(u.user_id) + '</code></td>' +
          '<td data-label="Campaña"><span class="badge-chip">' + escapeHtml(u.campaign_nombre || getCampaignLabel(u.campaign_id)) + '</span></td>' +
          '<td data-label="Boletas">' + escapeHtml(boletasDisplay) + '</td>' +
          '<td data-label="Vend. / Res."><span><strong style="color:#16A34A;">' + Number(u.vendidas || 0) + '</strong> / <span style="color:#D97706;">' + Number(u.reservadas || 0) + '</span></span></td>' +
          '<td data-label="Progreso">' +
            '<div class="ov-progress-wrap">' +
              '<div class="ov-progress-bar"><div class="ov-progress-fill ' + fillCls + '" style="width:' + pct + '%;"></div></div>' +
              '<span class="ov-progress-pct">' + pct + '%</span>' +
            '</div>' +
          '</td>' +
          '<td data-label="Recaudado"><strong>' + formatCOP(u.recaudadoTotal) + '</strong></td>' +
          '<td data-label="Requisitos">' + reqCellHtml + '</td>' +
          '<td data-label="Estado">' + statusHtml + '</td>' +
          '<td class="td-actions"><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<a href="' + escapeHtml(pubUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Abrir página pública">🌎</a>' +
            waBtn +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderMasterUsersTable() {
    const tbody = document.getElementById('masterUsersBody');
    if (!tbody) return;
    const rawList = Array.isArray(adminData.users) ? adminData.users : [];
    let list = rawList;
    if (isMasterRole()) {
      const fEl = document.getElementById('usrRoleFilter');
      const rFilter = fEl ? fEl.value : 'clients';
      list = rawList.filter((u) => {
        if (u.rol === 'master') return false;
        const isInd = u.rol === 'independiente' || u.rol === 'personal';
        if (rFilter === 'clients') return u.rol === 'profesor' || isInd;
        if (rFilter === 'profesor') return u.rol === 'profesor';
        if (rFilter === 'independiente') return isInd;
        if (rFilter === 'estudiante') return u.rol === 'estudiante';
        return true;
      });
    }
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="td-empty" style="text-align:center;color:var(--text-muted);padding:20px;">No hay usuarios que coincidan con este filtro.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map((u) => {
      const isInd = u.rol === 'personal' || u.rol === 'independiente';
      const roleCls = 'role-badge role-badge-' + escapeHtml(u.rol || 'estudiante');
      const roleLabel = u.rol === 'master'
        ? '👑 Super Admin'
        : (u.rol === 'profesor' ? '👩‍🏫 Profesor' : (isInd ? '👤 Independiente' : '🎓 Estudiante'));
      const statusHtml = u.activo === 'true'
        ? '<span class="badge badge-vendida">Activa</span>'
        : '<span class="badge badge-disponible">Inactiva</span>';
      const isSuperAdmin = u.user_id === 'admin' || u.rol === 'master';
      const hasPublicPage = u.rol === 'estudiante' || isInd;
      const waDigits = String(u.whatsapp || '').replace(/\D/g, '');
      const knownPwd = recentPasswords[u.user_id] || u.password || '';
      const pubUrl = getPublicPageUrl(u.user_id);
      const waAccessBtn = waDigits
        ? '<button type="button" class="btn btn-success btn-sm btn-wa-user" data-id="' + escapeHtml(u.user_id) + '" title="Enviar credenciales por WhatsApp">' + (knownPwd ? '📲 WA' : '💬 WA') + '</button>'
        : '';

      return (
        '<tr>' +
          '<td data-label="Usuario"><strong>' + escapeHtml(u.user_id) + '</strong></td>' +
          '<td data-label="Nombre">' + escapeHtml(u.nombre || '') + '</td>' +
          '<td data-label="Rol"><span class="' + roleCls + '">' + roleLabel + '</span></td>' +
          '<td data-label="Campaña"><span class="badge-chip">' + (isSuperAdmin ? 'Plataforma Global' : escapeHtml(getCampaignLabel(u.campaign_id))) + '</span></td>' +
          '<td data-label="WhatsApp">' + escapeHtml(u.whatsapp || '—') + '</td>' +
          '<td data-label="Estado">' + statusHtml + '</td>' +
          '<td data-label="Notas" style="max-width:200px;">' + escapeHtml(u.notas || '—') + '</td>' +
          '<td class="td-actions"><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            (hasPublicPage ? '<a href="' + escapeHtml(pubUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Ver página">🌎</a>' : '') +
            (hasPublicPage ? '<button type="button" class="btn btn-ghost btn-sm btn-copy-usrlink" data-id="' + escapeHtml(u.user_id) + '" title="Copiar enlace público">🔗</button>' : '') +
            waAccessBtn +
            '<button type="button" class="btn btn-ghost btn-sm btn-edit-user" data-id="' + escapeHtml(u.user_id) + '" title="Editar usuario / contraseña">✏️</button>' +
            (isSuperAdmin ? '' : '<button type="button" class="btn btn-danger btn-sm btn-del-user" data-id="' + escapeHtml(u.user_id) + '" title="Eliminar usuario">🗑️</button>') +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function resetUserForm() {
    const form = document.getElementById('userForm');
    if (form) form.reset();
    document.getElementById('usrEditMode').value = 'create';
    document.getElementById('usrId').readOnly = false;
    document.getElementById('usrId').style.background = '';
    document.getElementById('usrActivo').value = 'true';
    const usrRolEl = document.getElementById('usrRol');
    if (usrRolEl && isMasterRole()) usrRolEl.value = 'profesor';
    const campSel = document.getElementById('usrCampaign');
    if (campSel && campSel.options.length > 0) campSel.value = 'panama-uniajc-2027';
    document.getElementById('userFormTitle').textContent = isProfRole()
      ? '🎓 Crear / Administrar Estudiantes de mi Campaña'
      : '👥 Crear / Administrar Clientes (Profesores e Independientes)';
    document.getElementById('btnSaveUser').textContent = '💾 Crear usuario';
    document.getElementById('btnCancelUserEdit').style.display = 'none';
    syncUserRoleFormFields();
  }

  function syncPlanLibreFields() {
    const chk = document.getElementById('planEsLibre');
    const montoGrp = document.getElementById('planMontoGroup');
    const montoInp = document.getElementById('planMonto');
    const txtGrp = document.getElementById('planMontoTextoGroup');
    const txtInp = document.getElementById('planMontoTexto');
    const isFree = Boolean(chk && chk.checked);
    if (montoGrp) montoGrp.style.display = isFree ? 'none' : '';
    if (montoInp) {
      montoInp.required = !isFree;
      if (isFree) montoInp.value = '';
    }
    if (txtGrp) txtGrp.style.display = isFree ? '' : 'none';
    if (txtInp && isFree && !txtInp.value.trim()) txtInp.value = 'Tú eliges';
  }

  function renderPlansTable() {
    const tbody = document.getElementById('adminPlansBody');
    if (!tbody) return;
    if (currentPlans.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="td-empty" style="text-align:center;color:var(--text-muted);padding:18px;">No hay planes creados. Usa el formulario superior para agregar recompensas.</td></tr>';
      return;
    }
    tbody.innerHTML = currentPlans.map((p) => {
      const isFree = Boolean(p.es_libre || Number(p.monto || 0) <= 0);
      const amtHtml = isFree
        ? '<span class="badge badge-libre">✨ ' + escapeHtml(p.monto_texto || 'Tú eliges') + '</span>'
        : '<strong>' + formatCOP(p.monto) + '</strong>';
      return (
        '<tr>' +
          '<td data-label="Ícono" style="font-size:1.35rem;">' + escapeHtml(p.icono || '✨') + '</td>' +
          '<td data-label="Plan"><div><div><strong>' + escapeHtml(p.titulo || '') + '</strong></div>' +
            (p.badge ? '<div style="font-size:0.75rem;color:#B45309;font-weight:700;">' + escapeHtml(p.badge) + '</div>' : '') +
            (isFree ? '<div style="font-size:0.74rem;color:var(--uniajc-blue);font-weight:700;">Monto abierto (voluntario)</div>' : '') +
          '</div></td>' +
          '<td data-label="Monto">' + amtHtml + '</td>' +
          '<td data-label="Descripción" style="max-width:280px;">' + escapeHtml(p.descripcion || '') + '</td>' +
          '<td class="td-actions"><div style="display:flex;gap:6px;">' +
            '<button type="button" class="btn btn-ghost btn-sm btn-edit-plan" data-id="' + escapeHtml(p.id) + '">✏️</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-del-plan" data-id="' + escapeHtml(p.id) + '">🗑️</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function resetPlanForm() {
    const form = document.getElementById('planForm');
    if (form) form.reset();
    document.getElementById('planId').value = '';
    document.getElementById('planIcono').value = '✨';
    const chk = document.getElementById('planEsLibre');
    if (chk) chk.checked = false;
    const txtInp = document.getElementById('planMontoTexto');
    if (txtInp) txtInp.value = 'Tú eliges';
    syncPlanLibreFields();
    document.getElementById('planFormTitle').textContent = '🎁 Planes / Recompensas de Crowdfunding de la Campaña';
    document.getElementById('btnSavePlan').textContent = '💾 Guardar plan';
    document.getElementById('btnCancelPlanEdit').style.display = 'none';
  }

  function pickDestinationEmojiAdmin(titulo) {
    const t = String(titulo || '').toLowerCase();
    if (/playa|mar|isla|bah[ií]a|costa/.test(t)) return '🏖️';
    if (/canal|esclusa|miraflores|barco|b[uo]que/.test(t)) return '🚢';
    if (/universidad|campus|utp|facultad|acad[eé]mic/.test(t)) return '🎓';
    if (/puerto|portuari|log[ií]stic|zona franca|contene/.test(t)) return '⚓';
    if (/empresa|producci|f[aá]brica|industri|planta/.test(t)) return '🏭';
    if (/ciudad|capital|casco|centro|panam/.test(t)) return '🌆';
    return '📍';
  }

  function resetDestinoForm() {
    const idEl = document.getElementById('destEditId');
    const titleEl = document.getElementById('destTitulo');
    const descEl = document.getElementById('destDescripcion');
    const urlEl = document.getElementById('destPhotoUrl');
    const fileEl = document.getElementById('destPhotoFile');
    const btnSave = document.getElementById('btnSaveDestino');
    const btnCancel = document.getElementById('btnCancelDestinoEdit');
    if (idEl) idEl.value = '';
    if (titleEl) titleEl.value = '';
    if (descEl) descEl.value = '';
    if (urlEl) urlEl.value = '';
    if (fileEl) fileEl.value = '';
    setPreviewImageWithPlaceholder('destPhotoPreview', 'destPhotoPlaceholder', '', 'Sin foto (usará tarjeta visual)');
    if (btnSave) btnSave.textContent = '➕ Agregar destino';
    if (btnCancel) btnCancel.style.display = 'none';
  }

  function renderDestinosAdminList() {
    const listEl = document.getElementById('adminDestinosList');
    if (!listEl) return;
    if (!currentDestinos || currentDestinos.length === 0) {
      listEl.innerHTML = '<div class="destinos-admin-empty">Aún no hay destinos agregados. Usa el formulario superior para crear la primera parada del viaje.</div>';
      return;
    }
    listEl.innerHTML = currentDestinos.map((d, idx) => {
      const stopNum = String(idx + 1).padStart(2, '0');
      const hasPhoto = Boolean(d.foto_url && d.foto_url.trim());
      const thumbHtml = hasPhoto
        ? '<img src="' + escapeHtml(d.foto_url) + '" alt="' + escapeHtml(d.titulo) + '" referrerpolicy="no-referrer" />'
        : '<div class="destino-admin-thumb-ph" aria-hidden="true">' + pickDestinationEmojiAdmin(d.titulo) + '</div>';
      return (
        '<div class="destino-admin-row" data-id="' + escapeHtml(d.id) + '">' +
          '<div class="destino-admin-thumb">' + thumbHtml + '<span class="destino-admin-num">' + stopNum + '</span></div>' +
          '<div class="destino-admin-info">' +
            '<strong>' + escapeHtml(d.titulo) + '</strong>' +
            '<p>' + (d.descripcion ? escapeHtml(d.descripcion) : '<em>Sin descripción aún — edítalo para añadir detalles del lugar.</em>') + '</p>' +
          '</div>' +
          '<div class="destino-admin-actions">' +
            '<button type="button" class="btn btn-ghost btn-sm btn-move-dest" data-dir="-1" data-id="' + escapeHtml(d.id) + '" ' + (idx === 0 ? 'disabled' : '') + ' title="Subir orden">↑</button>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-move-dest" data-dir="1" data-id="' + escapeHtml(d.id) + '" ' + (idx === currentDestinos.length - 1 ? 'disabled' : '') + ' title="Bajar orden">↓</button>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-edit-dest" data-id="' + escapeHtml(d.id) + '" title="Editar destino">✏️</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-del-dest" data-id="' + escapeHtml(d.id) + '" title="Eliminar destino">🗑️</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    listEl.querySelectorAll('.destino-admin-thumb img').forEach((img, i) => {
      const target = currentDestinos.filter((x) => x.foto_url && x.foto_url.trim())[i];
      if (target) applySafeImageSrc(img, target.foto_url);
    });
  }

  async function saveDestinosToCampaign(nextDestinos, toastMsg) {
    const camp = getEditableCampaign();
    if (!camp) {
      showToast('No hay campaña activa para guardar destinos.');
      return false;
    }
    const cleanList = Array.isArray(nextDestinos) ? nextDestinos : [];
    const summaryCsv = cleanList.map((x) => x.titulo).join(', ');
    const res = await window.PanamaAPI.saveCampaignTemplate(adminAuth, {
      campaign_id: camp.campaign_id,
      config: {
        mision_destinos_json: JSON.stringify(cleanList),
        mision_destinos: summaryCsv
      }
    });
    if (!res.ok) throw new Error(res.error || 'Error guardando destinos');
    currentDestinos = cleanList.slice();
    renderDestinosAdminList();
    if (toastMsg) showToast(toastMsg);
    if (camp.config) {
      camp.config.mision_destinos_json = JSON.stringify(cleanList);
      camp.config.mision_destinos = summaryCsv;
    }
    return true;
  }

  function syncVisualModeFields() {
    const modeEl = document.getElementById('tplVisualMode');
    const mapBox = document.getElementById('tplMapFields');
    const bannerBox = document.getElementById('tplBannerFields');
    if (!modeEl || !mapBox || !bannerBox) return;
    const isBanner = modeEl.value === 'rifa';
    mapBox.style.display = isBanner ? 'none' : 'block';
    bannerBox.style.display = isBanner ? 'block' : 'none';
  }

  function fillTemplateForm(camp) {
    const target = camp || getEditableCampaign();
    if (!target) return;
    populateCityPresets();

    const cfg = target.config || {};
    const d = window.PANAMA_CONFIG.DEFAULTS;
    const isPanamaDef = target.campaign_id === 'panama-uniajc-2027';

    const typeBadge = document.getElementById('tplCampaignTypeBadge');
    if (typeBadge) {
      const isCol = target.tipo_campana === 'colegio' || Boolean(target.modo_menores) || cfg.modo_menores === 'true';
      typeBadge.textContent = target.tipo_campana === 'personal'
        ? '👤 Rifa Personal'
        : (isCol ? '🏫 Colegio (Modo Menores)' : '🎓 Universidad');
    }
    const viewCampBtn = document.getElementById('btnViewCampPublic');
    if (viewCampBtn) viewCampBtn.href = getCampaignShareUrl(target.campaign_id);

    const metaVal = cfg.meta_dinero !== undefined
      ? String(cfg.meta_dinero)
      : (isPanamaDef ? '4500000' : '');
    document.getElementById('tplMetaDinero').value = (Number(metaVal) > 0) ? String(Number(metaVal)) : '';
    document.getElementById('tplPrecioBoleta').value = cfg.precio_boleta || (isPanamaDef ? d.precio_boleta : '40000');
    document.getElementById('tplInfoSorteo').value = cfg.info_sorteo !== undefined ? cfg.info_sorteo : (isPanamaDef ? d.info_sorteo : '');
    const bTag = document.getElementById('tplBoletasTag');
    const bTitle = document.getElementById('tplBoletasTitulo');
    const bSub = document.getElementById('tplBoletasSubtitulo');
    const bPriceLbl = document.getElementById('tplBoletasPrecioLabel');
    if (bTag) bTag.value = cfg.boletas_tag || d.boletas_tag || 'Apóyanos con tu boleta';
    if (bTitle) bTitle.value = cfg.boletas_titulo || d.boletas_titulo || 'Elige tu boleta de la suerte';
    if (bSub) bSub.value = cfg.boletas_subtitulo !== undefined ? cfg.boletas_subtitulo : (d.boletas_subtitulo || '');
    if (bPriceLbl) bPriceLbl.value = cfg.boletas_precio_label || d.boletas_precio_label || 'Valor de cada boleta:';

    document.getElementById('tplSecBoletas').checked = cfg.sec_boletas !== 'false';
    document.getElementById('tplSecAportes').checked = cfg.sec_aportes !== 'false';
    document.getElementById('tplSecGanadores').checked = cfg.sec_ganadores !== 'false';
    document.getElementById('tplSecHistoria').checked = cfg.sec_historia !== 'false';
    document.getElementById('tplSecMision').checked = cfg.sec_mision !== 'false';
    document.getElementById('tplSecTerminos').checked = cfg.sec_terminos !== 'false';

    const viaticosEl = document.getElementById('tplViaticosUpsell');
    if (viaticosEl) viaticosEl.checked = cfg.viaticos_upsell_activo !== 'false';
    const menoresWrap = document.getElementById('tplModoMenoresWrap');
    const menoresEl = document.getElementById('tplModoMenores');
    if (menoresWrap) {
      menoresWrap.style.display = target.tipo_campana === 'personal' ? 'none' : 'flex';
    }
    if (menoresEl) {
      const forcedBySchool = target.tipo_campana === 'colegio';
      menoresEl.checked = forcedBySchool || Boolean(target.modo_menores) || cfg.modo_menores === 'true';
      menoresEl.disabled = forcedBySchool;
    }

    document.getElementById('tplHeroPill').value = target.hero_pill || '';
    const univLogo = cfg.universidad_logo_url || '';
    document.getElementById('tplUnivLogoUrl').value = univLogo;
    setPreviewImageWithPlaceholder('tplUnivLogoPreview', 'tplUnivLogoPlaceholder', univLogo, 'Sin logo cargado');

    document.getElementById('tplHeroTitle').value = cfg.titulo_hero || (isPanamaDef ? d.titulo_hero : ('¡Apóyanos en ' + (target.nombre || '') + '!'));
    document.getElementById('tplHeroSubtitle').value = cfg.subtitulo_hero || (isPanamaDef ? d.subtitulo_hero : (target.institucion || target.nombre || ''));

    const cPrim = /^#[0-9A-Fa-f]{6}$/.test(String(cfg.color_primario || '').trim()) ? String(cfg.color_primario).trim().toUpperCase() : '';
    const cAcc = /^#[0-9A-Fa-f]{6}$/.test(String(cfg.color_acento || '').trim()) ? String(cfg.color_acento).trim().toUpperCase() : '';
    const elPrim = document.getElementById('tplColorPrimario');
    const elPrimHex = document.getElementById('tplColorPrimarioHex');
    const elAcc = document.getElementById('tplColorAcento');
    const elAccHex = document.getElementById('tplColorAcentoHex');
    if (elPrim) elPrim.value = cPrim || '#0B2545';
    if (elPrimHex) elPrimHex.value = cPrim;
    if (elAcc) elAcc.value = cAcc || '#D4AF37';
    if (elAccHex) elAccHex.value = cAcc;
    const elFechaSorteo = document.getElementById('tplFechaSorteo');
    if (elFechaSorteo) elFechaSorteo.value = cfg.fecha_sorteo || '';
    const elGa4 = document.getElementById('tplGa4Id');
    if (elGa4) elGa4.value = cfg.ga4_measurement_id || '';

    document.getElementById('tplVisualMode').value = target.visual_mode === 'rifa' ? 'rifa' : 'mapa';
    document.getElementById('tplRutaTitulo').value = target.ruta_titulo || '';
    syncVisualModeFields();

    const oName = cfg.ciudad_origen || 'Cali, Colombia';
    const oLat = cfg.origen_lat || '3.4516';
    const oLng = cfg.origen_lng || '-76.532';
    const dName = cfg.ciudad_destino || 'Ciudad de Panamá';
    const dLat = cfg.destino_lat || '8.9824';
    const dLng = cfg.destino_lng || '-79.5199';

    document.getElementById('tplOriginCity').value = oName;
    document.getElementById('tplOriginLat').value = oLat;
    document.getElementById('tplOriginLng').value = oLng;
    document.getElementById('tplOriginCityPreset').value = matchCityPreset(oLat, oLng, oName);

    document.getElementById('tplDestCity').value = dName;
    document.getElementById('tplDestLat').value = dLat;
    document.getElementById('tplDestLng').value = dLng;
    document.getElementById('tplDestCityPreset').value = matchCityPreset(dLat, dLng, dName);

    document.getElementById('tplModoDemoMapa').checked = cfg.modo_demo_mapa === 'true';

    document.getElementById('tplColImgUrl').value = cfg.colombia_imagen_url || '';
    document.getElementById('tplAvionImgUrl').value = cfg.avion_imagen_url || '';
    document.getElementById('tplPanImgUrl').value = cfg.panama_imagen_url || '';

    const bannerUrl = target.banner_imagen_url || '';
    document.getElementById('tplBannerUrl').value = bannerUrl;
    setPreviewImageWithPlaceholder('tplBannerPreview', 'tplBannerPlaceholder', bannerUrl, 'Sin banner cargado');

    document.getElementById('tplAportesTitulo').value = cfg.aportes_titulo || (isPanamaDef ? d.aportes_titulo : '¿Quieres apoyarnos sin comprar boleta?');
    document.getElementById('tplAportesSubtitulo').value = cfg.aportes_subtitulo || (isPanamaDef ? d.aportes_subtitulo : '');

    const mImg = cfg.mision_imagen_url || '';
    document.getElementById('tplMisionImgUrl').value = mImg;
    setPreviewImageWithPlaceholder('tplMisionImgPreview', 'tplMisionImgPlaceholder', mImg, 'Imagen por defecto');
    document.getElementById('tplMisionTag').value = cfg.mision_tag || (isPanamaDef ? d.mision_tag : (target.institucion || ''));
    document.getElementById('tplMisionTitulo').value = cfg.mision_titulo || (isPanamaDef ? d.mision_titulo : (target.nombre || ''));
    document.getElementById('tplMisionDesc').value = cfg.mision_descripcion || (isPanamaDef ? d.mision_descripcion : '');
    document.getElementById('tplMisionFecha').value = cfg.mision_fecha || (isPanamaDef ? d.mision_fecha : (target.fecha_inicio || ''));
    document.getElementById('tplMisionDirigido').value = cfg.mision_dirigido || (isPanamaDef ? d.mision_dirigido : '');
    document.getElementById('tplMisionDuracion').value = cfg.mision_duracion || (isPanamaDef ? d.mision_duracion : '');
    document.getElementById('tplMisionEnfoque').value = cfg.mision_enfoque || (isPanamaDef ? d.mision_enfoque : '');
    currentDestinos = parseMissionDestinations(cfg, isPanamaDef);
    renderDestinosAdminList();
    resetDestinoForm();

    document.getElementById('tplTermsTitle').value = cfg.terminos_titulo || d.terminos_titulo;
    document.getElementById('tplTermsSubtitle').value = cfg.terminos_subtitulo || d.terminos_subtitulo;
    document.getElementById('tplTermsPremios').value = cfg.terminos_premios || (isPanamaDef ? d.terminos_premios : '');
    document.getElementById('tplTermsSorteos').value = cfg.terminos_sorteos || (isPanamaDef ? d.terminos_sorteos : '');
    document.getElementById('tplTermsReclamo').value = cfg.terminos_reclamo || d.terminos_reclamo;
    document.getElementById('tplTermsGenerales').value = cfg.terminos_generales || d.terminos_generales;

    const spName = cfg.sponsor_nombre || '';
    const spLogo = cfg.sponsor_logo_url || '';
    const spWeb = cfg.sponsor_web_url || '';
    document.getElementById('tplSponsorName').value = spName;
    document.getElementById('tplSponsorWeb').value = spWeb;
    document.getElementById('tplSponsorLogoUrl').value = spLogo;
    setPreviewImageWithPlaceholder('tplSponsorLogoPreview', 'tplSponsorLogoPlaceholder', spLogo, 'Sin patrocinador');

    currentPlans = parseRewardPlans(cfg.planes_aportes_json, isPanamaDef);
    renderPlansTable();
  }

  function fillConfigForm() {
    const c = adminData.config || {};
    const d = window.PANAMA_CONFIG.DEFAULTS;

    if (isMasterRole()) {
      const waEl = document.getElementById('cfgCreatorWhatsapp');
      if (waEl) waEl.value = c.creator_whatsapp || '573188741217';
      const gemBadge = document.getElementById('geminiKeyStatusBadge');
      const clearGemBtn = document.getElementById('btnClearGeminiKey');
      if (gemBadge) {
        if (c.gemini_configured) {
          gemBadge.className = 'gemini-status-badge gemini-status-ok';
          gemBadge.textContent = '✅ API Key configurada (' + (c.gemini_key_mask || '••••') + ')';
        } else {
          gemBadge.className = 'gemini-status-badge gemini-status-off';
          gemBadge.textContent = '⚠️ API Key sin configurar';
        }
      }
      if (clearGemBtn) {
        clearGemBtn.style.display = c.gemini_configured ? 'inline-flex' : 'none';
      }
      const gemKeyInput = document.getElementById('cfgGeminiApiKey');
      if (gemKeyInput) gemKeyInput.value = '';
      const gemModelEl = document.getElementById('cfgGeminiModel');
      if (gemModelEl && c.gemini_model) gemModelEl.value = c.gemini_model;
      const aiPromptEl = document.getElementById('cfgAiTicketPrompt');
      if (aiPromptEl) aiPromptEl.value = c.ia_boletas_prompt || '';
      defaultAiPromptText = c.default_ia_boletas_prompt || '';
      return;
    }

    if (isProfRole()) return;

    const precioBase = c.precio_boleta || '50000';
    document.getElementById('bulkPrice').value = precioBase;
    document.getElementById('rangePrice').value = precioBase;

    let nequiVal = c.nequi_numero != null ? String(c.nequi_numero).trim() : '';
    let brebVal = c.breb_llave != null ? String(c.breb_llave).trim() : '';
    if (/^x[\sx]*$/i.test(nequiVal)) nequiVal = '';
    if (/^x[\sx]*$/i.test(brebVal)) brebVal = '';
    document.getElementById('cfgNequi').value = nequiVal;
    document.getElementById('cfgBreb').value = brebVal;
    document.getElementById('cfgNequiTitular').value = c.nequi_titular || '';
    document.getElementById('cfgWhatsapp').value = c.whatsapp_numero || '';

    const isMinorsStudent = !isIndependentRole() && (
      c.modo_menores === 'true' ||
      Boolean(adminData.campaign && (adminData.campaign.modo_menores || adminData.campaign.tipo_campana === 'colegio'))
    );
    const minorsCard = document.getElementById('studentMinorsProtectionCard');
    if (minorsCard) minorsCard.style.display = isMinorsStudent ? 'block' : 'none';
    const titularLbl = document.getElementById('cfgNequiTitularLabel');
    if (titularLbl) {
      titularLbl.textContent = isMinorsStudent
        ? 'Titular adulto de la cuenta (Acudiente / Tesorería)'
        : 'Titular de la cuenta';
    }
    const acudienteInput = document.getElementById('cfgAcudienteNombre');
    if (acudienteInput) acudienteInput.value = c.acudiente_nombre || '';
    const acudienteChk = document.getElementById('cfgAcudienteConsent');
    if (acudienteChk) acudienteChk.checked = c.acudiente_consentimiento === 'true';

    document.getElementById('cfgCoupleNames').value = c.nombres_pareja || '';
    document.getElementById('cfgCoupleCareer').value = c.carrera_pareja || '';
    document.getElementById('cfgCouplePhotoCaption').value = c.foto_pareja_caption || '';
    document.getElementById('cfgCoupleStory').value = c.historia_pareja || '';
    document.getElementById('cfgTripMeaning').value = c.significado_viaje || '';

    const genericPlane = window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE;
    document.getElementById('cfgColombiaUrl').value = c.colombia_imagen_url || '';
    applySafeImageSrc(document.getElementById('colombiaPreviewImg'), c.colombia_imagen_url || genericPlane);
    document.getElementById('cfgPlaneUrl').value = c.avion_imagen_url || '';
    applySafeImageSrc(document.getElementById('planePreviewImg'), c.avion_imagen_url || genericPlane);
    document.getElementById('cfgPanamaUrl').value = c.panama_imagen_url || '';
    applySafeImageSrc(document.getElementById('panamaPreviewImg'), c.panama_imagen_url || genericPlane);

    const mapDetails = document.getElementById('sellerMapImagesDetails');
    if (mapDetails) {
      mapDetails.style.display = (c.campaign_visual_mode === 'rifa') ? 'none' : 'block';
    }

    document.getElementById('cfgCouplePhotoUrl').value = c.foto_pareja_url || '';
    applySafeImageSrc(
      document.getElementById('couplePhotoPreview'),
      c.foto_pareja_url || (window.PANAMA_CONFIG.DEFAULT_USER_PHOTO_PLACEHOLDER || d.DEFAULT_USER_PHOTO_PLACEHOLDER || 'img/tu-foto-aqui.svg')
    );

    const aiNoticeEl = document.getElementById('aiScanConfigNotice');
    if (aiNoticeEl) {
      aiNoticeEl.style.display = (c.ai_scan_enabled === false) ? 'block' : 'none';
    }
    if (typeof refreshAiResultsHook === 'function') {
      refreshAiResultsHook();
    }

    renderSellerPlansSummary();
    renderTicketQuotaBanner();
    syncDonationCategoryOptions();
  }

  function renderProfDuplicateAlerts() {
    const banner = document.getElementById('profDuplicateAlertBanner');
    if (!banner) return;
    const alerts = Array.isArray(adminData.duplicateAlerts) ? adminData.duplicateAlerts : [];
    if (!isProfRole() || alerts.length === 0) {
      banner.style.display = 'none';
      banner.innerHTML = '';
      return;
    }
    const itemsHtml = alerts.slice(0, 12).map((al) => {
      const ownersTxt = (al.owners || [])
        .map((o) => escapeHtml((o.nombre || o.user_id) + ' (boleta #' + o.boleta + ')'))
        .join(' y ');
      return '<li><strong>#' + escapeHtml(al.numero) + ':</strong> ' + ownersTxt + '</li>';
    }).join('');
    banner.innerHTML =
      '<div><strong>🚨 Alerta de números repetidos en la campaña (' + alerts.length + '):</strong> ' +
      'Ningún número debe repetirse entre estudiantes. Revisa y pide corregir las siguientes coincidencias:</div>' +
      '<ul class="prof-dup-list">' + itemsHtml + '</ul>';
    banner.style.display = 'block';
  }

  async function refreshAdmin() {
    try {
      const res = await window.PanamaAPI.getAdminData(adminAuth);
      if (!res.ok) {
        if (res.sessionExpired || /no autorizado|sesi[oó]n expir[oó]/i.test(res.error || '')) {
          forceIdleLogout('🔒 ' + (res.error || 'Tu sesión expiró por seguridad. Inicia sesión nuevamente.'));
          return;
        }
        throw new Error(res.error || 'No autorizado');
      }
      adminData = res;
      const activeUser = res.currentUser || res.user;
      if (activeUser) applyRoleUI(activeUser);
      document.getElementById('demoBanner').style.display = window.PanamaAPI.isDemoMode() ? 'block' : 'none';

      if (isProfRole()) {
        const profBanner = document.getElementById('profCampaignBanner');
        if (profBanner) {
          const c = res.campaign || {};
          const modeLabel = (c.tipo_campana === 'colegio' || c.modo_menores) ? ' · 🏫 <strong>Modo Colegio / Menores activo</strong>' : '';
          profBanner.innerHTML = '👩‍🏫 <strong>Campaña asignada:</strong> ' +
            escapeHtml(c.nombre || getCampaignLabel(activeUser && activeUser.campaign_id)) +
            (c.institucion ? (' (' + escapeHtml(c.institucion) + ')') : '') +
            (c.fecha_fin ? (' · Cierre programado: <strong>' + escapeHtml(c.fecha_fin) + '</strong>') : '') +
            modeLabel +
            ' · Desde este portal creas tus estudiantes, configuras la plantilla oficial y publicas ganadores.';
          profBanner.style.display = 'block';
        }
        renderProfDuplicateAlerts();
      }

      if (isMasterRole()) {
        renderAdminSaaSKpis();
        populateCampaignSelects();
        renderMasterCampaignsTable();
        renderMasterUsersTable();
        const trigEl = document.getElementById('purgeTriggerStatus');
        const trigBtn = document.getElementById('btnActivatePurgeTrigger');
        if (trigEl) {
          trigEl.textContent = res.hasPurgeTrigger
            ? '✅ Limpieza automática diaria activa (3 AM)'
            : '⏱️ Limpieza automática: pendiente de activar';
        }
        if (trigBtn) {
          trigBtn.textContent = res.hasPurgeTrigger ? '🔄 Verificar limpieza automática' : '⏱️ Activar limpieza automática (30 días)';
        }
        renderBackupStatus(res);
        loadBackupsList().catch(() => {});
      }

      if (isProfRole()) {
        currentRequirements = Array.isArray(res.requirements) ? res.requirements.slice() : [];
        renderMasterOverview();
        renderMasterUsersTable();
        renderProfRequirementsTable();
        renderProfReqTracking();
        const detailModal = document.getElementById('studentReqDetailModal');
        if (activeDetailStudentId && detailModal && detailModal.classList.contains('open')) {
          openStudentReqDetailModal(activeDetailStudentId);
        }
      }
      if (isProfRole() || isIndependentRole()) {
        fillTemplateForm(getEditableCampaign());
        renderWinnersTable();
      }
      if (isSellerRole()) {
        currentRequirements = Array.isArray(res.requirements) ? res.requirements.slice() : [];
        adminData.myRequirementsState = (res.myRequirementsState && typeof res.myRequirementsState === 'object')
          ? res.myRequirementsState
          : {};
        renderFinance();
        renderTicketsTable();
        renderDonationsTable();
        if (!isIndependentRole()) {
          renderStudentRequirements();
        }
      }
      fillConfigForm();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function enterPanel() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('adminApp').style.display = 'block';
    startSessionIdleMonitor();
    await refreshAdmin();
  }

  function formatTicketNumbers(t) {
    return [t.numero, t.numero2, t.numero3].filter(Boolean).join(' / ');
  }

  function formatTicketStatusLabel(estado) {
    if (estado === 'vendida') return 'Vendida';
    if (estado === 'reservada') return 'Reservada';
    return 'Disponible';
  }

  function openPrintableReportFallback(report) {
    const camp = report.campaign || {};
    const summary = report.summary || {};
    const students = Array.isArray(report.students) ? report.students : [];
    const win = window.open('', '_blank');
    if (!win) {
      showToast('Permite las ventanas emergentes para imprimir el informe.');
      return;
    }

    const studentsSummaryRows = students.map((s) =>
      '<tr>' +
        '<td><strong>' + escapeHtml(s.nombre) + '</strong></td>' +
        '<td><code>' + escapeHtml(s.user_id) + '</code></td>' +
        '<td>' + Number(s.totalBoletas || 0) + '</td>' +
        '<td>' + Number(s.vendidas || 0) + '</td>' +
        '<td>' + Number(s.reservadas || 0) + '</td>' +
        '<td>' + Number(s.disponibles || 0) + '</td>' +
        '<td>' + Number(s.porcentajeAvance || 0) + '%</td>' +
        '<td>' + escapeHtml(formatCOP(s.recaudadoTotal)) + '</td>' +
        '<td>' + escapeHtml(formatCOP(s.pendientePorCobrar)) + '</td>' +
      '</tr>'
    ).join('');

    const detailSections = students.map((s, idx) => {
      const tickets = Array.isArray(s.tickets) ? s.tickets : [];
      const rowsHtml = tickets.length
        ? tickets.map((t) =>
            '<tr>' +
              '<td>' + escapeHtml(formatTicketNumbers(t)) + '</td>' +
              '<td>' + escapeHtml(formatTicketStatusLabel(t.estado)) + '</td>' +
              '<td>' + escapeHtml(t.comprador_mask || '—') + '</td>' +
              '<td>' + escapeHtml(t.celular_mask || '—') + '</td>' +
              '<td>' + (t.estado === 'disponible' ? '—' : escapeHtml(formatCOP(t.monto_pagado))) + '</td>' +
              '<td>' + (Number(t.saldo || 0) > 0 ? escapeHtml(formatCOP(t.saldo)) : '—') + '</td>' +
            '</tr>'
          ).join('')
        : '<tr><td colspan="6" style="text-align:center;color:#64748B;">Sin boletas cargadas.</td></tr>';

      return (
        '<div class="student-block">' +
          '<div class="student-head">' +
            '<div><strong>' + (idx + 1) + '. ' + escapeHtml(s.nombre) + '</strong> (@' + escapeHtml(s.user_id) + ') · ' + (s.activo ? 'Activo' : 'Inactivo') + '</div>' +
            '<div class="student-meta">Boletas: ' + Number(s.totalBoletas || 0) + ' (Vend: ' + Number(s.vendidas || 0) + ', Res: ' + Number(s.reservadas || 0) + ', Disp: ' + Number(s.disponibles || 0) + ') · Avance: ' + Number(s.porcentajeAvance || 0) + '% · Recaudado: ' + escapeHtml(formatCOP(s.recaudadoTotal)) + ' · Por cobrar: ' + escapeHtml(formatCOP(s.pendientePorCobrar)) +
              (Number(summary.requisitosTotal || 0) > 0 ? (' · Requisitos: ' + Number(s.requisitosCumplidos || 0) + '/' + Number(s.requisitosTotal || summary.requisitosTotal || 0)) : '') +
            '</div>' +
          '</div>' +
          '<table><thead><tr><th>Boleta / Números</th><th>Estado</th><th>Comprador</th><th>Celular</th><th>Pagado</th><th>Saldo</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
        '</div>'
      );
    }).join('');

    const html =
      '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8" />' +
      '<title>Informe ' + escapeHtml(camp.nombre || camp.campaign_id || 'Campaña') + '</title>' +
      '<style>' +
        'body{font-family:Inter,Arial,sans-serif;color:#0F172A;margin:24px;font-size:12px;}' +
        '.top-bar{display:flex;justify-content:space-between;align-items:center;background:#0B2545;color:#fff;padding:16px 20px;border-radius:10px;border-bottom:4px solid #F59E0B;margin-bottom:18px;}' +
        '.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:18px;}' +
        '.kpi{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:10px;}' +
        '.kpi-label{font-size:10px;color:#64748B;text-transform:uppercase;font-weight:700;}' +
        '.kpi-val{font-size:15px;font-weight:800;color:#0B2545;margin-top:4px;}' +
        'table{width:100%;border-collapse:collapse;margin-bottom:16px;}' +
        'th{background:#0B2545;color:#fff;text-align:left;padding:6px 8px;font-size:11px;}' +
        'td{border-bottom:1px solid #E2E8F0;padding:5px 8px;font-size:11px;}' +
        'tr:nth-child(even) td{background:#F8FAFC;}' +
        '.student-block{margin-bottom:18px;page-break-inside:avoid;}' +
        '.student-head{background:#EFF6FF;border:1px solid #BFDBFE;border-radius:6px;padding:8px 10px;margin-bottom:6px;color:#1E3A8A;}' +
        '.student-meta{font-size:11px;color:#334155;margin-top:2px;}' +
        '.no-print{margin-bottom:14px;}' +
        '@media print{.no-print{display:none;}body{margin:10mm;}}' +
      '</style></head><body>' +
      '<div class="no-print"><button onclick="window.print()" style="padding:8px 16px;background:#0B2545;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;">Imprimir / Guardar PDF</button></div>' +
      '<div class="top-bar"><div><h2 style="margin:0;">INFORME GENERAL DE CAMPAÑA - RIFITY</h2><div style="margin-top:4px;">' + escapeHtml(camp.nombre || '') + (camp.institucion ? ' · ' + escapeHtml(camp.institucion) : '') + '</div><div style="font-size:11px;color:#CBD5E1;margin-top:4px;">Generado: ' + escapeHtml(report.generated_at || '') + ' | Por: ' + escapeHtml(report.generated_by || '') + ' | Estado: ' + escapeHtml(String(camp.estado || 'activa').toUpperCase()) + '</div></div></div>' +
      '<div class="kpis">' +
        '<div class="kpi"><div class="kpi-label">Vendedores Activos</div><div class="kpi-val">' + Number(summary.vendedoresActivos || 0) + ' / ' + Number(summary.totalVendedores || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Boletas Cargadas</div><div class="kpi-val">' + Number(summary.totalBoletas || 0) + ' (V:' + Number(summary.vendidas || 0) + ' / R:' + Number(summary.reservadas || 0) + ' / D:' + Number(summary.disponibles || 0) + ')</div></div>' +
        '<div class="kpi"><div class="kpi-label">Cumplimiento Promedio</div><div class="kpi-val">' + Number(summary.promedioCumplimiento || 0) + '%</div></div>' +
        '<div class="kpi"><div class="kpi-label">Total Recaudado</div><div class="kpi-val">' + escapeHtml(formatCOP(summary.totalRecaudado)) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Boletas / Aportes</div><div class="kpi-val">' + escapeHtml(formatCOP(summary.recaudadoBoletas)) + ' / ' + escapeHtml(formatCOP(summary.recaudadoAportes)) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Pendiente por Cobrar</div><div class="kpi-val">' + escapeHtml(formatCOP(summary.pendientePorCobrar)) + '</div></div>' +
      '</div>' +
      '<h3>Resumen por Estudiante</h3>' +
      '<table><thead><tr><th>Estudiante</th><th>Usuario</th><th>Boletas</th><th>Vend.</th><th>Res.</th><th>Disp.</th><th>Avance</th><th>Recaudado</th><th>Por Cobrar</th></tr></thead><tbody>' + studentsSummaryRows + '</tbody></table>' +
      '<h3>Detalle de Boletas por Estudiante (Datos Protegidos)</h3>' +
      '<p style="color:#64748B;font-size:11px;">Por seguridad, los nombres muestran solo las 2 primeras letras y los celulares los 2 últimos dígitos.</p>' +
      detailSections +
      '</body></html>';

    win.document.open();
    win.document.write(html);
    win.document.close();
    setTimeout(() => { try { win.print(); } catch (e) {} }, 300);
  }

  function generateCampaignPdf(report) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      openPrintableReportFallback(report);
      return;
    }

    const doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    if (typeof doc.autoTable !== 'function') {
      openPrintableReportFallback(report);
      return;
    }

    const pdfTxt = (val) => String(val === undefined || val === null ? '' : val).replace(/[\u2013\u2014]/g, '-');
    const camp = report.campaign || {};
    const summary = report.summary || {};
    const students = Array.isArray(report.students) ? report.students : [];

    // Encabezado principal
    doc.setFillColor(11, 37, 69);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFillColor(245, 158, 11);
    doc.rect(0, 30, 210, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('INFORME GENERAL DE CAMPAÑA - RIFITY', 14, 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const subtitle = pdfTxt(camp.nombre || camp.campaign_id || 'Campaña') + (camp.institucion ? ' · ' + pdfTxt(camp.institucion) : '');
    doc.text(subtitle, 14, 19);

    doc.setTextColor(203, 213, 225);
    doc.setFontSize(8);
    const metaLine = 'Generado: ' + pdfTxt(report.generated_at || '') + '  |  Por: ' + pdfTxt(report.generated_by || '') + '  |  Estado: ' + pdfTxt(String(camp.estado || 'activa').toUpperCase());
    doc.text(metaLine, 14, 25.5);

    // Seccion 1: Resumen General de la Campana
    doc.setTextColor(11, 37, 69);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('RESUMEN GENERAL DE LA CAMPAÑA', 14, 39);

    const kpis = [
      { label: 'Vendedores Activos', value: Number(summary.vendedoresActivos || 0) + ' / ' + Number(summary.totalVendedores || 0), sub: 'Cuentas habilitadas' },
      { label: 'Boletas Cargadas', value: String(Number(summary.totalBoletas || 0)), sub: 'V:' + Number(summary.vendidas || 0) + ' / R:' + Number(summary.reservadas || 0) + ' / D:' + Number(summary.disponibles || 0) },
      { label: 'Cumplimiento Promedio', value: Number(summary.promedioCumplimiento || 0) + '%', sub: 'Meta global: ' + Number(summary.porcentajeGlobalMeta || 0) + '%' },
      { label: 'Total Recaudado', value: formatCOP(summary.totalRecaudado), sub: 'Boletas + Aportes' },
      { label: 'Boletas / Aportes', value: formatCOP(summary.recaudadoBoletas), sub: 'Aportes: ' + formatCOP(summary.recaudadoAportes) },
      { label: 'Pendiente por Cobrar', value: formatCOP(summary.pendientePorCobrar), sub: 'Reservadas / cuotas' }
    ];

    const cardW = 58;
    const cardH = 16;
    const gapX = 4;
    const gapY = 4;
    kpis.forEach((k, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 14 + col * (cardW + gapX);
      const y = 43 + row * (cardH + gapY);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(pdfTxt(k.label), x + 3, y + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(11, 37, 69);
      doc.text(pdfTxt(k.value), x + 3, y + 10.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(pdfTxt(k.sub), x + 3, y + 14.2);
    });

    const summaryBody = students.map((s) => [
      pdfTxt(s.nombre || s.user_id),
      pdfTxt(s.user_id),
      String(Number(s.totalBoletas || 0)),
      String(Number(s.vendidas || 0)),
      String(Number(s.reservadas || 0)),
      String(Number(s.disponibles || 0)),
      Number(s.porcentajeAvance || 0) + '%',
      formatCOP(s.recaudadoTotal),
      formatCOP(s.pendientePorCobrar)
    ]);

    doc.autoTable({
      startY: 85,
      margin: { left: 14, right: 14 },
      head: [['Estudiante', 'Usuario', 'Boletas', 'Vend.', 'Res.', 'Disp.', 'Avance', 'Recaudado', 'Por Cobrar']],
      body: summaryBody.length ? summaryBody : [['Sin vendedores registrados', '-', '0', '0', '0', '0', '0%', '$0', '$0']],
      foot: [[
        'TOTAL CAMPAÑA',
        students.length + ' est.',
        String(Number(summary.totalBoletas || 0)),
        String(Number(summary.vendidas || 0)),
        String(Number(summary.reservadas || 0)),
        String(Number(summary.disponibles || 0)),
        Number(summary.promedioCumplimiento || 0) + '%',
        formatCOP(summary.totalRecaudado),
        formatCOP(summary.pendientePorCobrar)
      ]],
      theme: 'striped',
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [11, 37, 69], textColor: [255, 255, 255], fontStyle: 'bold' },
      footStyles: { fillColor: [241, 245, 249], textColor: [11, 37, 69], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'center' },
        5: { halign: 'center' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right' }
      }
    });

    // Seccion 2: Detalle de Boletas por Estudiante
    let cursorY = (doc.lastAutoTable && doc.lastAutoTable.finalY ? doc.lastAutoTable.finalY : 95) + 10;
    if (cursorY > 255) {
      doc.addPage();
      cursorY = 16;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(11, 37, 69);
    doc.text('DETALLE DE BOLETAS POR ESTUDIANTE (DATOS PROTEGIDOS)', 14, cursorY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Por seguridad, los nombres muestran solo las 2 primeras letras y los celulares los 2 últimos dígitos.', 14, cursorY + 5);
    cursorY += 10;

    if (students.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text('No hay estudiantes registrados en esta campaña.', 14, cursorY + 4);
    }

    students.forEach((s, idx) => {
      if (cursorY > 255) {
        doc.addPage();
        cursorY = 16;
      }

      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(191, 219, 254);
      doc.roundedRect(14, cursorY, 182, 13, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 58, 138);
      doc.text(pdfTxt((idx + 1) + '. ' + (s.nombre || s.user_id) + ' (@' + s.user_id + ') - ' + (s.activo ? 'Activo' : 'Inactivo')), 17, cursorY + 5.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(51, 65, 85);
      doc.text(
        'Boletas: ' + Number(s.totalBoletas || 0) +
        ' (Vend: ' + Number(s.vendidas || 0) + ', Res: ' + Number(s.reservadas || 0) + ', Disp: ' + Number(s.disponibles || 0) + ')' +
        '  |  Avance: ' + Number(s.porcentajeAvance || 0) + '%' +
        '  |  Recaudado: ' + formatCOP(s.recaudadoTotal) +
        '  |  Por cobrar: ' + formatCOP(s.pendientePorCobrar) +
        (Number(summary.requisitosTotal || 0) > 0
          ? ('  |  Requisitos: ' + Number(s.requisitosCumplidos || 0) + '/' + Number(s.requisitosTotal || summary.requisitosTotal || 0))
          : ''),
        17,
        cursorY + 10.4
      );
      cursorY += 15;

      const sTickets = Array.isArray(s.tickets) ? s.tickets : [];
      if (sTickets.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.2);
        doc.setTextColor(100, 116, 139);
        doc.text('Sin boletas cargadas.', 16, cursorY + 3);
        cursorY += 10;
        return;
      }

      const ticketRows = sTickets.map((t) => [
        pdfTxt(formatTicketNumbers(t)),
        formatTicketStatusLabel(t.estado),
        pdfTxt(t.comprador_mask || '-'),
        pdfTxt(t.celular_mask || '-'),
        t.estado === 'disponible' ? '-' : formatCOP(t.monto_pagado),
        Number(t.saldo || 0) > 0 ? formatCOP(t.saldo) : '-'
      ]);

      doc.autoTable({
        startY: cursorY,
        margin: { left: 14, right: 14 },
        head: [['Boleta / Números', 'Estado', 'Comprador', 'Celular', 'Pagado', 'Saldo']],
        body: ticketRows,
        theme: 'striped',
        styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 1.8, textColor: [15, 23, 42] },
        headStyles: { fillColor: [11, 37, 69], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          1: { fontStyle: 'bold' },
          4: { halign: 'right' },
          5: { halign: 'right' }
        },
        didParseCell: function (data) {
          if (data.section === 'body' && data.column.index === 1) {
            const val = String(data.cell.raw || '');
            if (val === 'Vendida') data.cell.styles.textColor = [21, 128, 61];
            else if (val === 'Reservada') data.cell.styles.textColor = [180, 83, 9];
            else data.cell.styles.textColor = [100, 116, 139];
          }
        }
      });

      cursorY = (doc.lastAutoTable && doc.lastAutoTable.finalY ? doc.lastAutoTable.finalY : cursorY) + 8;
    });

    // Pie de pagina en todas las hojas
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Rifity · Informe confidencial (compradores protegidos)', 14, 290);
      doc.text('Página ' + i + ' de ' + pageCount, 196, 290, { align: 'right' });
    }

    const dateSlug = String(report.generated_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    const safeCid = String(camp.campaign_id || 'campana').replace(/[^a-z0-9_-]/gi, '_');
    doc.save('Informe_' + safeCid + '_' + dateSlug + '.pdf');
  }

  async function handleGenerateCampaignReport(triggerBtn, campaignId) {
    if (!triggerBtn) return;
    const origTxt = triggerBtn.textContent;
    triggerBtn.disabled = true;
    triggerBtn.textContent = '⏳ Generando PDF...';
    try {
      const res = await window.PanamaAPI.getCampaignReport(adminAuth, campaignId || '');
      if (!res || !res.ok || !res.report) {
        throw new Error((res && res.error) || 'No se pudo obtener el informe de la campaña.');
      }
      generateCampaignPdf(res.report);
      showToast('Informe PDF descargado correctamente.');
    } catch (err) {
      showToast(err.message || 'Error generando el informe PDF.');
    } finally {
      triggerBtn.disabled = false;
      triggerBtn.textContent = origTxt;
    }
  }

  // ==========================================================
  // REQUISITOS Y CONDICIONES DE MOVILIDAD ACADÉMICA
  // ==========================================================
  const REQ_PRESETS = {
    panama: [
      { nombre: 'Carnet de vacuna fiebre amarilla', descripcion: 'Foto legible donde se vea fecha de aplicación, lote y firma.', requiere_foto: true, fecha_limite: '', monto: 0 },
      { nombre: 'Pasaporte vigente', descripcion: 'Foto de la página principal con vigencia mínima de 6 meses.', requiere_foto: true, fecha_limite: '', monto: 0 },
      { nombre: 'Cédula física original', descripcion: 'Documento de identidad físico vigente por ambas caras.', requiere_foto: true, fecha_limite: '', monto: 0 },
      { nombre: 'Certificado sin demandas de alimentos', descripcion: 'Verificar que no existan reportes ni impedimentos para salir del país (REDAM).', requiere_foto: true, fecha_limite: '', monto: 0 },
      { nombre: 'Abono inicial movilidad', descripcion: 'Adjunta comprobante de transferencia o recibo de pago del abono.', requiere_foto: true, fecha_limite: '', monto: 2000000 }
    ],
    costa: [
      { nombre: 'Casco de seguridad', descripcion: 'Casco industrial en buen estado para visitas técnicas.', requiere_foto: false, fecha_limite: '', monto: 0 },
      { nombre: 'Botas industriales con puntera', descripcion: 'Botas de seguridad con puntera reforzada.', requiere_foto: true, fecha_limite: '', monto: 0 },
      { nombre: 'Jean sin rotos', descripcion: 'Pantalón jean clásico sin desgastes ni aberturas.', requiere_foto: false, fecha_limite: '', monto: 0 },
      { nombre: 'Camisa blanca', descripcion: 'Camisa o camiseta blanca institucional / formal.', requiere_foto: false, fecha_limite: '', monto: 0 },
      { nombre: 'Cédula física original', descripcion: 'Documento físico obligatorio para ingreso a planta y viajes.', requiere_foto: false, fecha_limite: '', monto: 0 }
    ]
  };

  function getTodayYmdLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function formatDaysToDeadline(ymd, todayYmd) {
    if (!ymd) return '';
    const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
    const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayYmd || getTodayYmdLocal());
    if (!m1 || !m2) return ymd;
    const d1 = new Date(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
    const d2 = new Date(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
    const diff = Math.round((d1.getTime() - d2.getTime()) / 86400000);
    if (diff < 0) return 'Vencido (' + ymd + ')';
    if (diff === 0) return 'Vence hoy (' + ymd + ')';
    if (diff === 1) return 'Vence mañana (' + ymd + ')';
    return 'Límite: ' + ymd;
  }

  const REQ_VAULT_LOADING_SVG = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120">' +
      '<rect width="160" height="120" rx="10" fill="#0F172A"/>' +
      '<text x="80" y="54" text-anchor="middle" fill="#F5B800" font-family="sans-serif" font-size="18">🔒</text>' +
      '<text x="80" y="76" text-anchor="middle" fill="#CBD5E1" font-family="sans-serif" font-size="11">Bóveda privada...</text>' +
    '</svg>'
  );

  function isPrivateReqPhotoRef(url) {
    return String(url || '').trim().indexOf('private-drive://') === 0;
  }

  async function resolveAuthenticatedReqPhoto(rawUrl, reqId, studentUid) {
    const clean = String(rawUrl || '').trim();
    if (!clean) throw new Error('Sin evidencia fotográfica.');
    if (clean.indexOf('data:image/') === 0) return clean;
    const ownerKey = String(studentUid || (currentUser && currentUser.user_id) || 'me').trim().toLowerCase();
    const cacheKey = ownerKey + '|' + String(reqId || '') + '|' + clean;
    if (privateReqPhotoCache.has(cacheKey)) {
      return privateReqPhotoCache.get(cacheKey);
    }
    const res = await window.PanamaAPI.getRequirementPhoto(adminAuth, {
      req_id: reqId,
      student_user_id: studentUid || ''
    });
    if (!res || !res.ok || !res.dataUrl) {
      throw new Error((res && res.error) || 'No se pudo abrir la evidencia desde la bóveda privada.');
    }
    if (privateReqPhotoCache.size >= 60) {
      const firstKey = privateReqPhotoCache.keys().next().value;
      if (firstKey) privateReqPhotoCache.delete(firstKey);
    }
    privateReqPhotoCache.set(cacheKey, res.dataUrl);
    return res.dataUrl;
  }

  function hydrateReqPhotoThumb(imgEl) {
    if (!imgEl) return;
    const rawUrl = String(imgEl.dataset.zoomUrl || '').trim();
    const reqId = String(imgEl.dataset.reqId || '').trim();
    const studentUid = String(imgEl.dataset.studentId || '').trim();
    if (!rawUrl) return;

    if (isPrivateReqPhotoRef(rawUrl)) {
      imgEl.src = REQ_VAULT_LOADING_SVG;
      resolveAuthenticatedReqPhoto(rawUrl, reqId, studentUid)
        .then((dataUrl) => {
          imgEl.src = dataUrl;
        })
        .catch(() => {
          imgEl.alt = '🔒 Clic para cargar evidencia privada';
        });
      return;
    }

    applySafeImageSrc(imgEl, rawUrl);
    const prevOnErr = imgEl.onerror;
    imgEl.onerror = function () {
      if (typeof prevOnErr === 'function' && imgEl.dataset.fallbackTried !== '1') {
        prevOnErr.call(imgEl);
        return;
      }
      if (imgEl.dataset.vaultFallbackTried === '1' || !reqId) return;
      imgEl.dataset.vaultFallbackTried = '1';
      resolveAuthenticatedReqPhoto(rawUrl, reqId, studentUid)
        .then((dataUrl) => { imgEl.src = dataUrl; })
        .catch(() => {});
    };
  }

  async function openPhotoZoomModal(url, title, reqId, studentUid) {
    const img = document.getElementById('aiPhotoZoomImg');
    const tit = document.getElementById('aiPhotoZoomTitle');
    if (!img || !url) return;
    if (isPrivateReqPhotoRef(url)) {
      if (tit) tit.textContent = (title || 'Evidencia fotográfica') + ' · 🔒 desencriptando de bóveda privada...';
      img.src = REQ_VAULT_LOADING_SVG;
      openModal('aiPhotoZoomModal');
      try {
        const dataUrl = await resolveAuthenticatedReqPhoto(url, reqId, studentUid);
        img.src = dataUrl;
        if (tit) tit.textContent = title || 'Evidencia fotográfica';
      } catch (err) {
        showToast(err.message);
      }
      return;
    }
    if (tit) tit.textContent = title || 'Evidencia fotográfica';
    applySafeImageSrc(img, url);
    openModal('aiPhotoZoomModal');
  }

  function resetRequirementForm() {
    const form = document.getElementById('requirementForm');
    if (form) form.reset();
    const editId = document.getElementById('reqEditId');
    if (editId) editId.value = '';
    const reqFoto = document.getElementById('reqRequiereFoto');
    if (reqFoto) reqFoto.checked = false;
    const titleEl = document.getElementById('reqFormTitle');
    if (titleEl) titleEl.textContent = '📋 Formulario de Requisitos de la Movilidad';
    const saveBtn = document.getElementById('btnSaveRequirement');
    if (saveBtn) saveBtn.textContent = '➕ Agregar requisito';
    const cancelBtn = document.getElementById('btnCancelRequirementEdit');
    if (cancelBtn) cancelBtn.style.display = 'none';
  }

  async function persistCampaignRequirements(nextList, successMsg) {
    const camp = adminData.campaign;
    const cid = (camp && camp.campaign_id) || (currentUser && currentUser.campaign_id) || 'panama-uniajc-2027';
    const res = await window.PanamaAPI.saveCampaignRequirements(adminAuth, {
      campaign_id: cid,
      requirements: nextList
    });
    if (!res.ok) throw new Error(res.error || 'No se pudieron guardar los requisitos.');
    currentRequirements = Array.isArray(res.requirements) ? res.requirements.slice() : nextList.slice();
    showToast(successMsg || res.message || 'Requisitos guardados.');
    await refreshAdmin();
  }

  function renderProfRequirementsTable() {
    const tbody = document.getElementById('profRequirementsListBody');
    if (!tbody) return;
    const list = Array.isArray(currentRequirements) ? currentRequirements : [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="td-empty" style="text-align:center;color:var(--text-muted);padding:22px;">Aún no has creado requisitos para esta movilidad. Agrega ítems arriba o usa una plantilla rápida (Panamá / Costa).</td></tr>';
      return;
    }

    tbody.innerHTML = list.map((req, idx) => {
      const montoTxt = Number(req.monto || 0) > 0
        ? '<span class="req-chip req-chip-money">💵 ' + escapeHtml(formatCOP(req.monto)) + '</span>'
        : '<span style="color:var(--text-muted);font-size:0.84rem;">—</span>';
      const dateTxt = req.fecha_limite
        ? '<span class="req-chip req-chip-date">📅 ' + escapeHtml(req.fecha_limite) + '</span>'
        : '<span style="color:var(--text-muted);font-size:0.84rem;">Sin límite</span>';
      const photoTxt = req.requiere_foto
        ? '<span class="req-chip req-chip-photo">📷 Obligatoria</span>'
        : '<span class="req-chip req-chip-neutral">✅ Solo check</span>';

      return (
        '<tr>' +
          '<td data-label="Orden"><strong>#' + (idx + 1) + '</strong></td>' +
          '<td data-label="Requisito / Detalle"><div><strong>' + escapeHtml(req.nombre) + '</strong>' +
            (req.descripcion ? '<div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">' + escapeHtml(req.descripcion) + '</div>' : '') +
          '</div></td>' +
          '<td data-label="Abono / Valor">' + montoTxt + '</td>' +
          '<td data-label="Fecha límite">' + dateTxt + '</td>' +
          '<td data-label="Evidencia">' + photoTxt + '</td>' +
          '<td class="td-actions"><div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-ghost btn-sm btn-req-up" data-idx="' + idx + '" ' + (idx === 0 ? 'disabled' : '') + ' title="Subir">↑</button>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-req-down" data-idx="' + idx + '" ' + (idx === list.length - 1 ? 'disabled' : '') + ' title="Bajar">↓</button>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-req-edit" data-id="' + escapeHtml(req.id) + '" title="Editar">✏️</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-req-del" data-id="' + escapeHtml(req.id) + '" title="Eliminar">🗑️</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function buildStudentReqReminderWaUrl(studentRow) {
    const waDigits = formatWhatsAppPhone(studentRow.whatsapp || '');
    if (!waDigits) return '';
    const stMap = (studentRow && studentRow.requisitosEstado && typeof studentRow.requisitosEstado === 'object')
      ? studentRow.requisitosEstado
      : {};
    const today = getTodayYmdLocal();
    const pendingLines = [];
    (currentRequirements || []).forEach((req) => {
      const st = stMap[req.id] || {};
      const hasPhoto = Boolean(st.foto_url);
      const done = Boolean(st.cumplido) && (!req.requiere_foto || hasPhoto);
      if (done) return;
      const extras = [];
      if (Number(req.monto || 0) > 0) extras.push(formatCOP(req.monto));
      if (req.fecha_limite) extras.push((today > req.fecha_limite ? 'VENCIDO ' : 'límite ') + req.fecha_limite);
      if (req.requiere_foto && !hasPhoto) extras.push('falta foto');
      if (st.observacion_profesor) extras.push('corregir: ' + st.observacion_profesor);
      pendingLines.push('• ' + req.nombre + (extras.length ? ' (' + extras.join(', ') + ')' : ''));
    });

    const campName = (adminData.campaign && adminData.campaign.nombre) || 'nuestra movilidad académica';
    const msg = pendingLines.length > 0
      ? ('Hola *' + (studentRow.nombre || studentRow.user_id) + '*, te recuerdo los requisitos pendientes para *' + campName + '*:\n\n' +
          pendingLines.join('\n') + '\n\nPor favor ingresa a tu panel en Rifity para actualizarlos.')
      : ('Hola *' + (studentRow.nombre || studentRow.user_id) + '*, ¡felicitaciones! Ya completaste todos los requisitos de *' + campName + '*. 🙌');

    return 'https://wa.me/' + waDigits + '?text=' + encodeURIComponent(msg);
  }

  function renderProfReqTracking() {
    const tbody = document.getElementById('profReqTrackingBody');
    if (!tbody) return;
    const students = (Array.isArray(adminData.overview) ? adminData.overview : [])
      .filter((u) => u.rol === 'estudiante');
    const reqTotal = currentRequirements.length;

    const completos = reqTotal > 0 ? students.filter((s) => Number(s.requisitosCumplidos || 0) >= reqTotal).length : 0;
    const avgPct = (reqTotal > 0 && students.length > 0)
      ? Math.round((students.reduce((acc, s) => acc + Number(s.requisitosPct || 0), 0) / students.length) * 10) / 10
      : 0;
    const conVencidos = reqTotal > 0 ? students.filter((s) => Number(s.requisitosVencidos || 0) > 0).length : 0;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('reqKpiTotal', reqTotal);
    setTxt('reqKpiCompletos', completos);
    setTxt('reqKpiPromedio', avgPct + '%');
    setTxt('reqKpiVencidos', conVencidos);

    const filterVal = (document.getElementById('reqStudentFilter') && document.getElementById('reqStudentFilter').value) || 'all';
    const q = ((document.getElementById('reqStudentSearch') && document.getElementById('reqStudentSearch').value) || '').trim().toLowerCase();

    const filtered = students.filter((s) => {
      const done = Number(s.requisitosCumplidos || 0);
      const venc = Number(s.requisitosVencidos || 0);
      if (filterVal === 'completos' && !(reqTotal > 0 && done >= reqTotal)) return false;
      if (filterVal === 'pendientes' && !(reqTotal > 0 && done < reqTotal)) return false;
      if (filterVal === 'vencidos' && venc <= 0) return false;
      if (q) {
        const hay = (String(s.nombre || '') + ' ' + String(s.user_id || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    if (reqTotal === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="td-empty" style="text-align:center;color:var(--text-muted);padding:22px;">Agrega al menos un requisito en el formulario superior para ver el cumplimiento de los estudiantes.</td></tr>';
      return;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="td-empty" style="text-align:center;color:var(--text-muted);padding:22px;">No hay estudiantes que coincidan con el filtro.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((s) => {
      const done = Number(s.requisitosCumplidos || 0);
      const pct = Math.min(100, Math.max(0, Number(s.requisitosPct || 0)));
      const venc = Number(s.requisitosVencidos || 0);
      const noPhoto = Number(s.requisitosConFotoPendiente || 0);
      const fillCls = pct >= 100 ? 'ov-fill-high' : (pct >= 50 ? 'ov-fill-mid' : 'ov-fill-low');

      const alerts = [];
      if (done >= reqTotal) alerts.push('<span class="req-chip req-chip-ok">✅ Completo</span>');
      if (venc > 0) alerts.push('<span class="req-chip req-chip-danger">⏰ ' + venc + ' vencido(s)</span>');
      if (noPhoto > 0) alerts.push('<span class="req-chip req-chip-warn">📷 ' + noPhoto + ' sin foto</span>');
      if (alerts.length === 0) alerts.push('<span class="req-chip req-chip-neutral">En progreso</span>');

      const waUrl = buildStudentReqReminderWaUrl(s);
      return (
        '<tr>' +
          '<td data-label="Estudiante"><div><strong>' + escapeHtml(s.nombre || s.user_id) + '</strong><div style="font-size:0.76rem;color:var(--text-muted);">@' + escapeHtml(s.user_id) + '</div></div></td>' +
          '<td data-label="Cumplidos"><strong>' + done + ' / ' + reqTotal + '</strong></td>' +
          '<td data-label="Progreso">' +
            '<div class="ov-progress-wrap">' +
              '<div class="ov-progress-bar"><div class="ov-progress-fill ' + fillCls + '" style="width:' + pct + '%;"></div></div>' +
              '<span class="ov-progress-pct">' + pct + '%</span>' +
            '</div>' +
          '</td>' +
          '<td data-label="Alertas"><div class="req-meta-row">' + alerts.join('') + '</div></td>' +
          '<td class="td-actions"><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-primary btn-sm btn-view-student-req" data-id="' + escapeHtml(s.user_id) + '">👁️ Ver detalle</button>' +
            (waUrl ? '<a href="' + escapeHtml(waUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm" title="Enviar recordatorio por WhatsApp">💬 WA</a>' : '') +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function openStudentReqDetailModal(studentUid) {
    const overview = Array.isArray(adminData.overview) ? adminData.overview : [];
    const student = overview.find((u) => u.user_id === studentUid);
    if (!student) return showToast('Estudiante no encontrado.');
    activeDetailStudentId = studentUid;

    const reqs = Array.isArray(currentRequirements) ? currentRequirements : [];
    const stMap = (student.requisitosEstado && typeof student.requisitosEstado === 'object')
      ? student.requisitosEstado
      : {};
    const today = getTodayYmdLocal();

    document.getElementById('detailReqStudentName').textContent = student.nombre || student.user_id;
    document.getElementById('detailReqStudentMeta').textContent =
      '@' + student.user_id + ' · ' + Number(student.requisitosCumplidos || 0) + ' / ' + reqs.length + ' cumplidos (' + Number(student.requisitosPct || 0) + '%)';

    const waBtn = document.getElementById('btnDetailReqWa');
    const waUrl = buildStudentReqReminderWaUrl(student);
    if (waBtn) {
      waBtn.style.display = waUrl ? 'inline-flex' : 'none';
      waBtn.onclick = () => { if (waUrl) window.open(waUrl, '_blank', 'noopener'); };
    }

    const container = document.getElementById('detailReqItemsContainer');
    if (reqs.length === 0) {
      container.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:18px;">No hay requisitos configurados en esta campaña.</div>';
    } else {
      container.innerHTML = reqs.map((req) => {
        const st = stMap[req.id] || {};
        const hasPhoto = Boolean(st.foto_url);
        const done = Boolean(st.cumplido) && (!req.requiere_foto || hasPhoto);
        const overdue = !done && Boolean(req.fecha_limite) && today > req.fecha_limite;
        const observed = !done && Boolean(st.observacion_profesor);
        const statusChip = done
          ? '<span class="req-chip req-chip-ok">✅ Cumplido' + (st.fecha_cumplimiento ? ' · ' + escapeHtml(st.fecha_cumplimiento) : '') + '</span>'
          : (observed
            ? '<span class="req-chip req-chip-warn">↩️ Observado</span>'
            : (overdue ? '<span class="req-chip req-chip-danger">⏰ Vencido</span>' : '<span class="req-chip req-chip-neutral">⏳ Pendiente</span>'));

        const chips = [statusChip];
        if (Number(req.monto || 0) > 0) chips.push('<span class="req-chip req-chip-money">💵 ' + escapeHtml(formatCOP(req.monto)) + '</span>');
        if (req.fecha_limite) chips.push('<span class="req-chip req-chip-date">📅 ' + escapeHtml(req.fecha_limite) + '</span>');
        if (req.requiere_foto) chips.push('<span class="req-chip req-chip-photo">📷 Foto obligatoria</span>');

        return (
          '<div class="req-detail-item ' + (done ? 'is-done' : (overdue ? 'is-overdue' : (observed ? 'is-observed' : ''))) + '">' +
            '<div class="req-detail-main">' +
              '<div>' +
                '<strong style="color:var(--uniajc-navy);font-size:0.95rem;">' + escapeHtml(req.nombre) + '</strong>' +
                (req.descripcion ? '<div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;">' + escapeHtml(req.descripcion) + '</div>' : '') +
              '</div>' +
              '<div class="req-meta-row" style="margin-top:6px;">' + chips.join('') + '</div>' +
              (st.nota ? '<div style="font-size:0.82rem;margin-top:6px;color:#334155;">📝 <strong>Nota estudiante:</strong> ' + escapeHtml(st.nota) + '</div>' : '') +
              (st.observacion_profesor ? '<div class="req-prof-alert" style="margin-top:6px;">⚠️ <strong>Tu observación:</strong> ' + escapeHtml(st.observacion_profesor) + '</div>' : '') +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">' +
                '<button type="button" class="btn btn-danger btn-sm btn-detail-observe-req" data-student="' + escapeHtml(studentUid) + '" data-req="' + escapeHtml(req.id) + '" data-name="' + escapeHtml(req.nombre) + '">↩️ Observar / Devolver</button>' +
                (st.observacion_profesor ? '<button type="button" class="btn btn-ghost btn-sm btn-detail-clear-obs" data-student="' + escapeHtml(studentUid) + '" data-req="' + escapeHtml(req.id) + '">Limpiar observación</button>' : '') +
              '</div>' +
            '</div>' +
            (hasPhoto
              ? '<div class="req-detail-photo">' +
                  '<img class="req-detail-thumb" data-student-id="' + escapeHtml(studentUid) + '" data-req-id="' + escapeHtml(req.id) + '" data-zoom-url="' + escapeHtml(st.foto_url) + '" data-zoom-title="' + escapeHtml((student.nombre || studentUid) + ' · ' + req.nombre) + '" alt="Evidencia ' + escapeHtml(req.nombre) + '" />' +
                  '<small style="color:var(--text-muted);font-size:0.72rem;">🔒 Clic para ampliar</small>' +
                '</div>'
              : (req.requiere_foto ? '<div class="req-detail-no-photo">Sin foto aún</div>' : '')) +
          '</div>'
        );
      }).join('');

      container.querySelectorAll('.req-detail-thumb').forEach((imgEl) => {
        hydrateReqPhotoThumb(imgEl);
      });
    }

    openModal('studentReqDetailModal');
  }

  function renderStudentRequirements() {
    const listEl = document.getElementById('studentRequirementsList');
    if (!listEl) return;
    const reqs = Array.isArray(currentRequirements) ? currentRequirements : [];
    const stMap = (adminData.myRequirementsState && typeof adminData.myRequirementsState === 'object')
      ? adminData.myRequirementsState
      : {};
    const today = getTodayYmdLocal();

    let completados = 0;
    let vencidos = 0;
    let observados = 0;

    reqs.forEach((req) => {
      const st = stMap[req.id] || {};
      const hasPhoto = Boolean(st.foto_url);
      const done = Boolean(st.cumplido) && (!req.requiere_foto || hasPhoto);
      if (done) completados++;
      else {
        if (req.fecha_limite && today > req.fecha_limite) vencidos++;
        if (st.observacion_profesor) observados++;
      }
    });

    const total = reqs.length;
    const pct = total > 0 ? Math.round((completados / total) * 1000) / 10 : 0;

    const tabBtn = document.getElementById('tabBtnRequisitos');
    if (tabBtn && !isProfRole()) {
      tabBtn.textContent = total > 0 ? ('✅ Mis Requisitos (' + completados + '/' + total + ')') : '✅ Mis Requisitos';
    }

    const profCard = document.getElementById('studentProfileReqCard');
    const profCardTxt = document.getElementById('studentProfileReqSummaryText');
    if (profCard) profCard.style.display = total > 0 ? 'flex' : 'none';
    if (profCardTxt) {
      profCardTxt.textContent = total > 0
        ? ('Llevas ' + completados + ' de ' + total + ' requisitos cumplidos (' + pct + '%).' + (vencidos > 0 ? (' Tienes ' + vencidos + ' vencido(s).') : ''))
        : 'Tu profesor aún no ha agregado requisitos para esta movilidad.';
    }

    const counterEl = document.getElementById('studentReqCounter');
    const fillEl = document.getElementById('studentReqProgressFill');
    const pctEl = document.getElementById('studentReqProgressPct');
    const badgesEl = document.getElementById('studentReqSummaryBadges');

    if (counterEl) counterEl.textContent = completados + ' / ' + total + ' cumplidos';
    if (fillEl) {
      fillEl.style.width = pct + '%';
      fillEl.className = 'ov-progress-fill ' + (pct >= 100 ? 'ov-fill-high' : (pct >= 50 ? 'ov-fill-mid' : 'ov-fill-low'));
    }
    if (pctEl) pctEl.textContent = pct + '%';
    if (badgesEl) {
      const b = [];
      if (total > 0 && completados >= total) b.push('<span class="req-chip req-chip-ok">🎉 ¡Todos los requisitos al día!</span>');
      if (total - completados > 0) b.push('<span class="req-chip req-chip-neutral">⏳ ' + (total - completados) + ' pendiente(s)</span>');
      if (vencidos > 0) b.push('<span class="req-chip req-chip-danger">⏰ ' + vencidos + ' vencido(s)</span>');
      if (observados > 0) b.push('<span class="req-chip req-chip-warn">↩️ ' + observados + ' por corregir</span>');
      badgesEl.innerHTML = b.join('');
    }

    if (total === 0) {
      listEl.innerHTML = '<div class="card-panel" style="text-align:center;color:var(--text-muted);padding:30px;">📋 Tu profesor aún no ha publicado requisitos para esta movilidad académica.</div>';
      return;
    }

    listEl.innerHTML = reqs.map((req, idx) => {
      const st = stMap[req.id] || {};
      const hasPhoto = Boolean(st.foto_url);
      const done = Boolean(st.cumplido) && (!req.requiere_foto || hasPhoto);
      const overdue = !done && Boolean(req.fecha_limite) && today > req.fecha_limite;
      const observed = !done && Boolean(st.observacion_profesor);
      const cls = ['req-student-card'];
      if (done) cls.push('is-done');
      else if (observed) cls.push('is-observed');
      else if (overdue) cls.push('is-overdue');

      const chips = [];
      if (Number(req.monto || 0) > 0) chips.push('<span class="req-chip req-chip-money">💵 ' + escapeHtml(formatCOP(req.monto)) + ' COP</span>');
      if (req.fecha_limite) {
        chips.push('<span class="req-chip ' + (overdue ? 'req-chip-danger' : 'req-chip-date') + '">📅 ' + escapeHtml(formatDaysToDeadline(req.fecha_limite, today)) + '</span>');
      }
      if (req.requiere_foto) {
        chips.push('<span class="req-chip ' + (hasPhoto ? 'req-chip-ok' : 'req-chip-photo') + '">' + (hasPhoto ? '📷 Evidencia cargada' : '📷 Foto obligatoria') + '</span>');
      }
      if (done && st.fecha_cumplimiento) {
        chips.push('<span class="req-chip req-chip-ok">✓ Completado ' + escapeHtml(st.fecha_cumplimiento) + '</span>');
      }

      const safeId = escapeHtml(req.id);
      return (
        '<div class="' + cls.join(' ') + '" data-req-card="' + safeId + '">' +
          '<div class="req-card-top">' +
            '<label class="req-check-label">' +
              '<input type="checkbox" class="req-check-input" data-req-id="' + safeId + '" ' + (done ? 'checked' : '') + ' />' +
              '<div>' +
                '<div class="req-card-title">' + (idx + 1) + '. ' + escapeHtml(req.nombre) + '</div>' +
                (req.descripcion ? '<div class="req-card-desc">' + escapeHtml(req.descripcion) + '</div>' : '') +
              '</div>' +
            '</label>' +
          '</div>' +
          (chips.length > 0 ? '<div class="req-meta-row">' + chips.join('') + '</div>' : '') +
          (observed ? '<div class="req-prof-alert">⚠️ <strong>Observación del profesor:</strong> ' + escapeHtml(st.observacion_profesor) + '</div>' : '') +
          '<div class="req-photo-box" data-photo-box="' + safeId + '">' +
            (hasPhoto
              ? '<img class="req-photo-thumb" data-req-id="' + safeId + '" data-zoom-url="' + escapeHtml(st.foto_url) + '" data-zoom-title="' + escapeHtml(req.nombre) + '" alt="Evidencia ' + escapeHtml(req.nombre) + '" />'
              : '<div class="req-photo-empty">' + (req.requiere_foto ? '📷 Adjunta una foto para poder completar este requisito.' : '📷 Puedes adjuntar una foto opcional como respaldo.') + '</div>') +
            '<div class="req-photo-actions">' +
              '<input type="file" accept="image/*" capture="environment" class="req-hidden-file req-camera-input" data-req-id="' + safeId + '" style="display:none;" />' +
              '<input type="file" accept="image/jpeg,image/png,image/webp,image/*" class="req-hidden-file req-gallery-input" data-req-id="' + safeId + '" style="display:none;" />' +
              '<button type="button" class="btn btn-gold btn-sm btn-req-camera" data-req-id="' + safeId + '">📷 Tomar foto</button>' +
              '<button type="button" class="btn btn-ghost btn-sm btn-req-gallery" data-req-id="' + safeId + '">🖼️ Subir foto</button>' +
              (hasPhoto ? '<button type="button" class="btn btn-danger btn-sm btn-req-del-photo" data-req-id="' + safeId + '">🗑️ Quitar foto</button>' : '') +
            '</div>' +
          '</div>' +
          '<div class="req-note-row">' +
            '<input type="text" class="form-control req-note-input" data-req-id="' + safeId + '" maxlength="300" placeholder="Nota opcional (ej. fecha de pago, comprobante #...)" value="' + escapeHtml(st.nota || '') + '" />' +
            '<button type="button" class="btn btn-ghost btn-sm btn-req-save-note" data-req-id="' + safeId + '">💾 Guardar nota</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('.req-photo-thumb').forEach((imgEl) => {
      hydrateReqPhotoThumb(imgEl);
    });
  }

  function initEvents() {
    // Login
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const user = document.getElementById('userInput').value.trim().toLowerCase();
      const pin = document.getElementById('pinInput').value.trim();
      const errEl = document.getElementById('loginError');
      errEl.style.display = 'none';
      const btn = document.getElementById('btnLogin');
      btn.disabled = true;
      btn.textContent = 'Verificando...';

      try {
        const res = await window.PanamaAPI.adminLogin(user, pin);
        if (!res.ok) throw new Error(res.error || 'Usuario o contraseña incorrectos');
        saveAdminSession(res.user ? res.user.user_id : user, res.token || pin, Boolean(res.token));
        hasSetInitialTab = false;
        if (res.user) applyRoleUI(res.user);
        await enterPanel();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Ingresar al panel';
      }
    });

    document.getElementById('btnLogout').addEventListener('click', () => {
      clearAdminSession();
      location.reload();
    });

    document.getElementById('btnCopyPublicLink').addEventListener('click', async () => {
      const url = isProfRole()
        ? getCampaignShareUrl(currentUser && currentUser.campaign_id)
        : getPublicPageUrl(currentUser && currentUser.user_id);
      try {
        await navigator.clipboard.writeText(url);
        showToast('Enlace copiado: ' + url);
      } catch {
        showToast('Enlace: ' + url);
      }
    });

    document.getElementById('btnRefreshAdmin').addEventListener('click', refreshAdmin);

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
      });
    });

    // Tablero Seguimiento
    ['ovCampaignFilter', 'ovFilter', 'ovSort', 'ovSearch'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id === 'ovSearch' ? 'input' : 'change', renderMasterOverview);
    });

    const ovBody = document.getElementById('masterOverviewBody');
    if (ovBody) {
      ovBody.addEventListener('click', (e) => {
        const reqBtn = e.target.closest('.btn-ov-req-detail');
        if (reqBtn) {
          openStudentReqDetailModal(reqBtn.dataset.id);
        }
      });
    }

    // Acceso rápido desde Mi Perfil y Pagos -> Mis Requisitos
    const btnGoToReqs = document.getElementById('btnGoToMyRequirements');
    if (btnGoToReqs) {
      btnGoToReqs.addEventListener('click', () => {
        switchTab('tabRequisitos');
      });
    }

    // ---- Eventos Requisitos de Movilidad (Profesor) ----
    const btnCancelReqEdit = document.getElementById('btnCancelRequirementEdit');
    if (btnCancelReqEdit) btnCancelReqEdit.addEventListener('click', resetRequirementForm);

    const reqForm = document.getElementById('requirementForm');
    if (reqForm) {
      reqForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nombre = document.getElementById('reqNombre').value.trim();
        if (!nombre) return showToast('Ingresa el nombre del requisito.');
        const editId = document.getElementById('reqEditId').value.trim();
        const rawMonto = Number(document.getElementById('reqMonto').value || 0);
        const newItem = {
          id: editId || ('req-' + Date.now().toString(36)),
          nombre,
          descripcion: document.getElementById('reqDescripcion').value.trim(),
          fecha_limite: document.getElementById('reqFechaLimite').value.trim(),
          monto: (!isNaN(rawMonto) && rawMonto > 0) ? Math.round(rawMonto) : 0,
          requiere_foto: Boolean(document.getElementById('reqRequiereFoto').checked)
        };
        const nextList = currentRequirements.slice();
        const idx = editId ? nextList.findIndex((r) => r.id === editId) : -1;
        if (idx >= 0) nextList[idx] = newItem;
        else nextList.push(newItem);

        const btn = document.getElementById('btnSaveRequirement');
        btn.disabled = true;
        btn.textContent = 'Guardando...';
        try {
          await persistCampaignRequirements(nextList, editId ? 'Requisito actualizado.' : 'Requisito agregado al formulario.');
          resetRequirementForm();
        } catch (err) {
          showToast(err.message);
        } finally {
          btn.disabled = false;
          if (!document.getElementById('reqEditId').value) btn.textContent = '➕ Agregar requisito';
        }
      });
    }

    async function appendPresetRequirements(presetKey, label) {
      const preset = REQ_PRESETS[presetKey] || [];
      if (preset.length === 0) return;
      const existingNames = new Set(currentRequirements.map((r) => String(r.nombre || '').trim().toLowerCase()));
      const toAdd = preset
        .filter((p) => !existingNames.has(p.nombre.toLowerCase()))
        .map((p, idx) => Object.assign({}, p, { id: 'req-' + presetKey + '-' + Date.now().toString(36) + idx }));
      if (toAdd.length === 0) {
        return showToast('Los requisitos de ejemplo de ' + label + ' ya están cargados.');
      }
      if (!confirm('¿Agregar ' + toAdd.length + ' requisito(s) de la plantilla "' + label + '" a tu formulario actual? (Puedes editarlos o borrarlos después).')) return;
      try {
        await persistCampaignRequirements(currentRequirements.concat(toAdd), 'Se agregaron ' + toAdd.length + ' requisito(s) de "' + label + '".');
      } catch (err) {
        showToast(err.message);
      }
    }

    const btnPresetPanama = document.getElementById('btnPresetPanama');
    if (btnPresetPanama) btnPresetPanama.addEventListener('click', () => appendPresetRequirements('panama', 'Panamá'));
    const btnPresetCosta = document.getElementById('btnPresetCosta');
    if (btnPresetCosta) btnPresetCosta.addEventListener('click', () => appendPresetRequirements('costa', 'Costa / Visita Industrial'));

    const profReqBody = document.getElementById('profRequirementsListBody');
    if (profReqBody) {
      profReqBody.addEventListener('click', async (e) => {
        const upBtn = e.target.closest('.btn-req-up');
        if (upBtn) {
          const i = Number(upBtn.dataset.idx);
          if (i <= 0 || i >= currentRequirements.length) return;
          const next = currentRequirements.slice();
          const tmp = next[i - 1];
          next[i - 1] = next[i];
          next[i] = tmp;
          try { await persistCampaignRequirements(next, 'Orden actualizado.'); } catch (err) { showToast(err.message); }
          return;
        }
        const downBtn = e.target.closest('.btn-req-down');
        if (downBtn) {
          const i = Number(downBtn.dataset.idx);
          if (i < 0 || i >= currentRequirements.length - 1) return;
          const next = currentRequirements.slice();
          const tmp = next[i + 1];
          next[i + 1] = next[i];
          next[i] = tmp;
          try { await persistCampaignRequirements(next, 'Orden actualizado.'); } catch (err) { showToast(err.message); }
          return;
        }
        const editBtn = e.target.closest('.btn-req-edit');
        if (editBtn) {
          const req = currentRequirements.find((r) => r.id === editBtn.dataset.id);
          if (!req) return;
          document.getElementById('reqEditId').value = req.id;
          document.getElementById('reqNombre').value = req.nombre || '';
          document.getElementById('reqFechaLimite').value = req.fecha_limite || '';
          document.getElementById('reqMonto').value = Number(req.monto || 0) > 0 ? req.monto : '';
          document.getElementById('reqDescripcion').value = req.descripcion || '';
          document.getElementById('reqRequiereFoto').checked = Boolean(req.requiere_foto);
          document.getElementById('reqFormTitle').textContent = '✏️ Editando requisito: ' + req.nombre;
          document.getElementById('btnSaveRequirement').textContent = '💾 Actualizar requisito';
          document.getElementById('btnCancelRequirementEdit').style.display = 'inline-flex';
          document.getElementById('reqNombre').focus();
          return;
        }
        const delBtn = e.target.closest('.btn-req-del');
        if (delBtn) {
          const req = currentRequirements.find((r) => r.id === delBtn.dataset.id);
          if (!req) return;
          if (!confirm('¿Eliminar el requisito "' + req.nombre + '" del formulario?')) return;
          const next = currentRequirements.filter((r) => r.id !== req.id);
          try { await persistCampaignRequirements(next, 'Requisito eliminado.'); } catch (err) { showToast(err.message); }
        }
      });
    }

    ['reqStudentFilter', 'reqStudentSearch'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id === 'reqStudentSearch' ? 'input' : 'change', renderProfReqTracking);
    });

    const profReqTrackBody = document.getElementById('profReqTrackingBody');
    if (profReqTrackBody) {
      profReqTrackBody.addEventListener('click', (e) => {
        const viewBtn = e.target.closest('.btn-view-student-req');
        if (viewBtn) openStudentReqDetailModal(viewBtn.dataset.id);
      });
    }

    const detailReqContainer = document.getElementById('detailReqItemsContainer');
    if (detailReqContainer) {
      detailReqContainer.addEventListener('click', async (e) => {
        const img = e.target.closest('.req-detail-thumb');
        if (img && img.dataset.zoomUrl) {
          openPhotoZoomModal(img.dataset.zoomUrl, img.dataset.zoomTitle || 'Evidencia', img.dataset.reqId || '', img.dataset.studentId || '');
          return;
        }
        const obsBtn = e.target.closest('.btn-detail-observe-req');
        if (obsBtn) {
          const reason = prompt('Escribe una breve observación para el estudiante sobre "' + (obsBtn.dataset.name || 'este requisito') + '":', 'Foto borrosa o documento incompleto, por favor vuelve a subirlo.');
          if (reason === null) return;
          obsBtn.disabled = true;
          try {
            const res = await window.PanamaAPI.reviewStudentRequirement(adminAuth, {
              student_user_id: obsBtn.dataset.student,
              req_id: obsBtn.dataset.req,
              accion: 'observar',
              observacion: reason.trim()
            });
            if (!res.ok) throw new Error(res.error || 'No se pudo observar el requisito.');
            showToast(res.message || 'Observación enviada.');
            await refreshAdmin();
          } catch (err) {
            showToast(err.message);
          } finally {
            obsBtn.disabled = false;
          }
          return;
        }
        const clrBtn = e.target.closest('.btn-detail-clear-obs');
        if (clrBtn) {
          clrBtn.disabled = true;
          try {
            const res = await window.PanamaAPI.reviewStudentRequirement(adminAuth, {
              student_user_id: clrBtn.dataset.student,
              req_id: clrBtn.dataset.req,
              accion: 'limpiar'
            });
            if (!res.ok) throw new Error(res.error || 'Error limpiando observación.');
            showToast(res.message || 'Observación eliminada.');
            await refreshAdmin();
          } catch (err) {
            showToast(err.message);
          } finally {
            clrBtn.disabled = false;
          }
        }
      });
    }

    // ---- Eventos Requisitos de Movilidad (Estudiante) ----
    const studentReqList = document.getElementById('studentRequirementsList');
    if (studentReqList) {
      studentReqList.addEventListener('change', async (e) => {
        const chk = e.target.closest('.req-check-input');
        if (chk) {
          const reqId = chk.dataset.reqId;
          const req = currentRequirements.find((r) => r.id === reqId);
          if (!req) return;
          const st = (adminData.myRequirementsState && adminData.myRequirementsState[reqId]) || {};
          if (chk.checked && req.requiere_foto && !st.foto_url) {
            chk.checked = false;
            showToast('Primero adjunta una foto de evidencia para marcar "' + req.nombre + '" como cumplido.');
            const card = studentReqList.querySelector('[data-req-card="' + reqId + '"]');
            if (card) {
              const pBox = card.querySelector('.req-photo-box');
              if (pBox) {
                pBox.classList.remove('is-needs-photo');
                void pBox.offsetWidth;
                pBox.classList.add('is-needs-photo');
              }
            }
            return;
          }
          chk.disabled = true;
          try {
            const res = await window.PanamaAPI.saveStudentRequirement(adminAuth, {
              req_id: reqId,
              cumplido: chk.checked
            });
            if (!res.ok) throw new Error(res.error || 'No se pudo actualizar.');
            adminData.myRequirementsState = res.myRequirementsState || adminData.myRequirementsState;
            renderStudentRequirements();
            showToast(res.message || 'Actualizado.');
          } catch (err) {
            chk.checked = !chk.checked;
            showToast(err.message);
          } finally {
            chk.disabled = false;
          }
          return;
        }

        const fileInp = e.target.closest('.req-camera-input, .req-gallery-input');
        if (fileInp && fileInp.files && fileInp.files[0]) {
          const reqId = fileInp.dataset.reqId;
          const file = fileInp.files[0];
          const card = studentReqList.querySelector('[data-req-card="' + reqId + '"]');
          const camBtn = card && card.querySelector('.btn-req-camera');
          const galBtn = card && card.querySelector('.btn-req-gallery');
          if (camBtn) camBtn.disabled = true;
          if (galBtn) { galBtn.disabled = true; galBtn.textContent = 'Subiendo...'; }
          try {
            const base64Data = await compressPhotoForGallery(file);
            const res = await window.PanamaAPI.uploadRequirementPhoto(adminAuth, {
              req_id: reqId,
              base64Data,
              mimeType: 'image/jpeg',
              fileName: 'req-' + reqId + '-' + Date.now() + '.jpg',
              autoCheck: true
            });
            if (!res.ok) throw new Error(res.error || 'Error subiendo la foto.');
            if (res.url) {
              const ownerKey = String((currentUser && currentUser.user_id) || 'me').trim().toLowerCase();
              privateReqPhotoCache.set(ownerKey + '|' + reqId + '|' + res.url, base64Data);
            }
            adminData.myRequirementsState = res.myRequirementsState || adminData.myRequirementsState;
            renderStudentRequirements();
            showToast('📷 Evidencia subida y requisito marcado como cumplido.');
          } catch (err) {
            showToast(err.message);
          } finally {
            fileInp.value = '';
            if (camBtn) camBtn.disabled = false;
            if (galBtn) { galBtn.disabled = false; galBtn.textContent = '🖼️ Subir foto'; }
          }
        }
      });

      studentReqList.addEventListener('click', async (e) => {
        const img = e.target.closest('.req-photo-thumb');
        if (img && img.dataset.zoomUrl) {
          openPhotoZoomModal(img.dataset.zoomUrl, img.dataset.zoomTitle || 'Evidencia', img.dataset.reqId || '', '');
          return;
        }
        const camBtn = e.target.closest('.btn-req-camera');
        if (camBtn) {
          const inp = studentReqList.querySelector('.req-camera-input[data-req-id="' + camBtn.dataset.reqId + '"]');
          if (inp) inp.click();
          return;
        }
        const galBtn = e.target.closest('.btn-req-gallery');
        if (galBtn) {
          const inp = studentReqList.querySelector('.req-gallery-input[data-req-id="' + galBtn.dataset.reqId + '"]');
          if (inp) inp.click();
          return;
        }
        const delPhotoBtn = e.target.closest('.btn-req-del-photo');
        if (delPhotoBtn) {
          const reqId = delPhotoBtn.dataset.reqId;
          const req = currentRequirements.find((r) => r.id === reqId);
          if (!confirm('¿Quitar la foto de evidencia de este requisito?' + (req && req.requiere_foto ? ' El requisito volverá a quedar pendiente.' : ''))) return;
          delPhotoBtn.disabled = true;
          try {
            const payload = { req_id: reqId, foto_url: '' };
            if (req && req.requiere_foto) payload.cumplido = false;
            const res = await window.PanamaAPI.saveStudentRequirement(adminAuth, payload);
            if (!res.ok) throw new Error(res.error || 'No se pudo quitar la foto.');
            adminData.myRequirementsState = res.myRequirementsState || adminData.myRequirementsState;
            renderStudentRequirements();
            showToast('Foto retirada.');
          } catch (err) {
            showToast(err.message);
          } finally {
            delPhotoBtn.disabled = false;
          }
          return;
        }
        const noteBtn = e.target.closest('.btn-req-save-note');
        if (noteBtn) {
          const reqId = noteBtn.dataset.reqId;
          const inp = studentReqList.querySelector('.req-note-input[data-req-id="' + reqId + '"]');
          if (!inp) return;
          noteBtn.disabled = true;
          try {
            const res = await window.PanamaAPI.saveStudentRequirement(adminAuth, {
              req_id: reqId,
              nota: inp.value.trim()
            });
            if (!res.ok) throw new Error(res.error || 'No se pudo guardar la nota.');
            adminData.myRequirementsState = res.myRequirementsState || adminData.myRequirementsState;
            showToast('Nota guardada.');
          } catch (err) {
            showToast(err.message);
          } finally {
            noteBtn.disabled = false;
          }
        }
      });
    }

    const btnCreateReport = document.getElementById('btnCreateCampaignReport');
    if (btnCreateReport) {
      btnCreateReport.addEventListener('click', () => {
        const cid = isMasterRole()
          ? ((document.getElementById('ovCampaignFilter') && document.getElementById('ovCampaignFilter').value !== 'all')
            ? document.getElementById('ovCampaignFilter').value
            : '')
          : ((currentUser && currentUser.campaign_id) || '');
        handleGenerateCampaignReport(btnCreateReport, cid);
      });
    }

    // Campañas (solo Super Admin)
    document.getElementById('btnActivatePurgeTrigger').addEventListener('click', async () => {
      const btn = document.getElementById('btnActivatePurgeTrigger');
      btn.disabled = true;
      try {
        const res = await window.PanamaAPI.installPurgeTrigger(adminAuth);
        if (!res.ok) throw new Error(res.error || 'No se pudo activar la limpieza automática');
        showToast(res.message || 'Limpieza automática activada.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('btnCancelCampaignEdit').addEventListener('click', resetCampaignForm);

    document.getElementById('campaignForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSaveCampaign');
      const cid = document.getElementById('campId').value.trim().toLowerCase();
      const nombre = document.getElementById('campNombre').value.trim();
      if (!cid || !nombre) return showToast('Ingresa ID y nombre de la campaña.');

      const payload = {
        campaign_id: cid,
        nombre,
        institucion: document.getElementById('campInstitucion').value.trim(),
        tipo_campana: document.getElementById('campTipo').value,
        estado: document.getElementById('campEstado').value,
        dias_gracia: Number(document.getElementById('campDiasGracia').value || 30),
        fecha_inicio: document.getElementById('campFechaInicio').value,
        fecha_fin: document.getElementById('campFechaFin').value
      };

      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const res = await window.PanamaAPI.saveCampaign(adminAuth, payload);
        if (!res.ok) throw new Error(res.error || 'Error guardando campaña');
        resetCampaignForm();
        showToast(res.message || 'Campaña guardada.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        if (document.getElementById('campEditMode').value === 'create') {
          btn.textContent = '💾 Crear campaña';
        }
      }
    });

    document.getElementById('masterCampaignsBody').addEventListener('click', async (e) => {
      const tplBtn = e.target.closest('.btn-tpl-camp');
      if (tplBtn) {
        const c = (adminData.campaigns || []).find((x) => x.campaign_id === tplBtn.dataset.id);
        if (!c) return;
        const sel = document.getElementById('tplCampaignSelect');
        if (sel) sel.value = c.campaign_id;
        fillTemplateForm(c);
        switchTab('tabPlantilla');
        return;
      }

      const reportBtn = e.target.closest('.btn-report-camp');
      if (reportBtn) {
        handleGenerateCampaignReport(reportBtn, reportBtn.dataset.id);
        return;
      }

      const editBtn = e.target.closest('.btn-edit-camp');
      if (editBtn) {
        const c = (adminData.campaigns || []).find((x) => x.campaign_id === editBtn.dataset.id);
        if (!c) return;
        document.getElementById('campEditMode').value = 'edit';
        document.getElementById('campId').value = c.campaign_id;
        document.getElementById('campId').readOnly = true;
        document.getElementById('campId').style.background = '#F1F5F9';
        document.getElementById('campNombre').value = c.nombre || '';
        document.getElementById('campInstitucion').value = c.institucion || '';
        document.getElementById('campTipo').value = c.tipo_campana === 'personal'
          ? 'personal'
          : (c.tipo_campana === 'colegio' ? 'colegio' : 'universidad');
        document.getElementById('campEstado').value = c.estado || 'activa';
        document.getElementById('campDiasGracia').value = c.dias_gracia != null ? c.dias_gracia : 30;
        document.getElementById('campFechaInicio').value = c.fecha_inicio || '';
        document.getElementById('campFechaFin').value = c.fecha_fin || '';
        document.getElementById('campaignFormTitle').textContent = '✏️ Editando campaña: ' + c.campaign_id;
        document.getElementById('btnSaveCampaign').textContent = '💾 Actualizar campaña';
        document.getElementById('btnCancelCampaignEdit').style.display = 'inline-flex';
        document.getElementById('campNombre').focus();
        return;
      }

      const purgeBtn = e.target.closest('.btn-purge-camp');
      if (purgeBtn) {
        const cid = purgeBtn.dataset.id;
        const c = (adminData.campaigns || []).find((x) => x.campaign_id === cid);
        const label = c ? c.nombre : cid;
        const msg = '¿PURGAR estudiantes de "' + label + '"?\n\n' +
          'Esto eliminará únicamente los ESTUDIANTES de esta campaña junto con sus boletas, aportes y ganadores.\n' +
          'La campaña y los profesores SE CONSERVAN (quedará Archivada lista para reactivar después).';
        if (!confirm(msg)) return;
        const res = await window.PanamaAPI.purgeCampaignData(adminAuth, cid);
        if (!res.ok) return showToast(res.error || 'No se pudo purgar la campaña');
        showToast(res.message || 'Purga ejecutada.');
        await refreshAdmin();
      }
    });

    // Gestión de Usuarios (Super Admin y Profesor de Universidad)
    document.getElementById('btnGenPassword').addEventListener('click', () => {
      const code = 'RFT-' + Math.floor(1000 + Math.random() * 9000);
      document.getElementById('usrPassword').value = code;
    });

    document.getElementById('btnCancelUserEdit').addEventListener('click', resetUserForm);

    const usrRolEl = document.getElementById('usrRol');
    if (usrRolEl) usrRolEl.addEventListener('change', syncUserRoleFormFields);
    const usrRoleFilterEl = document.getElementById('usrRoleFilter');
    if (usrRoleFilterEl) usrRoleFilterEl.addEventListener('change', renderMasterUsersTable);

    document.getElementById('userForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const mode = document.getElementById('usrEditMode').value;
      const userId = document.getElementById('usrId').value.trim().toLowerCase();
      const nombre = document.getElementById('usrNombre').value.trim();
      const rol = isProfRole() ? 'estudiante' : document.getElementById('usrRol').value;
      const password = document.getElementById('usrPassword').value.trim();
      const whatsapp = document.getElementById('usrWhatsapp').value.trim();
      const activo = document.getElementById('usrActivo').value;
      const notas = document.getElementById('usrNotas').value.trim();
      const isNewIndep = !isProfRole() && rol === 'independiente' && mode === 'create';
      const campaignId = isProfRole()
        ? ((currentUser && currentUser.campaign_id) || 'panama-uniajc-2027')
        : (isNewIndep ? '__auto__' : (document.getElementById('usrCampaign').value || 'panama-uniajc-2027'));
      const btn = document.getElementById('btnSaveUser');

      if (!userId || !nombre) return showToast('Ingresa usuario y nombre.');
      if (mode === 'create' && !password) return showToast('Ingresa o genera una contraseña para el nuevo usuario.');

      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const payload = { user_id: userId, nombre, rol, whatsapp, activo, notas, campaign_id: campaignId };
        if (isNewIndep) {
          payload.campana_nombre = document.getElementById('usrIndepCampName').value.trim();
          payload.fecha_fin = document.getElementById('usrIndepFechaFin').value;
        }
        if (password) payload.password = password;

        const res = mode === 'edit'
          ? await window.PanamaAPI.updateUser(adminAuth, payload)
          : await window.PanamaAPI.createUser(adminAuth, payload);
        if (!res.ok) throw new Error(res.error || 'Error guardando usuario');

        if (password) recentPasswords[userId] = password;
        resetUserForm();
        showToast(res.message || 'Usuario guardado.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        if (document.getElementById('usrEditMode').value === 'create') {
          btn.textContent = '💾 Crear usuario';
        }
      }
    });

    document.getElementById('masterUsersBody').addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('.btn-copy-usrlink');
      if (copyBtn) {
        const uUrl = getPublicPageUrl(copyBtn.dataset.id);
        try {
          await navigator.clipboard.writeText(uUrl);
          showToast('Enlace público copiado: ' + uUrl);
        } catch {
          showToast(uUrl);
        }
        return;
      }

      const waBtn = e.target.closest('.btn-wa-user');
      if (waBtn) {
        const u = (adminData.users || []).find((x) => x.user_id === waBtn.dataset.id);
        if (!u) return;
        const waDigits = String(u.whatsapp || '').replace(/\D/g, '');
        const pubUrl = getPublicPageUrl(u.user_id);
        const adminUrl = getAdminShareUrl();
        const pwd = recentPasswords[u.user_id] || u.password || '';
        const cleanName = String(u.nombre || u.user_id || '').trim();
        const msg = u.rol === 'profesor'
          ? ('Hola *' + cleanName + '!* Aquí está tu acceso de Profesor en Rifity para administrar la plantilla, los estudiantes y las ventas:\n\n' +
             'Panel Admin:\n' + adminUrl + '\n\n' +
             'Usuario: ' + u.user_id +
             (pwd ? ('\nContraseña: ' + pwd) : ''))
          : ((u.rol === 'independiente' || u.rol === 'personal')
            ? ('Hola *' + cleanName + '!* Ya está lista tu cuenta Independiente en Rifity para tu rifa:\n\n' +
               'Tu página pública para *vender*:\n' + pubUrl + '\n\n' +
               'Tu panel para *administrar:*\n' + adminUrl + '\n\n' +
               'Usuario: ' + u.user_id +
               (pwd ? ('\nContraseña: ' + pwd) : ''))
            : ('Hola *' + cleanName + '!* Ya está lista tu página en Rifity:\n\n' +
               'Tu página pública para *vender*:\n' + pubUrl + '\n\n' +
               'Tu panel para *administrar:*\n' + adminUrl + '\n\n' +
               'Usuario: ' + u.user_id +
               (pwd ? ('\nContraseña: ' + pwd) : '')));
        window.open('https://wa.me/' + waDigits + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
        return;
      }

      const editBtn = e.target.closest('.btn-edit-user');
      if (editBtn) {
        const u = (adminData.users || []).find((x) => x.user_id === editBtn.dataset.id);
        if (!u) return;
        document.getElementById('usrEditMode').value = 'edit';
        document.getElementById('usrId').value = u.user_id;
        document.getElementById('usrId').readOnly = true;
        document.getElementById('usrId').style.background = '#F1F5F9';
        document.getElementById('usrNombre').value = u.nombre || '';
        document.getElementById('usrRol').value = (u.rol === 'personal') ? 'independiente' : (u.rol || 'estudiante');
        document.getElementById('usrPassword').value = '';
        document.getElementById('usrWhatsapp').value = u.whatsapp || '';
        document.getElementById('usrActivo').value = u.activo === 'false' ? 'false' : 'true';
        document.getElementById('usrCampaign').value = u.campaign_id || 'panama-uniajc-2027';
        document.getElementById('usrNotas').value = u.notas || '';
        document.getElementById('userFormTitle').textContent = '✏️ Editando usuario: ' + u.user_id + ' (deja contraseña vacía para no cambiarla)';
        document.getElementById('btnSaveUser').textContent = '💾 Actualizar usuario';
        document.getElementById('btnCancelUserEdit').style.display = 'inline-flex';
        syncUserRoleFormFields();
        document.getElementById('usrNombre').focus();
        return;
      }

      const delBtn = e.target.closest('.btn-del-user');
      if (delBtn) {
        const targetId = delBtn.dataset.id;
        if (!confirm('¿Seguro que deseas eliminar la cuenta "' + targetId + '"?')) return;
        const res = await window.PanamaAPI.deleteUser(adminAuth, targetId);
        if (!res.ok) return showToast(res.error || 'No se pudo eliminar');
        showToast(res.message || 'Usuario eliminado.');
        await refreshAdmin();
      }
    });

    // PLANTILLA OFICIAL DE CAMPAÑA (Super Admin, Profesor y Rifa Personal)
    const tplCampSel = document.getElementById('tplCampaignSelect');
    if (tplCampSel) {
      tplCampSel.addEventListener('change', () => {
        fillTemplateForm(getEditableCampaign());
      });
    }

    const tplVisMode = document.getElementById('tplVisualMode');
    if (tplVisMode) {
      tplVisMode.addEventListener('change', syncVisualModeFields);
    }

    function bindCityPreset(presetId, nameId, latId, lngId) {
      const sel = document.getElementById(presetId);
      if (!sel) return;
      sel.addEventListener('change', () => {
        const val = sel.value;
        if (!val || val === 'custom') return;
        const cities = Array.isArray(window.RIFITY_CITIES) ? window.RIFITY_CITIES : [];
        const ct = cities.find((c) => c.id === val);
        if (!ct) return;
        document.getElementById(nameId).value = ct.name;
        document.getElementById(latId).value = ct.lat;
        document.getElementById(lngId).value = ct.lng;
      });
    }
    bindCityPreset('tplOriginCityPreset', 'tplOriginCity', 'tplOriginLat', 'tplOriginLng');
    bindCityPreset('tplDestCityPreset', 'tplDestCity', 'tplDestLat', 'tplDestLng');

    const pendingTemplateUploaders = [];

    function bindTemplateAssetUpload(opts) {
      const fileEl = document.getElementById(opts.fileId);
      const btn = document.getElementById(opts.btnId);
      const urlEl = document.getElementById(opts.urlId);
      if (!fileEl || !btn || !urlEl) return;

      async function performUpload(fromSaveAll) {
        const file = fileEl.files[0];
        if (!file) {
          if (!fromSaveAll) showToast('Primero selecciona un archivo de imagen.');
          return '';
        }
        const camp = getEditableCampaign();
        if (!camp) {
          if (!fromSaveAll) showToast('No hay campaña seleccionada.');
          return '';
        }
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Subiendo...';
        try {
          const base64Data = opts.normalize1000
            ? await normalizeImageTo1000(file)
            : (opts.isLogo ? await compressSponsorLogo(file) : await compressPhotoForGallery(file));
          const ext = (opts.normalize1000 || opts.isLogo) ? '.png' : '.jpg';
          const mimeType = (opts.normalize1000 || opts.isLogo) ? 'image/png' : 'image/jpeg';
          const res = await window.PanamaAPI.uploadCampaignAsset(adminAuth, {
            campaign_id: camp.campaign_id,
            assetKey: opts.assetKey,
            base64Data,
            mimeType,
            fileName: camp.campaign_id + '-' + opts.assetKey + '-' + Date.now() + ext
          });
          if (!res.ok) throw new Error(res.error || 'Error subiendo imagen');
          urlEl.value = res.url || '';
          fileEl.value = '';
          if (opts.previewId) {
            setPreviewImageWithPlaceholder(opts.previewId, opts.phId, res.url || base64Data);
          }
          if (!fromSaveAll) {
            showToast('Imagen guardada en la plantilla de campaña.');
            await refreshAdmin();
          }
          return res.url || '';
        } catch (err) {
          if (!fromSaveAll) showToast(err.message);
          else throw err;
          return '';
        } finally {
          btn.disabled = false;
          btn.textContent = orig;
        }
      }

      fileEl.addEventListener('change', () => {
        const f = fileEl.files && fileEl.files[0];
        if (!f || !opts.previewId) return;
        const reader = new FileReader();
        reader.onload = () => {
          setPreviewImageWithPlaceholder(opts.previewId, opts.phId, reader.result);
        };
        reader.readAsDataURL(f);
      });

      btn.addEventListener('click', () => performUpload(false));
      pendingTemplateUploaders.push(() => (fileEl.files && fileEl.files[0] ? performUpload(true) : Promise.resolve('')));

      if (opts.clearBtnId) {
        const clr = document.getElementById(opts.clearBtnId);
        if (clr) {
          clr.addEventListener('click', async () => {
            const camp = getEditableCampaign();
            if (!camp) return;
            const cfgPatch = {};
            cfgPatch[opts.assetKey] = '';
            const res = await window.PanamaAPI.saveCampaignTemplate(adminAuth, {
              campaign_id: camp.campaign_id,
              config: cfgPatch
            });
            if (res.ok) {
              urlEl.value = '';
              fileEl.value = '';
              if (opts.previewId) {
                setPreviewImageWithPlaceholder(opts.previewId, opts.phId, '');
              }
              showToast('Imagen retirada de la plantilla.');
              await refreshAdmin();
            }
          });
        }
      }
    }

    bindTemplateAssetUpload({
      fileId: 'tplUnivLogoFile',
      btnId: 'btnUploadTplUnivLogo',
      clearBtnId: 'btnClearTplUnivLogo',
      urlId: 'tplUnivLogoUrl',
      previewId: 'tplUnivLogoPreview',
      phId: 'tplUnivLogoPlaceholder',
      assetKey: 'universidad_logo_url',
      isLogo: true
    });
    bindTemplateAssetUpload({
      fileId: 'tplBannerFile',
      btnId: 'btnUploadTplBanner',
      urlId: 'tplBannerUrl',
      previewId: 'tplBannerPreview',
      phId: 'tplBannerPlaceholder',
      assetKey: 'banner_imagen_url',
      isLogo: false
    });
    bindTemplateAssetUpload({
      fileId: 'tplMisionImgFile',
      btnId: 'btnUploadTplMisionImg',
      urlId: 'tplMisionImgUrl',
      previewId: 'tplMisionImgPreview',
      phId: 'tplMisionImgPlaceholder',
      assetKey: 'mision_imagen_url',
      isLogo: false
    });
    bindTemplateAssetUpload({
      fileId: 'tplSponsorLogoFile',
      btnId: 'btnUploadTplSponsorLogo',
      clearBtnId: 'btnClearTplSponsorLogo',
      urlId: 'tplSponsorLogoUrl',
      previewId: 'tplSponsorLogoPreview',
      phId: 'tplSponsorLogoPlaceholder',
      assetKey: 'sponsor_logo_url',
      isLogo: true
    });
    bindTemplateAssetUpload({
      fileId: 'tplColImgFile',
      btnId: 'btnUploadTplColImg',
      urlId: 'tplColImgUrl',
      assetKey: 'colombia_imagen_url',
      normalize1000: true
    });
    bindTemplateAssetUpload({
      fileId: 'tplAvionImgFile',
      btnId: 'btnUploadTplAvionImg',
      urlId: 'tplAvionImgUrl',
      assetKey: 'avion_imagen_url',
      normalize1000: true
    });
    bindTemplateAssetUpload({
      fileId: 'tplPanImgFile',
      btnId: 'btnUploadTplPanImg',
      urlId: 'tplPanImgUrl',
      assetKey: 'panama_imagen_url',
      normalize1000: true
    });

    document.getElementById('templateForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const camp = getEditableCampaign();
      if (!camp) return showToast('No se encontró la campaña a actualizar.');
      const btn = document.getElementById('btnSaveTemplate');
      btn.disabled = true;
      btn.textContent = 'Guardando plantilla...';

      try {
        for (let i = 0; i < pendingTemplateUploaders.length; i++) {
          await pendingTemplateUploaders[i]();
        }
        const tplConfig = {
          meta_dinero: (() => {
            const raw = String(document.getElementById('tplMetaDinero').value || '').trim();
            const num = Number(raw);
            return (raw !== '' && !isNaN(num) && num > 0) ? String(Math.round(num)) : '';
          })(),
          precio_boleta: String(Number(document.getElementById('tplPrecioBoleta').value || 40000)),
          info_sorteo: document.getElementById('tplInfoSorteo').value.trim(),
          boletas_tag: document.getElementById('tplBoletasTag').value.trim(),
          boletas_titulo: document.getElementById('tplBoletasTitulo').value.trim(),
          boletas_subtitulo: document.getElementById('tplBoletasSubtitulo').value.trim(),
          boletas_precio_label: document.getElementById('tplBoletasPrecioLabel').value.trim(),
          sec_boletas: document.getElementById('tplSecBoletas').checked ? 'true' : 'false',
          sec_aportes: document.getElementById('tplSecAportes').checked ? 'true' : 'false',
          sec_ganadores: document.getElementById('tplSecGanadores').checked ? 'true' : 'false',
          sec_historia: document.getElementById('tplSecHistoria').checked ? 'true' : 'false',
          sec_mision: document.getElementById('tplSecMision').checked ? 'true' : 'false',
          sec_terminos: document.getElementById('tplSecTerminos').checked ? 'true' : 'false',
          viaticos_upsell_activo: (!document.getElementById('tplViaticosUpsell') || document.getElementById('tplViaticosUpsell').checked) ? 'true' : 'false',
          modo_menores: (camp.tipo_campana === 'colegio' || (document.getElementById('tplModoMenores') && document.getElementById('tplModoMenores').checked)) ? 'true' : 'false',
          universidad_logo_url: document.getElementById('tplUnivLogoUrl').value.trim(),
          titulo_hero: document.getElementById('tplHeroTitle').value.trim(),
          subtitulo_hero: document.getElementById('tplHeroSubtitle').value.trim(),
          color_primario: (document.getElementById('tplColorPrimarioHex')?.value || '').trim().toUpperCase(),
          color_acento: (document.getElementById('tplColorAcentoHex')?.value || '').trim().toUpperCase(),
          fecha_sorteo: (document.getElementById('tplFechaSorteo')?.value || '').trim(),
          ga4_measurement_id: (document.getElementById('tplGa4Id')?.value || '').trim().toUpperCase(),
          ciudad_origen: document.getElementById('tplOriginCity').value.trim() || 'Cali, Colombia',
          origen_lat: document.getElementById('tplOriginLat').value.trim() || '3.4516',
          origen_lng: document.getElementById('tplOriginLng').value.trim() || '-76.532',
          ciudad_destino: document.getElementById('tplDestCity').value.trim() || 'Ciudad de Panamá',
          destino_lat: document.getElementById('tplDestLat').value.trim() || '8.9824',
          destino_lng: document.getElementById('tplDestLng').value.trim() || '-79.5199',
          modo_demo_mapa: document.getElementById('tplModoDemoMapa').checked ? 'true' : 'false',
          colombia_imagen_url: document.getElementById('tplColImgUrl').value.trim(),
          avion_imagen_url: document.getElementById('tplAvionImgUrl').value.trim(),
          panama_imagen_url: document.getElementById('tplPanImgUrl').value.trim(),
          aportes_titulo: document.getElementById('tplAportesTitulo').value.trim(),
          aportes_subtitulo: document.getElementById('tplAportesSubtitulo').value.trim(),
          planes_aportes_json: JSON.stringify(currentPlans),
          mision_imagen_url: document.getElementById('tplMisionImgUrl').value.trim(),
          mision_tag: document.getElementById('tplMisionTag').value.trim(),
          mision_titulo: document.getElementById('tplMisionTitulo').value.trim(),
          mision_descripcion: document.getElementById('tplMisionDesc').value.trim(),
          mision_fecha: document.getElementById('tplMisionFecha').value.trim(),
          mision_dirigido: document.getElementById('tplMisionDirigido').value.trim(),
          mision_duracion: document.getElementById('tplMisionDuracion').value.trim(),
          mision_enfoque: document.getElementById('tplMisionEnfoque').value.trim(),
          mision_destinos_json: JSON.stringify(currentDestinos),
          mision_destinos: currentDestinos.map((x) => x.titulo).join(', '),
          terminos_titulo: document.getElementById('tplTermsTitle').value.trim(),
          terminos_subtitulo: document.getElementById('tplTermsSubtitle').value.trim(),
          terminos_premios: document.getElementById('tplTermsPremios').value.trim(),
          terminos_sorteos: document.getElementById('tplTermsSorteos').value.trim(),
          terminos_reclamo: document.getElementById('tplTermsReclamo').value.trim(),
          terminos_generales: document.getElementById('tplTermsGenerales').value.trim(),
          sponsor_nombre: document.getElementById('tplSponsorName').value.trim(),
          sponsor_web_url: document.getElementById('tplSponsorWeb').value.trim(),
          sponsor_logo_url: document.getElementById('tplSponsorLogoUrl').value.trim()
        };

        const payload = {
          campaign_id: camp.campaign_id,
          hero_pill: document.getElementById('tplHeroPill').value.trim(),
          visual_mode: document.getElementById('tplVisualMode').value,
          ruta_titulo: document.getElementById('tplRutaTitulo').value.trim(),
          banner_imagen_url: document.getElementById('tplBannerUrl').value.trim(),
          config: tplConfig
        };

        const res = await window.PanamaAPI.saveCampaignTemplate(adminAuth, payload);
        if (!res.ok) throw new Error(res.error || 'Error guardando plantilla');
        showToast(res.message || 'Plantilla de campaña guardada.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '💾 Guardar toda la Plantilla de Campaña';
      }
    });

    // CRUD Destinos a visitar (con foto y descripción)
    async function uploadSelectedDestinoPhoto(silentIfEmpty) {
      const fileEl = document.getElementById('destPhotoFile');
      const urlEl = document.getElementById('destPhotoUrl');
      const btn = document.getElementById('btnUploadDestPhoto');
      const file = fileEl && fileEl.files ? fileEl.files[0] : null;
      if (!file) {
        if (!silentIfEmpty) showToast('Primero selecciona una foto del destino.');
        return urlEl ? urlEl.value.trim() : '';
      }
      const camp = getEditableCampaign();
      if (!camp) throw new Error('No hay campaña seleccionada.');
      const orig = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Subiendo...'; }
      try {
        const base64Data = await compressPhotoForGallery(file);
        const res = await window.PanamaAPI.uploadCampaignAsset(adminAuth, {
          campaign_id: camp.campaign_id,
          assetKey: 'destino_imagen_url',
          base64Data,
          mimeType: 'image/jpeg',
          fileName: camp.campaign_id + '-destino-' + Date.now() + '.jpg'
        });
        if (!res.ok) throw new Error(res.error || 'Error subiendo foto del destino');
        if (urlEl) urlEl.value = res.url || '';
        if (fileEl) fileEl.value = '';
        setPreviewImageWithPlaceholder('destPhotoPreview', 'destPhotoPlaceholder', res.url || base64Data);
        if (!silentIfEmpty) showToast('Foto subida. Ahora pulsa "Agregar / Actualizar destino" para guardarlo.');
        return res.url || '';
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = orig || '⬆️ Subir foto'; }
      }
    }

    const destPhotoFileEl = document.getElementById('destPhotoFile');
    if (destPhotoFileEl) {
      destPhotoFileEl.addEventListener('change', () => {
        const f = destPhotoFileEl.files && destPhotoFileEl.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => setPreviewImageWithPlaceholder('destPhotoPreview', 'destPhotoPlaceholder', reader.result);
        reader.readAsDataURL(f);
      });
    }
    const destPhotoUrlEl = document.getElementById('destPhotoUrl');
    if (destPhotoUrlEl) {
      destPhotoUrlEl.addEventListener('input', () => {
        setPreviewImageWithPlaceholder('destPhotoPreview', 'destPhotoPlaceholder', destPhotoUrlEl.value.trim(), 'Sin foto (usará tarjeta visual)');
      });
    }
    const btnUploadDest = document.getElementById('btnUploadDestPhoto');
    if (btnUploadDest) {
      btnUploadDest.addEventListener('click', async () => {
        try { await uploadSelectedDestinoPhoto(false); } catch (err) { showToast(err.message); }
      });
    }
    const btnClearDest = document.getElementById('btnClearDestPhoto');
    if (btnClearDest) {
      btnClearDest.addEventListener('click', () => {
        if (destPhotoUrlEl) destPhotoUrlEl.value = '';
        if (destPhotoFileEl) destPhotoFileEl.value = '';
        setPreviewImageWithPlaceholder('destPhotoPreview', 'destPhotoPlaceholder', '', 'Sin foto (usará tarjeta visual)');
      });
    }
    const destTituloEl = document.getElementById('destTitulo');
    if (destTituloEl) {
      destTituloEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const saveBtn = document.getElementById('btnSaveDestino');
          if (saveBtn) saveBtn.click();
        }
      });
    }
    const btnCancelDest = document.getElementById('btnCancelDestinoEdit');
    if (btnCancelDest) btnCancelDest.addEventListener('click', resetDestinoForm);

    const btnSaveDest = document.getElementById('btnSaveDestino');
    if (btnSaveDest) {
      btnSaveDest.addEventListener('click', async () => {
        const titleEl = document.getElementById('destTitulo');
        const descEl = document.getElementById('destDescripcion');
        const editIdEl = document.getElementById('destEditId');
        const titulo = titleEl ? titleEl.value.trim() : '';
        const descripcion = descEl ? descEl.value.trim() : '';
        const editId = editIdEl ? editIdEl.value.trim() : '';
        if (!titulo) {
          showToast('Escribe el título del destino a visitar.');
          if (titleEl) titleEl.focus();
          return;
        }
        const orig = btnSaveDest.textContent;
        btnSaveDest.disabled = true;
        btnSaveDest.textContent = 'Guardando...';
        try {
          const fotoUrl = await uploadSelectedDestinoPhoto(true);
          const item = {
            id: editId || ('dest-' + Date.now().toString().slice(-6) + '-' + Math.floor(Math.random() * 90 + 10)),
            titulo,
            descripcion,
            foto_url: fotoUrl
          };
          const nextList = currentDestinos.slice();
          const idx = editId ? nextList.findIndex((x) => x.id === editId) : -1;
          if (idx >= 0) nextList[idx] = item;
          else nextList.push(item);
          await saveDestinosToCampaign(nextList, idx >= 0 ? 'Destino actualizado.' : 'Destino agregado a la campaña.');
          resetDestinoForm();
        } catch (err) {
          showToast(err.message);
        } finally {
          btnSaveDest.disabled = false;
          if (!document.getElementById('destEditId').value) btnSaveDest.textContent = '➕ Agregar destino';
          else btnSaveDest.textContent = orig;
        }
      });
    }

    const adminDestListEl = document.getElementById('adminDestinosList');
    if (adminDestListEl) {
      adminDestListEl.addEventListener('click', async (e) => {
        const moveBtn = e.target.closest('.btn-move-dest');
        if (moveBtn) {
          const dir = Number(moveBtn.dataset.dir || 0);
          const idx = currentDestinos.findIndex((x) => x.id === moveBtn.dataset.id);
          const nextIdx = idx + dir;
          if (idx < 0 || nextIdx < 0 || nextIdx >= currentDestinos.length) return;
          const nextList = currentDestinos.slice();
          const tmp = nextList[idx];
          nextList[idx] = nextList[nextIdx];
          nextList[nextIdx] = tmp;
          try {
            await saveDestinosToCampaign(nextList, 'Orden de destinos actualizado.');
          } catch (err) { showToast(err.message); }
          return;
        }

        const editBtn = e.target.closest('.btn-edit-dest');
        if (editBtn) {
          const d = currentDestinos.find((x) => x.id === editBtn.dataset.id);
          if (!d) return;
          document.getElementById('destEditId').value = d.id;
          document.getElementById('destTitulo').value = d.titulo || '';
          document.getElementById('destDescripcion').value = d.descripcion || '';
          document.getElementById('destPhotoUrl').value = d.foto_url || '';
          document.getElementById('destPhotoFile').value = '';
          setPreviewImageWithPlaceholder('destPhotoPreview', 'destPhotoPlaceholder', d.foto_url || '', 'Sin foto (usará tarjeta visual)');
          document.getElementById('btnSaveDestino').textContent = '💾 Actualizar destino';
          document.getElementById('btnCancelDestinoEdit').style.display = 'inline-flex';
          document.getElementById('destinoEditorBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }

        const delBtn = e.target.closest('.btn-del-dest');
        if (delBtn) {
          const d = currentDestinos.find((x) => x.id === delBtn.dataset.id);
          if (!confirm('¿Eliminar el destino "' + (d ? d.titulo : '') + '"?')) return;
          const nextList = currentDestinos.filter((x) => x.id !== delBtn.dataset.id);
          try {
            await saveDestinosToCampaign(nextList, 'Destino eliminado.');
            if (document.getElementById('destEditId').value === delBtn.dataset.id) resetDestinoForm();
          } catch (err) { showToast(err.message); }
        }
      });
    }

    // CRUD Planes de Crowdfunding de la Campaña
    const planEsLibreEl = document.getElementById('planEsLibre');
    if (planEsLibreEl) planEsLibreEl.addEventListener('change', syncPlanLibreFields);
    syncPlanLibreFields();

    document.getElementById('btnCancelPlanEdit').addEventListener('click', resetPlanForm);

    document.getElementById('planForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const camp = getEditableCampaign();
      if (!camp) return showToast('No hay campaña activa para editar planes.');
      const btn = document.getElementById('btnSavePlan');
      const id = document.getElementById('planId').value.trim();
      const esLibre = Boolean(document.getElementById('planEsLibre') && document.getElementById('planEsLibre').checked);
      const montoTexto = esLibre
        ? ((document.getElementById('planMontoTexto').value || '').trim() || 'Tú eliges')
        : '';
      const planObj = {
        id: id || ('plan-' + Date.now().toString().slice(-6)),
        icono: document.getElementById('planIcono').value.trim() || '✨',
        titulo: document.getElementById('planTitulo').value.trim(),
        monto: esLibre ? 0 : Number(document.getElementById('planMonto').value || 0),
        es_libre: esLibre,
        monto_texto: montoTexto,
        badge: document.getElementById('planBadge').value.trim(),
        destacado: document.getElementById('planDestacado').checked,
        descripcion: document.getElementById('planDesc').value.trim()
      };
      if (!planObj.titulo || (!esLibre && planObj.monto <= 0)) {
        return showToast(esLibre ? 'Ingresa el título del plan.' : 'Ingresa título y monto válido para el plan.');
      }

      const nextPlans = currentPlans.slice();
      const idx = id ? nextPlans.findIndex((x) => x.id === id) : -1;
      if (idx >= 0) nextPlans[idx] = planObj;
      else nextPlans.push(planObj);

      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const res = await window.PanamaAPI.saveCampaignTemplate(adminAuth, {
          campaign_id: camp.campaign_id,
          config: { planes_aportes_json: JSON.stringify(nextPlans) }
        });
        if (!res.ok) throw new Error(res.error || 'Error guardando plan');
        resetPlanForm();
        showToast('Plan de crowdfunding guardado en la campaña.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '💾 Guardar plan';
      }
    });

    document.getElementById('adminPlansBody').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.btn-edit-plan');
      if (editBtn) {
        const p = currentPlans.find((x) => x.id === editBtn.dataset.id);
        if (!p) return;
        const isFree = Boolean(p.es_libre || Number(p.monto || 0) <= 0);
        document.getElementById('planId').value = p.id;
        document.getElementById('planIcono').value = p.icono || '✨';
        document.getElementById('planTitulo').value = p.titulo || '';
        document.getElementById('planEsLibre').checked = isFree;
        document.getElementById('planMonto').value = isFree ? '' : (p.monto || 50000);
        document.getElementById('planMontoTexto').value = p.monto_texto || 'Tú eliges';
        syncPlanLibreFields();
        document.getElementById('planBadge').value = p.badge || '';
        document.getElementById('planDestacado').checked = Boolean(p.destacado);
        document.getElementById('planDesc').value = p.descripcion || '';
        document.getElementById('planFormTitle').textContent = '✏️ Editar Plan de Recompensa';
        document.getElementById('btnSavePlan').textContent = '💾 Actualizar plan';
        document.getElementById('btnCancelPlanEdit').style.display = 'inline-flex';
        document.getElementById('planForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      const delBtn = e.target.closest('.btn-del-plan');
      if (delBtn) {
        const camp = getEditableCampaign();
        if (!camp) return;
        if (!confirm('¿Eliminar este plan de recompensa?')) return;
        const nextPlans = currentPlans.filter((x) => x.id !== delBtn.dataset.id);
        const res = await window.PanamaAPI.saveCampaignTemplate(adminAuth, {
          campaign_id: camp.campaign_id,
          config: { planes_aportes_json: JSON.stringify(nextPlans) }
        });
        if (res.ok) { showToast('Plan eliminado.'); await refreshAdmin(); }
      }
    });

    // Ganadores
    renderWinnerPhotosPreview();

    document.getElementById('btnUploadWinnerPhotos').addEventListener('click', async () => {
      const input = document.getElementById('winPhotoFiles');
      const files = Array.from(input.files || []);
      const btn = document.getElementById('btnUploadWinnerPhotos');
      if (files.length === 0) return showToast('Selecciona al menos una foto.');

      btn.disabled = true;
      btn.textContent = 'Subiendo...';
      try {
        for (let i = 0; i < files.length; i++) {
          const b64 = await compressPhotoForGallery(files[i]);
          const res = await window.PanamaAPI.uploadWinnerPhoto(adminAuth, {
            base64Data: b64,
            mimeType: 'image/jpeg',
            fileName: 'ganador-' + Date.now() + '-' + i + '.jpg'
          });
          if (!res.ok) throw new Error(res.error || 'Error subiendo foto');
          if (res.url) currentWinnerPhotos.push(res.url);
        }
        input.value = '';
        renderWinnerPhotosPreview();
        showToast('Fotos subidas y agregadas al ganador.');
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '⬆️ Subir fotos';
      }
    });

    document.getElementById('btnAddWinnerPhotoUrl').addEventListener('click', () => {
      const urlEl = document.getElementById('winPhotoUrl');
      const url = urlEl.value.trim();
      if (!url) return showToast('Ingresa una URL de foto válida.');
      currentWinnerPhotos.push(url);
      urlEl.value = '';
      renderWinnerPhotosPreview();
    });

    document.getElementById('winPhotosPreview').addEventListener('click', (e) => {
      const rem = e.target.closest('[data-remove-wphoto]');
      if (!rem) return;
      const idx = Number(rem.dataset.removeWphoto);
      currentWinnerPhotos.splice(idx, 1);
      renderWinnerPhotosPreview();
    });

    document.getElementById('btnCancelWinnerEdit').addEventListener('click', resetWinnerForm);

    document.getElementById('winnerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSaveWinner');
      const campIdVal = isMasterRole()
        ? (document.getElementById('winCampaign').value || 'panama-uniajc-2027')
        : ((currentUser && currentUser.campaign_id) || 'panama-uniajc-2027');
      const payload = {
        id: document.getElementById('winId').value.trim(),
        nombre: document.getElementById('winNombre').value.trim(),
        premio: document.getElementById('winPremio').value.trim(),
        boleta: document.getElementById('winBoleta').value.trim(),
        fecha_sorteo: document.getElementById('winFecha').value,
        campaign_id: campIdVal,
        resena: document.getElementById('winResena').value.trim(),
        fotos: currentWinnerPhotos.slice()
      };
      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const res = await window.PanamaAPI.saveWinner(adminAuth, payload);
        if (!res.ok) throw new Error(res.error || 'Error guardando ganador');
        resetWinnerForm();
        showToast('Ganador publicado correctamente.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = document.getElementById('winId').value ? '💾 Actualizar ganador' : '💾 Guardar y publicar ganador';
      }
    });

    document.getElementById('adminWinnersBody').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.btn-edit-win');
      if (editBtn) {
        const w = (adminData.winners || []).find((x) => x.id === editBtn.dataset.id);
        if (!w) return;
        document.getElementById('winId').value = w.id;
        document.getElementById('winNombre').value = w.nombre || '';
        document.getElementById('winPremio').value = w.premio || '';
        document.getElementById('winBoleta').value = w.boleta || '';
        document.getElementById('winFecha').value = w.fecha_sorteo || '';
        document.getElementById('winCampaign').value = w.campaign_id || 'panama-uniajc-2027';
        document.getElementById('winResena').value = w.resena || '';
        currentWinnerPhotos = Array.isArray(w.fotos) ? w.fotos.slice() : [];
        renderWinnerPhotosPreview();
        document.getElementById('winnerFormTitle').textContent = '✏️ Editar Ganador';
        document.getElementById('btnSaveWinner').textContent = '💾 Actualizar ganador';
        document.getElementById('btnCancelWinnerEdit').style.display = 'inline-flex';
        return;
      }

      const delBtn = e.target.closest('.btn-del-win');
      if (delBtn) {
        if (!confirm('¿Eliminar este ganador publicado?')) return;
        const res = await window.PanamaAPI.deleteWinner(adminAuth, delBtn.dataset.id);
        if (res.ok) { showToast('Ganador eliminado.'); await refreshAdmin(); }
      }
    });

    // Modales
    document.querySelectorAll('[data-close]').forEach((b) => {
      b.addEventListener('click', () => closeModal(b.dataset.close));
    });

    // Escaneo de boletas con IA (Gemini Vision)
    const aiFilesInput = document.getElementById('aiTicketFiles');
    const aiCameraInput = document.getElementById('aiTicketCameraInput');
    const btnTakeAiPhoto = document.getElementById('btnTakeAiPhoto');
    const aiFilesCountLabel = document.getElementById('aiFilesCountLabel');
    const btnStartAiScan = document.getElementById('btnStartAiScan');
    const btnCancelAiScan = document.getElementById('btnCancelAiScan');
    const aiProgressWrap = document.getElementById('aiScanProgressWrap');
    const aiStatusText = document.getElementById('aiScanStatusText');
    const aiPctText = document.getElementById('aiScanPctText');
    const aiProgressFill = document.getElementById('aiScanProgressFill');
    const aiResultsWrap = document.getElementById('aiScanResultsWrap');
    const aiSummaryEl = document.getElementById('aiScanSummary');
    const aiSelectAllChk = document.getElementById('aiSelectAllChk');
    const aiResultsBody = document.getElementById('aiScanResultsBody');
    const btnAiSaveSelected = document.getElementById('btnAiSaveSelected');
    const btnAiCopyToBulk = document.getElementById('btnAiCopyToBulk');
    const btnAiClearResults = document.getElementById('btnAiClearResults');

    function isFourDigitNum(val) {
      return /^\d{4}$/.test(String(val || '').trim());
    }

    function formatAddTicketsFeedback(res) {
      let msg = 'Se guardaron ' + Number(res.added || 0) + ' boleta(s).';
      const skipOther = Number(res.skippedOtherStudents || 0);
      const skipOwn = Number(res.skippedOwn !== undefined ? res.skippedOwn : (res.skipped || 0));
      if (skipOther > 0) {
        const sample = (res.conflicts || [])
          .filter((c) => c.reason === 'otro_estudiante')
          .slice(0, 4)
          .map((c) => '#' + c.numero)
          .join(', ');
        msg += ' ⚠️ ' + skipOther + ' omitida(s) por estar asignada(s) a otro compañero' + (sample ? (' (' + sample + ')') : '') + '.';
      }
      if (skipOwn > 0) {
        msg += ' (' + skipOwn + ' ya existían en tus boletas).';
      }
      return msg;
    }

    function evaluateAiRows() {
      const existingOpps = new Set();
      (adminData.tickets || []).forEach((t) => {
        if (t.numero) existingOpps.add(String(t.numero).trim());
        if (t.numero2) existingOpps.add(String(t.numero2).trim());
        if (t.numero3) existingOpps.add(String(t.numero3).trim());
      });
      const classmateOpps = new Set(
        (adminData.campaignOtherNumbers || []).map((n) => String(n || '').trim()).filter(Boolean)
      );

      const batchOpps = new Set();
      aiScannedRows.forEach((row) => {
        const nums = [row.n1, row.n2, row.n3].map((v) => String(v || '').trim());
        const validNums = nums.filter(isFourDigitNum);
        const allValid = validNums.length === 3;
        const uniqueInTicket = new Set(validNums).size === validNums.length;

        const dupClassmate = nums.filter((n) => n && classmateOpps.has(n));
        const dupExisting = nums.filter((n) => n && existingOpps.has(n));
        const dupBatch = nums.filter((n) => n && batchOpps.has(n));

        nums.forEach((n) => {
          if (isFourDigitNum(n)) batchOpps.add(n);
        });

        row._invalid1 = !isFourDigitNum(nums[0]);
        row._invalid2 = !isFourDigitNum(nums[1]);
        row._invalid3 = !isFourDigitNum(nums[2]);

        if (!allValid || !uniqueInTicket) {
          row.statusType = 'warn';
          row.statusLabel = !uniqueInTicket ? '⚠️ Repetido interno' : '⚠️ Revisar dígitos';
          row.autoNote = !uniqueInTicket
            ? 'Una boleta no puede repetir la misma oportunidad.'
            : (row.nota || 'Completa o corrige los 4 dígitos.');
        } else if (dupClassmate.length > 0) {
          row.statusType = 'dup';
          row.statusLabel = '🚫 De otro compañero';
          row.autoNote = 'Ya asignada a otro compañero de la campaña (' + dupClassmate.join(', ') + '). Ningún número puede repetirse.';
          if (!row._userToggled) row.selected = false;
        } else if (dupExisting.length > 0 || dupBatch.length > 0) {
          row.statusType = 'dup';
          row.statusLabel = '🔁 Duplicada';
          row.autoNote = dupExisting.length > 0
            ? 'Ya cargada en tus boletas (' + dupExisting.join(', ') + ')'
            : 'Repetida con otra boleta escaneada (' + dupBatch.join(', ') + ')';
          if (!row._userToggled) row.selected = false;
        } else if (row.confianza === 'baja') {
          row.statusType = 'warn';
          row.statusLabel = '⚠️ Confianza baja';
          row.autoNote = row.nota || 'Verifica los números en la foto.';
        } else {
          row.statusType = 'ok';
          row.statusLabel = '✅ Lista';
          row.autoNote = row.nota || '';
        }
      });
    }

    function renderAiResults() {
      if (!aiResultsWrap || !aiResultsBody) return;
      if (aiScannedRows.length === 0) {
        aiResultsWrap.style.display = 'none';
        aiResultsBody.innerHTML = '';
        return;
      }

      evaluateAiRows();
      aiResultsWrap.style.display = 'block';

      let okCount = 0;
      let warnCount = 0;
      let dupCount = 0;
      let selCount = 0;
      aiScannedRows.forEach((r) => {
        if (r.statusType === 'ok') okCount++;
        else if (r.statusType === 'warn') warnCount++;
        else dupCount++;
        if (r.selected) selCount++;
      });

      if (aiSummaryEl) {
        aiSummaryEl.innerHTML =
          '<span class="ai-summary-pill">🎟️ Detectadas: ' + aiScannedRows.length + '</span>' +
          '<span class="ai-summary-pill ok">✅ Listas: ' + okCount + '</span>' +
          (warnCount ? '<span class="ai-summary-pill warn">⚠️ Revisar: ' + warnCount + '</span>' : '') +
          (dupCount ? '<span class="ai-summary-pill dup">🔁 Duplicadas: ' + dupCount + '</span>' : '') +
          '<span class="ai-summary-pill">☑️ Seleccionadas: ' + selCount + '</span>';
      }

      if (aiSelectAllChk) {
        aiSelectAllChk.checked = selCount > 0 && selCount === aiScannedRows.length;
        aiSelectAllChk.indeterminate = selCount > 0 && selCount < aiScannedRows.length;
      }
      if (btnAiSaveSelected) {
        btnAiSaveSelected.textContent = '✅ Guardar seleccionadas (' + selCount + ')';
        btnAiSaveSelected.disabled = selCount === 0 || aiScanRunning;
      }

      aiResultsBody.innerHTML = aiScannedRows.map((r) => {
        const badgeCls = r.statusType === 'ok'
          ? 'ai-status-ok'
          : (r.statusType === 'dup' ? 'ai-status-dup' : 'ai-status-warn');
        return `<tr data-ai-id="${escapeHtml(r.id)}">
          <td data-label="Incluir" style="text-align:center;">
            <input type="checkbox" class="ai-row-chk" data-ai-id="${escapeHtml(r.id)}" ${r.selected ? 'checked' : ''} />
          </td>
          <td data-label="Foto">
            <img class="ai-scan-thumb" data-ai-id="${escapeHtml(r.id)}" src="${escapeHtml(r.thumbUrl)}" alt="${escapeHtml(r.fileName)}" title="Clic para ampliar foto" />
            <div style="font-size:0.7rem;color:var(--text-muted);max-width:86px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px;">${escapeHtml(r.fileName)}</div>
          </td>
          <td data-label="Oportunidad 1">
            <input type="text" maxlength="4" inputmode="numeric" class="ai-num-input ${r._invalid1 ? 'is-invalid' : ''}" data-ai-id="${escapeHtml(r.id)}" data-field="n1" value="${escapeHtml(r.n1)}" placeholder="0000" />
          </td>
          <td data-label="Oportunidad 2">
            <input type="text" maxlength="4" inputmode="numeric" class="ai-num-input ${r._invalid2 ? 'is-invalid' : ''}" data-ai-id="${escapeHtml(r.id)}" data-field="n2" value="${escapeHtml(r.n2)}" placeholder="0000" />
          </td>
          <td data-label="Oportunidad 3">
            <input type="text" maxlength="4" inputmode="numeric" class="ai-num-input ${r._invalid3 ? 'is-invalid' : ''}" data-ai-id="${escapeHtml(r.id)}" data-field="n3" value="${escapeHtml(r.n3)}" placeholder="0000" />
          </td>
          <td data-label="Estado">
            <span class="ai-status-badge ${badgeCls}">${escapeHtml(r.statusLabel)}</span>
            ${r.autoNote ? `<div class="ai-row-note">${escapeHtml(r.autoNote)}</div>` : ''}
          </td>
          <td data-label="Quitar" style="text-align:center;">
            <button type="button" class="btn btn-danger btn-sm btn-ai-remove" data-ai-id="${escapeHtml(r.id)}" title="Quitar fila">✕</button>
          </td>
        </tr>`;
      }).join('');
    }
    refreshAiResultsHook = () => {
      if (aiScannedRows.length > 0) renderAiResults();
    };

    if (aiFilesInput && aiFilesCountLabel) {
      aiFilesInput.addEventListener('change', () => {
        const count = (aiFilesInput.files && aiFilesInput.files.length) || 0;
        aiFilesCountLabel.textContent = count > 0
          ? (count + (count === 1 ? ' foto seleccionada' : ' fotos seleccionadas'))
          : 'Ninguna foto seleccionada (puedes elegir 40 o más)';
      });
    }

    if (aiSelectAllChk) {
      aiSelectAllChk.addEventListener('change', () => {
        const checked = Boolean(aiSelectAllChk.checked);
        aiScannedRows.forEach((r) => {
          r.selected = checked;
          r._userToggled = true;
        });
        renderAiResults();
      });
    }

    if (aiResultsBody) {
      aiResultsBody.addEventListener('change', (e) => {
        const chk = e.target.closest('.ai-row-chk');
        if (chk) {
          const row = aiScannedRows.find((r) => r.id === chk.dataset.aiId);
          if (row) {
            row.selected = Boolean(chk.checked);
            row._userToggled = true;
            renderAiResults();
          }
        }
      });

      aiResultsBody.addEventListener('input', (e) => {
        const inp = e.target.closest('.ai-num-input');
        if (!inp) return;
        const row = aiScannedRows.find((r) => r.id === inp.dataset.aiId);
        if (!row) return;
        row[inp.dataset.field] = inp.value.replace(/[^0-9?]/g, '').slice(0, 4);
        inp.value = row[inp.dataset.field];
        evaluateAiRows();
        inp.classList.toggle('is-invalid', !isFourDigitNum(inp.value));
        const tr = inp.closest('tr');
        if (tr) {
          const badgeEl = tr.querySelector('.ai-status-badge');
          const noteEl = tr.querySelector('.ai-row-note');
          if (badgeEl) {
            badgeEl.className = 'ai-status-badge ' + (row.statusType === 'ok'
              ? 'ai-status-ok'
              : (row.statusType === 'dup' ? 'ai-status-dup' : 'ai-status-warn'));
            badgeEl.textContent = row.statusLabel;
          }
          if (noteEl) noteEl.textContent = row.autoNote || '';
        }
      });

      aiResultsBody.addEventListener('click', (e) => {
        const rmBtn = e.target.closest('.btn-ai-remove');
        if (rmBtn) {
          aiScannedRows = aiScannedRows.filter((r) => r.id !== rmBtn.dataset.aiId);
          renderAiResults();
          return;
        }
        const thumb = e.target.closest('.ai-scan-thumb');
        if (thumb) {
          const row = aiScannedRows.find((r) => r.id === thumb.dataset.aiId);
          if (!row) return;
          const zoomTitle = document.getElementById('aiPhotoZoomTitle');
          const zoomImg = document.getElementById('aiPhotoZoomImg');
          if (zoomTitle) zoomTitle.textContent = row.fileName + ' · ' + [row.n1, row.n2, row.n3].filter(Boolean).join(' / ');
          if (zoomImg) zoomImg.src = row.previewUrl || row.thumbUrl;
          openModal('aiPhotoZoomModal');
        }
      });
    }

    if (btnCancelAiScan) {
      btnCancelAiScan.addEventListener('click', () => {
        aiScanAborted = true;
        btnCancelAiScan.disabled = true;
        if (aiStatusText) aiStatusText.textContent = 'Deteniendo al terminar la foto actual...';
      });
    }

    async function runAiScanOnFiles(files) {
      if (!files || files.length === 0) return showToast('Selecciona o toma al menos una foto de boleta.');
      if (aiScanRunning) return;

      aiScanRunning = true;
      aiScanAborted = false;
      if (btnStartAiScan) btnStartAiScan.disabled = true;
      if (btnTakeAiPhoto) btnTakeAiPhoto.disabled = true;
      if (btnCancelAiScan) {
        btnCancelAiScan.style.display = 'inline-flex';
        btnCancelAiScan.disabled = false;
      }
      if (aiProgressWrap) aiProgressWrap.style.display = 'block';

      const knownOpps = new Set();
      (adminData.tickets || []).forEach((t) => {
        if (t.numero) knownOpps.add(String(t.numero).trim());
        if (t.numero2) knownOpps.add(String(t.numero2).trim());
        if (t.numero3) knownOpps.add(String(t.numero3).trim());
      });
      aiScannedRows.forEach((r) => {
        if (isFourDigitNum(r.n1)) knownOpps.add(String(r.n1).trim());
        if (isFourDigitNum(r.n2)) knownOpps.add(String(r.n2).trim());
        if (isFourDigitNum(r.n3)) knownOpps.add(String(r.n3).trim());
      });

      let addedInRun = 0;
      let skippedDupInRun = 0;
      let emptyPhotos = 0;
      let errorCount = 0;

      try {
        for (let i = 0; i < files.length; i++) {
          if (aiScanAborted) break;
          const file = files[i];
          const pct = Math.round((i / files.length) * 100);
          if (aiStatusText) aiStatusText.textContent = 'Analizando foto ' + (i + 1) + ' de ' + files.length + ' (' + file.name + ')...';
          if (aiPctText) aiPctText.textContent = pct + '%';
          if (aiProgressFill) aiProgressFill.style.width = pct + '%';

          let compressed;
          try {
            compressed = await compressPhotoForAI(file);
          } catch (err) {
            errorCount++;
            continue;
          }

          let res = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            if (aiScanAborted) break;
            res = await window.PanamaAPI.scanTicketsAI(adminAuth, {
              base64Data: compressed.base64Data,
              mimeType: 'image/jpeg',
              fileName: file.name
            });
            if (res && res.rateLimited && attempt < 2) {
              if (aiStatusText) aiStatusText.textContent = 'Cuota temporal alcanzada, reintentando foto ' + (i + 1) + ' en 5s...';
              await new Promise((resolve) => setTimeout(resolve, 5000));
              continue;
            }
            break;
          }

          if (aiScanAborted) break;
          if (!res || !res.ok) {
            if (res && res.notConfigured) {
              showToast(res.error || 'Falta configurar Gemini API Key en Super Admin.');
              break;
            }
            errorCount++;
            showToast((res && res.error) || ('No se pudo leer ' + file.name));
            continue;
          }

          const found = Array.isArray(res.boletas) ? res.boletas : [];
          if (found.length === 0) {
            emptyPhotos++;
          } else {
            let addedFromThisPhoto = 0;
            found.forEach((b, bIdx) => {
              const nums = Array.isArray(b.numeros) ? b.numeros : [];
              const n1 = String(nums[0] || '').trim();
              const n2 = String(nums[1] || '').trim();
              const n3 = String(nums[2] || '').trim();
              const validNums = [n1, n2, n3].filter(isFourDigitNum);

              const isDuplicate = validNums.some((n) => knownOpps.has(n));
              if (isDuplicate) {
                skippedDupInRun++;
                return;
              }
              validNums.forEach((n) => knownOpps.add(n));

              aiScannedRows.push({
                id: 'ai-' + Date.now() + '-' + i + '-' + bIdx + '-' + Math.random().toString(36).slice(2, 6),
                fileName: file.name,
                thumbUrl: compressed.thumbUrl,
                previewUrl: compressed.previewUrl,
                n1,
                n2,
                n3,
                confianza: b.confianza || 'alta',
                nota: b.nota || '',
                selected: true,
                _userToggled: false
              });
              addedInRun++;
              addedFromThisPhoto++;
            });
            if (addedFromThisPhoto > 0) renderAiResults();
          }
        }

        if (aiProgressFill) aiProgressFill.style.width = '100%';
        if (aiPctText) aiPctText.textContent = '100%';
        if (aiStatusText) {
          aiStatusText.textContent = aiScanAborted
            ? ('Escaneo detenido. Boletas nuevas: ' + addedInRun + (skippedDupInRun ? ' (' + skippedDupInRun + ' duplicada(s) omitida(s))' : ''))
            : ('Listo: ' + addedInRun + ' boleta(s) nueva(s) en ' + files.length + ' foto(s).' +
              (skippedDupInRun ? ' (' + skippedDupInRun + ' duplicada(s) omitida(s))' : '') +
              (emptyPhotos ? ' (' + emptyPhotos + ' sin boletas legibles)' : '') +
              (errorCount ? ' (' + errorCount + ' con error)' : ''));
        }
        if (addedInRun > 0) {
          showToast('IA detectó ' + addedInRun + ' boleta(s) nueva(s)' + (skippedDupInRun ? ' (' + skippedDupInRun + ' duplicada(s) omitida(s)).' : '. Revisa y haz clic en Guardar.'));
        } else if (skippedDupInRun > 0 && !aiScanAborted) {
          showToast('Las ' + skippedDupInRun + ' boleta(s) detectadas ya existían o estaban repetidas (omitidas).');
        } else if (!aiScanAborted && errorCount === 0) {
          showToast('No se detectaron boletas legibles en las fotos seleccionadas.');
        }
      } finally {
        aiScanRunning = false;
        if (btnStartAiScan) btnStartAiScan.disabled = false;
        if (btnTakeAiPhoto) btnTakeAiPhoto.disabled = false;
        if (btnCancelAiScan) btnCancelAiScan.style.display = 'none';
        if (aiFilesInput) aiFilesInput.value = '';
        if (aiCameraInput) aiCameraInput.value = '';
        if (aiFilesCountLabel) aiFilesCountLabel.textContent = 'Ninguna foto seleccionada (puedes elegir 40 o más)';
        renderAiResults();
      }
    }

    if (btnTakeAiPhoto && aiCameraInput) {
      btnTakeAiPhoto.addEventListener('click', () => {
        if (aiScanRunning) return;
        aiCameraInput.click();
      });
      aiCameraInput.addEventListener('change', async () => {
        const files = Array.from(aiCameraInput.files || []);
        if (files.length === 0) return;
        await runAiScanOnFiles(files);
      });
    }

    if (btnStartAiScan) {
      btnStartAiScan.addEventListener('click', async () => {
        const files = Array.from((aiFilesInput && aiFilesInput.files) || []);
        await runAiScanOnFiles(files);
      });
    }

    if (btnAiSaveSelected) {
      btnAiSaveSelected.addEventListener('click', async () => {
        const selectedRows = aiScannedRows.filter((r) => r.selected);
        if (selectedRows.length === 0) return showToast('Marca al menos una boleta para guardar.');

        const invalidRows = selectedRows.filter((r) => {
          const arr = [r.n1, r.n2, r.n3].map((v) => String(v || '').trim());
          return !arr.every(isFourDigitNum) || new Set(arr).size !== 3;
        });
        if (invalidRows.length > 0) {
          return showToast('Hay ' + invalidRows.length + ' boleta(s) seleccionada(s) con números incompletos o repetidos. Corrígelas o desmárcalas.');
        }

        const classmateSet = new Set((adminData.campaignOtherNumbers || []).map((n) => String(n || '').trim()));
        const classmateConflictRows = selectedRows.filter((r) =>
          [r.n1, r.n2, r.n3].some((v) => classmateSet.has(String(v || '').trim()))
        );
        if (classmateConflictRows.length > 0) {
          return showToast('Hay ' + classmateConflictRows.length + ' boleta(s) marcada(s) cuyos números ya pertenecen a otro compañero de la campaña. Desmárcalas o corrígelas.');
        }

        const payloadList = selectedRows.map((r) => ({
          numero: String(r.n1).trim(),
          numero2: String(r.n2).trim(),
          numero3: String(r.n3).trim()
        }));
        const precio = Number(document.getElementById('bulkPrice').value || 40000);
        btnAiSaveSelected.disabled = true;
        const origTxt = btnAiSaveSelected.textContent;
        btnAiSaveSelected.textContent = 'Guardando...';
        try {
          const res = await window.PanamaAPI.addTickets(adminAuth, payloadList, precio);
          if (!res.ok) return showToast(res.error || 'Error guardando boletas.');
          const savedSet = new Set(selectedRows.map((r) => r.id));
          aiScannedRows = aiScannedRows.filter((r) => !savedSet.has(r.id));
          renderAiResults();
          showToast(formatAddTicketsFeedback(res));
          await refreshAdmin();
        } finally {
          btnAiSaveSelected.disabled = false;
          btnAiSaveSelected.textContent = origTxt;
        }
      });
    }

    // Acordeón móvil para los 3 métodos de creación de numeración
    const ticketMethodCards = Array.from(document.querySelectorAll('.ticket-method-card'));
    function setTicketMethodOpen(card, isOpen) {
      if (!card) return;
      card.classList.toggle('is-open', !!isOpen);
      const toggleBtn = card.querySelector('.ticket-method-toggle');
      if (toggleBtn) toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
    function openTicketMethodCard(targetCard) {
      ticketMethodCards.forEach((c) => setTicketMethodOpen(c, c === targetCard));
    }
    ticketMethodCards.forEach((card) => {
      const toggleBtn = card.querySelector('.ticket-method-toggle');
      if (!toggleBtn) return;
      toggleBtn.addEventListener('click', () => {
        if (!window.matchMedia('(max-width: 768px)').matches) return;
        const willOpen = !card.classList.contains('is-open');
        ticketMethodCards.forEach((c) => setTicketMethodOpen(c, c === card ? willOpen : false));
      });
    });

    if (btnAiCopyToBulk) {
      btnAiCopyToBulk.addEventListener('click', () => {
        const selectedRows = aiScannedRows.filter((r) => r.selected);
        if (selectedRows.length === 0) return showToast('Marca al menos una boleta para pasar al cuadro de texto.');
        const lines = selectedRows.map((r) => [r.n1, r.n2, r.n3].map((x) => String(x || '').trim()).filter(Boolean).join(' / '));
        const bulkEl = document.getElementById('bulkNumbers');
        if (bulkEl) {
          bulkEl.value = bulkEl.value.trim() ? (bulkEl.value.trim() + '\n' + lines.join('\n')) : lines.join('\n');
          openTicketMethodCard(document.getElementById('methodManualCard'));
          bulkEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          showToast(lines.length + ' boleta(s) copiadas al cuadro de texto.');
        }
      });
    }

    if (btnAiClearResults) {
      btnAiClearResults.addEventListener('click', () => {
        aiScannedRows = [];
        renderAiResults();
        if (aiProgressWrap) aiProgressWrap.style.display = 'none';
      });
    }

    // Boletas (Estudiante y Rifa Personal)
    document.getElementById('addListForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = document.getElementById('bulkNumbers').value;
      const numeros = raw.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
      if (numeros.length === 0) return showToast('Ingresa al menos una boleta.');
      const precio = Number(document.getElementById('bulkPrice').value || 50000);

      const res = await window.PanamaAPI.addTickets(adminAuth, numeros, precio);
      if (!res.ok) return showToast(res.error || 'Error agregando boletas');
      document.getElementById('bulkNumbers').value = '';
      showToast(formatAddTicketsFeedback(res));
      await refreshAdmin();
    });

    const btnClearAllTickets = document.getElementById('btnClearAllTickets');
    const clearStep1El = document.getElementById('clearStep1');
    const clearStep2El = document.getElementById('clearStep2');
    const clearStep1TextEl = document.getElementById('clearStep1Text');
    const btnClearStep1Deny = document.getElementById('btnClearStep1Deny');
    const btnClearStep1Accept = document.getElementById('btnClearStep1Accept');
    const btnClearStep2Cancel = document.getElementById('btnClearStep2Cancel');
    const btnClearStep2Confirm = document.getElementById('btnClearStep2Confirm');

    if (btnClearAllTickets) {
      btnClearAllTickets.addEventListener('click', () => {
        const allTickets = Array.isArray(adminData.tickets) ? adminData.tickets : [];
        if (allTickets.length === 0) {
          return showToast('No tienes boletas para borrar.');
        }
        const protectedCount = allTickets.filter((t) => t.estado === 'vendida' || Number(t.monto_pagado || 0) > 0).length;
        const deletableCount = allTickets.length - protectedCount;
        if (deletableCount === 0) {
          return showToast('Todas tus boletas (' + protectedCount + ') están vendidas o tienen abonos pagados y están protegidas contra borrado masivo.');
        }
        if (clearStep1TextEl) {
          clearStep1TextEl.innerHTML =
            'Se eliminarán <strong>' + deletableCount + ' boleta(s)</strong> disponibles/sin pagos.' +
            (protectedCount > 0
              ? (' <br /><span style="color:#166534;font-weight:600;">🛡️ Se protegerán automáticamente ' + protectedCount + ' boleta(s) vendida(s) o con abonos pagados.</span>')
              : '');
        }
        if (clearStep1El) clearStep1El.style.display = 'block';
        if (clearStep2El) clearStep2El.style.display = 'none';
        openModal('clearAllTicketsModal');
      });
    }

    if (btnClearStep1Deny) {
      btnClearStep1Deny.addEventListener('click', () => closeModal('clearAllTicketsModal'));
    }

    if (btnClearStep1Accept) {
      btnClearStep1Accept.addEventListener('click', () => {
        if (clearStep1El) clearStep1El.style.display = 'none';
        if (clearStep2El) clearStep2El.style.display = 'block';
      });
    }

    if (btnClearStep2Cancel) {
      btnClearStep2Cancel.addEventListener('click', () => closeModal('clearAllTicketsModal'));
    }

    if (btnClearStep2Confirm) {
      btnClearStep2Confirm.addEventListener('click', async () => {
        const origTxt = btnClearStep2Confirm.textContent;
        btnClearStep2Confirm.disabled = true;
        btnClearStep2Confirm.textContent = 'Borrando...';
        try {
          const res = await window.PanamaAPI.clearAllTickets(adminAuth, true);
          closeModal('clearAllTicketsModal');
          if (!res.ok) return showToast(res.error || 'No se pudieron borrar');
          showToast(res.message || 'Boletas eliminadas.');
          await refreshAdmin();
        } catch (err) {
          showToast(err.message || 'Error borrando boletas');
        } finally {
          btnClearStep2Confirm.disabled = false;
          btnClearStep2Confirm.textContent = origTxt;
        }
      });
    }

    document.getElementById('addRangeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const start = parseInt(document.getElementById('rangeStart').value, 10);
      const end = parseInt(document.getElementById('rangeEnd').value, 10);
      const pad = parseInt(document.getElementById('rangePad').value, 10) || 1;
      const precio = Number(document.getElementById('rangePrice').value || 50000);

      if (isNaN(start) || isNaN(end) || end < start) return showToast('Revisa el rango (Desde / Hasta).');
      if (end - start > 500) return showToast('Máximo 500 boletas por lote.');

      const numeros = [];
      for (let i = start; i <= end; i++) {
        numeros.push(String(i).padStart(pad, '0'));
      }
      const res = await window.PanamaAPI.addTickets(adminAuth, numeros, precio);
      if (!res.ok) return showToast(res.error || 'Error generando rango');
      showToast(formatAddTicketsFeedback(res));
      await refreshAdmin();
    });

    document.getElementById('adminTicketFilter').addEventListener('change', renderTicketsTable);
    document.getElementById('adminTicketSearch').addEventListener('input', renderTicketsTable);

    document.getElementById('adminTicketsBody').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.btn-edit-ticket');
      if (editBtn) {
        const t = adminData.tickets.find((x) => x.numero === editBtn.dataset.num);
        if (!t) return;
        const fixedPrice = Number(adminData.config.precio_boleta || 40000);
        document.getElementById('editTicketTitle').textContent = [t.numero, t.numero2, t.numero3].filter(Boolean).join(' / ');
        document.getElementById('etNumero').value = t.numero;
        document.getElementById('etNumero2').value = t.numero2 || '';
        document.getElementById('etNumero3').value = t.numero3 || '';
        document.getElementById('etEstado').value = t.estado || 'disponible';
        document.getElementById('etPrecio').value = isIndependentRole() ? (t.precio || fixedPrice) : fixedPrice;
        document.getElementById('etNombre').value = t.nombre || '';
        document.getElementById('etCelular').value = t.celular || '';
        document.getElementById('etDireccion').value = t.direccion || '';
        document.getElementById('etMetodo').value = t.metodo_pago || '';
        document.getElementById('etModalidad').value = t.modalidad_pago || '';
        document.getElementById('etCuotas').value = t.num_cuotas || '';
        document.getElementById('etPagado').value = t.monto_pagado || 0;
        document.getElementById('etFechaCompromiso').value = t.fecha_compromiso || '';
        document.getElementById('etFechaPago').value = t.fecha_pago || '';
        document.getElementById('etNotas').value = t.notas || '';
        const abMontoEl = document.getElementById('etAbonoNuevoMonto');
        const abNotaEl = document.getElementById('etAbonoNuevoNota');
        if (abMontoEl) abMontoEl.value = '';
        if (abNotaEl) abNotaEl.value = '';
        renderTicketAbonosHistory(t);
        openModal('editTicketModal');
        return;
      }

      const waTicketBtn = e.target.closest('.btn-wa-ticket');
      if (waTicketBtn) {
        const t = adminData.tickets.find((x) => x.numero === waTicketBtn.dataset.num);
        if (!t) return;
        const waUrl = buildTicketReceiptWaUrl(t);
        if (!waUrl) return showToast('Esta boleta no tiene un número de celular válido.');
        window.open(waUrl, '_blank', 'noopener');
        return;
      }

      const delBtn = e.target.closest('.btn-del-ticket');
      if (delBtn) {
        if (!confirm('¿Eliminar la boleta #' + delBtn.dataset.num + '?')) return;
        const res = await window.PanamaAPI.deleteTicket(adminAuth, delBtn.dataset.num);
        if (res.ok) { showToast('Boleta eliminada.'); await refreshAdmin(); }
      }
    });

    document.getElementById('btnMarkFullPaid').addEventListener('click', () => {
      document.getElementById('etEstado').value = 'vendida';
      document.getElementById('etPagado').value = document.getElementById('etPrecio').value;
      if (!document.getElementById('etFechaPago').value) {
        document.getElementById('etFechaPago').value = new Date().toISOString().slice(0, 10);
      }
    });

    document.getElementById('btnClearBuyer').addEventListener('click', async () => {
      const numero = document.getElementById('etNumero').value;
      if (!confirm('¿Liberar la boleta #' + numero + ' y borrar los datos del comprador?')) return;
      const res = await window.PanamaAPI.updateTicket(adminAuth, { numero, estado: 'disponible', clearBuyer: true });
      if (res.ok) {
        closeModal('editTicketModal');
        showToast('Boleta #' + numero + ' liberada.');
        await refreshAdmin();
      }
    });

    function readEditTicketPayload() {
      return {
        numero: document.getElementById('etNumero').value,
        numero2: document.getElementById('etNumero2').value.trim(),
        numero3: document.getElementById('etNumero3').value.trim(),
        estado: document.getElementById('etEstado').value,
        precio: Number(document.getElementById('etPrecio').value || 0),
        nombre: document.getElementById('etNombre').value.trim(),
        celular: document.getElementById('etCelular').value.trim(),
        direccion: document.getElementById('etDireccion').value.trim(),
        metodo_pago: document.getElementById('etMetodo').value,
        modalidad_pago: document.getElementById('etModalidad').value,
        num_cuotas: document.getElementById('etCuotas').value,
        monto_pagado: Number(document.getElementById('etPagado').value || 0),
        fecha_compromiso: document.getElementById('etFechaCompromiso').value,
        fecha_pago: document.getElementById('etFechaPago').value,
        notas: document.getElementById('etNotas').value.trim()
      };
    }

    function renderTicketAbonosHistory(ticket) {
      const hintEl = document.getElementById('etAbonoSaldoHint');
      const wrapEl = document.getElementById('etAbonosHistoryWrap');
      const listEl = document.getElementById('etAbonosHistoryList');
      if (!ticket) return;
      const precio = Number(ticket.precio || (adminData.config && adminData.config.precio_boleta) || 40000);
      const pagado = Number(ticket.monto_pagado || 0);
      const saldo = Math.max(0, precio - pagado);
      if (hintEl) {
        hintEl.textContent = saldo > 0
          ? ('Saldo pendiente: ' + formatCOP(saldo))
          : (pagado > 0 ? '✅ Pagada al 100%' : 'Sin abonos aún');
      }
      if (!wrapEl || !listEl) return;
      const items = (adminData.abonos || [])
        .filter((a) => String(a.numero || '') === String(ticket.numero || ''))
        .slice()
        .reverse();
      if (!items.length) {
        wrapEl.style.display = 'none';
        listEl.innerHTML = '';
        return;
      }
      wrapEl.style.display = 'block';
      listEl.innerHTML = items.map((a) => {
        const dateLbl = escapeHtml(a.fecha || a.created_at || '');
        const metLbl = escapeHtml(a.metodo_pago || 'Pago');
        const notaLbl = a.nota ? (' · ' + escapeHtml(a.nota)) : '';
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;font-size:0.78rem;">
          <div><strong>${formatCOP(a.monto)}</strong> <span style="color:#64748B;">(${metLbl} · ${dateLbl}${notaLbl})</span></div>
          <span style="font-weight:700;color:${Number(a.saldo_restante || 0) === 0 ? '#15803D' : '#B45309'};white-space:nowrap;">${Number(a.saldo_restante || 0) === 0 ? 'Saldado' : ('Resta ' + formatCOP(a.saldo_restante))}</span>
        </div>`;
      }).join('');
    }

    const btnAddQuickAbono = document.getElementById('btnAddQuickAbono');
    if (btnAddQuickAbono) {
      btnAddQuickAbono.addEventListener('click', async () => {
        const monto = Number(document.getElementById('etAbonoNuevoMonto')?.value || 0);
        const nota = (document.getElementById('etAbonoNuevoNota')?.value || '').trim();
        if (!monto || monto < 1000) {
          return showToast('Ingresa un monto de abono válido (mínimo $1.000 COP).');
        }
        const payload = readEditTicketPayload();
        if (payload.estado === 'disponible') payload.estado = 'reservada';
        payload.registrar_abono_monto = monto;
        payload.registrar_abono_nota = nota;
        const origTxt = btnAddQuickAbono.textContent;
        btnAddQuickAbono.disabled = true;
        btnAddQuickAbono.textContent = 'Guardando...';
        try {
          const res = await window.PanamaAPI.updateTicket(adminAuth, payload);
          if (!res.ok) return showToast(res.error || 'Error registrando abono.');
          showToast(res.message || 'Abono registrado correctamente.');
          await refreshAdmin();
          const updated = (adminData.tickets || []).find((x) => x.numero === payload.numero);
          if (updated) {
            document.getElementById('etEstado').value = updated.estado || 'reservada';
            document.getElementById('etPagado').value = updated.monto_pagado || 0;
            if (updated.fecha_pago) document.getElementById('etFechaPago').value = updated.fecha_pago;
            document.getElementById('etAbonoNuevoMonto').value = '';
            document.getElementById('etAbonoNuevoNota').value = '';
            renderTicketAbonosHistory(updated);
          }
        } catch (err) {
          showToast(err.message || 'Error registrando abono.');
        } finally {
          btnAddQuickAbono.disabled = false;
          btnAddQuickAbono.textContent = origTxt;
        }
      });
    }

    // Colores institucionales: sincronizar picker con input hex
    const elTplColorPrim = document.getElementById('tplColorPrimario');
    const elTplColorPrimHex = document.getElementById('tplColorPrimarioHex');
    const elTplColorAcc = document.getElementById('tplColorAcento');
    const elTplColorAccHex = document.getElementById('tplColorAcentoHex');
    if (elTplColorPrim && elTplColorPrimHex) {
      elTplColorPrim.addEventListener('input', () => { elTplColorPrimHex.value = elTplColorPrim.value.toUpperCase(); });
      elTplColorPrimHex.addEventListener('input', () => {
        if (/^#[0-9A-Fa-f]{6}$/.test(elTplColorPrimHex.value.trim())) elTplColorPrim.value = elTplColorPrimHex.value.trim();
      });
    }
    if (elTplColorAcc && elTplColorAccHex) {
      elTplColorAcc.addEventListener('input', () => { elTplColorAccHex.value = elTplColorAcc.value.toUpperCase(); });
      elTplColorAccHex.addEventListener('input', () => {
        if (/^#[0-9A-Fa-f]{6}$/.test(elTplColorAccHex.value.trim())) elTplColorAcc.value = elTplColorAccHex.value.trim();
      });
    }
    const btnResetTplColors = document.getElementById('btnResetTplColors');
    if (btnResetTplColors) {
      btnResetTplColors.addEventListener('click', () => {
        if (elTplColorPrim) elTplColorPrim.value = '#0B2545';
        if (elTplColorPrimHex) elTplColorPrimHex.value = '';
        if (elTplColorAcc) elTplColorAcc.value = '#D4AF37';
        if (elTplColorAccHex) elTplColorAccHex.value = '';
        showToast('Colores restablecidos al estilo Rifity. Recuerda guardar la plantilla.');
      });
    }

    // Compartir tablero en imagen directo desde el panel del estudiante
    const btnAdminShareBoardWa = document.getElementById('btnAdminShareBoardWa');
    if (btnAdminShareBoardWa) {
      btnAdminShareBoardWa.addEventListener('click', async () => {
        const tickets = (adminData.tickets || []).slice().sort((a, b) => {
          const sa = String(a.numero || ''), sb = String(b.numero || '');
          return (/^\d+$/.test(sa) && /^\d+$/.test(sb)) ? Number(sa) - Number(sb) : sa.localeCompare(sb, 'es');
        });
        if (!tickets.length) return showToast('Primero carga al menos una boleta para generar tu tablero.');
        const origTxt = btnAdminShareBoardWa.textContent;
        btnAdminShareBoardWa.disabled = true;
        btnAdminShareBoardWa.textContent = '⏳ Generando...';
        try {
          const cfg = adminData.config || {};
          const uid = (currentUser && currentUser.user_id) || adminAuth.user || 'cesar';
          const publicBase = (window.PANAMA_CONFIG && window.PANAMA_CONFIG.PUBLIC_SITE_URL) || 'https://rifity.cesargutierrez.app';
          const shareUrl = publicBase.replace(/\/$/, '') + '/?u=' + encodeURIComponent(uid);
          const campTitle = (cfg.titulo_hero || cfg.campaign_nombre || 'Mi Campaña Rifity').trim();
          const priceTxt = formatCOP(Number(cfg.precio_boleta || 40000)) + ' COP';
          const dispCount = tickets.filter((t) => t.estado === 'disponible').length;
          const resCount = tickets.filter((t) => t.estado === 'reservada').length;
          const soldCount = tickets.filter((t) => t.estado === 'vendida').length;

          const cols = tickets.length <= 20 ? 4 : 5;
          const pad = 42, gap = 14, width = 1080;
          const cellW = Math.floor((width - pad * 2 - gap * (cols - 1)) / cols);
          const cellH = 112;
          const rows = Math.ceil(tickets.length / cols);
          const headerH = 215, footerH = 110;
          const height = headerH + rows * cellH + Math.max(0, rows - 1) * gap + footerH;

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(0, 0, width, height);

          const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(cfg.color_primario || '') ? cfg.color_primario : '#0B2545';
          const accentColor = /^#[0-9A-Fa-f]{6}$/.test(cfg.color_acento || '') ? cfg.color_acento : '#D4AF37';
          ctx.fillStyle = primaryColor;
          ctx.fillRect(0, 0, width, 180);
          ctx.fillStyle = accentColor;
          ctx.fillRect(0, 174, width, 6);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 34px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(campTitle.slice(0, 44), width / 2, 68);
          ctx.font = '600 22px Inter, sans-serif';
          ctx.fillStyle = '#E2E8F0';
          ctx.fillText('🎟️ Valor boleta: ' + priceTxt + ' · ⚪ ' + dispCount + ' Disp · 🟡 ' + resCount + ' Res · 🟢 ' + soldCount + ' Vend', width / 2, 114);
          ctx.fillStyle = accentColor;
          ctx.font = '700 20px Inter, sans-serif';
          ctx.fillText('Elige tu boleta en: ' + shareUrl.replace(/^https?:\/\//, ''), width / 2, 152);

          tickets.forEach((t, idx) => {
            const r = Math.floor(idx / cols), c = idx % cols;
            const x = pad + c * (cellW + gap);
            const y = headerH + r * (cellH + gap);
            const bg = t.estado === 'vendida' ? '#DCFCE7' : (t.estado === 'reservada' ? '#FEF3C7' : '#FFFFFF');
            const bd = t.estado === 'vendida' ? '#16A34A' : (t.estado === 'reservada' ? '#D97706' : '#CBD5E1');
            const fg = t.estado === 'vendida' ? '#166534' : (t.estado === 'reservada' ? '#92400E' : '#0F172A');

            ctx.fillStyle = bg;
            ctx.strokeStyle = bd;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(x, y, cellW, cellH, 14);
            ctx.fill();
            ctx.stroke();

            const opps = [t.numero, t.numero2, t.numero3].filter(Boolean);
            ctx.fillStyle = fg;
            ctx.textAlign = 'center';
            ctx.font = '800 26px Inter, sans-serif';
            ctx.fillText(opps[0] || '', x + cellW / 2, y + 40);
            if (opps.length > 1) {
              ctx.font = '700 17px Inter, sans-serif';
              ctx.fillText(opps.slice(1).join(' · '), x + cellW / 2, y + 68);
            }
            ctx.font = '700 14px Inter, sans-serif';
            ctx.fillText(t.estado === 'vendida' ? 'VENDIDA' : (t.estado === 'reservada' ? 'RESERVADA' : 'DISPONIBLE'), x + cellW / 2, y + 95);
          });

          ctx.fillStyle = '#475569';
          ctx.font = '600 18px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Rifity · Tablero actualizado en tiempo real · ' + shareUrl, width / 2, height - 42);

          const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
          let copied = false;
          if (blob && navigator.clipboard && window.ClipboardItem) {
            try {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
              copied = true;
            } catch (err) { copied = false; }
          }
          if (!copied && blob) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'tablero-boletas-' + uid + '.png';
            a.click();
          }
          const waText = encodeURIComponent(
            '🎟️ ¡Hola! Te comparto mi tablero actualizado de boletas para *' + campTitle + '*.\n'
            + '⚪ Disponibles: ' + dispCount + ' · 💰 Valor: ' + priceTxt + '\n'
            + '👉 Elige tu número aquí: ' + shareUrl
          );
          showToast(copied ? '📋 Imagen copiada al portapapeles. Pégala en WhatsApp.' : '📥 Imagen descargada. Adjúntala en WhatsApp.');
          window.open('https://wa.me/?text=' + waText, '_blank', 'noopener');
        } catch (err) {
          showToast(err.message || 'No se pudo generar la imagen del tablero.');
        } finally {
          btnAdminShareBoardWa.disabled = false;
          btnAdminShareBoardWa.textContent = origTxt;
        }
      });
    }

    // Carga masiva de estudiantes (CSV / Lista)
    let lastBulkCreatedCreds = [];
    const btnOpenBulkUsersModal = document.getElementById('btnOpenBulkUsersModal');
    if (btnOpenBulkUsersModal) {
      btnOpenBulkUsersModal.addEventListener('click', () => {
        lastBulkCreatedCreds = [];
        const ta = document.getElementById('bulkUsersTextarea');
        const box = document.getElementById('bulkUsersResultBox');
        const copyBtn = document.getElementById('btnCopyBulkCreds');
        const fileEl = document.getElementById('bulkUsersCsvFile');
        if (ta) ta.value = '';
        if (fileEl) fileEl.value = '';
        if (box) { box.style.display = 'none'; box.innerHTML = ''; }
        if (copyBtn) copyBtn.style.display = 'none';
        openModal('bulkUsersModal');
      });
    }
    const bulkCsvFileEl = document.getElementById('bulkUsersCsvFile');
    if (bulkCsvFileEl) {
      bulkCsvFileEl.addEventListener('change', () => {
        const f = bulkCsvFileEl.files && bulkCsvFileEl.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const ta = document.getElementById('bulkUsersTextarea');
          if (ta) ta.value = String(reader.result || '').trim();
        };
        reader.readAsText(f);
      });
    }
    const btnRunBulkCreateUsers = document.getElementById('btnRunBulkCreateUsers');
    if (btnRunBulkCreateUsers) {
      btnRunBulkCreateUsers.addEventListener('click', async () => {
        const raw = (document.getElementById('bulkUsersTextarea')?.value || '').trim();
        if (!raw) return showToast('Pega al menos un estudiante en la lista.');
        const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const students = [];
        lines.forEach((line, idx) => {
          const cols = line.split(/[;,\t]/).map((c) => c.trim());
          if (idx === 0 && /nombre/i.test(cols[0] || '') && /usuario|whatsapp|clave/i.test(line)) return;
          if (!cols[0]) return;
          students.push({
            nombre: cols[0],
            user_id: cols[1] || '',
            whatsapp: cols[2] || '',
            password: cols[3] || ''
          });
        });
        if (!students.length) return showToast('No se detectaron filas válidas de estudiantes.');
        const cid = isMasterRole()
          ? (document.getElementById('usrCampaign')?.value || '')
          : ((currentUser && currentUser.campaign_id) || '');
        const origTxt = btnRunBulkCreateUsers.textContent;
        btnRunBulkCreateUsers.disabled = true;
        btnRunBulkCreateUsers.textContent = 'Creando...';
        try {
          const res = await window.PanamaAPI.bulkCreateUsers(adminAuth, { campaign_id: cid, students });
          if (!res.ok) return showToast(res.error || 'Error en carga masiva.');
          lastBulkCreatedCreds = res.created || [];
          const box = document.getElementById('bulkUsersResultBox');
          const copyBtn = document.getElementById('btnCopyBulkCreds');
          if (box) {
            box.style.display = 'block';
            const rowsHtml = lastBulkCreatedCreds.map((c) =>
              `<div style="padding:4px 0;border-bottom:1px dashed #BBF7D0;"><strong>${escapeHtml(c.nombre)}</strong> · Usuario: <code>${escapeHtml(c.user_id)}</code> · Clave: <code>${escapeHtml(c.password)}</code></div>`
            ).join('');
            box.innerHTML = `<div style="font-weight:800;color:#166534;margin-bottom:6px;">✅ ${escapeHtml(res.message || 'Estudiantes creados')}</div>` + rowsHtml;
          }
          if (copyBtn && lastBulkCreatedCreds.length) copyBtn.style.display = 'inline-flex';
          showToast(res.message || 'Estudiantes creados.');
          await refreshAdmin();
        } catch (err) {
          showToast(err.message || 'Error en carga masiva.');
        } finally {
          btnRunBulkCreateUsers.disabled = false;
          btnRunBulkCreateUsers.textContent = origTxt;
        }
      });
    }
    const btnCopyBulkCreds = document.getElementById('btnCopyBulkCreds');
    if (btnCopyBulkCreds) {
      btnCopyBulkCreds.addEventListener('click', async () => {
        if (!lastBulkCreatedCreds.length) return;
        const publicBase = ((window.PANAMA_CONFIG && window.PANAMA_CONFIG.PUBLIC_SITE_URL) || 'https://rifity.cesargutierrez.app').replace(/\/$/, '');
        const text = lastBulkCreatedCreds.map((c) =>
          `${c.nombre} | Usuario: ${c.user_id} | Clave: ${c.password} | Enlace: ${publicBase}/?u=${c.user_id}`
        ).join('\n');
        try {
          await navigator.clipboard.writeText(text);
          showToast('📋 Accesos copiados al portapapeles.');
        } catch (e) {
          showToast('No se pudo copiar automáticamente.');
        }
      });
    }

    // Reasignación de boletas disponibles entre estudiantes
    const btnOpenReassignTicketsModal = document.getElementById('btnOpenReassignTicketsModal');
    const reassignModeEl = document.getElementById('reassignMode');
    if (reassignModeEl) {
      reassignModeEl.addEventListener('change', () => {
        const wrap = document.getElementById('reassignNumsWrap');
        if (wrap) wrap.style.display = reassignModeEl.value === 'selected' ? 'block' : 'none';
      });
    }
    if (btnOpenReassignTicketsModal) {
      btnOpenReassignTicketsModal.addEventListener('click', () => {
        const sellers = (adminData.users || []).filter((u) => u.rol === 'estudiante' || u.rol === 'independiente');
        const fromSel = document.getElementById('reassignFromUser');
        const toSel = document.getElementById('reassignToUser');
        if (!fromSel || !toSel) return;
        if (sellers.length < 2) {
          return showToast('Se necesitan al menos 2 estudiantes en la campaña para reasignar boletas.');
        }
        const optsHtml = sellers.map((u) =>
          `<option value="${escapeHtml(u.user_id)}">${escapeHtml(u.nombre || u.user_id)} (${escapeHtml(u.user_id)})</option>`
        ).join('');
        fromSel.innerHTML = optsHtml;
        toSel.innerHTML = optsHtml;
        if (sellers.length > 1) toSel.selectedIndex = 1;
        if (reassignModeEl) reassignModeEl.value = 'all';
        const wrap = document.getElementById('reassignNumsWrap');
        if (wrap) wrap.style.display = 'none';
        const numsInp = document.getElementById('reassignNumsInput');
        if (numsInp) numsInp.value = '';
        openModal('reassignTicketsModal');
      });
    }
    const reassignForm = document.getElementById('reassignTicketsForm');
    if (reassignForm) {
      reassignForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const from_user_id = document.getElementById('reassignFromUser')?.value || '';
        const to_user_id = document.getElementById('reassignToUser')?.value || '';
        const mode = document.getElementById('reassignMode')?.value || 'all';
        const numeros = (document.getElementById('reassignNumsInput')?.value || '')
          .split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
        if (!from_user_id || !to_user_id || from_user_id === to_user_id) {
          return showToast('Selecciona dos estudiantes distintos.');
        }
        const btn = document.getElementById('btnSubmitReassignTickets');
        const origTxt = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Transfiriendo...'; }
        try {
          const res = await window.PanamaAPI.reassignTickets(adminAuth, { from_user_id, to_user_id, mode, numeros });
          if (!res.ok) return showToast(res.error || 'No se pudieron reasignar las boletas.');
          closeModal('reassignTicketsModal');
          showToast(res.message || 'Boletas reasignadas.');
          await refreshAdmin();
        } catch (err) {
          showToast(err.message || 'Error al reasignar boletas.');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = origTxt; }
        }
      });
    }

    document.getElementById('editTicketForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = readEditTicketPayload();
      const res = await window.PanamaAPI.updateTicket(adminAuth, payload);
      if (!res.ok) return showToast(res.error || 'Error guardando boleta');
      closeModal('editTicketModal');
      showToast('Boleta #' + payload.numero + ' actualizada.');
      await refreshAdmin();
    });

    const btnSaveAndSendTicketWa = document.getElementById('btnSaveAndSendTicketWa');
    if (btnSaveAndSendTicketWa) {
      btnSaveAndSendTicketWa.addEventListener('click', async () => {
        const payload = readEditTicketPayload();
        if (payload.estado === 'disponible') {
          return showToast('Cambia el estado a Reservada o Vendida antes de enviar el comprobante.');
        }
        if (!formatWhatsAppPhone(payload.celular)) {
          return showToast('Ingresa un número de celular válido del comprador para enviar por WhatsApp.');
        }
        const waUrl = buildTicketReceiptWaUrl(payload);
        if (!waUrl) return showToast('No se pudo generar el enlace de WhatsApp.');
        const waWin = window.open('about:blank', '_blank');
        const origTxt = btnSaveAndSendTicketWa.textContent;
        btnSaveAndSendTicketWa.disabled = true;
        btnSaveAndSendTicketWa.textContent = 'Guardando...';
        try {
          const res = await window.PanamaAPI.updateTicket(adminAuth, payload);
          if (!res.ok) {
            if (waWin && !waWin.closed) waWin.close();
            return showToast(res.error || 'Error guardando boleta');
          }
          if (waWin && !waWin.closed) {
            waWin.location.href = waUrl;
          } else {
            window.open(waUrl, '_blank', 'noopener');
          }
          closeModal('editTicketModal');
          showToast('Boleta #' + payload.numero + ' guardada. Abriendo WhatsApp...');
          await refreshAdmin();
        } catch (err) {
          if (waWin && !waWin.closed) waWin.close();
          showToast(err.message || 'Error guardando boleta');
        } finally {
          btnSaveAndSendTicketWa.disabled = false;
          btnSaveAndSendTicketWa.textContent = origTxt;
        }
      });
    }

    // Aportes (Estudiante y Rifa Personal)
    document.getElementById('btnNewDonation').addEventListener('click', () => {
      document.getElementById('editDonationForm').reset();
      document.getElementById('edId').value = '';
      document.getElementById('edEstado').value = 'confirmado';
      syncDonationCategoryOptions();
      openModal('editDonationModal');
    });

    document.getElementById('adminDonationsBody').addEventListener('click', async (e) => {
      const confBtn = e.target.closest('.btn-confirm-don');
      if (confBtn) {
        const res = await window.PanamaAPI.saveDonation(adminAuth, { id: confBtn.dataset.id, estado: 'confirmado' });
        if (res.ok) { showToast('Aporte confirmado.'); await refreshAdmin(); }
        return;
      }

      const editBtn = e.target.closest('.btn-edit-don');
      if (editBtn) {
        const d = adminData.donations.find((x) => x.id === editBtn.dataset.id);
        if (!d) return;
        syncDonationCategoryOptions();
        document.getElementById('edId').value = d.id;
        document.getElementById('edNombre').value = d.nombre || '';
        document.getElementById('edCelular').value = d.celular || '';
        document.getElementById('edCategoria').value = d.categoria || 'Aporte Libre';
        document.getElementById('edMonto').value = d.monto || 0;
        document.getElementById('edMetodo').value = d.metodo_pago || 'Nequi';
        document.getElementById('edEstado').value = d.estado || 'pendiente';
        document.getElementById('edNotas').value = d.notas || '';
        openModal('editDonationModal');
        return;
      }

      const delBtn = e.target.closest('.btn-del-don');
      if (delBtn) {
        if (!confirm('¿Eliminar este aporte?')) return;
        const res = await window.PanamaAPI.deleteDonation(adminAuth, delBtn.dataset.id);
        if (res.ok) { showToast('Aporte eliminado.'); await refreshAdmin(); }
      }
    });

    document.getElementById('editDonationForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        id: document.getElementById('edId').value,
        nombre: document.getElementById('edNombre').value.trim(),
        celular: document.getElementById('edCelular').value.trim(),
        categoria: document.getElementById('edCategoria').value,
        monto: Number(document.getElementById('edMonto').value || 0),
        metodo_pago: document.getElementById('edMetodo').value,
        estado: document.getElementById('edEstado').value,
        notas: document.getElementById('edNotas').value.trim()
      };
      const res = await window.PanamaAPI.saveDonation(adminAuth, payload);
      if (!res.ok) return showToast(res.error || 'Error guardando aporte');
      closeModal('editDonationModal');
      showToast('Aporte guardado.');
      await refreshAdmin();
    });

    // Imágenes personales del vendedor ("¿Quién soy?" + 3 estados mapa opcionales)
    const pendingSellerUploaders = [];

    // Editor interactivo de marco para imágenes del mapa
    const frameModalEl = document.getElementById('mapFrameEditorModal');
    const frameCanvas = document.getElementById('frameEditorCanvas');
    const frameTitleEl = document.getElementById('frameEditorTitle');
    const frameZoomRange = document.getElementById('frameZoomRange');
    const frameZoomVal = document.getElementById('frameZoomVal');
    const frameBorderControls = document.getElementById('frameBorderControls');
    const frameBorderColor = document.getElementById('frameBorderColor');
    const frameBorderWidth = document.getElementById('frameBorderWidth');
    const frameBorderWidthVal = document.getElementById('frameBorderWidthVal');
    const frameApplyPreviewBtn = document.getElementById('btnFrameApplyPreview');
    const frameApplyUploadBtn = document.getElementById('btnFrameApplyUpload');

    let activeFrameSlot = null;
    let activeFrameImg = null;
    let activeFrameDraft = null;
    let isDraggingFrame = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragOrigOffsetX = 0;
    let dragOrigOffsetY = 0;

    function syncFrameEditorUI() {
      if (!activeFrameDraft) return;
      document.querySelectorAll('#frameShapeGrid .frame-shape-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.shape === activeFrameDraft.shape);
      });
      const zoomPct = Math.round((activeFrameDraft.zoom || 1) * 100);
      if (frameZoomRange) frameZoomRange.value = String(zoomPct);
      if (frameZoomVal) frameZoomVal.textContent = zoomPct + '%';

      const colorHex = String(activeFrameDraft.borderColor || '#FFFFFF').toUpperCase();
      if (frameBorderColor) frameBorderColor.value = colorHex;
      document.querySelectorAll('#frameColorSwatches .frame-swatch').forEach((sw) => {
        sw.classList.toggle('active', String(sw.dataset.color || '').toUpperCase() === colorHex);
      });

      const bw = Number(activeFrameDraft.borderWidth != null ? activeFrameDraft.borderWidth : 18);
      if (frameBorderWidth) frameBorderWidth.value = String(bw);
      if (frameBorderWidthVal) frameBorderWidthVal.textContent = bw + ' px';
      if (frameBorderControls) {
        frameBorderControls.classList.toggle('is-disabled', activeFrameDraft.shape === 'none');
      }
    }

    function redrawFrameEditor() {
      if (!frameCanvas || !activeFrameImg || !activeFrameDraft) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderFramedImageToCanvas(frameCanvas, activeFrameImg, activeFrameDraft, 320, dpr);
    }

    async function openMapFrameEditor(slot) {
      if (!slot || !frameModalEl || !frameCanvas) return;
      const candidateSrc = slot.originalDataUrl || slot.framedDataUrl || (slot.previewEl && slot.previewEl.src) || '';
      if (!candidateSrc) {
        return showToast('Primero selecciona una imagen para personalizar su marco.');
      }
      try {
        activeFrameImg = await loadImageFromSrc(candidateSrc, true);
      } catch (err) {
        return showToast('No se pudo cargar la imagen para editar. Selecciona el archivo desde tu dispositivo.');
      }
      activeFrameSlot = slot;
      activeFrameDraft = Object.assign({
        shape: 'circle',
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        borderColor: '#FFFFFF',
        borderWidth: 18
      }, slot.frameState);
      if (frameTitleEl) frameTitleEl.textContent = 'Personalizar marco · ' + slot.label;
      syncFrameEditorUI();
      redrawFrameEditor();
      openModal('mapFrameEditorModal');
    }

    if (frameModalEl && frameCanvas) {
      document.querySelectorAll('#frameShapeGrid .frame-shape-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!activeFrameDraft) return;
          activeFrameDraft.shape = btn.dataset.shape || 'circle';
          syncFrameEditorUI();
          redrawFrameEditor();
        });
      });

      if (frameZoomRange) {
        frameZoomRange.addEventListener('input', () => {
          if (!activeFrameDraft) return;
          activeFrameDraft.zoom = Number(frameZoomRange.value || 100) / 100;
          if (frameZoomVal) frameZoomVal.textContent = Math.round(activeFrameDraft.zoom * 100) + '%';
          redrawFrameEditor();
        });
      }

      function adjustFrameZoom(deltaPct) {
        if (!activeFrameDraft) return;
        const nextPct = Math.max(50, Math.min(300, Math.round(activeFrameDraft.zoom * 100) + deltaPct));
        activeFrameDraft.zoom = nextPct / 100;
        syncFrameEditorUI();
        redrawFrameEditor();
      }

      const btnZOut = document.getElementById('btnFrameZoomOut');
      const btnZIn = document.getElementById('btnFrameZoomIn');
      const btnZCenter = document.getElementById('btnFrameCenter');
      if (btnZOut) btnZOut.addEventListener('click', () => adjustFrameZoom(-12));
      if (btnZIn) btnZIn.addEventListener('click', () => adjustFrameZoom(12));
      if (btnZCenter) {
        btnZCenter.addEventListener('click', () => {
          if (!activeFrameDraft) return;
          activeFrameDraft.offsetX = 0;
          activeFrameDraft.offsetY = 0;
          activeFrameDraft.zoom = 1;
          syncFrameEditorUI();
          redrawFrameEditor();
        });
      }

      if (frameBorderColor) {
        frameBorderColor.addEventListener('input', () => {
          if (!activeFrameDraft) return;
          activeFrameDraft.borderColor = frameBorderColor.value;
          syncFrameEditorUI();
          redrawFrameEditor();
        });
      }

      document.querySelectorAll('#frameColorSwatches .frame-swatch').forEach((sw) => {
        sw.addEventListener('click', () => {
          if (!activeFrameDraft) return;
          activeFrameDraft.borderColor = sw.dataset.color || '#FFFFFF';
          syncFrameEditorUI();
          redrawFrameEditor();
        });
      });

      if (frameBorderWidth) {
        frameBorderWidth.addEventListener('input', () => {
          if (!activeFrameDraft) return;
          activeFrameDraft.borderWidth = Number(frameBorderWidth.value || 0);
          if (frameBorderWidthVal) frameBorderWidthVal.textContent = activeFrameDraft.borderWidth + ' px';
          redrawFrameEditor();
        });
      }

      frameCanvas.addEventListener('pointerdown', (e) => {
        if (!activeFrameDraft) return;
        isDraggingFrame = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragOrigOffsetX = activeFrameDraft.offsetX || 0;
        dragOrigOffsetY = activeFrameDraft.offsetY || 0;
        frameCanvas.classList.add('is-dragging');
        if (frameCanvas.setPointerCapture) frameCanvas.setPointerCapture(e.pointerId);
      });

      frameCanvas.addEventListener('pointermove', (e) => {
        if (!isDraggingFrame || !activeFrameDraft) return;
        const rect = frameCanvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dx = (e.clientX - dragStartX) / rect.width;
        const dy = (e.clientY - dragStartY) / rect.height;
        activeFrameDraft.offsetX = Math.max(-0.85, Math.min(0.85, dragOrigOffsetX + dx));
        activeFrameDraft.offsetY = Math.max(-0.85, Math.min(0.85, dragOrigOffsetY + dy));
        redrawFrameEditor();
      });

      const stopFrameDrag = () => {
        if (!isDraggingFrame) return;
        isDraggingFrame = false;
        frameCanvas.classList.remove('is-dragging');
      };
      frameCanvas.addEventListener('pointerup', stopFrameDrag);
      frameCanvas.addEventListener('pointercancel', stopFrameDrag);

      frameCanvas.addEventListener('wheel', (e) => {
        if (!activeFrameDraft) return;
        e.preventDefault();
        adjustFrameZoom(e.deltaY < 0 ? 10 : -10);
      }, { passive: false });

      function commitDraftToSlot() {
        if (!activeFrameSlot || !activeFrameImg || !activeFrameDraft) return '';
        let dataUrl = '';
        try {
          dataUrl = exportFramedDataUrl(activeFrameImg, activeFrameDraft);
        } catch (err) {
          showToast('Por seguridad del navegador no se pudo exportar esa URL externa. Selecciona la foto desde tu dispositivo.');
          return '';
        }
        activeFrameSlot.frameState = Object.assign({}, activeFrameDraft);
        activeFrameSlot.framedDataUrl = dataUrl;
        activeFrameSlot.previewEl.src = dataUrl;
        return dataUrl;
      }

      if (frameApplyPreviewBtn) {
        frameApplyPreviewBtn.addEventListener('click', () => {
          const dataUrl = commitDraftToSlot();
          if (!dataUrl) return;
          closeModal('mapFrameEditorModal');
          showToast('Marco aplicado a la vista previa. Haz clic en "Subir" para guardarlo en el mapa.');
        });
      }

      if (frameApplyUploadBtn) {
        frameApplyUploadBtn.addEventListener('click', async () => {
          const dataUrl = commitDraftToSlot();
          if (!dataUrl) return;
          frameApplyUploadBtn.disabled = true;
          const prevTxt = frameApplyUploadBtn.textContent;
          frameApplyUploadBtn.textContent = 'Subiendo...';
          try {
            const uploadedUrl = await activeFrameSlot.performUpload(false);
            if (uploadedUrl) {
              closeModal('mapFrameEditorModal');
            }
          } finally {
            frameApplyUploadBtn.disabled = false;
            frameApplyUploadBtn.textContent = prevTxt;
          }
        });
      }
    }

    function bindAssetImageControl(opts) {
      const fileEl = document.getElementById(opts.fileInputId);
      const uploadBtn = document.getElementById(opts.uploadBtnId);
      const resetBtn = document.getElementById(opts.resetBtnId);
      const frameBtn = opts.frameBtnId ? document.getElementById(opts.frameBtnId) : null;
      const previewEl = document.getElementById(opts.previewId);
      const urlEl = document.getElementById(opts.urlInputId);
      if (!fileEl || !uploadBtn || !resetBtn || !previewEl || !urlEl) return;
      const origLabel = uploadBtn.textContent;

      const slot = {
        label: opts.label,
        previewEl,
        originalDataUrl: '',
        framedDataUrl: '',
        frameState: {
          shape: 'circle',
          zoom: 1,
          offsetX: 0,
          offsetY: 0,
          borderColor: '#FFFFFF',
          borderWidth: 18
        },
        performUpload: null
      };

      async function performSellerUpload(fromSaveAll) {
        const file = fileEl.files[0];
        if (!file && !slot.framedDataUrl) {
          if (!fromSaveAll) showToast('Primero selecciona un archivo de imagen.');
          return '';
        }
        uploadBtn.disabled = true;
        uploadBtn.textContent = 'Subiendo...';
        try {
          const base64Data = slot.framedDataUrl
            ? slot.framedDataUrl
            : (opts.normalize1000
              ? await normalizeImageTo1000(file)
              : await compressPhotoForGallery(file));
          const res = await window.PanamaAPI.uploadAssetImage(adminAuth, {
            configKey: opts.configKey,
            base64Data,
            mimeType: opts.normalize1000 ? 'image/png' : 'image/jpeg',
            fileName: opts.filePrefix + '-' + Date.now() + (opts.normalize1000 ? '.png' : '.jpg')
          });
          if (!res.ok) throw new Error(res.error || 'Error subiendo imagen');
          urlEl.value = res.url || '';
          applySafeImageSrc(previewEl, res.url || base64Data);
          fileEl.value = '';
          slot.framedDataUrl = '';
          if (!fromSaveAll) {
            showToast(opts.label + ' actualizada.');
            await refreshAdmin();
          }
          return res.url || '';
        } catch (err) {
          if (!fromSaveAll) showToast(err.message);
          else throw err;
          return '';
        } finally {
          uploadBtn.disabled = false;
          uploadBtn.textContent = origLabel;
        }
      }
      slot.performUpload = performSellerUpload;

      fileEl.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          if (opts.enableFrameEditor) {
            const rawDataUrl = await readFileAsDataUrl(file);
            const loadedImg = await loadImageFromSrc(rawDataUrl, false);
            slot.originalDataUrl = rawDataUrl;
            const isSvg = (file.type && file.type.includes('svg')) || /\.svg$/i.test(file.name || '');
            slot.frameState = Object.assign({}, slot.frameState, {
              shape: isSvg ? 'none' : (slot.frameState.shape || 'circle'),
              zoom: 1,
              offsetX: 0,
              offsetY: 0
            });
            const framed = exportFramedDataUrl(loadedImg, slot.frameState);
            slot.framedDataUrl = framed;
            previewEl.src = framed;
            if (!isSvg) {
              openMapFrameEditor(slot);
            }
          } else {
            const previewData = opts.normalize1000
              ? await normalizeImageTo1000(file)
              : await compressPhotoForGallery(file);
            previewEl.src = previewData;
          }
        } catch (err) {
          showToast(err.message);
        }
      });

      if (frameBtn && opts.enableFrameEditor) {
        frameBtn.addEventListener('click', () => openMapFrameEditor(slot));
      }

      uploadBtn.addEventListener('click', () => performSellerUpload(false));
      pendingSellerUploaders.push(() => ((fileEl.files && fileEl.files[0]) || slot.framedDataUrl ? performSellerUpload(true) : Promise.resolve('')));

      resetBtn.addEventListener('click', async () => {
        const upd = {};
        upd[opts.configKey] = '';
        const res = await window.PanamaAPI.updateConfig(adminAuth, upd);
        if (res.ok) {
          urlEl.value = '';
          fileEl.value = '';
          slot.originalDataUrl = '';
          slot.framedDataUrl = '';
          applySafeImageSrc(previewEl, opts.defaultUrl);
          showToast(opts.label + ' restaurada por defecto.');
          await refreshAdmin();
        }
      });
    }

    const genericPlaneUrl = window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE;
    bindAssetImageControl({
      fileInputId: 'colombiaFileInput',
      uploadBtnId: 'btnUploadColombia',
      resetBtnId: 'btnResetColombia',
      frameBtnId: 'btnFrameColombia',
      enableFrameEditor: true,
      previewId: 'colombiaPreviewImg',
      urlInputId: 'cfgColombiaUrl',
      configKey: 'colombia_imagen_url',
      defaultUrl: genericPlaneUrl,
      normalize1000: true,
      filePrefix: 'inicio-mapa',
      label: 'Imagen de inicio (0%)'
    });
    bindAssetImageControl({
      fileInputId: 'planeFileInput',
      uploadBtnId: 'btnUploadPlane',
      resetBtnId: 'btnResetPlane',
      frameBtnId: 'btnFramePlane',
      enableFrameEditor: true,
      previewId: 'planePreviewImg',
      urlInputId: 'cfgPlaneUrl',
      configKey: 'avion_imagen_url',
      defaultUrl: genericPlaneUrl,
      normalize1000: true,
      filePrefix: 'avion-mapa',
      label: 'Imagen del avión (1–99%)'
    });
    bindAssetImageControl({
      fileInputId: 'panamaFileInput',
      uploadBtnId: 'btnUploadPanama',
      resetBtnId: 'btnResetPanama',
      frameBtnId: 'btnFramePanama',
      enableFrameEditor: true,
      previewId: 'panamaPreviewImg',
      urlInputId: 'cfgPanamaUrl',
      configKey: 'panama_imagen_url',
      defaultUrl: genericPlaneUrl,
      normalize1000: true,
      filePrefix: 'llegada-mapa',
      label: 'Imagen de llegada (100%)'
    });
    bindAssetImageControl({
      fileInputId: 'couplePhotoFile',
      uploadBtnId: 'btnUploadCouplePhoto',
      resetBtnId: 'btnResetCouplePhoto',
      previewId: 'couplePhotoPreview',
      urlInputId: 'cfgCouplePhotoUrl',
      configKey: 'foto_pareja_url',
      defaultUrl: window.PANAMA_CONFIG.DEFAULT_USER_PHOTO_PLACEHOLDER || 'img/tu-foto-aqui.svg',
      normalize1000: false,
      filePrefix: 'perfil-foto',
      label: 'Foto principal (¿Quién soy?)'
    });

    // Guardar perfil personal del vendedor (Estudiante / Rifa Personal)
    document.getElementById('configForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSaveConfig');
      btn.disabled = true;
      try {
        for (let i = 0; i < pendingSellerUploaders.length; i++) {
          await pendingSellerUploaders[i]();
        }
        const newPin = document.getElementById('cfgNewPin').value.trim();
        const isMinorsStudent = !isIndependentRole() && (
          (adminData.config && adminData.config.modo_menores === 'true') ||
          Boolean(adminData.campaign && (adminData.campaign.modo_menores || adminData.campaign.tipo_campana === 'colegio'))
        );
        const acudienteNombreEl = document.getElementById('cfgAcudienteNombre');
        const acudienteConsentEl = document.getElementById('cfgAcudienteConsent');
        const acudienteNombre = acudienteNombreEl ? acudienteNombreEl.value.trim() : '';
        const acudienteConsent = Boolean(acudienteConsentEl && acudienteConsentEl.checked);

        const config = {
          nequi_numero: document.getElementById('cfgNequi').value.trim(),
          breb_llave: document.getElementById('cfgBreb').value.trim(),
          nequi_titular: document.getElementById('cfgNequiTitular').value.trim(),
          whatsapp_numero: document.getElementById('cfgWhatsapp').value.trim(),
          nombres_pareja: document.getElementById('cfgCoupleNames').value.trim(),
          carrera_pareja: document.getElementById('cfgCoupleCareer').value.trim(),
          foto_pareja_caption: document.getElementById('cfgCouplePhotoCaption').value.trim(),
          historia_pareja: document.getElementById('cfgCoupleStory').value.trim(),
          significado_viaje: document.getElementById('cfgTripMeaning').value.trim(),
          colombia_imagen_url: document.getElementById('cfgColombiaUrl').value.trim(),
          avion_imagen_url: document.getElementById('cfgPlaneUrl').value.trim(),
          panama_imagen_url: document.getElementById('cfgPanamaUrl').value.trim(),
          foto_pareja_url: document.getElementById('cfgCouplePhotoUrl').value.trim(),
          acudiente_nombre: acudienteNombre,
          acudiente_consentimiento: acudienteConsent ? 'true' : 'false'
        };

        if (isMinorsStudent && (config.nequi_numero || config.breb_llave || config.whatsapp_numero)) {
          if (!acudienteNombre || !acudienteConsent) {
            showToast('En campañas de Colegio / Menores debes ingresar el nombre del acudiente responsable y marcar su autorización.');
            if (acudienteNombreEl && !acudienteNombre) acudienteNombreEl.focus();
            return;
          }
        }
        if (newPin) config.admin_pin = newPin;

        const res = await window.PanamaAPI.updateConfig(adminAuth, config);
        if (!res.ok) throw new Error(res.error || 'Error guardando perfil');
        if (newPin) {
          if (!adminAuth.token) saveAdminSession(adminAuth.user, newPin, false);
          document.getElementById('cfgNewPin').value = '';
        }
        showToast(res.message || 'Perfil guardado correctamente.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    // Guardar configuración de plataforma (solo Super Admin)
    const btnLoadDefaultAiPrompt = document.getElementById('btnLoadDefaultAiPrompt');
    if (btnLoadDefaultAiPrompt) {
      btnLoadDefaultAiPrompt.addEventListener('click', () => {
        const el = document.getElementById('cfgAiTicketPrompt');
        if (!el) return;
        if (!defaultAiPromptText) return showToast('Inicia sesión como Super Admin para cargar la guía oficial.');
        el.value = defaultAiPromptText;
        showToast('Guía oficial cargada. Puedes personalizarla y guardar.');
      });
    }

    const btnClearGeminiKey = document.getElementById('btnClearGeminiKey');
    if (btnClearGeminiKey) {
      btnClearGeminiKey.addEventListener('click', async () => {
        if (!confirm('¿Seguro que deseas eliminar la Gemini API Key guardada? Esto desactivará el escaneo con IA hasta que configures una nueva.')) return;
        const res = await window.PanamaAPI.updateConfig(adminAuth, { clear_gemini_api_key: true });
        if (!res.ok) return showToast(res.error || 'No se pudo quitar la API Key');
        showToast('Gemini API Key eliminada.');
        await refreshAdmin();
      });
    }

    document.getElementById('platformConfigForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSavePlatformConfig');
      const newPin = document.getElementById('cfgMasterNewPin').value.trim();
      const newGemKey = (document.getElementById('cfgGeminiApiKey') && document.getElementById('cfgGeminiApiKey').value.trim()) || '';
      const gemModel = (document.getElementById('cfgGeminiModel') && document.getElementById('cfgGeminiModel').value) || 'gemini-3.5-flash-lite';
      const aiPrompt = (document.getElementById('cfgAiTicketPrompt') && document.getElementById('cfgAiTicketPrompt').value.trim()) || '';

      const payload = {
        creator_whatsapp: document.getElementById('cfgCreatorWhatsapp').value.trim(),
        gemini_model: gemModel,
        ia_boletas_prompt: aiPrompt
      };
      if (newGemKey) payload.gemini_api_key = newGemKey;
      if (newPin) payload.admin_pin = newPin;
      btn.disabled = true;
      try {
        const res = await window.PanamaAPI.updateConfig(adminAuth, payload);
        if (!res.ok) throw new Error(res.error || 'Error guardando plataforma');
        if (newPin) {
          if (!adminAuth.token) saveAdminSession(adminAuth.user, newPin, false);
          document.getElementById('cfgMasterNewPin').value = '';
        }
        if (document.getElementById('cfgGeminiApiKey')) {
          document.getElementById('cfgGeminiApiKey').value = '';
        }
        showToast(res.message || 'Ajustes de plataforma guardados.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    // Copias de seguridad y restauración (Super Admin)
    function renderBackupStatus(data) {
      const badgeEl = document.getElementById('backupTriggerStatusBadge');
      const lastEl = document.getElementById('backupLastInfo');
      const linkEl = document.getElementById('backupDriveFolderLink');
      const btnTrigger = document.getElementById('btnInstallBackupTrigger');
      if (badgeEl) {
        const active = Boolean(data && data.hasBackupTrigger);
        badgeEl.className = 'gemini-status-badge ' + (active ? 'gemini-status-ok' : 'gemini-status-off');
        badgeEl.textContent = active
          ? '✅ Respaldo diario activo (2:00 a. m.)'
          : '⏱️ Respaldo diario: pendiente de activar';
      }
      if (btnTrigger) {
        btnTrigger.textContent = (data && data.hasBackupTrigger)
          ? '🔄 Verificar respaldo diario (2:00 a. m.)'
          : '⏱️ Activar respaldo diario (2:00 a. m.)';
      }
      if (lastEl && data && data.lastBackupAt !== undefined) {
        lastEl.textContent = data.lastBackupAt
          ? ('Último respaldo: ' + data.lastBackupAt)
          : 'Último respaldo: sin registro aún';
      }
      if (linkEl && data && data.backupFolderUrl) {
        linkEl.href = data.backupFolderUrl;
        linkEl.style.display = 'inline-flex';
      }
      if (linkEl && data && data.folderUrl) {
        linkEl.href = data.folderUrl;
        linkEl.style.display = 'inline-flex';
      }
    }

    async function loadBackupsList() {
      if (!isMasterRole()) return;
      const selCamp = document.getElementById('backupCampaignSelect');
      const selFiles = document.getElementById('backupDriveFileSelect');
      if (!selFiles) return;
      const cid = selCamp ? selCamp.value : '';
      try {
        const res = await window.PanamaAPI.listBackups(adminAuth, cid);
        if (!res.ok) return;
        renderBackupStatus(res);
        const list = Array.isArray(res.campaignBackups) ? res.campaignBackups : [];
        if (list.length === 0) {
          selFiles.innerHTML = '<option value="">-- Sin respaldos en Drive para esta campaña aún --</option>';
        } else {
          selFiles.innerHTML = '<option value="">-- Selecciona un respaldo de Drive --</option>' +
            list.map((b) => '<option value="' + escapeHtml(b.fileId) + '">' + escapeHtml(b.created_at + ' · ' + b.name) + '</option>').join('');
        }
      } catch (e) {}
    }

    const backupCampSelect = document.getElementById('backupCampaignSelect');
    if (backupCampSelect) {
      backupCampSelect.addEventListener('change', () => loadBackupsList());
    }

    const btnRefreshBackups = document.getElementById('btnRefreshBackups');
    if (btnRefreshBackups) {
      btnRefreshBackups.addEventListener('click', async () => {
        await loadBackupsList();
        showToast('Lista de respaldos actualizada.');
      });
    }

    const btnInstallBackupTrigger = document.getElementById('btnInstallBackupTrigger');
    if (btnInstallBackupTrigger) {
      btnInstallBackupTrigger.addEventListener('click', async () => {
        const origTxt = btnInstallBackupTrigger.textContent;
        btnInstallBackupTrigger.disabled = true;
        btnInstallBackupTrigger.textContent = 'Configurando...';
        try {
          const res = await window.PanamaAPI.installBackupTrigger(adminAuth);
          if (!res.ok) throw new Error(res.error || 'No se pudo activar el respaldo automático.');
          renderBackupStatus({ hasBackupTrigger: true });
          showToast(res.message || 'Respaldo diario activado.');
        } catch (err) {
          showToast(err.message);
        } finally {
          btnInstallBackupTrigger.disabled = false;
          if (!btnInstallBackupTrigger.textContent.includes('Verificar')) {
            btnInstallBackupTrigger.textContent = origTxt;
          }
        }
      });
    }

    const btnRunBackupNow = document.getElementById('btnRunBackupNow');
    if (btnRunBackupNow) {
      btnRunBackupNow.addEventListener('click', async () => {
        const origTxt = btnRunBackupNow.textContent;
        btnRunBackupNow.disabled = true;
        btnRunBackupNow.textContent = 'Respaldando en Drive...';
        try {
          const res = await window.PanamaAPI.runBackupNow(adminAuth);
          if (!res.ok) throw new Error(res.error || 'No se pudo ejecutar el respaldo.');
          renderBackupStatus({
            hasBackupTrigger: true,
            lastBackupAt: res.timestamp || '',
            folderUrl: res.folderUrl || ''
          });
          showToast(res.message || 'Respaldo completado.');
          await loadBackupsList();
        } catch (err) {
          showToast(err.message);
        } finally {
          btnRunBackupNow.disabled = false;
          btnRunBackupNow.textContent = origTxt;
        }
      });
    }

    const btnDownloadCampaignBackup = document.getElementById('btnDownloadCampaignBackup');
    if (btnDownloadCampaignBackup) {
      btnDownloadCampaignBackup.addEventListener('click', async () => {
        const cid = (document.getElementById('backupCampaignSelect') && document.getElementById('backupCampaignSelect').value) || 'panama-uniajc-2027';
        const origTxt = btnDownloadCampaignBackup.textContent;
        btnDownloadCampaignBackup.disabled = true;
        btnDownloadCampaignBackup.textContent = 'Generando JSON...';
        try {
          const res = await window.PanamaAPI.exportCampaignBackup(adminAuth, { campaign_id: cid });
          if (!res.ok) throw new Error(res.error || 'Error exportando respaldo');
          const blob = new Blob([res.jsonText || '{}'], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = res.fileName || (cid + '_backup.json');
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast('Respaldo descargado: ' + a.download);
        } catch (err) {
          showToast(err.message);
        } finally {
          btnDownloadCampaignBackup.disabled = false;
          btnDownloadCampaignBackup.textContent = origTxt;
        }
      });
    }

    const btnRestoreBackup = document.getElementById('btnRestoreBackup');
    if (btnRestoreBackup) {
      btnRestoreBackup.addEventListener('click', async () => {
        const localInput = document.getElementById('backupLocalFileInput');
        const driveSel = document.getElementById('backupDriveFileSelect');
        const targetUidInput = document.getElementById('restoreTargetUserId');
        const localFile = localInput && localInput.files && localInput.files[0];
        const driveFileId = driveSel ? driveSel.value : '';
        const targetUid = targetUidInput ? targetUidInput.value.trim().toLowerCase() : '';

        if (!localFile && !driveFileId) {
          return showToast('Elige un respaldo de Google Drive o sube un archivo .json desde tu PC.');
        }

        const scopeLabel = targetUid
          ? ('únicamente el usuario "' + targetUid + '"')
          : 'TODA la campaña del respaldo';
        if (!confirm('Paso 1/2: ¿Seguro que deseas restaurar ' + scopeLabel + '? Se tomará antes una copia preventiva automática en Drive.')) return;
        if (!confirm('Paso 2/2: Confirmación final. Los datos actuales de ' + scopeLabel + ' serán reemplazados por los del respaldo. ¿Continuar?')) return;

        const origTxt = btnRestoreBackup.textContent;
        btnRestoreBackup.disabled = true;
        btnRestoreBackup.textContent = 'Restaurando...';
        try {
          const payload = {};
          if (targetUid) payload.target_user_id = targetUid;
          if (localFile) {
            payload.backupJson = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(new Error('No se pudo leer el archivo local.'));
              reader.readAsText(localFile, 'UTF-8');
            });
          } else {
            payload.fileId = driveFileId;
          }

          const res = await window.PanamaAPI.restoreCampaignBackup(adminAuth, payload);
          if (!res.ok) throw new Error(res.error || 'Error restaurando respaldo');
          if (localInput) localInput.value = '';
          if (targetUidInput) targetUidInput.value = '';
          showToast(res.message || 'Restauración completada.');
          await refreshAdmin();
        } catch (err) {
          showToast(err.message);
        } finally {
          btnRestoreBackup.disabled = false;
          btnRestoreBackup.textContent = origTxt;
        }
      });
    }

    // Cambiar contraseña de Profesor
    document.getElementById('profPasswordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSaveProfPin');
      const newPin = document.getElementById('cfgProfNewPin').value.trim();
      if (!newPin) return showToast('Ingresa una nueva contraseña.');
      btn.disabled = true;
      try {
        const res = await window.PanamaAPI.updateConfig(adminAuth, { admin_pin: newPin });
        if (!res.ok) throw new Error(res.error || 'Error cambiando contraseña');
        if (!adminAuth.token) saveAdminSession(adminAuth.user, newPin, false);
        document.getElementById('cfgProfNewPin').value = '';
        showToast('Contraseña actualizada correctamente.');
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initEvents();
    if (hasActiveAdminCredentials()) {
      if (isSessionIdleExpired()) {
        clearAdminSession();
        const errEl = document.getElementById('loginError');
        if (errEl) {
          errEl.textContent = '⏱️ Tu sesión anterior se cerró automáticamente por seguridad tras 15 minutos de inactividad. Inicia sesión nuevamente.';
          errEl.style.display = 'block';
        }
        return;
      }
      if (adminAuth.token) {
        await enterPanel();
        return;
      }
      const check = await window.PanamaAPI.adminLogin(adminAuth.user || 'admin', adminAuth.pin);
      if (check.ok) {
        saveAdminSession(check.user ? check.user.user_id : adminAuth.user, check.token || adminAuth.pin, Boolean(check.token));
        if (check.user) applyRoleUI(check.user);
        await enterPanel();
      } else {
        clearAdminSession();
      }
    }
  });
})();
