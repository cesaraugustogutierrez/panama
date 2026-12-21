/**
 * Lógica principal de la página pública de Crowdfunding (index.html)
 */
(function () {
  const isDemoSandbox = window.RIFITY_DEMO_SANDBOX === true;

  const tenantId = isDemoSandbox
    ? 'cesar'
    : (
      window.PANAMA_TENANT_ID ||
      new URLSearchParams(window.location.search).get('u') ||
      ''
    ).trim().toLowerCase();

  const campaignId = isDemoSandbox
    ? ''
    : (
      window.PANAMA_CAMPAIGN_ID ||
      new URLSearchParams(window.location.search).get('camp') ||
      new URLSearchParams(window.location.search).get('c') ||
      ''
    ).trim().toLowerCase();

  function activeSellerUid() {
    return (state.config && state.config.tenant_id) || tenantId || 'cesar';
  }

  function isCampaignReadOnly() {
    const c = state.config || {};
    return c.campaign_is_readonly === true || c.campaign_is_readonly === 'true';
  }

  let state = {
    config: Object.assign({}, window.PANAMA_CONFIG.DEFAULTS),
    tickets: [],
    gallery: [],
    winners: [],
    destinos: [],
    galleryIndex: 0,
    winnerSlideIndex: {},
    stats: { totalBoletas: 0, disponibles: 0, reservadas: 0, vendidas: 0, porcentajeAvance: 0 },
    filter: 'all',
    search: ''
  };

  let flightMap = null;
  let isRouletteRunning = false;
  let rouletteRafId = null;
  let rouletteFinishTimer = null;
  let reserveFromRoulette = false;
  let selectedViaticoMode = '0';
  let selectedViaticoLabel = '';
  let activePrivacyTargetId = 'reserveDataConsent';
  let selectedReserveTickets = [];
  let ga4InitializedId = '';

  function initGa4Analytics(measurementId) {
    const id = String(measurementId || '').trim().toUpperCase();
    if (!/^G-[A-Z0-9]{4,16}$/.test(id) || ga4InitializedId === id) return;
    ga4InitializedId = id;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id, { anonymize_ip: true });
    if (!document.querySelector('script[data-rifity-ga4="' + id + '"]')) {
      const s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
      s.dataset.rifityGa4 = id;
      document.head.appendChild(s);
    }
  }

  function trackFunnelEvent(eventName, params) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, Object.assign({
          campaign_id: (state.config && state.config.campaign_id) || campaignId || '',
          seller_id: activeSellerUid()
        }, params || {}));
      }
    } catch (e) {}
  }

  function shiftHexColor(hex, amount) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return hex;
    const num = parseInt(hex.slice(1), 16);
    const clamp = (v) => Math.max(0, Math.min(255, v));
    const r = clamp(((num >> 16) & 255) + amount);
    const g = clamp(((num >> 8) & 255) + amount);
    const b = clamp((num & 255) + amount);
    return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  function applyInstitutionalColors(primaryHex, accentHex) {
    const root = document.documentElement;
    const prim = /^#[0-9A-Fa-f]{6}$/.test(String(primaryHex || '').trim()) ? String(primaryHex).trim() : '';
    const acc = /^#[0-9A-Fa-f]{6}$/.test(String(accentHex || '').trim()) ? String(accentHex).trim() : '';
    if (prim) {
      root.style.setProperty('--uniajc-navy', prim);
      root.style.setProperty('--uniajc-blue', shiftHexColor(prim, 24));
    } else {
      root.style.removeProperty('--uniajc-navy');
      root.style.removeProperty('--uniajc-blue');
    }
    if (acc) {
      root.style.setProperty('--uniajc-gold', acc);
      root.style.setProperty('--uniajc-gold-dark', shiftHexColor(acc, -22));
    } else {
      root.style.removeProperty('--uniajc-gold');
      root.style.removeProperty('--uniajc-gold-dark');
    }
  }

  function renderTicketSkeletons() {
    const grid = document.getElementById('ticketGrid');
    if (!grid || grid.children.length > 0) return;
    let html = '';
    for (let i = 0; i < 8; i++) {
      html += '<div class="ticket-skeleton" aria-hidden="true"></div>';
    }
    grid.innerHTML = html;
  }

  function renderUrgencyStrip() {
    const strip = document.getElementById('urgencyStrip');
    if (!strip) return;
    const c = state.config || {};
    const pills = [];

    const rawDate = String(c.fecha_sorteo || c.campaign_fecha_fin || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const targetMs = new Date(rawDate + 'T23:59:59').getTime();
      const nowMs = Date.now();
      const diffDays = Math.ceil((targetMs - nowMs) / 86400000);
      if (diffDays === 0) {
        pills.push('<span class="urgency-pill is-countdown">🔥 ¡El sorteo es HOY!</span>');
      } else if (diffDays === 1) {
        pills.push('<span class="urgency-pill is-countdown">⏰ ¡Mañana es el sorteo!</span>');
      } else if (diffDays > 1 && diffDays <= 365) {
        pills.push('<span class="urgency-pill is-countdown">⏳ Quedan ' + diffDays + ' días para el sorteo</span>');
      }
    }

    const total = Number((state.stats && state.stats.totalBoletas) || state.tickets.length || 0);
    const disp = Number((state.stats && state.stats.disponibles) || state.tickets.filter((t) => (t.estado || 'disponible') === 'disponible').length || 0);
    if (total > 0 && disp > 0 && (disp <= 10 || (disp / total) <= 0.25)) {
      const txt = disp === 1
        ? '⚡ ¡Última boleta disponible!'
        : ('🔥 ¡Solo quedan ' + disp + ' boletas disponibles!');
      pills.push('<span class="urgency-pill is-scarcity">' + txt + '</span>');
    }

    if (!pills.length) {
      strip.style.display = 'none';
      strip.innerHTML = '';
    } else {
      strip.innerHTML = pills.join('');
      strip.style.display = 'flex';
    }
  }

  function isMinorsModeActive() {
    const c = state.config || {};
    return c.modo_menores === 'true' || c.campaign_tipo === 'colegio';
  }

  function getSelectedViaticoAmount() {
    if (selectedViaticoMode === 'custom') {
      const inp = document.getElementById('reserveViaticosCustom');
      const val = Number(inp ? inp.value : 0);
      return (!isNaN(val) && val > 0) ? Math.round(val) : 0;
    }
    const num = Number(selectedViaticoMode || 0);
    return (!isNaN(num) && num > 0) ? Math.round(num) : 0;
  }

  function updateReserveTotalPreview() {
    const unitPrice = Number((state.config && state.config.precio_boleta) || 40000);
    const count = Math.max(1, selectedReserveTickets.length);
    const subtotal = selectedReserveTickets.length
      ? selectedReserveTickets.reduce((acc, t) => acc + (Number(t.precio || 0) > 0 ? Number(t.precio) : unitPrice), 0)
      : unitPrice;
    const extra = (state.config && state.config.viaticos_upsell_activo === 'false') ? 0 : getSelectedViaticoAmount();
    const total = subtotal + extra;
    const lblEl = document.getElementById('reserveTotalLabel');
    const valEl = document.getElementById('reserveTotalValue');
    const baseLbl = count > 1 ? (count + ' boletas') : 'boleta';
    if (lblEl) {
      lblEl.textContent = extra > 0
        ? ('Total a coordinar (' + baseLbl + ' + ' + formatCOP(extra) + ' viáticos):')
        : ('Total a coordinar (' + baseLbl + '):');
    }
    if (valEl) valEl.textContent = formatCOP(total);
  }

  function renderSelectedReserveTicketsUI() {
    const listEl = document.getElementById('reserveSelectedTicketsList');
    const addBtn = document.getElementById('btnAddAnotherTicket');
    const prefixEl = document.getElementById('modalTicketHeadingPrefix');
    const titleNumEl = document.getElementById('modalTicketNum');
    const inputEl = document.getElementById('reserveTicketInput');
    const count = selectedReserveTickets.length;

    if (prefixEl) prefixEl.textContent = count > 1 ? (count + ' Boletas: ') : 'Boleta #';
    if (titleNumEl) {
      titleNumEl.textContent = count > 1
        ? selectedReserveTickets.map((t) => '#' + t.numero).join(', ')
        : (count === 1 ? formatTicketLabel(selectedReserveTickets[0].numero, selectedReserveTickets[0].numero2, selectedReserveTickets[0].numero3) : '');
    }
    if (inputEl && selectedReserveTickets[0]) {
      inputEl.value = selectedReserveTickets[0].numero;
      inputEl.dataset.num2 = selectedReserveTickets[0].numero2 || '';
      inputEl.dataset.num3 = selectedReserveTickets[0].numero3 || '';
    }
    if (listEl) {
      listEl.innerHTML = selectedReserveTickets.map((t) => {
        const lbl = formatTicketLabel(t.numero, t.numero2, t.numero3);
        const rmBtn = count > 1
          ? '<button type="button" class="btn-rm-reserve-ticket" data-num="' + escapeHtml(t.numero) + '" title="Quitar boleta">&times;</button>'
          : '';
        return '<span class="reserve-ticket-chip">🎟️ ' + escapeHtml(lbl) + rmBtn + '</span>';
      }).join('');
    }
    if (addBtn) {
      const availLeft = state.tickets.filter((t) =>
        (t.estado || 'disponible') === 'disponible' &&
        !selectedReserveTickets.some((sel) => sel.numero === t.numero)
      ).length;
      addBtn.style.display = (count < 5 && availLeft > 0) ? 'block' : 'none';
    }
    updateReserveTotalPreview();
  }

  function resetReserveViaticosSelection() {
    selectedViaticoMode = '0';
    selectedViaticoLabel = '';
    const chips = document.querySelectorAll('#reserveViaticosChips .viatico-chip');
    chips.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.viatico === '0');
    });
    const customWrap = document.getElementById('reserveViaticosCustomWrap');
    const customInp = document.getElementById('reserveViaticosCustom');
    if (customWrap) customWrap.style.display = 'none';
    if (customInp) customInp.value = '';
    const box = document.getElementById('reserveViaticosBox');
    if (box) {
      box.style.display = (state.config && state.config.viaticos_upsell_activo === 'false') ? 'none' : 'block';
    }
    const subEl = document.getElementById('reserveViaticosSubtitle');
    if (subEl && state.config && state.config.viaticos_subtitulo) {
      subEl.textContent = state.config.viaticos_subtitulo;
    }
    updateReserveTotalPreview();
  }

  function getSecureRandomInt(max) {
    if (max <= 1) return 0;
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function clearRouletteHighlightClasses() {
    const grid = document.getElementById('ticketGrid');
    if (!grid) return;
    grid.classList.remove('is-roulette-running');
    grid.querySelectorAll('.roulette-active, .roulette-winner').forEach((el) => {
      el.classList.remove('roulette-active', 'roulette-winner');
    });
  }

  function resetRouletteButtonState() {
    const btnRandom = document.getElementById('btnRandomTicket');
    if (!btnRandom) return;
    btnRandom.classList.remove('is-running');
    btnRandom.disabled = isCampaignReadOnly();
    btnRandom.textContent = '🎲 Elegir boleta al azar';
  }

  function openReserveModalForTickets(ticketList, fromRoulette) {
    reserveFromRoulette = Boolean(fromRoulette);
    selectedReserveTickets = (Array.isArray(ticketList) ? ticketList : []).slice(0, 5);
    if (!selectedReserveTickets.length) return;
    document.getElementById('reserveForm').reset();
    resetReserveViaticosSelection();
    renderSelectedReserveTicketsUI();
    document.getElementById('reserveFormView').style.display = 'block';
    document.getElementById('reserveSuccessView').style.display = 'none';
    const demoReserveNotice = document.getElementById('demoReserveNotice');
    const submitReserveBtn = document.getElementById('btnSubmitReserve');
    if (isDemoSandbox) {
      if (demoReserveNotice) demoReserveNotice.style.display = 'block';
      if (submitReserveBtn) {
        submitReserveBtn.disabled = true;
        submitReserveBtn.textContent = '🔒 Reserva deshabilitada en Modo Demo';
      }
    } else {
      if (demoReserveNotice) demoReserveNotice.style.display = 'none';
      if (submitReserveBtn) {
        submitReserveBtn.disabled = false;
        submitReserveBtn.textContent = '✅ Confirmar Reserva';
      }
    }
    openModal('reserveModal');
    trackFunnelEvent('ticket_modal_open', {
      source: reserveFromRoulette ? 'roulette' : 'manual',
      ticket_count: selectedReserveTickets.length
    });
    setTimeout(() => {
      const nameInput = document.getElementById('reserveName');
      if (nameInput) nameInput.focus();
    }, 80);
  }

  function openReserveModalForTicket(num, num2, num3, fromRoulette) {
    const found = state.tickets.find((t) => String(t.numero) === String(num)) || { numero: num, numero2: num2 || '', numero3: num3 || '' };
    openReserveModalForTickets([found], fromRoulette);
  }

  function openRandomCountChooser() {
    if (isRouletteRunning) return;
    if (isCampaignReadOnly()) {
      showToast('Esta campaña ha finalizado y ya no acepta reservas nuevas.');
      return;
    }
    const availableTickets = state.tickets.filter((t) => (t.estado || 'disponible') === 'disponible');
    if (availableTickets.length === 0) {
      showToast('No hay boletas disponibles en este momento.');
      return;
    }
    if (availableTickets.length === 1) {
      runRandomTicketRoulette(1);
      return;
    }
    const gridEl = document.getElementById('randomCountGrid');
    const hintEl = document.getElementById('randomCountHint');
    const unitPrice = Number((state.config && state.config.precio_boleta) || 40000);
    if (hintEl) {
      hintEl.textContent = 'Hay ' + availableTickets.length + ' boletas disponibles. Elige cuántas quieres que la ruleta seleccione automáticamente:';
    }
    if (gridEl) {
      let html = '';
      for (let cnt = 1; cnt <= 5; cnt++) {
        const disabled = cnt > availableTickets.length ? ' disabled' : '';
        html += '<button type="button" class="random-count-card" data-rand-count="' + cnt + '"' + disabled + '>'
          + '<span class="random-count-num">' + cnt + '</span>'
          + '<span class="random-count-lbl">' + (cnt === 1 ? 'boleta' : 'boletas') + '</span>'
          + '<span class="random-count-price">' + escapeHtml(formatCOP(unitPrice * cnt)) + '</span>'
          + '</button>';
      }
      gridEl.innerHTML = html;
    }
    openModal('randomCountModal');
  }

  function cancelRouletteModal() {
    if (rouletteRafId) {
      cancelAnimationFrame(rouletteRafId);
      rouletteRafId = null;
    }
    if (rouletteFinishTimer) {
      clearTimeout(rouletteFinishTimer);
      rouletteFinishTimer = null;
    }
    isRouletteRunning = false;
    resetRouletteButtonState();
    clearRouletteHighlightClasses();
    const modal = document.getElementById('rouletteModal');
    if (modal) modal.classList.remove('open');
  }

  function renderRouletteDisplayNums(ticket) {
    const numsEl = document.getElementById('rouletteDisplayNums');
    if (!numsEl) return;
    if (!ticket) {
      numsEl.innerHTML = '<span class="roulette-num-pill">----</span>';
      return;
    }
    const parts = [ticket.numero, ticket.numero2, ticket.numero3]
      .map((n) => String(n || '').trim())
      .filter(Boolean);
    numsEl.innerHTML = parts
      .map((p) => '<span class="roulette-num-pill">' + escapeHtml(p) + '</span>')
      .join('');
  }

  function getRouletteGridLayout(count) {
    const isMobile = window.innerWidth <= 640;
    let cols;
    if (count <= 8) cols = Math.min(4, Math.max(2, count));
    else if (count <= 16) cols = isMobile ? 4 : 5;
    else if (count <= 25) cols = isMobile ? 5 : 6;
    else if (count <= 40) cols = isMobile ? 6 : 8;
    else if (count <= 64) cols = isMobile ? 7 : 9;
    else if (count <= 81) cols = isMobile ? 8 : 10;
    else cols = isMobile ? 9 : 11;

    const denseCls = count > 60 ? 'is-ultra-dense' : (count > 28 ? 'is-dense' : '');
    const gap = count > 60 ? '3px' : (count > 28 ? '4px' : '5px');
    return { cols, denseCls, gap };
  }

  function highlightWinnerInMainBoard(num) {
    const grid = document.getElementById('ticketGrid');
    if (!grid) return;
    grid.querySelectorAll('.roulette-winner').forEach((el) => el.classList.remove('roulette-winner'));
    const targetBtn = Array.from(grid.querySelectorAll('.ticket-btn')).find((b) => b.dataset.num === String(num || ''));
    if (targetBtn) {
      targetBtn.classList.add('roulette-winner');
      targetBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function runRandomTicketRoulette(desiredCount) {
    const pickCount = Math.max(1, Math.min(5, Number(desiredCount) || 1));
    if (isRouletteRunning) return;
    if (isCampaignReadOnly()) {
      showToast('Esta campaña ha finalizado y ya no acepta reservas nuevas.');
      return;
    }

    const availableTickets = state.tickets.filter((t) => (t.estado || 'disponible') === 'disponible');
    if (availableTickets.length === 0) {
      showToast('No hay boletas disponibles en este momento.');
      return;
    }
    const finalPickCount = Math.min(pickCount, availableTickets.length);
    trackFunnelEvent('roulette_spin', { ticket_count: finalPickCount });

    // Restablecer filtro/búsqueda si ocultan boletas disponibles
    if (state.filter === 'reservada' || state.filter === 'vendida' || state.search.trim() !== '') {
      state.filter = 'all';
      state.search = '';
      const searchEl = document.getElementById('ticketSearch');
      if (searchEl) searchEl.value = '';
      document.querySelectorAll('.filter-pill').forEach((b) => {
        b.classList.toggle('active', b.dataset.filter === 'all');
      });
      renderTickets();
    }

    const modalEl = document.getElementById('rouletteModal');
    const miniGrid = document.getElementById('rouletteMiniGrid');
    const displayEl = document.getElementById('rouletteDisplay');
    const kickerEl = document.getElementById('rouletteDisplayKicker');
    const titleEl = document.getElementById('rouletteTitle');
    const phaseEl = document.getElementById('roulettePhaseLabel');
    const footerEl = document.getElementById('rouletteFooterNote');
    if (!modalEl || !miniGrid) return;

    if (rouletteRafId) {
      cancelAnimationFrame(rouletteRafId);
      rouletteRafId = null;
    }
    if (rouletteFinishTimer) {
      clearTimeout(rouletteFinishTimer);
      rouletteFinishTimer = null;
    }
    clearRouletteHighlightClasses();

    const N = availableTickets.length;
    const layout = getRouletteGridLayout(N);
    miniGrid.className = 'roulette-mini-grid' + (layout.denseCls ? (' ' + layout.denseCls) : '');
    miniGrid.style.setProperty('--roulette-cols', String(layout.cols));
    miniGrid.style.setProperty('--roulette-gap', layout.gap);
    miniGrid.innerHTML = availableTickets
      .map((t, idx) => '<div class="roulette-tile" data-ridx="' + idx + '">' + escapeHtml(t.numero) + '</div>')
      .join('');
    const tiles = Array.from(miniGrid.querySelectorAll('.roulette-tile'));

    if (displayEl) displayEl.classList.remove('is-winner');
    if (kickerEl) kickerEl.textContent = 'BOLETA EN TURNO';
    if (titleEl) titleEl.textContent = 'Buscando tu boleta de la suerte...';
    if (phaseEl) phaseEl.textContent = 'Vuelta 1 · Recorrido descendente';
    if (footerEl) footerEl.textContent = N + (N === 1 ? ' boleta disponible en juego' : ' boletas disponibles en juego');
    renderRouletteDisplayNums(availableTickets[0]);

    isRouletteRunning = true;
    const btnRandom = document.getElementById('btnRandomTicket');
    if (btnRandom) {
      btnRandom.disabled = true;
      btnRandom.classList.add('is-running');
      btnRandom.textContent = '🎰 Eligiendo boleta...';
    }

    openModal('rouletteModal');

    const finishWithWinner = (winnerIdx, customTitle, customToast) => {
      tiles.forEach((el) => el.classList.remove('is-active'));
      const winnerIndices = [winnerIdx];
      while (winnerIndices.length < finalPickCount) {
        const extraIdx = getSecureRandomInt(N);
        if (winnerIndices.indexOf(extraIdx) === -1) winnerIndices.push(extraIdx);
      }
      const winnerTickets = winnerIndices.map((idx) => availableTickets[idx]);
      winnerIndices.forEach((idx) => {
        if (tiles[idx]) tiles[idx].classList.add('is-winner');
      });
      if (displayEl) displayEl.classList.add('is-winner');
      if (kickerEl) kickerEl.textContent = finalPickCount > 1 ? ('🎉 ¡' + finalPickCount + ' BOLETAS ELEGIDAS!') : '🎉 ¡BOLETA ELEGIDA!';
      if (titleEl) titleEl.textContent = customTitle || (finalPickCount > 1 ? ('🎉 ¡Tus ' + finalPickCount + ' boletas de la suerte!') : '🎉 ¡Tu boleta de la suerte!');
      if (phaseEl) phaseEl.textContent = 'Abriendo formulario de reserva...';
      if (finalPickCount > 1) {
        const numsEl = document.getElementById('rouletteDisplayNums');
        if (numsEl) {
          numsEl.innerHTML = winnerTickets.map((wt) => '<span class="roulette-num-pill">#' + escapeHtml(wt.numero) + '</span>').join('');
        }
      } else {
        renderRouletteDisplayNums(winnerTickets[0]);
      }

      if (navigator.vibrate) {
        try { navigator.vibrate([30, 40, 60]); } catch (e) {}
      }

      const toastLbl = finalPickCount > 1
        ? ('🎉 ¡La suerte eligió ' + finalPickCount + ' boletas: ' + winnerTickets.map((w) => '#' + w.numero).join(', ') + '!')
        : ('🎉 ¡La suerte eligió la boleta ' + formatTicketLabel(winnerTickets[0].numero, winnerTickets[0].numero2, winnerTickets[0].numero3) + '!');
      showToast(customToast || toastLbl, 3500);

      rouletteFinishTimer = setTimeout(() => {
        rouletteFinishTimer = null;
        isRouletteRunning = false;
        resetRouletteButtonState();
        closeModal('rouletteModal');
        highlightWinnerInMainBoard(winnerTickets[0].numero);
        openReserveModalForTickets(winnerTickets, true);
      }, N === 1 ? 900 : 750);
    };

    if (N === 1) {
      finishWithWinner(0, '¡Última boleta disponible!', '🎉 ¡Esta es la última boleta disponible!');
      return;
    }

    const winnerIdx = getSecureRandomInt(N);
    const P1_END = 1450;
    const P2_END = 2350;
    const P3_END = 2950;
    const MOTION_MS = 4350;
    const laps3 = N <= 10 ? 2 : 1;

    // Intervalos crecientes que suman exactamente 1400 ms (2950 -> 4350)
    const stepDurations = [52, 56, 60, 66, 73, 82, 92, 105, 118, 134, 152, 178, 232];
    const randomSteps = [];
    let tCursor = P3_END;
    let prevIdx = N - 1;
    for (let s = 0; s < stepDurations.length; s++) {
      let pick;
      const isPenultimate = s === stepDurations.length - 1;
      let attempts = 0;
      do {
        pick = getSecureRandomInt(N);
        attempts++;
      } while (
        attempts < 25 &&
        (pick === prevIdx || (isPenultimate && N >= 3 && pick === winnerIdx))
      );
      if (pick === prevIdx) pick = (prevIdx + 1) % N;
      randomSteps.push({ end: tCursor + stepDurations[s], idx: pick });
      tCursor += stepDurations[s];
      prevIdx = pick;
    }

    let currentActiveIdx = -1;
    let currentPhase = 0;
    const setActive = (idx) => {
      if (idx === currentActiveIdx) return;
      if (currentActiveIdx >= 0 && tiles[currentActiveIdx]) {
        tiles[currentActiveIdx].classList.remove('is-active');
      }
      currentActiveIdx = idx;
      if (currentActiveIdx >= 0 && tiles[currentActiveIdx]) {
        tiles[currentActiveIdx].classList.add('is-active');
        renderRouletteDisplayNums(availableTickets[currentActiveIdx]);
      }
    };

    const startTime = performance.now();
    const tick = (now) => {
      const elapsed = now - startTime;
      if (elapsed >= MOTION_MS) {
        rouletteRafId = null;
        finishWithWinner(winnerIdx);
        return;
      }

      let targetIdx = 0;
      let phaseNum = 1;
      if (elapsed < P1_END) {
        phaseNum = 1;
        targetIdx = Math.min(N - 1, Math.floor((elapsed / P1_END) * N));
      } else if (elapsed < P2_END) {
        phaseNum = 2;
        targetIdx = Math.min(N - 1, Math.floor(((elapsed - P1_END) / (P2_END - P1_END)) * N));
      } else if (elapsed < P3_END) {
        phaseNum = 3;
        targetIdx = Math.floor(((elapsed - P2_END) / (P3_END - P2_END)) * N * laps3) % N;
      } else {
        phaseNum = 4;
        targetIdx = randomSteps[randomSteps.length - 1].idx;
        for (let i = 0; i < randomSteps.length; i++) {
          if (elapsed < randomSteps[i].end) {
            targetIdx = randomSteps[i].idx;
            break;
          }
        }
      }

      if (phaseNum !== currentPhase) {
        currentPhase = phaseNum;
        if (phaseEl) {
          if (phaseNum === 1) phaseEl.textContent = 'Vuelta 1 · Recorrido descendente';
          else if (phaseNum === 2) phaseEl.textContent = 'Vuelta 2 · ¡Más rápido!';
          else if (phaseNum === 3) phaseEl.textContent = 'Vuelta 3 · ¡Máxima velocidad!';
          else phaseEl.textContent = '🎲 Selección aleatoria...';
        }
      }

      setActive(targetIdx);
      rouletteRafId = requestAnimationFrame(tick);
    };

    rouletteRafId = requestAnimationFrame(tick);
  }

  function formatCOP(val) {
    return '$' + Number(val || 0).toLocaleString('es-CO') + ' COP';
  }

  function showToast(msg, durationMs) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), durationMs || 3200);
  }

  function getCurrentPublicShareUrl() {
    const base = (window.PANAMA_CONFIG && window.PANAMA_CONFIG.PUBLIC_SITE_URL)
      ? String(window.PANAMA_CONFIG.PUBLIC_SITE_URL).replace(/\/+$/, '')
      : '';
    if (base) {
      if (campaignId && !tenantId && !(state.config && state.config.tenant_id)) {
        return base + '/?camp=' + encodeURIComponent(campaignId);
      }
      return base + '/?u=' + encodeURIComponent(activeSellerUid());
    }
    return window.location.href.split('#')[0];
  }

  function formatShareDateTime(date) {
    const d = date instanceof Date ? date : new Date();
    const fecha = d.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    const hora = d.toLocaleTimeString('es-CO', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    return { fecha, hora };
  }

  function buildShareTicketsWhatsAppMessage(counts, now, shareUrl) {
    const { fecha, hora } = formatShareDateTime(now);
    const precioText = formatCOP(state.config.precio_boleta || 0);
    const ctaLines = counts.disponibles > 0
      ? [
          'Elige tu número disponible (*en gris*):',
          '💬 *Escríbeme por WhatsApp* para apartarlo, o',
          '👉 Ingresa aquí y *elige el tuyo directamente*:',
          shareUrl,
          '',
          '¡No te quedes sin el tuyo! ✨'
        ]
      : [
          '🎉 *¡Todas las boletas ya fueron tomadas!*',
          '👉 Consulta el tablero actualizado aquí:',
          shareUrl
        ];
    return [
      '🎟️ *¡Hola!* Te comparto el tablero actualizado de *boletas* 🍀',
      '',
      '📅 Actualizado hoy *' + fecha + '* a las *' + hora + '*',
      '⚪ *Disponibles:* ' + counts.disponibles + '  |  🟡 *Reservadas:* ' + counts.reservadas + '  |  🟢 *Vendidas:* ' + counts.vendidas,
      '💰 Valor de cada boleta: *' + precioText + '*',
      '',
      ...ctaLines
    ].join('\n');
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = current + ' ' + words[i];
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (maxLines && lines.length >= maxLines - 1) {
          const rest = words.slice(i).join(' ');
          let last = rest;
          while (last.length > 3 && ctx.measureText(last + '…').width > maxWidth) {
            last = last.slice(0, -1);
          }
          lines.push(last === rest ? last : last.trim() + '…');
          return lines;
        }
      }
    }
    lines.push(current);
    return lines;
  }

  function renderTicketsBoardCanvas(allTickets, counts, now, shareUrl) {
    const c = state.config || {};
    const { fecha, hora } = formatShareDateTime(now);
    const width = 1080;
    const padX = 44;
    const innerW = width - padX * 2;
    const count = allTickets.length;

    let maxOps = 1;
    for (let i = 0; i < count; i++) {
      const t = allTickets[i];
      if (t.numero3 && String(t.numero3).trim()) { maxOps = 3; break; }
      if (t.numero2 && String(t.numero2).trim()) { maxOps = Math.max(maxOps, 2); }
    }

    let cols;
    if (count <= 12) {
      cols = Math.min(4, Math.max(2, count));
    } else if (maxOps >= 3) {
      cols = count > 60 ? 6 : 5;
    } else if (maxOps === 2) {
      cols = count > 60 ? 6 : 5;
    } else {
      cols = count > 60 ? 8 : 6;
    }

    const gap = 14;
    const cellW = Math.floor((innerW - gap * (cols - 1)) / cols);
    const cellH = maxOps === 3 ? 124 : (maxOps === 2 ? 98 : 78);
    const rows = Math.ceil(count / cols);

    const headerH = 220;
    const legendH = 58;
    const gridPadTop = 28;
    const gridPadBottom = 28;
    const gridH = gridPadTop + rows * cellH + Math.max(0, rows - 1) * gap + gridPadBottom;
    const footerH = 98;
    const height = headerH + legendH + gridH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const fontStack = '"Segoe UI", "Inter", system-ui, -apple-system, Arial, sans-serif';

    // Fondo general
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, width, height);

    // Encabezado con degradado institucional
    const headerGrad = ctx.createLinearGradient(0, 0, width, headerH);
    headerGrad.addColorStop(0, '#07225A');
    headerGrad.addColorStop(1, '#0D3D99');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, width, headerH);

    // Acento dorado inferior en encabezado
    ctx.fillStyle = '#F5B800';
    ctx.fillRect(0, headerH - 5, width, 5);

    // Badge dorado
    ctx.font = '800 20px ' + fontStack;
    const badgeText = 'TABLERO DE BOLETAS';
    const badgeW = ctx.measureText(badgeText).width + 38;
    drawRoundedRect(ctx, padX, 26, badgeW, 38, 19);
    ctx.fillStyle = '#F5B800';
    ctx.fill();
    ctx.fillStyle = '#07225A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, padX + 19, 46);

    // Pastilla de fecha y hora arriba a la derecha
    const datePillText = '📅 ' + fecha + ' · ⏰ ' + hora;
    ctx.font = '700 20px ' + fontStack;
    const datePillW = ctx.measureText(datePillText).width + 32;
    drawRoundedRect(ctx, width - padX - datePillW, 26, datePillW, 38, 19);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(datePillText, width - padX - datePillW / 2, 46);

    // Título principal
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 38px ' + fontStack;
    const titleRaw = (c.titulo_hero && c.titulo_hero.trim()) ? c.titulo_hero.trim() : 'Elige tu boleta de la suerte';
    const titleLines = wrapCanvasText(ctx, titleRaw, innerW, 1);
    ctx.fillText(titleLines[0], padX, 82);

    // Subtítulo con organizador
    const organizer = (c.nombres_pareja && c.nombres_pareja.trim()) ? c.nombres_pareja.trim() : '';
    ctx.font = '500 22px ' + fontStack;
    ctx.fillStyle = '#DBEAFE';
    if (organizer) {
      const orgLines = wrapCanvasText(ctx, organizer, innerW, 1);
      ctx.fillText(orgLines[0], padX, 130);
    }

    // Fila de métricas: valor y total de boletas
    const precioLabel = 'Valor: ' + formatCOP(c.precio_boleta || 0);
    const totalLabel = counts.total + (counts.total === 1 ? ' boleta' : ' boletas');
    const opsLabel = maxOps > 1 ? (maxOps + ' oportunidades por boleta') : '1 número por boleta';

    ctx.font = '700 21px ' + fontStack;
    const metaY = 166;
    const pills = [
      { text: '💰 ' + precioLabel, bg: '#16A34A', fg: '#FFFFFF' },
      { text: '🎟️ ' + totalLabel, bg: '#FFFFFF', fg: '#07225A' },
      { text: '🍀 ' + opsLabel, bg: 'rgba(255,255,255,0.16)', fg: '#FFFFFF' }
    ];
    let px = padX;
    for (let i = 0; i < pills.length; i++) {
      const p = pills[i];
      const pw = ctx.measureText(p.text).width + 28;
      if (px + pw > width - padX) break;
      drawRoundedRect(ctx, px, metaY, pw, 36, 10);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.fillStyle = p.fg;
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, px + 14, metaY + 19);
      px += pw + 12;
    }

    // Barra de leyenda del semáforo con contadores
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, headerH, width, legendH);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, headerH + legendH - 2, width, 2);

    const legendItems = [
      { fill: '#E2E8F0', stroke: '#94A3B8', text: 'Disponible (' + counts.disponibles + ')' },
      { fill: '#FEF08A', stroke: '#EAB308', text: 'Reservada (' + counts.reservadas + ')' },
      { fill: '#BBF7D0', stroke: '#16A34A', text: 'Vendida (' + counts.vendidas + ')' }
    ];
    ctx.font = '700 21px ' + fontStack;
    const swatchSize = 20;
    const swatchGap = 10;
    const itemGap = 44;
    let totalLegendW = 0;
    const itemWidths = legendItems.map((it) => {
      const w = swatchSize + swatchGap + ctx.measureText(it.text).width;
      totalLegendW += w;
      return w;
    });
    totalLegendW += itemGap * (legendItems.length - 1);

    let lx = Math.floor((width - totalLegendW) / 2);
    const ly = headerH + Math.floor((legendH - 2) / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < legendItems.length; i++) {
      const it = legendItems[i];
      drawRoundedRect(ctx, lx, ly - swatchSize / 2, swatchSize, swatchSize, 5);
      ctx.fillStyle = it.fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = it.stroke;
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.fillText(it.text, lx + swatchSize + swatchGap, ly + 1);
      lx += itemWidths[i] + itemGap;
    }

    const cardThemes = {
      disponible: {
        bg: '#F1F5F9',
        border: '#94A3B8',
        topBar: '#64748B',
        numColor: '#0F172A',
        divider: '#CBD5E1',
        label: 'DISPONIBLE',
        labelColor: '#475569'
      },
      reservada: {
        bg: '#FEF08A',
        border: '#EAB308',
        topBar: '#CA8A04',
        numColor: '#713F12',
        divider: '#EAB308',
        label: 'RESERVADA',
        labelColor: '#854D0E'
      },
      vendida: {
        bg: '#BBF7D0',
        border: '#16A34A',
        topBar: '#15803D',
        numColor: '#14532D',
        divider: '#4ADE80',
        label: 'VENDIDA',
        labelColor: '#15803D'
      }
    };

    // Cuadrícula de todas las boletas con su estado
    const totalGridW = cols * cellW + (cols - 1) * gap;
    const startX = Math.floor((width - totalGridW) / 2);
    const startY = headerH + legendH + gridPadTop;

    for (let i = 0; i < count; i++) {
      const t = allTickets[i];
      const est = (t.estado === 'vendida' || t.estado === 'reservada') ? t.estado : 'disponible';
      const theme = cardThemes[est];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cellW + gap);
      const y = startY + row * (cellH + gap);

      // Tarjeta
      drawRoundedRect(ctx, x, y, cellW, cellH, 14);
      ctx.fillStyle = theme.bg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.border;
      ctx.stroke();

      // Barra superior según estado
      ctx.save();
      drawRoundedRect(ctx, x, y, cellW, cellH, 14);
      ctx.clip();
      ctx.fillStyle = theme.topBar;
      ctx.fillRect(x, y, cellW, 6);
      ctx.restore();

      const nums = [t.numero, t.numero2, t.numero3]
        .map((n) => String(n || '').trim())
        .filter(Boolean);

      const contentTop = y + 10;
      const labelH = 22;
      const numsAreaH = cellH - 12 - labelH;
      const lineStep = numsAreaH / Math.max(1, nums.length);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = theme.numColor;
      const fontSize = maxOps === 3 ? (cols >= 6 ? 21 : 24) : (maxOps === 2 ? 25 : (cols >= 8 ? 22 : 27));
      ctx.font = '800 ' + fontSize + 'px ' + fontStack;

      for (let j = 0; j < nums.length; j++) {
        const ny = contentTop + j * lineStep + lineStep / 2;
        ctx.fillText(nums[j], x + cellW / 2, ny);
        if (j < nums.length - 1) {
          ctx.beginPath();
          ctx.strokeStyle = theme.divider;
          ctx.lineWidth = 1.2;
          const divY = contentTop + (j + 1) * lineStep;
          ctx.moveTo(x + 22, divY);
          ctx.lineTo(x + cellW - 22, divY);
          ctx.stroke();
        }
      }

      // Etiqueta inferior según estado
      ctx.font = '700 12px ' + fontStack;
      ctx.fillStyle = theme.labelColor;
      ctx.fillText(theme.label, x + cellW / 2, y + cellH - 12);
    }

    // Pie de imagen
    const footerY = height - footerH;
    ctx.fillStyle = '#EFF6FF';
    ctx.fillRect(0, footerY, width, footerH);
    ctx.fillStyle = '#BFDBFE';
    ctx.fillRect(0, footerY, width, 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1E3A8A';
    ctx.font = '700 22px ' + fontStack;
    ctx.fillText('👉 Escríbeme por WhatsApp o elige tu número directamente en:', width / 2, footerY + 32);

    ctx.fillStyle = '#0D3D99';
    ctx.font = '800 24px ' + fontStack;
    const urlLines = wrapCanvasText(ctx, shareUrl, innerW, 1);
    ctx.fillText(urlLines[0], width / 2, footerY + 66);

    return canvas;
  }

  function downloadCanvasBlob(blob, now) {
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes());
    const filename = 'tablero-boletas-' + stamp + '.png';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  let activeShareData = { blob: null, objectUrl: '', msg: '', now: null };

  function isMobileShareDevice() {
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  function setShareModalStatus(kind, text) {
    const el = document.getElementById('shareModalStatus');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.className = 'share-modal-status';
      el.textContent = '';
      return;
    }
    el.className = 'share-modal-status ' + (kind === 'warn' ? 'is-warn' : 'is-ok');
    el.textContent = text;
    el.style.display = 'block';
  }

  async function copyPngBlobToClipboard(blob) {
    if (!blob) return { ok: false };
    if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof ClipboardItem === 'undefined') {
      return { ok: false };
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return { ok: true };
    } catch (err) {
      return { ok: false };
    }
  }

  async function openShareTicketsModal(btn) {
    const allTickets = Array.isArray(state.tickets) ? state.tickets : [];
    if (allTickets.length === 0) {
      showToast('No hay boletas cargadas para compartir en este momento.');
      return;
    }

    const counts = { total: allTickets.length, disponibles: 0, reservadas: 0, vendidas: 0 };
    for (let i = 0; i < allTickets.length; i++) {
      const est = allTickets[i].estado || 'disponible';
      if (est === 'vendida') counts.vendidas++;
      else if (est === 'reservada') counts.reservadas++;
      else counts.disponibles++;
    }

    const originalText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Generando imagen...';
    }

    try {
      const now = new Date();
      const shareUrl = getCurrentPublicShareUrl();
      const msg = buildShareTicketsWhatsAppMessage(counts, now, shareUrl);
      const canvas = renderTicketsBoardCanvas(allTickets, counts, now, shareUrl);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('No se pudo generar la imagen del tablero.');

      if (activeShareData.objectUrl) {
        try { URL.revokeObjectURL(activeShareData.objectUrl); } catch (e) {}
      }
      const objectUrl = URL.createObjectURL(blob);
      activeShareData = { blob, objectUrl, msg, now };

      const imgEl = document.getElementById('sharePreviewImg');
      if (imgEl) imgEl.src = objectUrl;
      const msgEl = document.getElementById('shareMessagePreview');
      if (msgEl) msgEl.textContent = msg;
      const hintEl = document.getElementById('shareModalHint');
      if (hintEl) {
        hintEl.innerHTML = isMobileShareDevice()
          ? 'Revisa la imagen del tablero. Al tocar <strong>Compartir en WhatsApp</strong> se abrirá el menú de tu celular con la foto lista para enviar (y el texto se copia de respaldo).'
          : 'Revisa la imagen del tablero. Al tocar <strong>Compartir en WhatsApp</strong> se copia al portapapeles para pegar con <strong>Ctrl + V</strong>, o puedes descargarla.';
      }
      setShareModalStatus('', '');
      openModal('shareTicketsModal');
    } catch (err) {
      showToast((err && err.message) ? err.message : 'No se pudo generar la vista previa del tablero.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = originalText || '📲 Compartir por WhatsApp';
      }
    }
  }

  async function shareModalOpenWhatsApp() {
    if (!activeShareData.blob) return;

    if (isMobileShareDevice() && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
      const file = new File([activeShareData.blob], 'tablero-boletas.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(activeShareData.msg).catch(() => {});
          }
        } catch (e) {}
        try {
          await navigator.share({
            files: [file],
            title: 'Tablero de boletas',
            text: activeShareData.msg
          });
          setShareModalStatus('ok', '✅ Tablero compartido. Si WhatsApp no pegó el texto, ya está copiado para pegarlo.');
          return;
        } catch (shareErr) {
          if (shareErr && shareErr.name === 'AbortError') return;
        }
      }
    }

    // Copiar de forma síncrona dentro del gesto del clic (sin await previo)
    const clipPromise = copyPngBlobToClipboard(activeShareData.blob);
    const clipRes = await clipPromise;
    if (!clipRes.ok) {
      downloadCanvasBlob(activeShareData.blob, activeShareData.now || new Date());
    }

    const waUrl = 'https://api.whatsapp.com/send?text=' + encodeURIComponent(activeShareData.msg);
    const waWin = window.open(waUrl, '_blank', 'noopener,noreferrer');
    if (!waWin) {
      const msgStatus = clipRes.ok
        ? '✅ Imagen copiada al portapapeles. Permite ventanas emergentes o abre WhatsApp y pega con Ctrl + V.'
        : '📥 Imagen descargada (el navegador bloqueó el portapapeles). Permite ventanas emergentes para abrir WhatsApp.';
      setShareModalStatus(clipRes.ok ? 'ok' : 'warn', msgStatus);
      showToast(msgStatus, 6500);
      return;
    }

    const msgStatus = clipRes.ok
      ? '✅ ¡Imagen copiada al portapapeles! En el chat de WhatsApp presiona Ctrl + V para pegarla junto al mensaje.'
      : '📥 Tu navegador bloqueó copiar imágenes, así que descargamos el PNG. Adjúntalo en WhatsApp junto al mensaje.';
    setShareModalStatus(clipRes.ok ? 'ok' : 'warn', msgStatus);
    showToast(msgStatus, 6500);
  }

  async function shareModalCopyImage() {
    if (!activeShareData.blob) return;
    const clipRes = await copyPngBlobToClipboard(activeShareData.blob);
    if (clipRes.ok) {
      const text = '✅ ¡Imagen copiada al portapapeles! Pégala en WhatsApp con Ctrl + V.';
      setShareModalStatus('ok', text);
      showToast(text, 5000);
    } else {
      const text = '⚠️ Tu navegador bloqueó copiar imágenes al portapapeles (verifica estar en https://rifity.cesargutierrez.app y no en vista embebida). Usa "Descargar imagen".';
      setShareModalStatus('warn', text);
      showToast(text, 6500);
    }
  }

  function shareModalDownloadImage() {
    if (!activeShareData.blob) return;
    downloadCanvasBlob(activeShareData.blob, activeShareData.now || new Date());
    const text = '💾 Imagen descargada. Ya puedes adjuntarla en WhatsApp o subirla a tus Estados.';
    setShareModalStatus('ok', text);
    showToast(text, 5000);
  }

  async function shareModalCopyText(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!activeShareData.msg) return;
    try {
      await navigator.clipboard.writeText(activeShareData.msg);
      const text = '✅ Mensaje de WhatsApp copiado al portapapeles.';
      setShareModalStatus('ok', text);
      showToast(text, 4000);
    } catch (err) {
      const text = '⚠️ No se pudo copiar el texto automáticamente. Ábrelo y selecciónalo manualmente.';
      setShareModalStatus('warn', text);
    }
  }

  function openModal(id) {
    document.getElementById(id).classList.add('open');
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
    if (id === 'reserveModal' && !isRouletteRunning) {
      const grid = document.getElementById('ticketGrid');
      if (grid) {
        grid.querySelectorAll('.roulette-winner').forEach((el) => el.classList.remove('roulette-winner'));
      }
    }
  }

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

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isSafeHttpUrl(url) {
    return /^https?:\/\/.+/i.test(String(url || '').trim());
  }

  function setVisible(id, visible, displayVal) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.display = visible ? (displayVal || '') : 'none';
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

  function parseRewardPlans(rawJson) {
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

  function pickDestinationEmoji(titulo) {
    const t = String(titulo || '').toLowerCase();
    if (/playa|mar|isla|bah[ií]a|costa/.test(t)) return '🏖️';
    if (/canal|esclusa|miraflores|barco|b[uo]que/.test(t)) return '🚢';
    if (/universidad|campus|utp|facultad|acad[eé]mic/.test(t)) return '🎓';
    if (/puerto|portuari|log[ií]stic|zona franca|contene/.test(t)) return '⚓';
    if (/empresa|producci|f[aá]brica|industri|planta/.test(t)) return '🏭';
    if (/ciudad|capital|casco|centro|panam/.test(t)) return '🌆';
    return '📍';
  }

  function renderMissionDestinations(destinos) {
    const showcase = document.getElementById('misionDestinosShowcase');
    const grid = document.getElementById('misionDestinosGrid');
    const countEl = document.getElementById('misionDestinosCount');
    if (!showcase || !grid) return;

    const list = Array.isArray(destinos) ? destinos : [];
    state.destinos = list;
    if (list.length === 0) {
      grid.innerHTML = '';
      showcase.style.display = 'none';
      return;
    }

    if (countEl) {
      countEl.textContent = list.length + (list.length === 1 ? ' parada' : ' paradas');
    }

    grid.innerHTML = list.map((d, idx) => {
      const stopNum = String(idx + 1).padStart(2, '0');
      const tone = idx % 4;
      const hasPhoto = Boolean(d.foto_url && d.foto_url.trim());
      const mediaInner = hasPhoto
        ? '<img class="destino-card-img" src="' + escapeHtml(d.foto_url) + '" alt="' + escapeHtml(d.titulo) + '" referrerpolicy="no-referrer" />' +
          '<span class="destino-zoom-badge" aria-hidden="true">🔍 Ver</span>'
        : '<div class="destino-card-placeholder destino-tone-' + tone + '">' +
            '<span class="destino-placeholder-emoji" aria-hidden="true">' + pickDestinationEmoji(d.titulo) + '</span>' +
          '</div>';
      const descText = d.descripcion ? escapeHtml(d.descripcion) : 'Parada incluida en nuestro itinerario oficial.';
      return (
        '<button type="button" class="destino-card" data-didx="' + idx + '" aria-label="Ver detalles de ' + escapeHtml(d.titulo) + '">' +
          '<div class="destino-card-media">' +
            mediaInner +
            '<span class="destino-stop-badge">Parada ' + stopNum + '</span>' +
          '</div>' +
          '<div class="destino-card-body">' +
            '<h4>' + escapeHtml(d.titulo) + '</h4>' +
            '<p>' + descText + '</p>' +
          '</div>' +
        '</button>'
      );
    }).join('');

    let photoCursor = 0;
    list.forEach((d) => {
      if (d.foto_url && d.foto_url.trim()) {
        const imgs = grid.querySelectorAll('.destino-card-img');
        if (imgs[photoCursor]) applySafeImageSrc(imgs[photoCursor], d.foto_url);
        photoCursor++;
      }
    });

    showcase.style.display = 'block';
  }

  function openDestinoDetailModal(idx) {
    const list = Array.isArray(state.destinos) ? state.destinos : [];
    const d = list[idx];
    if (!d) return;
    const stopNum = String(idx + 1).padStart(2, '0');
    const imgEl = document.getElementById('destinoModalImg');
    const fallbackEl = document.getElementById('destinoModalFallback');
    const emojiEl = document.getElementById('destinoModalEmoji');
    const badgeEl = document.getElementById('destinoModalStopBadge');
    const titleEl = document.getElementById('destinoModalTitle');
    const descEl = document.getElementById('destinoModalDesc');
    if (badgeEl) badgeEl.textContent = 'Parada ' + stopNum;
    if (titleEl) titleEl.textContent = d.titulo || '';
    if (descEl) descEl.textContent = d.descripcion || 'Parada incluida en el itinerario oficial de la misión.';
    if (d.foto_url && d.foto_url.trim()) {
      if (imgEl) {
        applySafeImageSrc(imgEl, d.foto_url);
        imgEl.alt = d.titulo || '';
        imgEl.style.display = 'block';
      }
      if (fallbackEl) fallbackEl.style.display = 'none';
    } else {
      if (imgEl) {
        applySafeImageSrc(imgEl, '');
        imgEl.style.display = 'none';
      }
      if (fallbackEl) {
        fallbackEl.className = 'destino-card-placeholder destino-tone-' + (idx % 4);
        fallbackEl.style.display = 'flex';
      }
      if (emojiEl) emojiEl.textContent = pickDestinationEmoji(d.titulo);
    }
    openModal('destinoDetailModal');
  }

  function renderTiers() {
    const c = state.config;
    const grid = document.getElementById('tiersGrid');
    if (!grid) return;

    const plans = parseRewardPlans(c.planes_aportes_json);
    const wa = String(c.whatsapp_numero || '573188741217').replace(/\D/g, '');
    const disabledAttr = isCampaignReadOnly() ? ' disabled' : '';

    let html = plans.map(function (p) {
      const isFree = Boolean(p.es_libre || Number(p.monto || 0) <= 0);
      const featuredCls = p.destacado ? ' featured' : '';
      const freeCls = isFree ? ' tier-free' : '';
      const badgeHtml = p.badge ? '<span class="tier-badge">' + escapeHtml(p.badge) + '</span>' : '';
      const btnCls = p.destacado ? 'btn-gold' : 'btn-primary';
      if (isFree) {
        const freeTitle = p.titulo || 'Aporte Libre';
        const amtLabel = p.monto_texto || 'Tú eliges';
        const btnText = freeTitle.toLowerCase() === 'aporte libre'
          ? '✨ Registrar aporte libre'
          : ('✨ Registrar ' + freeTitle.toLowerCase());
        return (
          '<div class="tier-card' + freeCls + featuredCls + '">' +
            badgeHtml +
            '<div class="tier-icon">' + escapeHtml(p.icono || '✨') + '</div>' +
            '<h3>' + escapeHtml(freeTitle) + '</h3>' +
            '<div class="tier-amount">' + escapeHtml(amtLabel) + '</div>' +
            '<p>' + escapeHtml(p.descripcion || '') + '</p>' +
            '<button type="button" class="btn ' + btnCls + ' btn-tier" data-amount="" data-cat="' + escapeHtml(freeTitle) + '"' + disabledAttr + '>' + escapeHtml(btnText) + '</button>' +
          '</div>'
        );
      }
      const monto = Number(p.monto || 0);
      const montoFmt = '$' + monto.toLocaleString('es-CO');
      const catVal = (p.titulo || 'Plan') + ' (' + montoFmt + ')';
      return (
        '<div class="tier-card' + featuredCls + '">' +
          badgeHtml +
          '<div class="tier-icon">' + escapeHtml(p.icono || '✨') + '</div>' +
          '<h3>' + escapeHtml(p.titulo || '') + '</h3>' +
          '<div class="tier-amount">' + montoFmt + '</div>' +
          '<p>' + escapeHtml(p.descripcion || '') + '</p>' +
          '<button type="button" class="btn ' + btnCls + ' btn-tier" data-amount="' + monto + '" data-cat="' + escapeHtml(catVal) + '"' + disabledAttr + '>Aportar ' + montoFmt + '</button>' +
        '</div>'
      );
    }).join('');

    if (c.sec_patrocinador_plan === 'true' && c.patrocinador_titulo) {
      const spBadge = c.patrocinador_badge || '📱 Patrocinador Oficial';
      const spTitle = c.patrocinador_titulo || 'Patrocinador de Contenido · iPhone Pro';
      const spSub = c.patrocinador_subtitulo || 'Patrocinio en especie (iPhone de última categoría Pro)';
      const spDesc = c.patrocinador_descripcion || '';
      const spBenefits = String(c.patrocinador_beneficios || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      const campTitleForSponsor = c.campaign_nombre || 'la campaña';
      const spWaUrl = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Hola! Estoy interesado en ser Patrocinador Oficial para ' + campTitleForSponsor + '.');

      html +=
        '<div class="tier-card tier-sponsor">' +
          '<span class="tier-badge">' + escapeHtml(spBadge) + '</span>' +
          '<div class="sponsor-card-main">' +
            '<div class="tier-icon">📱</div>' +
            '<h3>' + escapeHtml(spTitle) + '</h3>' +
            '<div class="tier-amount sponsor-sub-amount">' + escapeHtml(spSub) + '</div>' +
            '<p>' + escapeHtml(spDesc) + '</p>' +
            '<a id="btnSponsorWa" href="' + escapeHtml(spWaUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-gold">💬 Quiero ser Patrocinador Oficial (WhatsApp)</a>' +
          '</div>' +
          '<div class="sponsor-benefits">' +
            '<h4>¿Qué recibe nuestro Patrocinador Oficial?</h4>' +
            '<ul>' +
              spBenefits.map(function (b) { return '<li>' + escapeHtml(b) + '</li>'; }).join('') +
            '</ul>' +
          '</div>' +
        '</div>';
    }

    grid.innerHTML = html;

    const sel = document.getElementById('donCategory');
    if (sel) {
      let hasFreeOpt = false;
      let opts = plans.map(function (p) {
        const isFree = Boolean(p.es_libre || Number(p.monto || 0) <= 0);
        if (isFree) {
          hasFreeOpt = true;
          const freeLabel = p.titulo || 'Aporte Libre';
          return '<option value="' + escapeHtml(freeLabel) + '">' + escapeHtml(freeLabel) + '</option>';
        }
        const montoFmt = '$' + Number(p.monto || 0).toLocaleString('es-CO');
        const label = (p.titulo || 'Plan') + ' (' + montoFmt + ')';
        return '<option value="' + escapeHtml(label) + '">' + escapeHtml(label) + '</option>';
      }).join('');
      if (!hasFreeOpt) opts += '<option value="Aporte Libre">Aporte Libre</option>';
      sel.innerHTML = opts;
    }
  }

  function applyConfig() {
    const c = state.config;
    const d = window.PANAMA_CONFIG.DEFAULTS;
    const isMaster = c.is_master_page !== false && c.is_master_page !== 'false';

    // Colores institucionales por campaña + Analítica GA4 + Metadatos dinámicos
    applyInstitutionalColors(c.color_primario, c.color_acento);
    initGa4Analytics(c.ga4_measurement_id);
    const dynTitle = (c.titulo_hero || c.campaign_nombre || 'Rifity · Control de Boletas').trim();
    document.title = dynTitle + ' · Rifity';
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', dynTitle + ' · Rifity');
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc && c.subtitulo_hero) ogDesc.setAttribute('content', c.subtitulo_hero);

    // Visibilidad de secciones y enlaces
    const showBoletas = c.sec_boletas !== 'false';
    const showAportes = c.sec_aportes !== 'false';
    const showHistoria = c.sec_historia !== 'false';
    const showCarrusel = isMaster && c.sec_carrusel !== 'false';
    const showMision = c.sec_mision !== 'false';
    const showTerminos = c.sec_terminos !== 'false';

    setVisible('boletas', showBoletas, 'block');
    setVisible('navBoletasLink', showBoletas, '');
    setVisible('heroBtnBoletas', showBoletas, 'inline-flex');

    setVisible('aportes', showAportes, 'block');
    setVisible('navAportesLink', showAportes, '');
    setVisible('heroBtnAportes', showAportes, 'inline-flex');

    setVisible('nosotros', showHistoria, 'block');
    setVisible('navNosotrosLink', showHistoria, '');
    setVisible('galleryWrapper', showCarrusel, 'block');

    setVisible('universidad', showMision, 'block');
    setVisible('navUniversidadLink', showMision, '');

    setVisible('terminos', showTerminos, 'block');
    setVisible('navTerminosLink', showTerminos, '');

    document.getElementById('heroTitle').textContent = c.titulo_hero || d.titulo_hero;
    document.getElementById('heroSubtitle').textContent = c.subtitulo_hero || d.subtitulo_hero;
    const bTag = document.getElementById('boletasTag');
    const bTitle = document.getElementById('boletasTitle');
    const bSub = document.getElementById('boletasSubtitle');
    const bPriceLbl = document.getElementById('ticketPriceLabel');
    if (bTag) bTag.textContent = c.boletas_tag || d.boletas_tag || 'Apóyanos con tu boleta';
    if (bTitle) bTitle.textContent = c.boletas_titulo || d.boletas_titulo || 'Elige tu boleta de la suerte';
    if (bSub) {
      const subTxt = c.boletas_subtitulo !== undefined && String(c.boletas_subtitulo).trim() !== ''
        ? String(c.boletas_subtitulo).trim()
        : (d.boletas_subtitulo || '');
      bSub.textContent = subTxt;
      bSub.style.display = subTxt ? '' : 'none';
    }
    if (bPriceLbl) {
      const lblTxt = String(c.boletas_precio_label || d.boletas_precio_label || 'Valor de cada boleta:').trim();
      bPriceLbl.textContent = lblTxt + ' ';
    }
    document.getElementById('ticketPriceDisplay').textContent = formatCOP(c.precio_boleta || 40000);
    const bonusEl = document.getElementById('ticketBonusNote');
    if (bonusEl) {
      const bonusTxt = c.info_sorteo !== undefined ? String(c.info_sorteo).trim() : (d.info_sorteo || '');
      bonusEl.textContent = bonusTxt;
      bonusEl.style.display = bonusTxt ? '' : 'none';
    }

    const rawNequiInput = String(c.nequi_numero != null ? c.nequi_numero : (isMaster ? '3188741217' : '')).trim();
    const rawNequiStr = /^x[\sx]*$/i.test(rawNequiInput) ? '' : rawNequiInput;
    const rawNequiDigits = rawNequiStr.replace(/\D/g, '');
    const formattedNequi = rawNequiDigits
      ? (rawNequiDigits.length === 10
        ? rawNequiDigits.slice(0, 3) + ' ' + rawNequiDigits.slice(3, 6) + ' ' + rawNequiDigits.slice(6)
        : rawNequiDigits)
      : rawNequiStr;
    const rawBrebInput = String(c.breb_llave != null ? c.breb_llave : (isMaster ? '1116243119' : '')).trim();
    const rawBreb = /^x[\sx]*$/i.test(rawBrebInput) ? '' : rawBrebInput;

    const hasNequi = Boolean(formattedNequi);
    const hasBreb = Boolean(rawBreb);

    document.getElementById('nequiNumberDisplay').textContent = formattedNequi || '';
    document.getElementById('brebKeyDisplay').textContent = rawBreb || '';
    const isMinors = isMinorsModeActive();
    const holderEl = document.getElementById('nequiHolderDisplay');
    if (holderEl) {
      const holderPrefix = isMinors ? 'Acudiente / Tesorería responsable: ' : 'Titular: ';
      holderEl.textContent = c.nequi_titular ? (holderPrefix + c.nequi_titular) : '';
      holderEl.style.display = c.nequi_titular ? '' : 'none';
    }
    const minorsBannerEl = document.getElementById('minorsGuardBanner');
    if (minorsBannerEl) {
      if (isMinors) {
        minorsBannerEl.innerHTML = '🏫 <strong>Campaña escolar supervisada (Ley 1581):</strong> Por protección de menores de edad, los recaudos se reciben únicamente a nombre del acudiente adulto o tesorería responsable y no se solicitan videollamadas con estudiantes.';
        minorsBannerEl.style.display = 'block';
      } else {
        minorsBannerEl.style.display = 'none';
      }
    }
    setVisible('nequiMethodCard', hasNequi, 'flex');
    setVisible('brebMethodCard', hasBreb, 'flex');
    setVisible('paymentMethodsRow', hasNequi || hasBreb, 'grid');

    const heroBtnAportes = document.getElementById('heroBtnAportes');
    if (heroBtnAportes) {
      if (hasNequi && hasBreb) heroBtnAportes.textContent = '💜 Aportar (Nequi / Bre-B)';
      else if (hasNequi) heroBtnAportes.textContent = '💜 Aportar (Nequi)';
      else if (hasBreb) heroBtnAportes.textContent = '💜 Aportar (Bre-B)';
      else heroBtnAportes.textContent = '💜 Apoyar campaña';
    }

    const payParts = [];
    if (hasNequi) payParts.push('Nequi <strong>' + escapeHtml(formattedNequi) + '</strong>');
    if (hasBreb) payParts.push('llave Bre-B <strong>' + escapeHtml(rawBreb) + '</strong>');
    const payMethodsHtml = payParts.length ? payParts.join(' o ') : 'coordinación directa por WhatsApp';
    const videoCallHint = isMinors
      ? ' Todos los recaudos son verificados por el acudiente o tesorería responsable.'
      : ' Si tienes dudas al consignar, siempre es bueno hacer una videollamada 😊';

    const reservePayText = document.getElementById('reserveSuccessPaymentText');
    if (reservePayText) {
      reservePayText.innerHTML = 'Muchas gracias por apoyarnos. Puedes coordinar el pago en efectivo o por ' + payMethodsHtml + '.' + videoCallHint;
    }
    const donModalInfo = document.getElementById('donationModalPaymentInfo');
    if (donModalInfo) {
      donModalInfo.innerHTML = 'Realiza tu transferencia por ' + payMethodsHtml + ' y regístrala aquí para confirmarte.' + (isMinors ? '' : ' <em>Si tienes dudas al consignar, siempre es bueno hacer una videollamada 😊</em>');
    }
    const copyRow = document.getElementById('reserveSuccessCopyRow');
    const btnSuccNequi = document.getElementById('btnSuccessCopyNequi');
    const btnSuccBreb = document.getElementById('btnSuccessCopyBreb');
    if (copyRow) copyRow.style.display = (hasNequi || hasBreb) ? 'flex' : 'none';
    if (btnSuccNequi) btnSuccNequi.style.display = hasNequi ? 'inline-flex' : 'none';
    if (btnSuccBreb) btnSuccBreb.style.display = hasBreb ? 'inline-flex' : 'none';
    const donMethodEl = document.getElementById('donMethod');
    if (donMethodEl) {
      const nequiOpt = donMethodEl.querySelector('option[value="Nequi"]');
      const brebOpt = donMethodEl.querySelector('option[value="Bre-B"]');
      if (nequiOpt) {
        nequiOpt.textContent = hasNequi ? ('Nequi (' + formattedNequi + ')') : 'Nequi';
        nequiOpt.style.display = hasNequi ? '' : 'none';
        nequiOpt.disabled = !hasNequi;
      }
      if (brebOpt) {
        brebOpt.textContent = hasBreb ? ('Llave Bre-B (' + rawBreb + ')') : 'Llave Bre-B';
        brebOpt.style.display = hasBreb ? '' : 'none';
        brebOpt.disabled = !hasBreb;
      }
      if ((donMethodEl.value === 'Nequi' && !hasNequi) || (donMethodEl.value === 'Bre-B' && !hasBreb)) {
        const firstEnabled = Array.from(donMethodEl.options).find((o) => !o.disabled);
        if (firstEnabled) donMethodEl.value = firstEnabled.value;
      }
    }

    const wa = String(c.whatsapp_numero || (isMaster ? '573188741217' : '')).replace(/\D/g, '');
    const trustBarEl = document.getElementById('nequiTrustBar');
    if (trustBarEl) {
      trustBarEl.style.display = isMinors ? 'none' : '';
    }
    const videoCallBtn = document.getElementById('btnVideoCallWa');
    if (videoCallBtn) {
      if (wa && !isMinors) {
        const campLabelWa = c.campaign_nombre || 'la campaña';
        videoCallBtn.style.display = 'inline-flex';
        videoCallBtn.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Hola! Quisiera hacer una videollamada rápida antes de consignar para ' + campLabelWa + ' 😊');
      } else {
        videoCallBtn.style.display = 'none';
      }
    }

    const footerWa = document.getElementById('footerGetAppWa');
    if (footerWa) {
      const creatorWa = String(c.creator_whatsapp || d.creator_whatsapp || '573188741217').replace(/\D/g, '');
      footerWa.href = 'https://wa.me/' + creatorWa + '?text=' + encodeURIComponent('Hola César! Quiero usar Rifity para crear mi propia página de boletas y crowdfunding.');
    }

    if (!isMaster && c.nombres_pareja) {
      document.title = c.nombres_pareja + ' · Rifity';
    } else if (c.campaign_nombre) {
      document.title = 'Rifity · ' + c.campaign_nombre;
    } else {
      document.title = 'Rifity · Rumbo a Panamá 2027';
    }

    const brandBadge = document.getElementById('brandCampaignBadge');
    if (brandBadge) brandBadge.textContent = c.campaign_nombre || 'Rumbo a Panamá 2027';

    const heroPill = document.getElementById('heroPill');
    if (heroPill) heroPill.textContent = c.campaign_hero_pill || '🎓 Movilidad Académica y Empresarial Internacional · Mayo 2027';

    const univLogoWrap = document.getElementById('heroUniversityLogoWrap');
    const univLogoImg = document.getElementById('heroUniversityLogo');
    const univLogoUrl = String(c.universidad_logo_url || '').trim();
    if (univLogoWrap && univLogoImg) {
      if (univLogoUrl) {
        applySafeImageSrc(univLogoImg, univLogoUrl);
        univLogoImg.alt = c.campaign_institucion || c.mision_tag || 'Logo institucional';
        univLogoWrap.style.display = 'flex';
      } else {
        applySafeImageSrc(univLogoImg, '');
        univLogoWrap.style.display = 'none';
      }
    }

    const isRifaMode = c.campaign_visual_mode === 'rifa';
    const originName = c.ciudad_origen || 'Cali, Colombia';
    const destName = c.ciudad_destino || 'Ciudad de Panamá';
    const mapTitle = document.getElementById('mapCardTitle');
    if (mapTitle) {
      mapTitle.textContent = isRifaMode
        ? (c.campaign_ruta_titulo || ('🎟️ ' + (c.campaign_nombre || 'Campaña Oficial')))
        : (c.campaign_ruta_titulo || ('🌎 Ruta ' + originName + ' → ' + destName));
    }

    const mapWrap = document.getElementById('mapCanvasWrap');
    const rifaBanner = document.getElementById('rifaVisualBanner');
    if (mapWrap) mapWrap.style.display = isRifaMode ? 'none' : 'block';
    if (rifaBanner) {
      rifaBanner.style.display = isRifaMode ? 'block' : 'none';
      if (isRifaMode) {
        const bannerImg = document.getElementById('rifaBannerImg');
        const bannerTitle = document.getElementById('rifaBannerTitle');
        const bannerMeta = document.getElementById('rifaBannerMeta');
        const src = (c.campaign_banner_url && c.campaign_banner_url.trim())
          ? c.campaign_banner_url.trim()
          : ((c.mision_imagen_url && c.mision_imagen_url.trim()) ? c.mision_imagen_url.trim() : (window.PANAMA_CONFIG.DEFAULT_MISSION_POSTER || window.PANAMA_POSTER_DATA || 'img/mision-panama-uniajc.jpg'));
        if (bannerImg) applySafeImageSrc(bannerImg, src);
        if (bannerTitle) bannerTitle.textContent = c.campaign_nombre || '';
        if (bannerMeta) {
          const parts = [];
          if (c.campaign_institucion) parts.push(c.campaign_institucion);
          if (c.campaign_fecha_fin) parts.push('Cierre: ' + c.campaign_fecha_fin);
          bannerMeta.textContent = parts.join(' · ') || 'Avance en tiempo real';
        }
      }
    }

    const progLabel = document.getElementById('progressHeaderLabel');
    if (progLabel) {
      progLabel.innerHTML = isRifaMode
        ? '<strong>Avance de la meta</strong> (actualizado con cada boleta y aporte recibido)'
        : '<strong>Progreso del vuelo</strong> (el avión avanza con cada boleta y aporte recibido hacia la meta)';
    }

    const closed = isCampaignReadOnly();
    const closedBanner = document.getElementById('campaignClosedBanner');
    if (closedBanner) {
      if (closed) {
        closedBanner.innerHTML = '🏁 <strong>Campaña Finalizada</strong>' +
          (c.campaign_fecha_fin ? ' (cierre: ' + escapeHtml(c.campaign_fecha_fin) + ')' : '') +
          ' · Las reservas y aportes están cerrados. Puedes consultar el avance final y los ganadores por transparencia.';
        closedBanner.style.display = 'block';
      } else {
        closedBanner.style.display = 'none';
      }
    }
    const btnRandomTicket = document.getElementById('btnRandomTicket');
    if (btnRandomTicket && !isRouletteRunning) btnRandomTicket.disabled = closed;

    document.getElementById('aportesTitle').textContent = c.aportes_titulo || d.aportes_titulo;
    document.getElementById('aportesSubtitle').textContent = c.aportes_subtitulo || d.aportes_subtitulo;
    renderTiers();

    const sponsorBanner = document.getElementById('sponsorBanner');
    const sponsorContent = document.getElementById('sponsorBannerContent');
    if (sponsorBanner && sponsorContent) {
      const spName = String(c.sponsor_nombre || '').trim();
      const spLogo = String(c.sponsor_logo_url || '').trim();
      const spWeb = String(c.sponsor_web_url || '').trim();
      if (spLogo || spName) {
        let inner = '';
        if (spLogo) {
          inner += '<img src="' + escapeHtml(spLogo) + '" referrerpolicy="no-referrer" alt="' + escapeHtml(spName || 'Patrocinador Oficial') + '" class="sponsor-banner-logo" />';
        }
        if (spName) {
          inner += '<span class="sponsor-banner-name">' + escapeHtml(spName) + '</span>';
        }
        if (isSafeHttpUrl(spWeb)) {
          sponsorContent.innerHTML = '<a href="' + escapeHtml(spWeb) + '" target="_blank" rel="noopener noreferrer" class="sponsor-banner-link">' + inner + '</a>';
        } else {
          sponsorContent.innerHTML = '<div class="sponsor-banner-link">' + inner + '</div>';
        }
        const spLogoNode = sponsorContent.querySelector('.sponsor-banner-logo');
        if (spLogoNode && spLogo) applySafeImageSrc(spLogoNode, spLogo);
        sponsorBanner.style.display = 'flex';
      } else {
        sponsorContent.innerHTML = '';
        sponsorBanner.style.display = 'none';
      }
    }

    // ¿Quién soy? / Nuestra Historia y Carrusel (carrusel solo Maestro)
    document.getElementById('historiaTag').textContent = c.historia_tag || '¿Quién soy?';
    document.getElementById('coupleNames').textContent = c.nombres_pareja || (isMaster ? d.nombres_pareja : '');
    document.getElementById('coupleCareer').textContent = c.carrera_pareja || (isMaster ? d.carrera_pareja : '');
    const customMainPhoto = (c.foto_pareja_url && c.foto_pareja_url.trim()) ? c.foto_pareja_url.trim() : '';
    const couplePhotoCard = document.getElementById('couplePhotoCard');
    const coupleMainPhotoEl = document.getElementById('coupleMainPhoto');
    const couplePhotoPhEl = document.getElementById('couplePhotoPlaceholder');
    const coupleCaptionEl = document.getElementById('couplePhotoCaption');
    const coupleLayout = document.getElementById('coupleLayout');
    if (couplePhotoCard) couplePhotoCard.style.display = '';
    if (coupleLayout) coupleLayout.style.gridTemplateColumns = '';
    if (customMainPhoto || isMaster) {
      if (coupleMainPhotoEl) {
        applySafeImageSrc(coupleMainPhotoEl, customMainPhoto || (window.PANAMA_CONFIG.DEFAULT_COUPLE_PHOTO || window.PANAMA_COUPLE_PHOTO || 'img/cesar-nathaly-caribe.jpg'));
        coupleMainPhotoEl.style.display = 'block';
      }
      if (couplePhotoPhEl) couplePhotoPhEl.style.display = 'none';
      const capText = c.foto_pareja_caption || (isMaster ? d.foto_pareja_caption : '');
      if (coupleCaptionEl) {
        coupleCaptionEl.textContent = capText;
        coupleCaptionEl.style.display = capText ? '' : 'none';
      }
    } else {
      if (coupleMainPhotoEl) {
        applySafeImageSrc(coupleMainPhotoEl, '');
        coupleMainPhotoEl.style.display = 'none';
      }
      if (couplePhotoPhEl) couplePhotoPhEl.style.display = 'flex';
      if (coupleCaptionEl) {
        coupleCaptionEl.textContent = '';
        coupleCaptionEl.style.display = 'none';
      }
    }
    document.getElementById('historiaMeta1').textContent = c.historia_meta1 || d.historia_meta1;
    document.getElementById('historiaTitulo1').textContent = c.historia_titulo1 || d.historia_titulo1;
    document.getElementById('coupleStory').textContent = c.historia_pareja || d.historia_pareja;
    document.getElementById('historiaMeta2').textContent = c.historia_meta2 || d.historia_meta2;
    document.getElementById('historiaTitulo2').textContent = c.historia_titulo2 || d.historia_titulo2;
    document.getElementById('tripMeaning').textContent = c.significado_viaje || d.significado_viaje;
    document.getElementById('carruselTitulo').textContent = c.carrusel_titulo || d.carrusel_titulo;

    // Misión Académica / UNIAJC
    applySafeImageSrc(
      document.getElementById('uniajcPosterImg'),
      (c.mision_imagen_url && c.mision_imagen_url.trim())
        ? c.mision_imagen_url.trim()
        : (window.PANAMA_CONFIG.DEFAULT_MISSION_POSTER || window.PANAMA_POSTER_DATA || 'img/mision-panama-uniajc.jpg')
    );
    document.getElementById('misionTag').textContent = c.mision_tag || d.mision_tag;
    document.getElementById('misionTitulo').textContent = c.mision_titulo || d.mision_titulo;
    document.getElementById('misionDesc').textContent = c.mision_descripcion || d.mision_descripcion;
    document.getElementById('misionFecha').textContent = c.mision_fecha || d.mision_fecha;
    document.getElementById('misionDirigido').textContent = c.mision_dirigido || d.mision_dirigido;
    document.getElementById('misionDuracion').textContent = c.mision_duracion || d.mision_duracion;
    document.getElementById('misionEnfoque').textContent = c.mision_enfoque || d.mision_enfoque;

    const isPanamaCamp = !c.campaign_id || c.campaign_id === 'panama-uniajc-2027';
    renderMissionDestinations(parseMissionDestinations(c, isMaster || isPanamaCamp));

    // Términos y Condiciones
    document.getElementById('termsTitle').textContent = c.terminos_titulo || d.terminos_titulo;
    document.getElementById('termsSubtitle').textContent = c.terminos_subtitulo || d.terminos_subtitulo;
    document.getElementById('termsPremios').textContent = c.terminos_premios || d.terminos_premios;
    document.getElementById('termsSorteos').textContent = c.terminos_sorteos || d.terminos_sorteos;
    document.getElementById('termsReclamo').textContent = c.terminos_reclamo || d.terminos_reclamo;
    document.getElementById('termsGenerales').textContent = c.terminos_generales || d.terminos_generales;

    // 3 estados y ruta dinámica del mapa (si solo se sube 1 imagen, se usa para los 3 estados)
    if (flightMap) {
      if (typeof flightMap.setRoute === 'function') {
        flightMap.setRoute({
          originName: c.ciudad_origen || 'Cali, Colombia',
          originLat: c.origen_lat,
          originLng: c.origen_lng,
          destName: c.ciudad_destino || 'Ciudad de Panamá',
          destLat: c.destino_lat,
          destLng: c.destino_lng,
          subtitleOrigin: c.campaign_institucion || c.mision_tag || '',
          subtitleDest: c.campaign_nombre || ''
        });
      }
      const customCol = String(c.colombia_imagen_url || '').trim();
      const customPlane = String(c.avion_imagen_url || '').trim();
      const customPan = String(c.panama_imagen_url || '').trim();
      const uploaded = [customCol, customPlane, customPan].filter(Boolean);
      const genericPlane = window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE;
      if (uploaded.length === 1) {
        const single = uploaded[0];
        flightMap.loadColombiaImage(single);
        flightMap.loadPlaneImage(single);
        flightMap.loadPanamaImage(single);
      } else {
        flightMap.loadColombiaImage(customCol || genericPlane);
        flightMap.loadPlaneImage(customPlane || genericPlane);
        flightMap.loadPanamaImage(customPan || genericPlane);
      }
      flightMap.setDemoClickEnabled(!isRifaMode && c.modo_demo_mapa === 'true');
    }
  }

  function renderStats() {
    const s = state.stats;
    document.getElementById('statVendidas').textContent = s.vendidas || 0;
    document.getElementById('statReservadas').textContent = s.reservadas || 0;
    document.getElementById('statDisponibles').textContent = s.disponibles || 0;
    document.getElementById('statTotal').textContent = s.totalBoletas || 0;
    document.getElementById('progressPct').textContent = (s.porcentajeAvance || 0) + '%';
    document.getElementById('progressBarFill').style.width = Math.min(100, s.porcentajeAvance || 0) + '%';

    if (flightMap) {
      flightMap.setProgress(s.porcentajeAvance || 0, s);
    }
  }

  function formatTicketLabel(num1, num2, num3) {
    return [num1, num2, num3].map((s) => String(s || '').trim()).filter(Boolean).join(' / ');
  }

  function renderTickets() {
    const grid = document.getElementById('ticketGrid');
    const empty = document.getElementById('ticketEmpty');
    const q = state.search.trim().toLowerCase();

    const filtered = state.tickets.filter((t) => {
      if (state.filter !== 'all' && t.estado !== state.filter) return false;
      if (q) {
        const hay = `${t.numero} ${t.numero2 || ''} ${t.numero3 || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }

    empty.style.display = 'none';
    const statusLabels = {
      disponible: 'Disponible',
      reservada: 'Reservada',
      vendida: 'Vendida'
    };

    grid.innerHTML = filtered.map((t) => {
      const est = (t.estado === 'vendida' || t.estado === 'reservada') ? t.estado : 'disponible';
      const safeNum = escapeHtml(t.numero);
      const safeNum2 = escapeHtml(t.numero2 || '');
      const safeNum3 = escapeHtml(t.numero3 || '');
      const labelPair = escapeHtml(formatTicketLabel(t.numero, t.numero2, t.numero3));
      const statusText = escapeHtml(statusLabels[est] || est);
      return `
        <button class="ticket-btn ${est}" data-num="${safeNum}" data-num2="${safeNum2}" data-num3="${safeNum3}" data-estado="${est}" title="Boleta ${labelPair} - ${statusText}">
          <span class="ticket-nums">
            <span>${safeNum}</span>
            ${safeNum2 ? `<span class="ticket-num-divider"></span><span>${safeNum2}</span>` : ''}
            ${safeNum3 ? `<span class="ticket-num-divider"></span><span>${safeNum3}</span>` : ''}
          </span>
          <span class="ticket-sub">${statusText}</span>
        </button>
      `;
    }).join('');
  }

  function toVideoEmbedUrl(url) {
    const u = String(url || '').trim();
    const ytMatch = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) return 'https://www.youtube.com/embed/' + ytMatch[1];
    const driveMatch = u.match(/drive\.google\.com\/file\/d\/([^\/]+)/);
    if (driveMatch) return 'https://drive.google.com/file/d/' + driveMatch[1] + '/preview';
    return '';
  }

  function renderGallery() {
    const wrapper = document.getElementById('galleryWrapper');
    const c = state.config || {};
    const isMaster = c.is_master_page !== false && c.is_master_page !== 'false';
    if (!isMaster || c.sec_carrusel === 'false') {
      if (wrapper) wrapper.style.display = 'none';
      return;
    }
    const mount = document.getElementById('galleryMediaMount');
    const titleEl = document.getElementById('galleryTitle');
    const descEl = document.getElementById('galleryDesc');
    const counterEl = document.getElementById('galleryCounter');
    const dotsEl = document.getElementById('galleryDots');
    if (!mount) return;

    const list = state.gallery && state.gallery.length > 0
      ? state.gallery
      : [{
          tipo: 'foto',
          url: (state.config.foto_pareja_url && state.config.foto_pareja_url.trim())
            ? state.config.foto_pareja_url.trim()
            : (window.PANAMA_CONFIG.DEFAULT_COUPLE_PHOTO || window.PANAMA_COUPLE_PHOTO || 'img/cesar-nathaly-caribe.jpg'),
          titulo: state.config.foto_pareja_caption || 'César & Nathaly · Costa Caribe 2.0 (2026-1)',
          descripcion: 'Recuerdo de nuestra experiencia en la Movilidad Académica Costa Caribe 2.0 (2026-1).'
        }];

    if (state.galleryIndex >= list.length) state.galleryIndex = 0;
    if (state.galleryIndex < 0) state.galleryIndex = list.length - 1;

    const item = list[state.galleryIndex];
    counterEl.textContent = (state.galleryIndex + 1) + ' / ' + list.length;
    titleEl.textContent = item.titulo || 'Movilidad Académica Costa Caribe 2.0';
    descEl.textContent = item.descripcion || '';

    const safeItemTitle = escapeHtml(item.titulo || 'Movilidad Académica');
    const safeItemUrl = isSafeHttpUrl(item.url) || /^img\/[a-zA-Z0-9._\/-]+$/.test(String(item.url || '').trim())
      ? String(item.url || '').trim()
      : '';
    if (item.tipo === 'video') {
      const embed = toVideoEmbedUrl(item.url);
      if (embed) {
        mount.innerHTML = '<iframe src="' + escapeHtml(embed) + '" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe>';
      } else if (safeItemUrl) {
        mount.innerHTML = '<div style="text-align:center;color:#fff;padding:24px;"><div style="font-size:3rem;margin-bottom:10px;">🎬</div><p style="margin:0 0 14px;">' + safeItemTitle + '</p><a href="' + escapeHtml(safeItemUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-gold">▶️ Ver video externo</a></div>';
      } else {
        mount.innerHTML = '<div style="text-align:center;color:#fff;padding:24px;">🎬 Video no disponible</div>';
      }
    } else if (safeItemUrl) {
      mount.innerHTML = '<img src="' + escapeHtml(safeItemUrl) + '" alt="' + safeItemTitle + '" referrerpolicy="no-referrer" />';
    } else {
      mount.innerHTML = '';
    }

    dotsEl.innerHTML = list.map(function (_, idx) {
      return '<button type="button" class="gallery-dot ' + (idx === state.galleryIndex ? 'active' : '') + '" data-gidx="' + idx + '" aria-label="Slide ' + (idx + 1) + '"></button>';
    }).join('');
  }

  function renderWinners() {
    const section = document.getElementById('ganadores');
    const listEl = document.getElementById('winnersList');
    const navLink = document.getElementById('navGanadoresLink');
    if (!section || !listEl) return;

    const list = state.winners || [];
    if (state.config.sec_ganadores === 'false' || list.length === 0) {
      section.style.display = 'none';
      if (navLink) navLink.style.display = 'none';
      listEl.innerHTML = '';
      return;
    }

    section.style.display = 'block';
    if (navLink) navLink.style.display = '';

    listEl.innerHTML = list.map(function (w) {
      const photos = Array.isArray(w.fotos) ? w.fotos.filter(Boolean) : [];
      let idx = Number(state.winnerSlideIndex[w.id] || 0);
      if (photos.length > 0) {
        if (idx >= photos.length) idx = 0;
        if (idx < 0) idx = photos.length - 1;
        state.winnerSlideIndex[w.id] = idx;
      }

      let sliderHtml = '';
      if (photos.length > 0) {
        const navBtns = photos.length > 1
          ? '<button type="button" class="gallery-nav-btn gallery-prev" data-win-prev="' + escapeHtml(w.id) + '" aria-label="Foto anterior">&#8249;</button>' +
            '<button type="button" class="gallery-nav-btn gallery-next" data-win-next="' + escapeHtml(w.id) + '" aria-label="Foto siguiente">&#8250;</button>'
          : '';
        const dotsHtml = photos.length > 1
          ? '<div class="gallery-dots">' + photos.map(function (_, pIdx) {
              return '<button type="button" class="gallery-dot ' + (pIdx === idx ? 'active' : '') + '" data-win-dot="' + escapeHtml(w.id) + '" data-widx="' + pIdx + '" aria-label="Foto ' + (pIdx + 1) + '"></button>';
            }).join('') + '</div>'
          : '';

        sliderHtml =
          '<div class="winner-slider">' +
            '<div class="winner-slider-head">' +
              '<span>📸 Registro fotográfico de entrega</span>' +
              '<span>' + (idx + 1) + ' / ' + photos.length + '</span>' +
            '</div>' +
            '<div class="winner-slider-stage">' +
              navBtns +
              '<img src="' + escapeHtml(photos[idx]) + '" alt="Entrega premio ' + escapeHtml(w.premio || w.nombre) + '" />' +
            '</div>' +
            dotsHtml +
          '</div>';
      }

      const metaBadges =
        '<div class="winner-meta">' +
          '<span class="winner-pill-prize">🏆 ' + escapeHtml(w.premio || 'Premio del sorteo') + '</span>' +
          (w.boleta ? '<span class="winner-pill-ticket">🎟️ Boleta #' + escapeHtml(w.boleta) + '</span>' : '') +
          (w.fecha_sorteo ? '<span class="winner-pill-date">📅 ' + escapeHtml(w.fecha_sorteo) + '</span>' : '') +
        '</div>';

      return (
        '<article class="winner-card">' +
          '<div class="winner-info">' +
            metaBadges +
            '<h3>' + escapeHtml(w.nombre || 'Ganador verificado') + '</h3>' +
            (w.resena ? '<p class="winner-review">' + escapeHtml(w.resena) + '</p>' : '') +
          '</div>' +
          sliderHtml +
        '</article>'
      );
    }).join('');
  }

  async function loadData() {
    try {
      const res = await window.PanamaAPI.getPublicData(tenantId, campaignId);
      const errBanner = document.getElementById('tenantErrorBanner');
      if (!res.ok) {
        if (errBanner) {
          errBanner.textContent = res.error || 'Esta página de estudiante no existe o está desactivada.';
          errBanner.style.display = 'block';
        }
        ['boletas', 'aportes', 'ganadores', 'nosotros', 'universidad', 'terminos'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.style.display = 'none';
        });
        const mapCard = document.querySelector('.map-card');
        if (mapCard) mapCard.style.display = 'none';
        const heroActions = document.querySelector('.hero-actions');
        if (heroActions) heroActions.style.display = 'none';
        return;
      }
      if (errBanner) errBanner.style.display = 'none';
      state.config = Object.assign({}, window.PANAMA_CONFIG.DEFAULTS, res.config || {});
      state.tickets = res.tickets || [];
      state.gallery = res.gallery || [];
      state.winners = res.winners || [];
      state.stats = res.stats || state.stats;
      applyConfig();
      renderStats();
      renderUrgencyStrip();
      renderTickets();
      renderWinners();
      renderGallery();
      trackFunnelEvent('campaign_view', {
        tickets_available: Number((state.stats && state.stats.disponibles) || 0)
      });
    } catch (err) {
      showToast('No se pudieron cargar los datos: ' + err.message);
    } finally {
      document.body.classList.remove('is-loading-campaign');
    }
  }

  function initEvents() {
    // Menú móvil hamburguesa
    const navToggle = document.getElementById('navToggle');
    const navMenu = document.getElementById('mobileNavMenu');
    if (navToggle && navMenu) {
      function closeMobileNav() {
        navMenu.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.textContent = '☰';
      }
      navToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = navMenu.classList.toggle('is-open');
        navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        navToggle.textContent = open ? '✕' : '☰';
      });
      navMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMobileNav));
      document.addEventListener('click', (e) => {
        if (navMenu.classList.contains('is-open') && !e.target.closest('.navbar')) {
          closeMobileNav();
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeMobileNav();
      });
    }

    // Controles del slider de galería Costa Caribe 2.0
    document.getElementById('galleryPrev').addEventListener('click', () => {
      state.galleryIndex--;
      renderGallery();
    });
    document.getElementById('galleryNext').addEventListener('click', () => {
      state.galleryIndex++;
      renderGallery();
    });
    document.getElementById('galleryDots').addEventListener('click', (e) => {
      const dot = e.target.closest('.gallery-dot');
      if (!dot) return;
      state.galleryIndex = Number(dot.dataset.gidx || 0);
      renderGallery();
    });

    // Controles del slider de fotos de ganadores
    const winnersListEl = document.getElementById('winnersList');
    if (winnersListEl) {
      winnersListEl.addEventListener('click', (e) => {
        const prev = e.target.closest('[data-win-prev]');
        if (prev) {
          const id = prev.dataset.winPrev;
          state.winnerSlideIndex[id] = Number(state.winnerSlideIndex[id] || 0) - 1;
          renderWinners();
          return;
        }
        const next = e.target.closest('[data-win-next]');
        if (next) {
          const id = next.dataset.winNext;
          state.winnerSlideIndex[id] = Number(state.winnerSlideIndex[id] || 0) + 1;
          renderWinners();
          return;
        }
        const dot = e.target.closest('[data-win-dot]');
        if (dot) {
          const id = dot.dataset.winDot;
          state.winnerSlideIndex[id] = Number(dot.dataset.widx || 0);
          renderWinners();
        }
      });
    }

    // Destinos a visitar: tarjetas interactivas y botones de carrusel
    const destinosGridEl = document.getElementById('misionDestinosGrid');
    if (destinosGridEl) {
      destinosGridEl.addEventListener('click', (e) => {
        const card = e.target.closest('.destino-card');
        if (!card) return;
        openDestinoDetailModal(Number(card.dataset.didx || 0));
      });
    }
    const btnDestPrev = document.getElementById('btnDestinosPrev');
    const btnDestNext = document.getElementById('btnDestinosNext');
    if (btnDestPrev && destinosGridEl) {
      btnDestPrev.addEventListener('click', () => {
        destinosGridEl.scrollBy({ left: -Math.max(260, destinosGridEl.clientWidth * 0.8), behavior: 'smooth' });
      });
    }
    if (btnDestNext && destinosGridEl) {
      btnDestNext.addEventListener('click', () => {
        destinosGridEl.scrollBy({ left: Math.max(260, destinosGridEl.clientWidth * 0.8), behavior: 'smooth' });
      });
    }

    // Cerrar modales
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    const btnCloseRoulette = document.getElementById('btnCloseRouletteModal');
    if (btnCloseRoulette) {
      btnCloseRoulette.addEventListener('click', cancelRouletteModal);
    }
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target !== bg) return;
        if (bg.id === 'rouletteModal') {
          cancelRouletteModal();
        } else {
          bg.classList.remove('open');
        }
      });
    });

    // Filtros y búsqueda de boletas
    document.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isRouletteRunning) return;
        document.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.filter = btn.dataset.filter;
        renderTickets();
      });
    });

    document.getElementById('ticketSearch').addEventListener('input', (e) => {
      if (isRouletteRunning) return;
      state.search = e.target.value;
      renderTickets();
    });

    const btnRandomTicket = document.getElementById('btnRandomTicket');
    if (btnRandomTicket) {
      btnRandomTicket.addEventListener('click', openRandomCountChooser);
    }

    const randomCountGrid = document.getElementById('randomCountGrid');
    if (randomCountGrid) {
      randomCountGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.random-count-card');
        if (!card || card.disabled) return;
        const cnt = Number(card.dataset.randCount || 1);
        closeModal('randomCountModal');
        runRandomTicketRoulette(cnt);
      });
    }

    const reserveChipsList = document.getElementById('reserveSelectedTicketsList');
    if (reserveChipsList) {
      reserveChipsList.addEventListener('click', (e) => {
        const rm = e.target.closest('.btn-rm-reserve-ticket');
        if (!rm || selectedReserveTickets.length <= 1) return;
        selectedReserveTickets = selectedReserveTickets.filter((t) => String(t.numero) !== String(rm.dataset.num));
        renderSelectedReserveTicketsUI();
      });
    }

    const btnAddAnotherTicket = document.getElementById('btnAddAnotherTicket');
    if (btnAddAnotherTicket) {
      btnAddAnotherTicket.addEventListener('click', () => {
        if (selectedReserveTickets.length >= 5) return showToast('Puedes reservar máximo 5 boletas a la vez.');
        const pool = state.tickets.filter((t) =>
          (t.estado || 'disponible') === 'disponible' &&
          !selectedReserveTickets.some((sel) => sel.numero === t.numero)
        );
        if (!pool.length) return showToast('No quedan más boletas disponibles para agregar.');
        const pick = pool[getSecureRandomInt(pool.length)];
        selectedReserveTickets.push(pick);
        renderSelectedReserveTicketsUI();
        showToast('🎟️ Boleta #' + pick.numero + ' agregada a tu reserva.');
      });
    }

    const btnShareWa = document.getElementById('btnShareTicketsWa');
    if (btnShareWa) {
      btnShareWa.addEventListener('click', () => openShareTicketsModal(btnShareWa));
    }
    const btnShareModalWa = document.getElementById('btnShareModalWhatsApp');
    if (btnShareModalWa) {
      btnShareModalWa.addEventListener('click', shareModalOpenWhatsApp);
    }
    const btnShareModalCopyImg = document.getElementById('btnShareModalCopyImg');
    if (btnShareModalCopyImg) {
      btnShareModalCopyImg.addEventListener('click', shareModalCopyImage);
    }
    const btnShareModalDownload = document.getElementById('btnShareModalDownload');
    if (btnShareModalDownload) {
      btnShareModalDownload.addEventListener('click', shareModalDownloadImage);
    }
    const btnShareModalCopyText = document.getElementById('btnShareModalCopyText');
    if (btnShareModalCopyText) {
      btnShareModalCopyText.addEventListener('click', shareModalCopyText);
    }

    // Clic en cualquier boleta de la cuadrícula
    document.getElementById('ticketGrid').addEventListener('click', (e) => {
      if (isRouletteRunning) return;
      const btn = e.target.closest('.ticket-btn');
      if (!btn) return;
      const num = btn.dataset.num;
      const num2 = btn.dataset.num2;
      const num3 = btn.dataset.num3;
      const est = btn.dataset.estado || 'disponible';
      const displayLabel = formatTicketLabel(num, num2, num3);

      if (est === 'disponible') {
        if (isCampaignReadOnly()) {
          showToast('Esta campaña ha finalizado y ya no acepta reservas nuevas.');
          return;
        }
        openReserveModalForTicket(num, num2, num3, false);
      } else {
        const ticket = state.tickets.find((t) => t.numero === num) || {};
        const statusText = est === 'vendida' ? '🟢 Vendida (Pagada)' : '🟡 Reservada';
        document.getElementById('infoTicketBadge').textContent = est === 'vendida' ? 'Boleta Vendida' : 'Boleta Reservada';
        document.getElementById('infoTicketNums').textContent = displayLabel;
        document.getElementById('infoTicketStatus').textContent = statusText;
        document.getElementById('infoTicketName').textContent = ticket.nombre_mask || 'An*****';
        document.getElementById('infoTicketPhone').textContent = ticket.celular_mask || '********';
        openModal('ticketInfoModal');
      }
    });

    // Microdonaciones de viáticos al reservar boleta
    const viaticosChipsEl = document.getElementById('reserveViaticosChips');
    if (viaticosChipsEl) {
      viaticosChipsEl.addEventListener('click', (e) => {
        const chip = e.target.closest('.viatico-chip');
        if (!chip) return;
        selectedViaticoMode = chip.dataset.viatico || '0';
        selectedViaticoLabel = chip.dataset.label || '';
        viaticosChipsEl.querySelectorAll('.viatico-chip').forEach((b) => {
          b.classList.toggle('active', b === chip);
        });
        const customWrap = document.getElementById('reserveViaticosCustomWrap');
        const customInp = document.getElementById('reserveViaticosCustom');
        if (customWrap) customWrap.style.display = selectedViaticoMode === 'custom' ? 'block' : 'none';
        if (selectedViaticoMode === 'custom' && customInp) {
          customInp.focus();
        }
        updateReserveTotalPreview();
      });
    }
    const viaticosCustomInp = document.getElementById('reserveViaticosCustom');
    if (viaticosCustomInp) {
      viaticosCustomInp.addEventListener('input', updateReserveTotalPreview);
    }

    // Enviar reserva de boleta
    const btnOpenPrivacy = document.getElementById('btnOpenPrivacyModal');
    if (btnOpenPrivacy) {
      btnOpenPrivacy.addEventListener('click', () => {
        activePrivacyTargetId = 'reserveDataConsent';
        openModal('privacyPolicyModal');
      });
    }
    const btnOpenPrivacyDon = document.getElementById('btnOpenPrivacyModalDonation');
    if (btnOpenPrivacyDon) {
      btnOpenPrivacyDon.addEventListener('click', () => {
        activePrivacyTargetId = 'donationDataConsent';
        openModal('privacyPolicyModal');
      });
    }
    const btnAcceptPrivacy = document.getElementById('btnAcceptPrivacy');
    if (btnAcceptPrivacy) {
      btnAcceptPrivacy.addEventListener('click', () => {
        const chk = document.getElementById(activePrivacyTargetId || 'reserveDataConsent');
        if (chk) chk.checked = true;
        closeModal('privacyPolicyModal');
      });
    }

    document.getElementById('reserveForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isDemoSandbox) {
        return showToast('👀 Modo Demostración: la reserva está deshabilitada para no afectar ninguna cuenta real.');
      }
      const consentChk = document.getElementById('reserveDataConsent');
      if (consentChk && !consentChk.checked) {
        return showToast('Debes aceptar el uso de tus datos personales para continuar.');
      }
      const inputEl = document.getElementById('reserveTicketInput');
      const numerosToReserve = selectedReserveTickets.length
        ? selectedReserveTickets.map((t) => t.numero)
        : [inputEl.value].filter(Boolean);
      const nombre = document.getElementById('reserveName').value.trim();
      const celular = document.getElementById('reservePhone').value.trim();
      const addrEl = document.getElementById('reserveAddress');
      const direccion = addrEl ? addrEl.value.trim() : '';
      const viaticosEnabled = !(state.config && state.config.viaticos_upsell_activo === 'false');
      const viaticosMonto = viaticosEnabled ? getSelectedViaticoAmount() : 0;
      const viaticosCategoria = selectedViaticoLabel || '🍱 Viáticos de viaje';
      if (viaticosEnabled && selectedViaticoMode === 'custom' && viaticosMonto > 0 && viaticosMonto < 1000) {
        return showToast('El aporte adicional para viáticos debe ser de al menos $1.000 COP.');
      }

      const submitBtn = document.getElementById('btnSubmitReserve');
      submitBtn.disabled = true;
      submitBtn.textContent = numerosToReserve.length > 1 ? ('Reservando ' + numerosToReserve.length + ' boletas...') : 'Reservando...';

      try {
        const res = await window.PanamaAPI.reserveTicket({
          u: activeSellerUid(),
          numero: numerosToReserve[0],
          numeros: numerosToReserve,
          nombre,
          celular,
          direccion,
          allowRandomFallback: reserveFromRoulette,
          viaticos_monto: viaticosMonto,
          viaticos_categoria: viaticosCategoria
        });
        if (!res.ok) throw new Error(res.error || 'No se pudo reservar');

        const reservedList = Array.isArray(res.tickets) && res.tickets.length
          ? res.tickets
          : (res.ticket ? [res.ticket] : selectedReserveTickets);
        const reservedCount = reservedList.length;
        const displayLabel = reservedCount > 1
          ? reservedList.map((tk) => '#' + tk.numero).join(', ')
          : formatTicketLabel(reservedList[0].numero, reservedList[0].numero2, reservedList[0].numero3);
        const unitPriceFallback = Number((state.config && state.config.precio_boleta) || 40000);
        const totalBoletasPrecio = Number(res.total_boletas || reservedList.reduce((acc, tk) => acc + (Number(tk.precio || 0) || unitPriceFallback), 0));
        const confirmedViaticos = Number((res.donation && res.donation.monto) || 0);
        const totalToPay = Number(res.total_a_pagar || (totalBoletasPrecio + confirmedViaticos));

        const prefEl = document.getElementById('successTicketPrefix');
        const sufEl = document.getElementById('successTicketSuffix');
        if (prefEl) prefEl.textContent = reservedCount > 1 ? ('¡' + reservedCount + ' Boletas ') : '¡Boleta #';
        if (sufEl) sufEl.textContent = reservedCount > 1 ? 'reservadas!' : 'reservada!';
        document.getElementById('successTicketNum').textContent = displayLabel;

        const breakdownEl = document.getElementById('reserveSuccessBreakdown');
        if (breakdownEl) {
          const ticketLinesHtml = reservedCount > 1
            ? reservedList.map((tk) =>
              '<div style="font-size:0.8rem;color:#475569;"><span>🎟️ ' + escapeHtml(formatTicketLabel(tk.numero, tk.numero2, tk.numero3)) + '</span><strong>' + escapeHtml(formatCOP(tk.precio || unitPriceFallback)) + '</strong></div>'
            ).join('')
            : '<div><span>🎟️ Boleta:</span><strong>' + escapeHtml(formatCOP(totalBoletasPrecio)) + '</strong></div>';
          if (confirmedViaticos > 0) {
            breakdownEl.innerHTML =
              ticketLinesHtml +
              '<div><span>🍱 Aporte viáticos (' + escapeHtml(viaticosCategoria) + '):</span><strong>+' + escapeHtml(formatCOP(confirmedViaticos)) + '</strong></div>' +
              '<div class="breakdown-total"><span>Total a coordinar:</span><strong>' + escapeHtml(formatCOP(totalToPay)) + '</strong></div>';
          } else {
            breakdownEl.innerHTML =
              (reservedCount > 1 ? ticketLinesHtml : '') +
              '<div class="breakdown-total"><span>🎟️ ' + (reservedCount > 1 ? ('Total ' + reservedCount + ' boletas:') : 'Valor boleta:') + '</span><strong>' + escapeHtml(formatCOP(totalBoletasPrecio)) + '</strong></div>';
          }
          breakdownEl.style.display = 'block';
        }

        const wa = String(state.config.whatsapp_numero || '').replace(/\D/g, '');
        const campName = (state.config && state.config.campaign_nombre) || 'tu campaña';
        const viaticosWaPart = confirmedViaticos > 0
          ? (' y sumé ' + formatCOP(confirmedViaticos) + ' de viáticos (Total: ' + formatCOP(totalToPay) + ')')
          : (reservedCount > 1 ? (' (Total: ' + formatCOP(totalToPay) + ')') : '');
        const msg = encodeURIComponent(
          'Hola! Acabo de reservar ' + (reservedCount > 1 ? ('las ' + reservedCount + ' boletas ' + displayLabel) : ('la boleta ' + displayLabel)) + viaticosWaPart + ' para ' + campName + '. Mi nombre es ' + nombre + '.'
        );
        const waLinkEl = document.getElementById('waReserveLink');
        if (waLinkEl) {
          waLinkEl.href = wa ? ('https://wa.me/' + wa + '?text=' + msg) : '#';
          waLinkEl.style.display = wa ? 'inline-flex' : 'none';
          waLinkEl.onclick = () => trackFunnelEvent('whatsapp_confirm_click', { type: 'ticket', ticket_count: reservedCount });
        }

        trackFunnelEvent('ticket_reserved', {
          ticket_count: reservedCount,
          has_viaticos: confirmedViaticos > 0,
          value: totalToPay,
          currency: 'COP'
        });

        document.getElementById('reserveFormView').style.display = 'none';
        document.getElementById('reserveSuccessView').style.display = 'block';
        showToast(
          res.reassignedRandom
            ? ('¡Boleta(s) ' + displayLabel + ' asignada(s) automáticamente al azar y reservada(s)!')
            : ('¡' + (reservedCount > 1 ? (reservedCount + ' boletas reservadas') : ('Boleta ' + displayLabel + ' reservada')) + ' con éxito!')
        );
        await loadData();
      } catch (err) {
        showToast(err.message);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '✅ Confirmar Reserva';
      }
    });

    async function copyNequiNumber() {
      const digits = String(state.config.nequi_numero || '').replace(/\D/g, '');
      if (!digits) return showToast('El participante aún no ha configurado su número Nequi.');
      try {
        await navigator.clipboard.writeText(digits);
        showToast('Número Nequi copiado: ' + digits);
      } catch {
        showToast('Nequi: ' + digits);
      }
    }

    async function copyBrebKey() {
      const key = String(state.config.breb_llave || '').trim();
      if (!key || /^x+$/i.test(key.replace(/\s+/g, ''))) {
        return showToast('El participante aún no ha configurado su llave Bre-B.');
      }
      try {
        await navigator.clipboard.writeText(key);
        showToast('Llave Bre-B copiada: ' + key);
      } catch {
        showToast('Llave Bre-B: ' + key);
      }
    }

    // Copiar Nequi y Bre-B (sección principal + pantalla de éxito de reserva)
    document.getElementById('btnCopyNequi').addEventListener('click', copyNequiNumber);
    document.getElementById('btnCopyBreb').addEventListener('click', copyBrebKey);
    const btnSuccessCopyNequi = document.getElementById('btnSuccessCopyNequi');
    if (btnSuccessCopyNequi) btnSuccessCopyNequi.addEventListener('click', copyNequiNumber);
    const btnSuccessCopyBreb = document.getElementById('btnSuccessCopyBreb');
    if (btnSuccessCopyBreb) btnSuccessCopyBreb.addEventListener('click', copyBrebKey);

    // Abrir modal de aporte desde categorías o botón libre
    function openDonationWith(amount, cat) {
      if (isCampaignReadOnly()) {
        showToast('Esta campaña ha finalizado y ya no recibe nuevos aportes.');
        return;
      }
      document.getElementById('donationForm').reset();
      const donMethodEl = document.getElementById('donMethod');
      if (donMethodEl) {
        const selectedOpt = donMethodEl.options[donMethodEl.selectedIndex];
        if (selectedOpt && selectedOpt.disabled) {
          const firstEnabled = Array.from(donMethodEl.options).find((o) => !o.disabled);
          if (firstEnabled) donMethodEl.value = firstEnabled.value;
        }
      }
      document.getElementById('donCategory').value = cat;
      if (amount) document.getElementById('donAmount').value = amount;
      document.getElementById('donationFormView').style.display = 'block';
      document.getElementById('donationSuccessView').style.display = 'none';
      const demoDonNotice = document.getElementById('demoDonationNotice');
      const submitDonBtn = document.getElementById('btnSubmitDonation');
      if (isDemoSandbox) {
        if (demoDonNotice) demoDonNotice.style.display = 'block';
        if (submitDonBtn) {
          submitDonBtn.disabled = true;
          submitDonBtn.textContent = '🔒 Registro deshabilitado en Modo Demo';
        }
      } else {
        if (demoDonNotice) demoDonNotice.style.display = 'none';
        if (submitDonBtn) {
          submitDonBtn.disabled = false;
          submitDonBtn.textContent = '💜 Registrar mi aporte';
        }
      }
      openModal('donationModal');
    }

    const tiersGridEl = document.getElementById('tiersGrid');
    if (tiersGridEl) {
      tiersGridEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-tier');
        if (!btn) return;
        openDonationWith(btn.dataset.amount, btn.dataset.cat);
      });
    }

    // Enviar aporte voluntario
    document.getElementById('donationForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isDemoSandbox) {
        return showToast('👀 Modo Demostración: el registro de aportes está deshabilitado para no afectar ninguna cuenta real.');
      }
      const donConsent = document.getElementById('donationDataConsent');
      if (donConsent && !donConsent.checked) {
        return showToast('Debes aceptar el uso de tus datos personales para continuar.');
      }
      const btn = document.getElementById('btnSubmitDonation');
      const payload = {
        u: activeSellerUid(),
        categoria: document.getElementById('donCategory').value,
        metodo_pago: document.getElementById('donMethod').value,
        monto: Number(document.getElementById('donAmount').value),
        nombre: document.getElementById('donName').value.trim(),
        celular: document.getElementById('donPhone').value.trim(),
        notas: document.getElementById('donNotes').value.trim()
      };

      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const res = await window.PanamaAPI.createDonation(payload);
        if (!res.ok) throw new Error(res.error || 'No se pudo registrar el aporte');

        const wa = String(state.config.whatsapp_numero || '').replace(/\D/g, '');
        const campName = (state.config && state.config.campaign_nombre) || 'tu campaña';
        const msg = encodeURIComponent(`Hola! Acabo de registrar un aporte voluntario de ${formatCOP(payload.monto)} (${payload.categoria}) por ${payload.metodo_pago} para ${campName}. Soy ${payload.nombre}.`);
        document.getElementById('waDonationLink').href = 'https://wa.me/' + wa + '?text=' + msg;

        document.getElementById('donationFormView').style.display = 'none';
        document.getElementById('donationSuccessView').style.display = 'block';
        trackFunnelEvent('donation_submitted', {
          value: Number(document.getElementById('donAmount')?.value || 0),
          currency: 'COP',
          category: document.getElementById('donCategory')?.value || 'Aporte Libre'
        });
        showToast('¡Gracias por registrar tu aporte!');
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '💜 Registrar mi aporte';
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const genericPlane = window.PANAMA_CONFIG.DEFAULT_GENERIC_PLANE_IMAGE || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE;
    flightMap = new window.PanamaFlightMap.FlightMap('flightMapCanvas', {
      planeImageUrl: genericPlane,
      colombiaImageUrl: genericPlane,
      panamaImageUrl: genericPlane,
      demoClickEnabled: false,
      onDemoStateChange: (demoPct, label) => {
        document.getElementById('progressPct').textContent = demoPct + '%';
        document.getElementById('progressBarFill').style.width = demoPct + '%';
        showToast(label);
      }
    });
    renderTicketSkeletons();
    initEvents();
    loadData();
  });
})();
