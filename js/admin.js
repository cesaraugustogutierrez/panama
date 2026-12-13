/**
 * Lógica del Panel de Administración (admin.html)
 */
(function () {
  let adminAuth = {
    user: sessionStorage.getItem('panama_admin_user') || '',
    pin: sessionStorage.getItem('panama_admin_pin') || ''
  };
  let currentUser = null;
  let hasSetInitialTab = false;
  let recentPasswords = {};
  let adminData = { tickets: [], donations: [], gallery: [], winners: [], users: [], campaigns: [], campaign: null, overview: [], masterPlans: [], config: {}, stats: {} };
  let currentWinnerPhotos = [];
  let currentPlans = [];

  function saveAdminSession(user, pin) {
    adminAuth = { user: String(user || 'cesar').trim().toLowerCase(), pin: String(pin || '') };
    sessionStorage.setItem('panama_admin_user', adminAuth.user);
    sessionStorage.setItem('panama_admin_pin', adminAuth.pin);
  }

  function clearAdminSession() {
    adminAuth = { user: '', pin: '' };
    currentUser = null;
    sessionStorage.removeItem('panama_admin_user');
    sessionStorage.removeItem('panama_admin_pin');
  }

  function isMasterRole() {
    return currentUser && currentUser.rol === 'master';
  }

  function isProfRole() {
    return currentUser && currentUser.rol === 'profesor';
  }

  function getPublicPageUrl(uid) {
    const publicBase = (window.PANAMA_CONFIG && window.PANAMA_CONFIG.PUBLIC_SITE_URL)
      ? window.PANAMA_CONFIG.PUBLIC_SITE_URL.replace(/\/+$/, '')
      : '';
    const viewBtn = document.getElementById('btnViewPublicPage');
    if (viewBtn && !viewBtn.dataset.baseHref) {
      viewBtn.dataset.baseHref = viewBtn.href || 'campana.html';
    }
    const base = publicBase
      ? (publicBase + '/')
      : ((viewBtn && viewBtn.dataset.baseHref) ? viewBtn.dataset.baseHref : 'campana.html');
    const id = String(uid || (currentUser && currentUser.user_id) || 'cesar').trim().toLowerCase() || 'cesar';
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'u=' + encodeURIComponent(id);
  }

  function getAdminShareUrl() {
    const publicBase = (window.PANAMA_CONFIG && window.PANAMA_CONFIG.PUBLIC_SITE_URL)
      ? window.PANAMA_CONFIG.PUBLIC_SITE_URL.replace(/\/+$/, '')
      : '';
    if (publicBase) return publicBase + '/admin.html';
    return window.location.href.split('?')[0];
  }

  function switchTab(tabId) {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabId);
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === tabId);
    });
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

  function renderFinance() {
    const s = adminData.stats || {};
    document.getElementById('finTotal').textContent = formatCOP(s.totalRecaudado);
    document.getElementById('finTotalSub').textContent =
      `Boletas: ${formatCOP(s.recaudadoBoletas)} · Aportes: ${formatCOP(s.recaudadoAportes)}`;
    document.getElementById('finEfectivo').textContent = formatCOP(s.recaudadoEfectivo);
    document.getElementById('finCuenta').textContent = formatCOP(s.recaudadoCuenta);
    document.getElementById('finPendiente').textContent = formatCOP(s.pendientePorCobrar);
    document.getElementById('finFalta').textContent = formatCOP(s.faltaMeta);
    document.getElementById('finBoletasSub').textContent =
      `${s.vendidas || 0} / ${s.totalBoletas || 0} vendidas (${s.porcentajeAvance || 0}%)`;
  }

  function renderTicketsTable() {
    const tbody = document.getElementById('adminTicketsBody');
    const filter = document.getElementById('adminTicketFilter').value;
    const q = document.getElementById('adminTicketSearch').value.trim().toLowerCase();
    const precioBase = Number(adminData.config.precio_boleta || 50000);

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
        const hay = `${t.numero} ${t.numero2 || ''} ${t.nombre} ${t.celular}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:26px;">No hay boletas para mostrar. Usa el formulario superior para cargar tus números.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.map((t) => {
      const precio = Number(t.precio || precioBase);
      const pagado = Number(t.monto_pagado || 0);
      const saldo = Math.max(0, precio - pagado);
      const modText = t.modalidad_pago
        ? `${t.modalidad_pago}${t.num_cuotas ? ' (' + t.num_cuotas + 'c)' : ''}`
        : '—';

      return `
        <tr>
          <td>
            <strong>${t.numero}</strong>
            ${t.numero2 ? `<div style="font-size:0.78rem;color:var(--text-muted);">${t.numero2}</div>` : ''}
          </td>
          <td><span class="badge badge-${t.estado}">${t.estado}</span></td>
          <td>
            <div><strong>${t.nombre || '—'}</strong></div>
            <div style="font-size:0.78rem;color:var(--text-muted);">${t.celular || ''}</div>
          </td>
          <td>${t.metodo_pago || '—'}</td>
          <td>${modText}</td>
          <td>
            <div style="font-weight:700;color:#15803D;">${formatCOP(pagado)}</div>
            ${saldo > 0 && t.estado !== 'disponible' ? `<div style="font-size:0.76rem;color:#B45309;">Falta: ${formatCOP(saldo)}</div>` : ''}
          </td>
          <td>${t.fecha_compromiso || '—'}</td>
          <td>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-ghost btn-sm btn-edit-ticket" data-num="${t.numero}">✏️ Editar</button>
              <button class="btn btn-danger btn-sm btn-del-ticket" data-num="${t.numero}">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderDonationsTable() {
    const tbody = document.getElementById('adminDonationsBody');
    const list = adminData.donations || [];
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:26px;">Aún no hay aportes voluntarios registrados.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((d) => `
      <tr>
        <td><code>${d.id}</code></td>
        <td>
          <div><strong>${d.nombre}</strong></div>
          <div style="font-size:0.78rem;color:var(--text-muted);">${d.celular || ''}</div>
        </td>
        <td>${d.categoria || 'Aporte Libre'}</td>
        <td><strong>${formatCOP(d.monto)}</strong></td>
        <td>${d.metodo_pago || 'Nequi'}</td>
        <td><span class="badge badge-${d.estado}">${d.estado}</span></td>
        <td style="max-width:180px;">${d.notas || '—'}</td>
        <td>
          <div style="display:flex;gap:6px;">
            ${d.estado !== 'confirmado' ? `<button class="btn btn-success btn-sm btn-confirm-don" data-id="${d.id}">✓</button>` : ''}
            <button class="btn btn-ghost btn-sm btn-edit-don" data-id="${d.id}">✏️</button>
            <button class="btn btn-danger btn-sm btn-del-don" data-id="${d.id}">🗑️</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function renderGalleryTable() {
    const tbody = document.getElementById('adminGalleryBody');
    if (!tbody) return;
    const list = adminData.gallery || [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:22px;">Aún no hay elementos en la galería.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map((g) => {
      const thumb = g.tipo === 'video'
        ? '<div style="width:72px;height:52px;border-radius:8px;background:#0F172A;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.3rem;">🎬</div>'
        : '<img src="' + g.url + '" alt="" style="width:72px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />';
      return '<tr>' +
        '<td>' + thumb + '</td>' +
        '<td><span class="badge ' + (g.tipo === 'video' ? 'badge-reservada' : 'badge-vendida') + '">' + g.tipo + '</span></td>' +
        '<td><div><strong>' + (g.titulo || 'Sin título') + '</strong></div><div style="font-size:0.78rem;color:var(--text-muted);">' + (g.descripcion || '') + '</div></td>' +
        '<td><button class="btn btn-danger btn-sm btn-del-gal" data-id="' + g.id + '">🗑️ Eliminar</button></td>' +
      '</tr>';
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
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:22px;">Aún no hay ganadores publicados. La sección pública permanece oculta hasta que publiques el primero.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map((w) => {
      const photos = Array.isArray(w.fotos) ? w.fotos : [];
      const thumb = photos.length > 0
        ? '<img src="' + escapeHtml(photos[0]) + '" alt="" style="width:72px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />'
        : '<div style="width:72px;height:52px;border-radius:8px;background:#FEF3C7;color:#92400E;display:flex;align-items:center;justify-content:center;font-size:1.3rem;">🏆</div>';
      return '<tr>' +
        '<td>' + thumb + '</td>' +
        '<td><div><strong>' + escapeHtml(w.nombre) + '</strong></div><div style="font-size:0.78rem;color:var(--text-muted);">' + (w.boleta ? 'Boleta #' + escapeHtml(w.boleta) : '—') + '</div></td>' +
        '<td><div><strong>' + escapeHtml(w.premio) + '</strong></div><div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(w.fecha_sorteo || '—') + ' · ' + escapeHtml(getCampaignLabel(w.campaign_id)) + '</div></td>' +
        '<td style="max-width:260px;"><div>' + escapeHtml(w.resena || '—') + '</div><div style="font-size:0.76rem;color:var(--uniajc-blue);font-weight:700;">' + photos.length + ' foto(s)</div></td>' +
        '<td><div style="display:flex;gap:6px;">' +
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

  function updateSponsorLogoPreview(url) {
    const img = document.getElementById('sponsorLogoPreview');
    const ph = document.getElementById('sponsorLogoPlaceholder');
    if (!img || !ph) return;
    if (url && url.trim()) {
      img.src = url.trim();
      img.style.display = 'block';
      ph.style.display = 'none';
    } else {
      img.src = '';
      img.style.display = 'none';
      ph.style.display = 'block';
    }
  }

  function parseRewardPlans(rawJson) {
    try {
      const parsed = JSON.parse(String(rawJson || '[]'));
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {}
    try {
      return JSON.parse(window.PANAMA_CONFIG.DEFAULTS.planes_aportes_json || '[]');
    } catch (e2) {
      return [];
    }
  }

  function syncDonationCategoryOptions() {
    const sel = document.getElementById('edCategoria');
    if (!sel) return;
    const prev = sel.value;
    let opts = currentPlans.map((p) => {
      const label = (p.titulo || 'Plan') + ' ($' + Number(p.monto || 0).toLocaleString('es-CO') + ')';
      return '<option value="' + escapeHtml(label) + '">' + escapeHtml(label) + '</option>';
    }).join('');
    opts += '<option value="Aporte Libre">Aporte Libre</option>';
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

  function syncPlanSyncUI() {
    const syncBox = document.getElementById('studentPlanSyncBox');
    const customSec = document.getElementById('customPlansSection');
    const previewEl = document.getElementById('syncedPlansPreview');
    const tog = document.getElementById('togSyncPlanesMaster');
    if (!syncBox || !customSec) return;

    if (isMasterRole() || isProfRole()) {
      syncBox.style.display = 'none';
      customSec.style.display = 'block';
      return;
    }

    syncBox.style.display = 'block';
    const synced = Boolean(tog && tog.checked);
    customSec.style.display = synced ? 'none' : 'block';

    if (previewEl) {
      const mPlans = Array.isArray(adminData.masterPlans) && adminData.masterPlans.length
        ? adminData.masterPlans
        : parseRewardPlans(window.PANAMA_CONFIG.DEFAULTS.planes_aportes_json);
      previewEl.innerHTML = mPlans.slice(0, 3).map((p) =>
        '<div class="synced-preview-item">' +
          '<div class="synced-preview-top"><span>' + escapeHtml(p.icono || '✨') + '</span><strong>' + escapeHtml(p.titulo || '') + '</strong></div>' +
          '<div class="synced-preview-amt">' + formatCOP(p.monto) + '</div>' +
          '<div class="synced-preview-desc">' + escapeHtml(p.descripcion || '') + '</div>' +
        '</div>'
      ).join('');
    }
  }

  function applyRoleUI(user) {
    currentUser = user || { user_id: 'cesar', nombre: 'Administrador', rol: 'master' };
    const isMaster = currentUser.rol === 'master';
    const isProf = currentUser.rol === 'profesor';
    const isStudent = !isMaster && !isProf;

    const badge = document.getElementById('adminUserBadge');
    if (badge) {
      const icon = isMaster ? '👑 ' : (isProf ? '👩‍🏫 ' : '🎓 ');
      badge.textContent = icon + (currentUser.nombre || currentUser.user_id);
    }

    const viewBtn = document.getElementById('btnViewPublicPage');
    if (viewBtn) viewBtn.href = getPublicPageUrl(isProf ? 'cesar' : currentUser.user_id);

    const copyBtn = document.getElementById('btnCopyPublicLink');
    if (copyBtn) copyBtn.style.display = isProf ? 'none' : 'inline-flex';

    const finGrid = document.getElementById('financeGrid');
    if (finGrid) finGrid.style.display = isProf ? 'none' : 'grid';

    const setDisplay = (id, show, disp) => {
      const el = document.getElementById(id);
      if (el) el.style.display = show ? (disp || '') : 'none';
    };

    setDisplay('tabBtnMaestro', isMaster || isProf);
    setDisplay('tabBtnBoletas', !isProf);
    setDisplay('tabBtnAportes', !isProf);
    setDisplay('tabBtnGanadores', isMaster);
    setDisplay('tabBtnGaleria', isMaster);
    setDisplay('tabBtnSecciones', !isProf);
    setDisplay('tabBtnConfig', !isProf);

    setDisplay('masterOverviewCard', isMaster || isProf, 'block');
    setDisplay('masterCampaignsCard', isMaster, 'block');
    setDisplay('masterUsersCard', isMaster, 'block');
    setDisplay('profCampaignBanner', isProf, 'block');
    setDisplay('studentLockedNotice', isStudent, 'block');
    setDisplay('planLimitBadge', isStudent, 'inline-flex');

    document.querySelectorAll('[data-master-only="true"]').forEach((el) => {
      el.style.display = isMaster ? '' : 'none';
    });

    const cfgNequi = document.getElementById('cfgNequi');
    const cfgBreb = document.getElementById('cfgBreb');
    if (cfgNequi) {
      cfgNequi.readOnly = isMaster;
      cfgNequi.style.background = isMaster ? '#F1F5F9' : '';
      cfgNequi.style.color = isMaster ? '#475569' : '';
      cfgNequi.style.cursor = isMaster ? 'not-allowed' : '';
    }
    if (cfgBreb) {
      cfgBreb.readOnly = isMaster;
      cfgBreb.style.background = isMaster ? '#F1F5F9' : '';
      cfgBreb.style.color = isMaster ? '#475569' : '';
      cfgBreb.style.cursor = isMaster ? 'not-allowed' : '';
    }

    if (!hasSetInitialTab) {
      hasSetInitialTab = true;
      switchTab((isMaster || isProf) ? 'tabMaestro' : 'tabBoletas');
    } else {
      const activeBtn = document.querySelector('.tab-btn.active');
      if (!activeBtn || activeBtn.style.display === 'none') {
        switchTab((isMaster || isProf) ? 'tabMaestro' : 'tabBoletas');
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

  function getCampaignShareUrl(cid) {
    const base = getPublicPageUrl('cesar');
    if (!cid || cid === 'panama-uniajc-2027') return base;
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'c=' + encodeURIComponent(cid);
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

    ['usrCampaign', 'winCampaign'].forEach((elId) => {
      const sel = document.getElementById(elId);
      if (!sel) return;
      const prev = sel.value || 'panama-uniajc-2027';
      sel.innerHTML = list.map((c) =>
        '<option value="' + escapeHtml(c.campaign_id) + '">' + escapeHtml(c.nombre) + (c.institucion ? ' · ' + escapeHtml(c.institucion) + '' : '') + '</option>'
      ).join('');
      if (Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
    });
  }

  function resetCampaignForm() {
    const form = document.getElementById('campaignForm');
    if (form) form.reset();
    document.getElementById('campEditMode').value = 'create';
    document.getElementById('campId').readOnly = false;
    document.getElementById('campId').style.background = '';
    document.getElementById('campEstado').value = 'activa';
    document.getElementById('campVisualMode').value = 'mapa';
    document.getElementById('campDiasGracia').value = '30';
    document.getElementById('campaignFormTitle').textContent = '🚀 Campañas y Vigencia (Multi-Universidad / Rifas)';
    document.getElementById('btnSaveCampaign').textContent = '💾 Crear campaña';
    document.getElementById('btnCancelCampaignEdit').style.display = 'none';
  }

  function renderMasterCampaignsTable() {
    const tbody = document.getElementById('masterCampaignsBody');
    if (!tbody) return;
    const list = Array.isArray(adminData.campaigns) ? adminData.campaigns : [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:20px;">No hay campañas creadas.</td></tr>';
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
      const modeBadge = c.visual_mode === 'rifa' ? '🎟️ Rifa' : '✈️ Mapa';
      const datesText = (c.fecha_inicio || 'Sin inicio') + ' → ' + (c.fecha_fin || 'Sin límite');
      const purgeNote = c.ultima_purga ? ('<div style="font-size:0.74rem;color:var(--text-muted);">Últ. purga: ' + escapeHtml(c.ultima_purga) + '</div>') : '';
      const campUrl = getCampaignShareUrl(c.campaign_id);

      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(c.campaign_id) + '</strong><div style="font-size:0.75rem;color:var(--text-muted);">' + modeBadge + '</div></td>' +
          '<td><strong>' + escapeHtml(c.nombre) + '</strong><div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(c.institucion || '—') + '</div></td>' +
          '<td><div style="font-size:0.82rem;">' + escapeHtml(datesText) + '</div><div style="font-size:0.74rem;color:var(--text-muted);">+' + Number(c.dias_gracia != null ? c.dias_gracia : 30) + ' días post-cierre</div></td>' +
          '<td>' + stBadge + purgeNote + '</td>' +
          '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<a href="' + escapeHtml(campUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Abrir campaña">🌎</a>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-edit-camp" data-id="' + escapeHtml(c.campaign_id) + '" title="Editar o reactivar campaña">✏️</button>' +
            '<button type="button" class="btn btn-danger btn-sm btn-purge-camp" data-id="' + escapeHtml(c.campaign_id) + '" title="Purgar estudiantes y bases de datos (conserva la campaña)">🧹</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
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

    const activeSellers = campaignScoped.filter((x) => x.activo && x.rol !== 'profesor');
    const totalBoletas = campaignScoped.reduce((acc, x) => acc + Number(x.totalBoletas || 0), 0);
    const totalVendidas = campaignScoped.reduce((acc, x) => acc + Number(x.vendidas || 0), 0);
    const avgPct = totalBoletas > 0 ? Math.round((totalVendidas / totalBoletas) * 100) : 0;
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

    let filtered = campaignScoped.filter((u) => {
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
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:24px;">No hay estudiantes que coincidan con el filtro.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((u) => {
      const pct = Math.min(100, Math.max(0, Number(u.porcentajeAvance || 0)));
      const fillCls = pct >= 70 ? 'ov-fill-high' : (pct >= 30 ? 'ov-fill-mid' : 'ov-fill-low');
      const roleLabel = u.rol === 'master' ? 'Maestro' : 'Estudiante';
      const roleCls = 'role-badge role-badge-' + escapeHtml(u.rol || 'estudiante');
      const statusHtml = u.activo
        ? '<span class="badge badge-vendida">Activo</span>'
        : '<span class="badge badge-disponible">Inactivo</span>';
      const pubUrl = getPublicPageUrl(u.user_id);
      const waDigits = String(u.whatsapp || '').replace(/\D/g, '');
      const waMsg = encodeURIComponent(
        'Hola ' + (u.nombre || u.user_id) + '! Te escribimos desde el seguimiento de Rifity. Llevas un ' + pct + '% de avance (' + (u.vendidas || 0) + ' de ' + (u.totalBoletas || 0) + ' boletas vendidas). ¿Cómo podemos apoyarte?'
      );
      const waBtn = waDigits
        ? '<a href="https://wa.me/' + escapeHtml(waDigits) + '?text=' + waMsg + '" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm">💬</a>'
        : '';

      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(u.nombre || u.user_id) + '</strong><div><span class="' + roleCls + '">' + roleLabel + '</span></div></td>' +
          '<td><code>?u=' + escapeHtml(u.user_id) + '</code></td>' +
          '<td><span class="badge-chip">' + escapeHtml(u.campaign_nombre || getCampaignLabel(u.campaign_id)) + '</span></td>' +
          '<td>' + Number(u.totalBoletas || 0) + '</td>' +
          '<td><strong style="color:#16A34A;">' + Number(u.vendidas || 0) + '</strong> / <span style="color:#D97706;">' + Number(u.reservadas || 0) + '</span></td>' +
          '<td>' +
            '<div class="ov-progress-wrap">' +
              '<div class="ov-progress-bar"><div class="ov-progress-fill ' + fillCls + '" style="width:' + pct + '%;"></div></div>' +
              '<span class="ov-progress-pct">' + pct + '%</span>' +
            '</div>' +
          '</td>' +
          '<td><strong>' + formatCOP(u.recaudadoTotal) + '</strong></td>' +
          '<td>' + statusHtml + '</td>' +
          '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<a href="' + escapeHtml(pubUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Abrir página del estudiante">🌎</a>' +
            waBtn +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderMasterUsersTable() {
    const tbody = document.getElementById('masterUsersBody');
    if (!tbody) return;
    const list = Array.isArray(adminData.users) ? adminData.users : [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:20px;">No hay usuarios registrados.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map((u) => {
      const roleCls = 'role-badge role-badge-' + escapeHtml(u.rol || 'estudiante');
      const roleLabel = u.rol === 'master' ? '👑 Maestro' : (u.rol === 'profesor' ? '👩‍🏫 Profesor' : '🎓 Estudiante');
      const statusHtml = u.activo === 'true'
        ? '<span class="badge badge-vendida">Activa</span>'
        : '<span class="badge badge-disponible">Inactiva</span>';
      const isMainMaster = u.user_id === 'cesar';
      const waDigits = String(u.whatsapp || '').replace(/\D/g, '');
      const knownPwd = recentPasswords[u.user_id] || '';
      const pubUrl = getPublicPageUrl(u.user_id);
      const waAccessBtn = waDigits
        ? '<button type="button" class="btn btn-success btn-sm btn-wa-user" data-id="' + escapeHtml(u.user_id) + '" title="Enviar credenciales por WhatsApp">' + (knownPwd ? '📲 WA' : '💬 WA') + '</button>'
        : '';

      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(u.user_id) + '</strong></td>' +
          '<td>' + escapeHtml(u.nombre || '') + '</td>' +
          '<td><span class="' + roleCls + '">' + roleLabel + '</span></td>' +
          '<td><span class="badge-chip">' + escapeHtml(getCampaignLabel(u.campaign_id)) + '</span></td>' +
          '<td>' + escapeHtml(u.whatsapp || '—') + '</td>' +
          '<td>' + statusHtml + '</td>' +
          '<td style="max-width:200px;">' + escapeHtml(u.notas || '—') + '</td>' +
          '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<a href="' + escapeHtml(pubUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Ver página">🌎</a>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-copy-usrlink" data-id="' + escapeHtml(u.user_id) + '" title="Copiar enlace público">🔗</button>' +
            waAccessBtn +
            '<button type="button" class="btn btn-ghost btn-sm btn-edit-user" data-id="' + escapeHtml(u.user_id) + '" title="Editar usuario / contraseña">✏️</button>' +
            (isMainMaster ? '' : '<button type="button" class="btn btn-danger btn-sm btn-del-user" data-id="' + escapeHtml(u.user_id) + '" title="Eliminar usuario">🗑️</button>') +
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
    const campSel = document.getElementById('usrCampaign');
    if (campSel && campSel.options.length > 0) campSel.value = 'panama-uniajc-2027';
    document.getElementById('userFormTitle').textContent = '👥 Crear / Administrar Usuarios (Estudiantes y Docentes)';
    document.getElementById('btnSaveUser').textContent = '💾 Crear usuario';
    document.getElementById('btnCancelUserEdit').style.display = 'none';
  }

  function renderPlansTable() {
    const tbody = document.getElementById('adminPlansBody');
    if (!tbody) return;
    if (currentPlans.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">No hay planes creados. Usa el formulario superior para crear uno.</td></tr>';
      return;
    }
    tbody.innerHTML = currentPlans.map((p) =>
      '<tr>' +
        '<td style="font-size:1.35rem;">' + escapeHtml(p.icono || '✨') + '</td>' +
        '<td><div><strong>' + escapeHtml(p.titulo || '') + '</strong></div>' +
          (p.badge ? '<div style="font-size:0.75rem;color:#B45309;font-weight:700;">' + escapeHtml(p.badge) + '</div>' : '') +
        '</td>' +
        '<td><strong>' + formatCOP(p.monto) + '</strong></td>' +
        '<td style="max-width:280px;">' + escapeHtml(p.descripcion || '') + '</td>' +
        '<td><div style="display:flex;gap:6px;">' +
          '<button type="button" class="btn btn-ghost btn-sm btn-edit-plan" data-id="' + escapeHtml(p.id) + '">✏️</button>' +
          '<button type="button" class="btn btn-danger btn-sm btn-del-plan" data-id="' + escapeHtml(p.id) + '">🗑️</button>' +
        '</div></td>' +
      '</tr>'
    ).join('');
    syncDonationCategoryOptions();
  }

  function resetPlanForm() {
    const form = document.getElementById('planForm');
    if (form) form.reset();
    document.getElementById('planId').value = '';
    document.getElementById('planIcono').value = '✨';
    document.getElementById('planFormTitle').textContent = '🎁 Crear / Editar Plan de Recompensa';
    document.getElementById('btnSavePlan').textContent = '💾 Guardar plan';
    document.getElementById('btnCancelPlanEdit').style.display = 'none';
  }

  function fillConfigForm() {
    const c = adminData.config || {};
    const d = window.PANAMA_CONFIG.DEFAULTS;
    const isMaster = isMasterRole();
    document.getElementById('cfgPrecio').value = c.precio_boleta || '50000';
    document.getElementById('bulkPrice').value = c.precio_boleta || '50000';
    document.getElementById('rangePrice').value = c.precio_boleta || '50000';
    document.getElementById('cfgMeta').value = c.meta_dinero || '5000000';
    var nequiVal = c.nequi_numero != null ? String(c.nequi_numero).trim() : '';
    var brebVal = c.breb_llave != null ? String(c.breb_llave).trim() : (isMaster ? '1116243119' : '');
    if (!isMaster && /^x[\sx]*$/i.test(nequiVal)) nequiVal = '';
    if (!isMaster && /^x[\sx]*$/i.test(brebVal)) brebVal = '';
    document.getElementById('cfgNequi').value = nequiVal;
    document.getElementById('cfgBreb').value = brebVal;
    document.getElementById('cfgNequiTitular').value = c.nequi_titular || '';
    document.getElementById('cfgWhatsapp').value = c.whatsapp_numero || '';
    document.getElementById('cfgSponsorName').value = c.sponsor_nombre || '';
    document.getElementById('cfgSponsorLogoUrl').value = c.sponsor_logo_url || '';
    document.getElementById('cfgSponsorWeb').value = c.sponsor_web_url || '';
    updateSponsorLogoPreview(c.sponsor_logo_url || '');

    document.getElementById('cfgHeroTitle').value = c.titulo_hero || d.titulo_hero;
    document.getElementById('cfgHeroSub').value = c.subtitulo_hero || d.subtitulo_hero;
    document.getElementById('cfgSorteo').value = c.info_sorteo || d.info_sorteo;

    document.getElementById('cfgAportesTitulo').value = c.aportes_titulo || d.aportes_titulo;
    document.getElementById('cfgAportesSubtitulo').value = c.aportes_subtitulo || d.aportes_subtitulo;
    document.getElementById('cfgPatBadge').value = c.patrocinador_badge || d.patrocinador_badge;
    document.getElementById('cfgPatTitulo').value = c.patrocinador_titulo || d.patrocinador_titulo;
    document.getElementById('cfgPatSubtitulo').value = c.patrocinador_subtitulo || d.patrocinador_subtitulo;
    document.getElementById('cfgPatDesc').value = c.patrocinador_descripcion || d.patrocinador_descripcion;
    document.getElementById('cfgPatBeneficios').value = c.patrocinador_beneficios || d.patrocinador_beneficios;

    document.getElementById('cfgHistoriaTag').value = c.historia_tag || d.historia_tag || '¿Quién soy?';
    document.getElementById('cfgCoupleNames').value = c.nombres_pareja || d.nombres_pareja;
    document.getElementById('cfgCoupleCareer').value = c.carrera_pareja || d.carrera_pareja;
    document.getElementById('cfgCouplePhotoCaption').value = c.foto_pareja_caption || d.foto_pareja_caption;
    document.getElementById('cfgCarruselTitulo').value = c.carrusel_titulo || d.carrusel_titulo;
    document.getElementById('cfgHistoriaMeta1').value = c.historia_meta1 || d.historia_meta1;
    document.getElementById('cfgHistoriaTitulo1').value = c.historia_titulo1 || d.historia_titulo1;
    document.getElementById('cfgCoupleStory').value = c.historia_pareja || d.historia_pareja;
    document.getElementById('cfgHistoriaMeta2').value = c.historia_meta2 || d.historia_meta2;
    document.getElementById('cfgHistoriaTitulo2').value = c.historia_titulo2 || d.historia_titulo2;
    document.getElementById('cfgTripMeaning').value = c.significado_viaje || d.significado_viaje;

    document.getElementById('cfgMisionTag').value = c.mision_tag || d.mision_tag;
    document.getElementById('cfgMisionTitulo').value = c.mision_titulo || d.mision_titulo;
    document.getElementById('cfgMisionDesc').value = c.mision_descripcion || d.mision_descripcion;
    document.getElementById('cfgMisionFecha').value = c.mision_fecha || d.mision_fecha;
    document.getElementById('cfgMisionDirigido').value = c.mision_dirigido || d.mision_dirigido;
    document.getElementById('cfgMisionDuracion').value = c.mision_duracion || d.mision_duracion;
    document.getElementById('cfgMisionEnfoque').value = c.mision_enfoque || d.mision_enfoque;

    document.getElementById('cfgTermsTitulo').value = c.terminos_titulo || d.terminos_titulo;
    document.getElementById('cfgTermsSubtitulo').value = c.terminos_subtitulo || d.terminos_subtitulo;
    document.getElementById('cfgTermsPremios').value = c.terminos_premios || d.terminos_premios;
    document.getElementById('cfgTermsSorteos').value = c.terminos_sorteos || d.terminos_sorteos;
    document.getElementById('cfgTermsReclamo').value = c.terminos_reclamo || d.terminos_reclamo;
    document.getElementById('cfgTermsGenerales').value = c.terminos_generales || d.terminos_generales;

    // Visibilidad de secciones
    document.getElementById('togSecBoletas').checked = c.sec_boletas !== 'false';
    document.getElementById('togSecGanadores').checked = c.sec_ganadores !== 'false';
    document.getElementById('togSecAportes').checked = c.sec_aportes !== 'false';
    document.getElementById('togSecPatrocinador').checked = c.sec_patrocinador_plan !== 'false';
    document.getElementById('togSecHistoria').checked = c.sec_historia !== 'false';
    document.getElementById('togSecCarrusel').checked = c.sec_carrusel !== 'false';
    document.getElementById('togSecMision').checked = c.sec_mision !== 'false';
    document.getElementById('togSecTerminos').checked = c.sec_terminos !== 'false';
    document.getElementById('togModoDemoMapa').checked = c.modo_demo_mapa !== 'false';

    // Imágenes de los 3 estados del mapa + fotos principales
    const defaultMapImg = isMaster
      ? window.PANAMA_CONFIG.DEFAULT_COLOMBIA_IMAGE
      : (window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE);
    const defaultPlaneImg = isMaster
      ? window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE
      : (window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE);
    const defaultPanamaImg = isMaster
      ? window.PANAMA_CONFIG.DEFAULT_PANAMA_IMAGE
      : (window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE);

    document.getElementById('cfgColombiaUrl').value = c.colombia_imagen_url || '';
    document.getElementById('colombiaPreviewImg').src = c.colombia_imagen_url || defaultMapImg;
    document.getElementById('cfgPlaneUrl').value = c.avion_imagen_url || '';
    document.getElementById('planePreviewImg').src = c.avion_imagen_url || defaultPlaneImg;
    document.getElementById('cfgPanamaUrl').value = c.panama_imagen_url || '';
    document.getElementById('panamaPreviewImg').src = c.panama_imagen_url || defaultPanamaImg;

    document.getElementById('cfgCouplePhotoUrl').value = c.foto_pareja_url || '';
    document.getElementById('couplePhotoPreview').src = c.foto_pareja_url || (
      isMaster
        ? (window.PANAMA_CONFIG.DEFAULT_COUPLE_PHOTO || window.PANAMA_COUPLE_PHOTO || 'img/cesar-nathaly-caribe.jpg')
        : (window.PANAMA_CONFIG.DEFAULT_USER_PHOTO_PLACEHOLDER || 'img/tu-foto-aqui.svg')
    );
    document.getElementById('cfgMissionImageUrl').value = c.mision_imagen_url || '';
    document.getElementById('missionPosterPreview').src = c.mision_imagen_url || window.PANAMA_CONFIG.DEFAULT_MISSION_POSTER || window.PANAMA_POSTER_DATA || 'img/mision-panama-uniajc.jpg';

    const togSync = document.getElementById('togSyncPlanesMaster');
    if (togSync) togSync.checked = c.sync_planes_master !== 'false';

    currentPlans = parseRewardPlans(c.planes_aportes_json);
    renderPlansTable();
    syncPlanSyncUI();
  }

  async function refreshAdmin() {
    try {
      const res = await window.PanamaAPI.getAdminData(adminAuth);
      if (!res.ok) throw new Error(res.error || 'No autorizado');
      adminData = res;
      const activeUser = res.currentUser || res.user;
      if (activeUser) applyRoleUI(activeUser);
      document.getElementById('demoBanner').style.display = window.PanamaAPI.isDemoMode() ? 'block' : 'none';

      if (isProfRole()) {
        const profBanner = document.getElementById('profCampaignBanner');
        if (profBanner) {
          const c = res.campaign || {};
          profBanner.innerHTML = '👩‍🏫 <strong>Campaña asignada:</strong> ' +
            escapeHtml(c.nombre || getCampaignLabel(activeUser && activeUser.campaign_id)) +
            (c.institucion ? (' (' + escapeHtml(c.institucion) + ')') : '') +
            (c.fecha_fin ? (' · Cierre programado: <strong>' + escapeHtml(c.fecha_fin) + '</strong>') : '') +
            ' · Estás viendo únicamente los vendedores de esta campaña en modo lectura.';
          profBanner.style.display = 'block';
        }
      }

      if (isMasterRole()) {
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
      }

      if (isMasterRole() || isProfRole()) {
        renderMasterOverview();
      }
      if (!isProfRole()) {
        renderFinance();
        renderTicketsTable();
        renderDonationsTable();
        renderGalleryTable();
        renderWinnersTable();
        fillConfigForm();
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function enterPanel() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('adminApp').style.display = 'block';
    await refreshAdmin();
  }

  /**
   * Normaliza cualquier imagen subida a un PNG cuadrado de 1000x1000 px
   * manteniendo la relación de aspecto centrada y transparencia.
   */
  function normalizeImageTo1000(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Error leyendo archivo'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagen no válida'));
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 1000;
          canvas.height = 1000;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, 1000, 1000);
          const scale = Math.min(1000 / img.width, 1000 / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, (1000 - dw) / 2, (1000 - dh) / 2, dw, dh);
          resolve(canvas.toDataURL('image/png'));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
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
        saveAdminSession(res.user ? res.user.user_id : user, pin);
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
      const url = getPublicPageUrl(currentUser && currentUser.user_id);
      try {
        await navigator.clipboard.writeText(url);
        showToast('Enlace copiado: ' + url);
      } catch {
        showToast('Tu enlace: ' + url);
      }
    });

    document.getElementById('btnRefreshAdmin').addEventListener('click', refreshAdmin);

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
      });
    });

    // Tablero Maestro / Profesor (filtros y orden)
    ['ovCampaignFilter', 'ovFilter', 'ovSort', 'ovSearch'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id === 'ovSearch' ? 'input' : 'change', renderMasterOverview);
    });

    // Campañas Multi-Universidad / Rifas (solo Maestro)
    function bindCampAssetUpload(fileId, btnId, urlInputId, assetKey, isLogo) {
      const btn = document.getElementById(btnId);
      const fileEl = document.getElementById(fileId);
      const urlEl = document.getElementById(urlInputId);
      if (!btn || !fileEl || !urlEl) return;
      btn.addEventListener('click', async () => {
        const file = fileEl.files[0];
        if (!file) return showToast('Primero selecciona una imagen.');
        const cid = document.getElementById('campId').value.trim().toLowerCase();
        const orig = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Subiendo...';
        try {
          const base64Data = isLogo ? await compressSponsorLogo(file) : await compressPhotoForGallery(file);
          const res = await window.PanamaAPI.uploadCampaignAsset(adminAuth, {
            campaign_id: cid,
            assetKey,
            base64Data,
            mimeType: isLogo ? 'image/png' : 'image/jpeg',
            fileName: (cid || 'campana') + '-' + assetKey + '-' + Date.now() + (isLogo ? '.png' : '.jpg')
          });
          if (!res.ok) throw new Error(res.error || 'Error subiendo imagen');
          urlEl.value = res.url || '';
          fileEl.value = '';
          showToast('Imagen subida a la plantilla de campaña.');
        } catch (err) {
          showToast(err.message);
        } finally {
          btn.disabled = false;
          btn.textContent = orig;
        }
      });
    }

    bindCampAssetUpload('campBannerFile', 'btnUploadCampBanner', 'campBannerUrl', 'banner_imagen_url', false);
    bindCampAssetUpload('campMisionImgFile', 'btnUploadCampMisionImg', 'campMisionImgUrl', 'mision_imagen_url', false);
    bindCampAssetUpload('campSponsorLogoFile', 'btnUploadCampSponsorLogo', 'campSponsorLogoUrl', 'sponsor_logo_url', true);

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

      const campConfig = {};
      const setIfVal = (key, elId) => {
        const el = document.getElementById(elId);
        if (el && el.value.trim()) campConfig[key] = el.value.trim();
      };
      setIfVal('precio_boleta', 'campPrecio');
      setIfVal('info_sorteo', 'campInfoSorteo');
      setIfVal('sponsor_nombre', 'campSponsorName');
      setIfVal('sponsor_logo_url', 'campSponsorLogoUrl');
      setIfVal('sponsor_web_url', 'campSponsorWeb');
      setIfVal('mision_imagen_url', 'campMisionImgUrl');
      setIfVal('mision_tag', 'campMisionTag');
      setIfVal('mision_titulo', 'campMisionTitulo');
      setIfVal('mision_descripcion', 'campMisionDesc');
      setIfVal('mision_fecha', 'campMisionFecha');
      setIfVal('mision_dirigido', 'campMisionDirigido');
      setIfVal('mision_duracion', 'campMisionDuracion');
      setIfVal('mision_enfoque', 'campMisionEnfoque');
      setIfVal('terminos_premios', 'campTermsPremios');
      setIfVal('terminos_sorteos', 'campTermsSorteos');
      setIfVal('terminos_reclamo', 'campTermsReclamo');
      setIfVal('terminos_generales', 'campTermsGenerales');

      const campPlans = [];
      [1, 2, 3].forEach((n) => {
        const tit = document.getElementById('campPlan' + n + 'Title').value.trim();
        const amt = Number(document.getElementById('campPlan' + n + 'Amount').value || 0);
        if (tit && amt > 0) {
          campPlans.push({
            id: 'cplan-' + n,
            icono: document.getElementById('campPlan' + n + 'Icon').value.trim() || '✨',
            titulo: tit,
            monto: amt,
            descripcion: document.getElementById('campPlan' + n + 'Desc').value.trim(),
            destacado: n === 3,
            badge: n === 3 ? '⭐ Destacado' : ''
          });
        }
      });
      if (campPlans.length > 0) {
        campConfig.planes_aportes_json = JSON.stringify(campPlans);
      }

      const payload = {
        campaign_id: cid,
        nombre,
        institucion: document.getElementById('campInstitucion').value.trim(),
        estado: document.getElementById('campEstado').value,
        visual_mode: document.getElementById('campVisualMode').value,
        dias_gracia: Number(document.getElementById('campDiasGracia').value || 30),
        fecha_inicio: document.getElementById('campFechaInicio').value,
        fecha_fin: document.getElementById('campFechaFin').value,
        ruta_titulo: document.getElementById('campRutaTitulo').value.trim(),
        hero_pill: document.getElementById('campHeroPill').value.trim(),
        banner_imagen_url: document.getElementById('campBannerUrl').value.trim(),
        config: campConfig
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
      const editBtn = e.target.closest('.btn-edit-camp');
      if (editBtn) {
        const c = (adminData.campaigns || []).find((x) => x.campaign_id === editBtn.dataset.id);
        if (!c) return;
        const cfgO = c.config || {};
        document.getElementById('campEditMode').value = 'edit';
        document.getElementById('campId').value = c.campaign_id;
        document.getElementById('campId').readOnly = true;
        document.getElementById('campId').style.background = '#F1F5F9';
        document.getElementById('campNombre').value = c.nombre || '';
        document.getElementById('campInstitucion').value = c.institucion || '';
        document.getElementById('campEstado').value = c.estado || 'activa';
        document.getElementById('campVisualMode').value = c.visual_mode || 'mapa';
        document.getElementById('campDiasGracia').value = c.dias_gracia != null ? c.dias_gracia : 30;
        document.getElementById('campFechaInicio').value = c.fecha_inicio || '';
        document.getElementById('campFechaFin').value = c.fecha_fin || '';
        document.getElementById('campRutaTitulo').value = c.ruta_titulo || '';
        document.getElementById('campHeroPill').value = c.hero_pill || '';
        document.getElementById('campBannerUrl').value = c.banner_imagen_url || '';
        document.getElementById('campPrecio').value = cfgO.precio_boleta || '';
        document.getElementById('campInfoSorteo').value = cfgO.info_sorteo || '';
        document.getElementById('campSponsorName').value = cfgO.sponsor_nombre || '';
        document.getElementById('campSponsorLogoUrl').value = cfgO.sponsor_logo_url || '';
        document.getElementById('campSponsorWeb').value = cfgO.sponsor_web_url || '';
        document.getElementById('campMisionImgUrl').value = cfgO.mision_imagen_url || '';
        document.getElementById('campMisionTag').value = cfgO.mision_tag || '';
        document.getElementById('campMisionTitulo').value = cfgO.mision_titulo || '';
        document.getElementById('campMisionDesc').value = cfgO.mision_descripcion || '';
        document.getElementById('campMisionFecha').value = cfgO.mision_fecha || '';
        document.getElementById('campMisionDirigido').value = cfgO.mision_dirigido || '';
        document.getElementById('campMisionDuracion').value = cfgO.mision_duracion || '';
        document.getElementById('campMisionEnfoque').value = cfgO.mision_enfoque || '';
        document.getElementById('campTermsPremios').value = cfgO.terminos_premios || '';
        document.getElementById('campTermsSorteos').value = cfgO.terminos_sorteos || '';
        document.getElementById('campTermsReclamo').value = cfgO.terminos_reclamo || '';
        document.getElementById('campTermsGenerales').value = cfgO.terminos_generales || '';

        let parsedCPlans = [];
        try { parsedCPlans = JSON.parse(cfgO.planes_aportes_json || '[]'); } catch (eCp) { parsedCPlans = []; }
        [1, 2, 3].forEach((n, idx) => {
          const p = parsedCPlans[idx] || {};
          document.getElementById('campPlan' + n + 'Icon').value = p.icono || '';
          document.getElementById('campPlan' + n + 'Title').value = p.titulo || '';
          document.getElementById('campPlan' + n + 'Amount').value = p.monto || '';
          document.getElementById('campPlan' + n + 'Desc').value = p.descripcion || '';
        });

        document.getElementById('campaignFormTitle').textContent = '✏️ Editando / Reactivando campaña: ' + c.campaign_id;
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
        const msg = '¿PURGAR vendedores de "' + label + '"?\n\n' +
          'Esto eliminará únicamente los ESTUDIANTES/VENDEDORES de esta campaña junto con sus boletas, aportes y ganadores.\n' +
          'La campaña y los profesores SE CONSERVAN (la campaña quedará Archivada lista para reactivar en el futuro).';
        if (!confirm(msg)) return;
        const res = await window.PanamaAPI.purgeCampaignData(adminAuth, cid);
        if (!res.ok) return showToast(res.error || 'No se pudo purgar la campaña');
        showToast(res.message || 'Purga ejecutada.');
        await refreshAdmin();
      }
    });

    // Gestión de Usuarios (solo Maestro)
    document.getElementById('btnGenPassword').addEventListener('click', () => {
      const code = 'RFT-' + Math.floor(1000 + Math.random() * 9000);
      document.getElementById('usrPassword').value = code;
    });

    document.getElementById('btnCancelUserEdit').addEventListener('click', resetUserForm);

    document.getElementById('userForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const mode = document.getElementById('usrEditMode').value;
      const userId = document.getElementById('usrId').value.trim().toLowerCase();
      const nombre = document.getElementById('usrNombre').value.trim();
      const rol = document.getElementById('usrRol').value;
      const password = document.getElementById('usrPassword').value.trim();
      const whatsapp = document.getElementById('usrWhatsapp').value.trim();
      const activo = document.getElementById('usrActivo').value;
      const notas = document.getElementById('usrNotas').value.trim();
      const campaignId = document.getElementById('usrCampaign').value || 'panama-uniajc-2027';
      const btn = document.getElementById('btnSaveUser');

      if (!userId || !nombre) return showToast('Ingresa usuario y nombre.');
      if (mode === 'create' && !password) return showToast('Ingresa o genera una contraseña para el nuevo usuario.');

      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const payload = { user_id: userId, nombre, rol, whatsapp, activo, notas, campaign_id: campaignId };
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
        const pwd = recentPasswords[u.user_id];
        const msg = u.rol === 'profesor'
          ? ('Hola ' + (u.nombre || '') + '! Aquí está tu acceso al Tablero de Seguimiento Rifity:\n' +
             'Panel Admin: ' + adminUrl + '\n' +
             'Usuario: ' + u.user_id + '\n' +
             (pwd ? ('Contraseña: ' + pwd + '\n') : ''))
          : ('Hola ' + (u.nombre || '') + '! Ya está lista tu página en Rifity:\n' +
             'Tu página pública para vender: ' + pubUrl + '\n' +
             'Tu panel para administrar: ' + adminUrl + '\n' +
             'Usuario: ' + u.user_id + '\n' +
             (pwd ? ('Contraseña: ' + pwd + '\n') : ''));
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
        document.getElementById('usrRol').value = u.rol || 'estudiante';
        document.getElementById('usrPassword').value = '';
        document.getElementById('usrWhatsapp').value = u.whatsapp || '';
        document.getElementById('usrActivo').value = u.activo === 'false' ? 'false' : 'true';
        document.getElementById('usrCampaign').value = u.campaign_id || 'panama-uniajc-2027';
        document.getElementById('usrNotas').value = u.notas || '';
        document.getElementById('userFormTitle').textContent = '✏️ Editando usuario: ' + u.user_id + ' (deja contraseña vacía para no cambiarla)';
        document.getElementById('btnSaveUser').textContent = '💾 Actualizar usuario';
        document.getElementById('btnCancelUserEdit').style.display = 'inline-flex';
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

    // Cerrar modales
    document.querySelectorAll('[data-close]').forEach((b) => {
      b.addEventListener('click', () => closeModal(b.dataset.close));
    });

    // Agregar lista de boletas (acepta pares "1428 / 6791" uno por línea o separados por coma)
    document.getElementById('addListForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = document.getElementById('bulkNumbers').value;
      const numeros = raw.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
      if (numeros.length === 0) return showToast('Ingresa al menos una boleta.');
      const precio = Number(document.getElementById('bulkPrice').value || 50000);

      const res = await window.PanamaAPI.addTickets(adminAuth, numeros, precio);
      if (!res.ok) return showToast(res.error || 'Error agregando boletas');
      document.getElementById('bulkNumbers').value = '';
      showToast(`Se agregaron ${res.added} boletas (${res.skipped} ya existían).`);
      await refreshAdmin();
    });

    // Borrar todas las boletas (para limpiar muestras antes de cargar las reales)
    document.getElementById('btnClearAllTickets').addEventListener('click', async () => {
      if (!confirm('¿Seguro que deseas borrar TODAS las boletas actuales (por ejemplo, las de muestra) para cargar los números reales?')) return;
      const res = await window.PanamaAPI.clearAllTickets(adminAuth);
      if (!res.ok) return showToast(res.error || 'No se pudieron borrar');
      showToast(res.message || 'Boletas eliminadas.');
      await refreshAdmin();
    });

    // Generar rango de boletas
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
      showToast(`Rango creado: ${res.added} boletas nuevas (${res.skipped} omitidas).`);
      await refreshAdmin();
    });

    // Filtros tabla boletas
    document.getElementById('adminTicketFilter').addEventListener('change', renderTicketsTable);
    document.getElementById('adminTicketSearch').addEventListener('input', renderTicketsTable);

    // Acciones tabla boletas
    document.getElementById('adminTicketsBody').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.btn-edit-ticket');
      if (editBtn) {
        const t = adminData.tickets.find((x) => x.numero === editBtn.dataset.num);
        if (!t) return;
        document.getElementById('editTicketTitle').textContent = t.numero2 ? `${t.numero} / ${t.numero2}` : t.numero;
        document.getElementById('etNumero').value = t.numero;
        document.getElementById('etNumero2').value = t.numero2 || '';
        document.getElementById('etEstado').value = t.estado || 'disponible';
        document.getElementById('etPrecio').value = t.precio || adminData.config.precio_boleta || 50000;
        document.getElementById('etNombre').value = t.nombre || '';
        document.getElementById('etCelular').value = t.celular || '';
        document.getElementById('etMetodo').value = t.metodo_pago || '';
        document.getElementById('etModalidad').value = t.modalidad_pago || '';
        document.getElementById('etCuotas').value = t.num_cuotas || '';
        document.getElementById('etPagado').value = t.monto_pagado || 0;
        document.getElementById('etFechaCompromiso').value = t.fecha_compromiso || '';
        document.getElementById('etFechaPago').value = t.fecha_pago || '';
        document.getElementById('etNotas').value = t.notas || '';
        openModal('editTicketModal');
        return;
      }

      const delBtn = e.target.closest('.btn-del-ticket');
      if (delBtn) {
        if (!confirm(`¿Eliminar la boleta #${delBtn.dataset.num}?`)) return;
        const res = await window.PanamaAPI.deleteTicket(adminAuth, delBtn.dataset.num);
        if (res.ok) { showToast('Boleta eliminada.'); await refreshAdmin(); }
      }
    });

    // Botón rápido pagada 100%
    document.getElementById('btnMarkFullPaid').addEventListener('click', () => {
      document.getElementById('etEstado').value = 'vendida';
      document.getElementById('etPagado').value = document.getElementById('etPrecio').value;
      if (!document.getElementById('etFechaPago').value) {
        document.getElementById('etFechaPago').value = new Date().toISOString().slice(0, 10);
      }
    });

    // Liberar boleta a disponible
    document.getElementById('btnClearBuyer').addEventListener('click', async () => {
      const numero = document.getElementById('etNumero').value;
      if (!confirm(`¿Liberar la boleta #${numero} y borrar los datos del comprador?`)) return;
      const res = await window.PanamaAPI.updateTicket(adminAuth, { numero, estado: 'disponible', clearBuyer: true });
      if (res.ok) {
        closeModal('editTicketModal');
        showToast(`Boleta #${numero} liberada.`);
        await refreshAdmin();
      }
    });

    // Guardar edición de boleta
    document.getElementById('editTicketForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        numero: document.getElementById('etNumero').value,
        numero2: document.getElementById('etNumero2').value.trim(),
        estado: document.getElementById('etEstado').value,
        precio: Number(document.getElementById('etPrecio').value || 0),
        nombre: document.getElementById('etNombre').value.trim(),
        celular: document.getElementById('etCelular').value.trim(),
        metodo_pago: document.getElementById('etMetodo').value,
        modalidad_pago: document.getElementById('etModalidad').value,
        num_cuotas: document.getElementById('etCuotas').value,
        monto_pagado: Number(document.getElementById('etPagado').value || 0),
        fecha_compromiso: document.getElementById('etFechaCompromiso').value,
        fecha_pago: document.getElementById('etFechaPago').value,
        notas: document.getElementById('etNotas').value.trim()
      };
      const res = await window.PanamaAPI.updateTicket(adminAuth, payload);
      if (!res.ok) return showToast(res.error || 'Error guardando boleta');
      closeModal('editTicketModal');
      showToast(`Boleta #${payload.numero} actualizada.`);
      await refreshAdmin();
    });

    // Aportes: nuevo / editar / confirmar / eliminar
    document.getElementById('btnNewDonation').addEventListener('click', () => {
      document.getElementById('editDonationForm').reset();
      document.getElementById('edId').value = '';
      document.getElementById('edEstado').value = 'confirmado';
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

    // Galería Costa Caribe 2.0: agregar foto/video y eliminar
    document.getElementById('addGalleryForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnAddGallery');
      const tipo = document.getElementById('galTipo').value;
      const titulo = document.getElementById('galTitulo').value.trim();
      const descripcion = document.getElementById('galDesc').value.trim();
      const url = document.getElementById('galUrl').value.trim();
      const file = document.getElementById('galFile').files[0];

      if (!file && !url) return showToast('Sube una foto o pega una URL de foto/video.');

      btn.disabled = true;
      btn.textContent = 'Subiendo...';
      try {
        const payload = { tipo, titulo, descripcion, url };
        if (file && tipo === 'foto') {
          payload.base64Data = await compressPhotoForGallery(file);
          payload.mimeType = 'image/jpeg';
          payload.fileName = 'caribe-' + Date.now() + '.jpg';
        }
        const res = await window.PanamaAPI.addGalleryItem(adminAuth, payload);
        if (!res.ok) throw new Error(res.error || 'Error agregando a la galería');
        document.getElementById('addGalleryForm').reset();
        showToast('¡Agregado al slider de Costa Caribe 2.0!');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '➕ Agregar al slider';
      }
    });

    document.getElementById('adminGalleryBody').addEventListener('click', async (e) => {
      const delBtn = e.target.closest('.btn-del-gal');
      if (!delBtn) return;
      if (!confirm('¿Eliminar este elemento del slider?')) return;
      const res = await window.PanamaAPI.deleteGalleryItem(adminAuth, delBtn.dataset.id);
      if (res.ok) { showToast('Elemento eliminado.'); await refreshAdmin(); }
    });

    // Ganadores: subir múltiples fotos, agregar URL, guardar, editar, eliminar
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
      const payload = {
        id: document.getElementById('winId').value.trim(),
        nombre: document.getElementById('winNombre').value.trim(),
        premio: document.getElementById('winPremio').value.trim(),
        boleta: document.getElementById('winBoleta').value.trim(),
        fecha_sorteo: document.getElementById('winFecha').value,
        campaign_id: document.getElementById('winCampaign').value || 'panama-uniajc-2027',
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

    // Subir logo del patrocinador oficial
    document.getElementById('sponsorLogoFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const previewData = await compressSponsorLogo(file);
        updateSponsorLogoPreview(previewData);
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('btnUploadSponsorLogo').addEventListener('click', async () => {
      const file = document.getElementById('sponsorLogoFile').files[0];
      const btn = document.getElementById('btnUploadSponsorLogo');
      if (!file) return showToast('Primero selecciona el archivo del logo.');

      btn.disabled = true;
      btn.textContent = 'Subiendo logo...';
      try {
        const base64Data = await compressSponsorLogo(file);
        const res = await window.PanamaAPI.uploadSponsorLogo(adminAuth, {
          base64Data,
          mimeType: 'image/png',
          fileName: 'patrocinador-logo-' + Date.now() + '.png'
        });
        if (!res.ok) throw new Error(res.error || 'Error subiendo logo');
        document.getElementById('cfgSponsorLogoUrl').value = res.url || '';
        updateSponsorLogoPreview(res.url || base64Data);
        document.getElementById('sponsorLogoFile').value = '';
        showToast('¡Logo del patrocinador publicado en boletas!');
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '⬆️ Subir y publicar logo';
      }
    });

    document.getElementById('btnClearSponsorLogo').addEventListener('click', async () => {
      const res = await window.PanamaAPI.updateConfig(adminAuth, { sponsor_logo_url: '' });
      if (res.ok) {
        document.getElementById('cfgSponsorLogoUrl').value = '';
        document.getElementById('sponsorLogoFile').value = '';
        updateSponsorLogoPreview('');
        showToast('Logo del patrocinador retirado.');
      }
    });

    // Sincronización de planes de estudiante con el Maestro
    const togSyncPlanes = document.getElementById('togSyncPlanesMaster');
    if (togSyncPlanes) {
      togSyncPlanes.addEventListener('change', syncPlanSyncUI);
    }
    const btnSaveSync = document.getElementById('btnSavePlanSync');
    if (btnSaveSync) {
      btnSaveSync.addEventListener('click', async () => {
        btnSaveSync.disabled = true;
        try {
          const syncedVal = document.getElementById('togSyncPlanesMaster').checked ? 'true' : 'false';
          const res = await window.PanamaAPI.updateConfig(adminAuth, { sync_planes_master: syncedVal });
          if (!res.ok) throw new Error(res.error || 'Error guardando modo');
          showToast(syncedVal === 'true' ? 'Planes sincronizados con César Gutiérrez.' : 'Modo planes propios activado (máximo 3).');
          await refreshAdmin();
        } catch (err) {
          showToast(err.message);
        } finally {
          btnSaveSync.disabled = false;
        }
      });
    }

    // Planes de recompensa de aportes: crear, editar, eliminar
    document.getElementById('btnCancelPlanEdit').addEventListener('click', resetPlanForm);

    document.getElementById('planForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSavePlan');
      const id = document.getElementById('planId').value.trim();
      if (!isMasterRole() && !id && currentPlans.length >= 3) {
        return showToast('Las cuentas de estudiante pueden tener máximo 3 planes propios.');
      }
      const planObj = {
        id: id || ('plan-' + Date.now().toString().slice(-6)),
        icono: document.getElementById('planIcono').value.trim() || '✨',
        titulo: document.getElementById('planTitulo').value.trim(),
        monto: Number(document.getElementById('planMonto').value || 0),
        badge: document.getElementById('planBadge').value.trim(),
        destacado: document.getElementById('planDestacado').checked,
        descripcion: document.getElementById('planDesc').value.trim()
      };
      if (!planObj.titulo || planObj.monto <= 0) {
        return showToast('Ingresa título y monto válido para el plan.');
      }

      const nextPlans = currentPlans.slice();
      const idx = id ? nextPlans.findIndex((x) => x.id === id) : -1;
      if (idx >= 0) nextPlans[idx] = planObj;
      else nextPlans.push(planObj);

      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const cfgPayload = { planes_aportes_json: JSON.stringify(nextPlans) };
        if (!isMasterRole()) cfgPayload.sync_planes_master = 'false';
        const res = await window.PanamaAPI.updateConfig(adminAuth, cfgPayload);
        if (!res.ok) throw new Error(res.error || 'Error guardando plan');
        resetPlanForm();
        showToast('Plan de recompensa guardado.');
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
        document.getElementById('planId').value = p.id;
        document.getElementById('planIcono').value = p.icono || '✨';
        document.getElementById('planTitulo').value = p.titulo || '';
        document.getElementById('planMonto').value = p.monto || 50000;
        document.getElementById('planBadge').value = p.badge || '';
        document.getElementById('planDestacado').checked = Boolean(p.destacado);
        document.getElementById('planDesc').value = p.descripcion || '';
        document.getElementById('planFormTitle').textContent = '✏️ Editar Plan de Recompensa';
        document.getElementById('btnSavePlan').textContent = '💾 Actualizar plan';
        document.getElementById('btnCancelPlanEdit').style.display = 'inline-flex';
        return;
      }

      const delBtn = e.target.closest('.btn-del-plan');
      if (delBtn) {
        if (!confirm('¿Eliminar este plan de recompensa?')) return;
        const nextPlans = currentPlans.filter((x) => x.id !== delBtn.dataset.id);
        const res = await window.PanamaAPI.updateConfig(adminAuth, {
          planes_aportes_json: JSON.stringify(nextPlans)
        });
        if (res.ok) { showToast('Plan eliminado.'); await refreshAdmin(); }
      }
    });

    // Interruptores de visibilidad de secciones y modo demo
    document.getElementById('sectionsToggleForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSaveSections');
      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const updates = isMasterRole()
          ? {
              sec_boletas: document.getElementById('togSecBoletas').checked ? 'true' : 'false',
              sec_ganadores: document.getElementById('togSecGanadores').checked ? 'true' : 'false',
              sec_aportes: document.getElementById('togSecAportes').checked ? 'true' : 'false',
              sec_patrocinador_plan: document.getElementById('togSecPatrocinador').checked ? 'true' : 'false',
              sec_historia: document.getElementById('togSecHistoria').checked ? 'true' : 'false',
              sec_carrusel: document.getElementById('togSecCarrusel').checked ? 'true' : 'false',
              sec_mision: document.getElementById('togSecMision').checked ? 'true' : 'false',
              sec_terminos: document.getElementById('togSecTerminos').checked ? 'true' : 'false',
              modo_demo_mapa: document.getElementById('togModoDemoMapa').checked ? 'true' : 'false'
            }
          : {
              sec_boletas: document.getElementById('togSecBoletas').checked ? 'true' : 'false',
              sec_aportes: document.getElementById('togSecAportes').checked ? 'true' : 'false',
              sec_historia: document.getElementById('togSecHistoria').checked ? 'true' : 'false'
            };
        const res = await window.PanamaAPI.updateConfig(adminAuth, updates);
        if (!res.ok) throw new Error(res.error || 'Error guardando visibilidad');
        showToast('Visibilidad de secciones actualizada.');
        await refreshAdmin();
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '💾 Guardar visibilidad y modo demo';
      }
    });

    // Helper unificado para subir / previsualizar / restaurar imágenes del mapa e historia/misión
    function bindAssetImageControl(opts) {
      const fileEl = document.getElementById(opts.fileInputId);
      const uploadBtn = document.getElementById(opts.uploadBtnId);
      const resetBtn = document.getElementById(opts.resetBtnId);
      const previewEl = document.getElementById(opts.previewId);
      const urlEl = document.getElementById(opts.urlInputId);
      const origLabel = uploadBtn.textContent;

      fileEl.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const previewData = opts.normalize1000
            ? await normalizeImageTo1000(file)
            : await compressPhotoForGallery(file);
          previewEl.src = previewData;
        } catch (err) {
          showToast(err.message);
        }
      });

      uploadBtn.addEventListener('click', async () => {
        const file = fileEl.files[0];
        if (!file) return showToast('Primero selecciona un archivo de imagen.');
        uploadBtn.disabled = true;
        uploadBtn.textContent = 'Subiendo...';
        try {
          const base64Data = opts.normalize1000
            ? await normalizeImageTo1000(file)
            : await compressPhotoForGallery(file);
          const res = await window.PanamaAPI.uploadAssetImage(adminAuth, {
            configKey: opts.configKey,
            base64Data,
            mimeType: opts.normalize1000 ? 'image/png' : 'image/jpeg',
            fileName: opts.filePrefix + '-' + Date.now() + (opts.normalize1000 ? '.png' : '.jpg')
          });
          if (!res.ok) throw new Error(res.error || 'Error subiendo imagen');
          urlEl.value = res.url || '';
          previewEl.src = res.url || base64Data;
          fileEl.value = '';
          showToast(opts.label + ' actualizada.');
          await refreshAdmin();
        } catch (err) {
          showToast(err.message);
        } finally {
          uploadBtn.disabled = false;
          uploadBtn.textContent = origLabel;
        }
      });

      resetBtn.addEventListener('click', async () => {
        const upd = {};
        upd[opts.configKey] = '';
        const res = await window.PanamaAPI.updateConfig(adminAuth, upd);
        if (res.ok) {
          urlEl.value = '';
          fileEl.value = '';
          previewEl.src = opts.getDefaultUrl ? opts.getDefaultUrl() : opts.defaultUrl;
          showToast(opts.label + ' restaurada por defecto.');
          await refreshAdmin();
        }
      });
    }

    bindAssetImageControl({
      fileInputId: 'colombiaFileInput',
      uploadBtnId: 'btnUploadColombia',
      resetBtnId: 'btnResetColombia',
      previewId: 'colombiaPreviewImg',
      urlInputId: 'cfgColombiaUrl',
      configKey: 'colombia_imagen_url',
      defaultUrl: window.PANAMA_CONFIG.DEFAULT_COLOMBIA_IMAGE,
      getDefaultUrl: () => isMasterRole() ? window.PANAMA_CONFIG.DEFAULT_COLOMBIA_IMAGE : (window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE),
      normalize1000: true,
      filePrefix: 'colombia-mapa',
      label: 'Imagen de Colombia (0%)'
    });

    bindAssetImageControl({
      fileInputId: 'planeFileInput',
      uploadBtnId: 'btnUploadPlane',
      resetBtnId: 'btnResetPlane',
      previewId: 'planePreviewImg',
      urlInputId: 'cfgPlaneUrl',
      configKey: 'avion_imagen_url',
      defaultUrl: window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE,
      getDefaultUrl: () => isMasterRole() ? window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE : (window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE),
      normalize1000: true,
      filePrefix: 'avion-panama',
      label: 'Imagen del avión (1–99%)'
    });

    bindAssetImageControl({
      fileInputId: 'panamaFileInput',
      uploadBtnId: 'btnUploadPanama',
      resetBtnId: 'btnResetPanama',
      previewId: 'panamaPreviewImg',
      urlInputId: 'cfgPanamaUrl',
      configKey: 'panama_imagen_url',
      defaultUrl: window.PANAMA_CONFIG.DEFAULT_PANAMA_IMAGE,
      getDefaultUrl: () => isMasterRole() ? window.PANAMA_CONFIG.DEFAULT_PANAMA_IMAGE : (window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE),
      normalize1000: true,
      filePrefix: 'panama-llegada',
      label: 'Imagen de Panamá (100%)'
    });

    bindAssetImageControl({
      fileInputId: 'couplePhotoFile',
      uploadBtnId: 'btnUploadCouplePhoto',
      resetBtnId: 'btnResetCouplePhoto',
      previewId: 'couplePhotoPreview',
      urlInputId: 'cfgCouplePhotoUrl',
      configKey: 'foto_pareja_url',
      defaultUrl: window.PANAMA_CONFIG.DEFAULT_COUPLE_PHOTO || window.PANAMA_COUPLE_PHOTO || 'img/cesar-nathaly-caribe.jpg',
      getDefaultUrl: () => isMasterRole()
        ? (window.PANAMA_CONFIG.DEFAULT_COUPLE_PHOTO || window.PANAMA_COUPLE_PHOTO || 'img/cesar-nathaly-caribe.jpg')
        : (window.PANAMA_CONFIG.DEFAULT_USER_PHOTO_PLACEHOLDER || 'img/tu-foto-aqui.svg'),
      normalize1000: false,
      filePrefix: 'pareja-historia',
      label: 'Foto principal (¿Quién soy?)'
    });

    bindAssetImageControl({
      fileInputId: 'missionPosterFile',
      uploadBtnId: 'btnUploadMissionPoster',
      resetBtnId: 'btnResetMissionPoster',
      previewId: 'missionPosterPreview',
      urlInputId: 'cfgMissionImageUrl',
      configKey: 'mision_imagen_url',
      defaultUrl: window.PANAMA_CONFIG.DEFAULT_MISSION_POSTER || window.PANAMA_POSTER_DATA || 'img/mision-panama-uniajc.jpg',
      normalize1000: false,
      filePrefix: 'mision-academica',
      label: 'Imagen Misión Académica'
    });

    // Guardar configuración general
    document.getElementById('configForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPin = document.getElementById('cfgNewPin').value.trim();
      const config = {
        precio_boleta: document.getElementById('cfgPrecio').value,
        meta_dinero: document.getElementById('cfgMeta').value,
        nequi_numero: document.getElementById('cfgNequi').value.trim(),
        nequi_titular: document.getElementById('cfgNequiTitular').value.trim(),
        whatsapp_numero: document.getElementById('cfgWhatsapp').value.trim(),
        sponsor_nombre: document.getElementById('cfgSponsorName').value.trim(),
        sponsor_logo_url: document.getElementById('cfgSponsorLogoUrl').value.trim(),
        sponsor_web_url: document.getElementById('cfgSponsorWeb').value.trim(),
        titulo_hero: document.getElementById('cfgHeroTitle').value.trim(),
        subtitulo_hero: document.getElementById('cfgHeroSub').value.trim(),
        info_sorteo: document.getElementById('cfgSorteo').value.trim(),
        aportes_titulo: document.getElementById('cfgAportesTitulo').value.trim(),
        aportes_subtitulo: document.getElementById('cfgAportesSubtitulo').value.trim(),
        patrocinador_badge: document.getElementById('cfgPatBadge').value.trim(),
        patrocinador_titulo: document.getElementById('cfgPatTitulo').value.trim(),
        patrocinador_subtitulo: document.getElementById('cfgPatSubtitulo').value.trim(),
        patrocinador_descripcion: document.getElementById('cfgPatDesc').value.trim(),
        patrocinador_beneficios: document.getElementById('cfgPatBeneficios').value.trim(),
        historia_tag: document.getElementById('cfgHistoriaTag').value.trim(),
        nombres_pareja: document.getElementById('cfgCoupleNames').value.trim(),
        carrera_pareja: document.getElementById('cfgCoupleCareer').value.trim(),
        foto_pareja_caption: document.getElementById('cfgCouplePhotoCaption').value.trim(),
        carrusel_titulo: document.getElementById('cfgCarruselTitulo').value.trim(),
        historia_meta1: document.getElementById('cfgHistoriaMeta1').value.trim(),
        historia_titulo1: document.getElementById('cfgHistoriaTitulo1').value.trim(),
        historia_pareja: document.getElementById('cfgCoupleStory').value.trim(),
        historia_meta2: document.getElementById('cfgHistoriaMeta2').value.trim(),
        historia_titulo2: document.getElementById('cfgHistoriaTitulo2').value.trim(),
        significado_viaje: document.getElementById('cfgTripMeaning').value.trim(),
        mision_tag: document.getElementById('cfgMisionTag').value.trim(),
        mision_titulo: document.getElementById('cfgMisionTitulo').value.trim(),
        mision_descripcion: document.getElementById('cfgMisionDesc').value.trim(),
        mision_fecha: document.getElementById('cfgMisionFecha').value.trim(),
        mision_dirigido: document.getElementById('cfgMisionDirigido').value.trim(),
        mision_duracion: document.getElementById('cfgMisionDuracion').value.trim(),
        mision_enfoque: document.getElementById('cfgMisionEnfoque').value.trim(),
        terminos_titulo: document.getElementById('cfgTermsTitulo').value.trim(),
        terminos_subtitulo: document.getElementById('cfgTermsSubtitulo').value.trim(),
        terminos_premios: document.getElementById('cfgTermsPremios').value.trim(),
        terminos_sorteos: document.getElementById('cfgTermsSorteos').value.trim(),
        terminos_reclamo: document.getElementById('cfgTermsReclamo').value.trim(),
        terminos_generales: document.getElementById('cfgTermsGenerales').value.trim(),
        colombia_imagen_url: document.getElementById('cfgColombiaUrl').value.trim(),
        avion_imagen_url: document.getElementById('cfgPlaneUrl').value.trim(),
        panama_imagen_url: document.getElementById('cfgPanamaUrl').value.trim(),
        foto_pareja_url: document.getElementById('cfgCouplePhotoUrl').value.trim(),
        mision_imagen_url: document.getElementById('cfgMissionImageUrl').value.trim()
      };
      if (newPin) config.admin_pin = newPin;
      if (!isMasterRole()) {
        config.nequi_numero = document.getElementById('cfgNequi').value.trim();
        config.breb_llave = document.getElementById('cfgBreb').value.trim();
      }

      const res = await window.PanamaAPI.updateConfig(adminAuth, config);
      if (!res.ok) return showToast(res.error || 'Error guardando configuración');
      if (newPin) {
        saveAdminSession(adminAuth.user, newPin);
        document.getElementById('cfgNewPin').value = '';
      }
      showToast('Configuración guardada correctamente.');
      await refreshAdmin();
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initEvents();
    if (adminAuth.pin) {
      const check = await window.PanamaAPI.adminLogin(adminAuth.user || 'cesar', adminAuth.pin);
      if (check.ok) {
        if (check.user) applyRoleUI(check.user);
        await enterPanel();
      } else {
        clearAdminSession();
      }
    }
  });
})();
