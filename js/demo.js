/**
 * Lógica 100% local y desconectada para la página Demo (demo.html / ?page=demo).
 * NO realiza peticiones a Google Apps Script ni modifica ninguna base de datos real.
 */
(function () {
  const SAMPLE_PAIRS = [
    ['1428', '6791', '3804'], ['0539', '8214', '4917'], ['2940', '7365', '5028'], ['4182', '9057', '6139'], ['3615', '8492', '7240'],
    ['0874', '5231', '8351'], ['6193', '1748', '9462'], ['7520', '3906', '0573'], ['8341', '2689', '1684'], ['9104', '4572', '2795'],
    ['1267', '6830', '3806'], ['2495', '7153', '4918'], ['3801', '8624', '5029'], ['4952', '9318', '6140'], ['5076', '0429', '7251'],
    ['6318', '1945', '8362'], ['7482', '2817', '9473'], ['8609', '3594', '0584'], ['9723', '4160', '1695'], ['0185', '5742', '2706'],
    ['1590', '6283', '3817'], ['2734', '7901', '4928'], ['3146', '8537', '5039'], ['4629', '9804', '6150'], ['5812', '0365', '7261'],
    ['6947', '1208', '8372'], ['7053', '2479', '9483'], ['8196', '3612', '0594'], ['9248', '4753', '1605'], ['0671', '5986', '2716'],
    ['1835', '6419', '3827'], ['2064', '7582', '4938'], ['3498', '8120', '5049'], ['4710', '9643', '6160'], ['5326', '0891', '7271'],
    ['6581', '1374', '8382'], ['7904', '2658', '9493'], ['8427', '3915', '0504'], ['9560', '4287', '1615'], ['0943', '5176', '2726']
  ];

  const demoPlans = [
    {
      id: 'demo-plan-1',
      icono: '📲',
      titulo: 'Grupo Día a Día',
      monto: 50000,
      es_libre: false,
      monto_texto: '',
      descripcion: 'Acceso al grupo exclusivo donde compartimos fotos, videos y avances diarios del viaje o campaña.',
      destacado: false,
      badge: ''
    },
    {
      id: 'demo-plan-2',
      icono: '🎁',
      titulo: 'Recuerdo de Panamá',
      monto: 100000,
      es_libre: false,
      monto_texto: '',
      descripcion: 'Un souvenir auténtico del viaje + acceso completo al grupo exclusivo Día a Día.',
      destacado: false,
      badge: ''
    },
    {
      id: 'demo-plan-3',
      icono: '☕',
      titulo: 'Café Geisha de Panamá',
      monto: 300000,
      es_libre: false,
      monto_texto: '',
      descripcion: 'Exclusivo café de especialidad Geisha de Panamá + acceso al grupo Día a Día.',
      destacado: true,
      badge: '⭐ Edición Especial'
    },
    {
      id: 'demo-plan-libre',
      icono: '✨',
      titulo: 'Aporte Libre',
      monto: 0,
      es_libre: true,
      monto_texto: 'Tú eliges',
      descripcion: 'Apóyanos con el valor que nazca de tu corazón. Cada aporte, sin importar el monto, nos acerca un paso más a nuestra meta.',
      destacado: false,
      badge: ''
    }
  ];

  const demoDestinations = (() => {
    try {
      const raw = (window.PANAMA_CONFIG && window.PANAMA_CONFIG.DEFAULTS && window.PANAMA_CONFIG.DEFAULTS.mision_destinos_json) || '[]';
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {}
    return [
      { id: 'dest-1', titulo: 'Ciudad de Panamá', descripcion: 'Recorrido por la capital panameña, su moderno centro financiero, el Casco Antiguo y su papel como hub de negocios de América Latina.', foto_url: '' },
      { id: 'dest-2', titulo: 'Canal de Panamá', descripcion: 'Una de las obras de ingeniería más importantes del mundo, pieza clave del comercio marítimo internacional y la logística global.', foto_url: '' },
      { id: 'dest-3', titulo: 'Esclusas de Miraflores', descripcion: 'Observación directa de la operación de las esclusas y el tránsito de buques interoceánicos, junto con su centro de visitantes.', foto_url: '' },
      { id: 'dest-4', titulo: 'Universidad Tecnológica de Panamá', descripcion: 'Intercambio académico con docentes, estudiantes y laboratorios de ingeniería en la institución tecnológica líder del país.', foto_url: '' },
      { id: 'dest-5', titulo: 'Empresas de producción', descripcion: 'Visitas técnicas guiadas para conocer procesos productivos, automatización industrial y estándares internacionales de calidad.', foto_url: '' },
      { id: 'dest-6', titulo: 'Complejos logísticos y portuarios', descripcion: 'Inmersión en operaciones portuarias, zonas francas y cadenas de suministro que conectan el Pacífico con el Atlántico.', foto_url: '' },
      { id: 'dest-7', titulo: 'Playa Blanca', descripcion: 'Espacio de integración grupal y descanso frente al Pacífico panameño para cerrar con broche de oro la misión académica.', foto_url: '' }
    ];
  })();

  const demoConfig = window.PANAMA_CONFIG || {};
  const demoCouplePhoto = demoConfig.DEFAULT_COUPLE_PHOTO || 'img/cesar-nathaly-caribe.jpg';
  const demoPosterImg = demoConfig.DEFAULT_MISSION_POSTER || 'img/mision-panama-uniajc.jpg';

  const demoGallery = [
    {
      url: demoCouplePhoto,
      titulo: 'César & Nathaly · Costa Caribe 2.0 (2026-1)',
      descripcion: 'Recuerdo de muestra de nuestra Movilidad Académica Costa Caribe 2.0.'
    },
    {
      url: demoPosterImg,
      titulo: 'Misión Académica y Empresarial Internacional · UNIAJC',
      descripcion: 'Ejemplo de carrusel de fotos y videos integrados dentro de Rifity.'
    }
  ];

  const demoWinners = [
    {
      id: 'GAN-DEMO-1',
      nombre: 'Laura Martínez (Ejemplo Demo)',
      boleta: '1428 / 6791 / 3804',
      premio: 'Gran Rifa: Tiquetes a San Andrés · Demo',
      fecha_sorteo: '2027-03-16',
      resena: 'Ejemplo de publicación transparente: el ganador recibe su premio con verificación de boleta pagada al 100% y evidencia fotográfica.',
      fotos: [demoCouplePhoto]
    }
  ];

  const state = {
    tickets: SAMPLE_PAIRS.map((pair, idx) => {
      if (idx < 18) {
        return {
          numero: pair[0],
          numero2: pair[1],
          numero3: pair[2] || '',
          estado: 'vendida',
          nombre_mask: 'Co*********',
          celular_mask: '********' + String(10 + idx)
        };
      }
      if (idx < 25) {
        return {
          numero: pair[0],
          numero2: pair[1],
          numero3: pair[2] || '',
          estado: 'reservada',
          nombre_mask: 'Re*********',
          celular_mask: '********' + String(40 + idx)
        };
      }
      return {
        numero: pair[0],
        numero2: pair[1],
        numero3: pair[2] || '',
        estado: 'disponible',
        nombre_mask: '',
        celular_mask: ''
      };
    }),
    filter: 'all',
    search: '',
    galleryIndex: 0
  };

  let flightMap = null;
  let isRouletteRunning = false;
  let rouletteRafId = null;
  let rouletteFinishTimer = null;

  function showToast(msg, durationMs) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), durationMs || 3200);
  }

  function openModal(id) { document.getElementById(id).classList.add('open'); }
  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
    if (id === 'reserveModal' && !isRouletteRunning) {
      const grid = document.getElementById('ticketGrid');
      if (grid) {
        grid.querySelectorAll('.roulette-winner').forEach((el) => el.classList.remove('roulette-winner'));
      }
    }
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
    btnRandom.disabled = false;
    btnRandom.textContent = '🎲 Elegir boleta al azar';
  }

  function openReserveModalForTicket(num, num2, num3) {
    const labelPair = [num, num2, num3].filter(Boolean).join(' / ');
    document.getElementById('modalTicketNum').textContent = labelPair;
    document.getElementById('reserveTicketInput').value = num;
    document.getElementById('reserveForm').reset();
    document.getElementById('reserveFormView').style.display = 'block';
    document.getElementById('reserveSuccessView').style.display = 'none';
    openModal('reserveModal');
    setTimeout(() => {
      const nameInput = document.getElementById('reserveName');
      if (nameInput) nameInput.focus();
    }, 80);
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

  function runRandomTicketRoulette() {
    if (isRouletteRunning) return;

    const availableTickets = state.tickets.filter((t) => (t.estado || 'disponible') === 'disponible');
    if (availableTickets.length === 0) {
      showToast('No hay boletas disponibles en este momento.');
      return;
    }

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
      const winnerTicket = availableTickets[winnerIdx];
      const winnerTile = tiles[winnerIdx];
      if (winnerTile) winnerTile.classList.add('is-winner');
      if (displayEl) displayEl.classList.add('is-winner');
      if (kickerEl) kickerEl.textContent = '🎉 ¡BOLETA ELEGIDA!';
      if (titleEl) titleEl.textContent = customTitle || '🎉 ¡Tu boleta de la suerte!';
      if (phaseEl) phaseEl.textContent = 'Abriendo formulario de reserva...';
      renderRouletteDisplayNums(winnerTicket);

      if (navigator.vibrate) {
        try { navigator.vibrate([30, 40, 60]); } catch (e) {}
      }

      const label = [winnerTicket.numero, winnerTicket.numero2, winnerTicket.numero3].filter(Boolean).join(' / ');
      showToast(customToast || ('🎉 ¡La suerte eligió la boleta ' + label + '!'), 3500);

      rouletteFinishTimer = setTimeout(() => {
        rouletteFinishTimer = null;
        isRouletteRunning = false;
        resetRouletteButtonState();
        closeModal('rouletteModal');
        highlightWinnerInMainBoard(winnerTicket.numero);
        openReserveModalForTicket(winnerTicket.numero, winnerTicket.numero2, winnerTicket.numero3);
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

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function maskName(name) {
    const clean = String(name || '').trim();
    if (!clean) return 'De*****';
    if (clean.length <= 2) return clean + '***';
    return clean.slice(0, 2) + '*******';
  }

  function maskPhone(phone) {
    const d = String(phone || '').replace(/\D/g, '');
    if (d.length < 2) return '********';
    return '******' + d.slice(-2);
  }

  function computeDemoStats() {
    const total = state.tickets.length;
    const vendidas = state.tickets.filter((t) => t.estado === 'vendida').length;
    const reservadas = state.tickets.filter((t) => t.estado === 'reservada').length;
    const disponibles = total - vendidas - reservadas;
    const pct = total > 0 ? Math.round((vendidas / total) * 1000) / 10 : 0;
    return { totalBoletas: total, vendidas, reservadas, disponibles, porcentajeAvance: pct };
  }

  function renderStats() {
    const s = computeDemoStats();
    document.getElementById('statVendidas').textContent = s.vendidas;
    document.getElementById('statReservadas').textContent = s.reservadas;
    document.getElementById('statDisponibles').textContent = s.disponibles;
    document.getElementById('statTotal').textContent = s.totalBoletas;
    document.getElementById('progressPct').textContent = s.porcentajeAvance + '%';
    document.getElementById('progressBarFill').style.width = Math.min(100, s.porcentajeAvance) + '%';
    if (flightMap) flightMap.setProgress(s.porcentajeAvance, s);
  }

  function renderTickets() {
    const grid = document.getElementById('ticketGrid');
    const empty = document.getElementById('ticketEmpty');
    const q = state.search.trim().toLowerCase();
    const filtered = state.tickets.filter((t) => {
      if (state.filter !== 'all' && t.estado !== state.filter) return false;
      if (q && (t.numero + ' ' + t.numero2 + ' ' + (t.numero3 || '')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    if (filtered.length === 0) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';
    const labels = { disponible: 'Disponible', reservada: 'Reservada', vendida: 'Vendida' };
    grid.innerHTML = filtered.map((t) =>
      '<button class="ticket-btn ' + t.estado + '" data-num="' + escapeHtml(t.numero) + '" data-num2="' + escapeHtml(t.numero2) + '" data-num3="' + escapeHtml(t.numero3 || '') + '" data-estado="' + escapeHtml(t.estado) + '">' +
        '<span class="ticket-nums"><span>' + escapeHtml(t.numero) + '</span><span class="ticket-num-divider"></span><span>' + escapeHtml(t.numero2) + '</span>' + (t.numero3 ? '<span class="ticket-num-divider"></span><span>' + escapeHtml(t.numero3) + '</span>' : '') + '</span>' +
        '<span class="ticket-sub">' + (labels[t.estado] || t.estado) + '</span>' +
      '</button>'
    ).join('');
  }

  function pickDemoDestinationEmoji(titulo) {
    const t = String(titulo || '').toLowerCase();
    if (/playa|mar|isla|bah[ií]a|costa/.test(t)) return '🏖️';
    if (/canal|esclusa|miraflores|barco|b[uo]que/.test(t)) return '🚢';
    if (/universidad|campus|utp|facultad|acad[eé]mic/.test(t)) return '🎓';
    if (/puerto|portuari|log[ií]stic|zona franca|contene/.test(t)) return '⚓';
    if (/empresa|producci|f[aá]brica|industri|planta/.test(t)) return '🏭';
    if (/ciudad|capital|casco|centro|panam/.test(t)) return '🌆';
    return '📍';
  }

  function renderDemoDestinations() {
    const showcase = document.getElementById('misionDestinosShowcase');
    const grid = document.getElementById('misionDestinosGrid');
    const countEl = document.getElementById('misionDestinosCount');
    if (!showcase || !grid) return;
    if (!demoDestinations.length) {
      showcase.style.display = 'none';
      return;
    }
    if (countEl) countEl.textContent = demoDestinations.length + (demoDestinations.length === 1 ? ' parada' : ' paradas');
    grid.innerHTML = demoDestinations.map((d, idx) => {
      const stopNum = String(idx + 1).padStart(2, '0');
      const tone = idx % 4;
      const hasPhoto = Boolean(d.foto_url && d.foto_url.trim());
      const mediaInner = hasPhoto
        ? '<img class="destino-card-img" src="' + escapeHtml(d.foto_url) + '" alt="' + escapeHtml(d.titulo) + '" referrerpolicy="no-referrer" />' +
          '<span class="destino-zoom-badge" aria-hidden="true">🔍 Ver</span>'
        : '<div class="destino-card-placeholder destino-tone-' + tone + '">' +
            '<span class="destino-placeholder-emoji" aria-hidden="true">' + pickDemoDestinationEmoji(d.titulo) + '</span>' +
          '</div>';
      return (
        '<button type="button" class="destino-card" data-didx="' + idx + '" aria-label="Ver detalles de ' + escapeHtml(d.titulo) + '">' +
          '<div class="destino-card-media">' +
            mediaInner +
            '<span class="destino-stop-badge">Parada ' + stopNum + '</span>' +
          '</div>' +
          '<div class="destino-card-body">' +
            '<h4>' + escapeHtml(d.titulo) + '</h4>' +
            '<p>' + escapeHtml(d.descripcion || 'Parada incluida en nuestro itinerario oficial.') + '</p>' +
          '</div>' +
        '</button>'
      );
    }).join('');
    showcase.style.display = 'block';
  }

  function openDemoDestinoModal(idx) {
    const d = demoDestinations[idx];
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
      if (imgEl) { imgEl.src = d.foto_url; imgEl.alt = d.titulo || ''; imgEl.style.display = 'block'; }
      if (fallbackEl) fallbackEl.style.display = 'none';
    } else {
      if (imgEl) { imgEl.src = ''; imgEl.style.display = 'none'; }
      if (fallbackEl) {
        fallbackEl.className = 'destino-card-placeholder destino-tone-' + (idx % 4);
        fallbackEl.style.display = 'flex';
      }
      if (emojiEl) emojiEl.textContent = pickDemoDestinationEmoji(d.titulo);
    }
    openModal('destinoDetailModal');
  }

  function renderTiers() {
    const grid = document.getElementById('tiersGrid');
    const sel = document.getElementById('donCategory');
    if (grid) {
      grid.innerHTML = demoPlans.map((p) => {
        const isFree = Boolean(p.es_libre || Number(p.monto || 0) <= 0);
        if (isFree) {
          return (
            '<div class="tier-card tier-free' + (p.destacado ? ' featured' : '') + '">' +
              (p.badge ? '<span class="tier-badge">' + escapeHtml(p.badge) + '</span>' : '') +
              '<div class="tier-icon">' + escapeHtml(p.icono || '✨') + '</div>' +
              '<h3>' + escapeHtml(p.titulo || 'Aporte Libre') + '</h3>' +
              '<div class="tier-amount">' + escapeHtml(p.monto_texto || 'Tú eliges') + '</div>' +
              '<p>' + escapeHtml(p.descripcion || '') + '</p>' +
              '<button type="button" class="btn ' + (p.destacado ? 'btn-gold' : 'btn-primary') + ' btn-tier" data-amount="" data-cat="' + escapeHtml(p.titulo || 'Aporte Libre') + '">✨ Probar aporte libre</button>' +
            '</div>'
          );
        }
        const amt = '$' + Number(p.monto).toLocaleString('es-CO');
        const cat = p.titulo + ' (' + amt + ')';
        return (
          '<div class="tier-card' + (p.destacado ? ' featured' : '') + '">' +
            (p.badge ? '<span class="tier-badge">' + escapeHtml(p.badge) + '</span>' : '') +
            '<div class="tier-icon">' + escapeHtml(p.icono) + '</div>' +
            '<h3>' + escapeHtml(p.titulo) + '</h3>' +
            '<div class="tier-amount">' + amt + '</div>' +
            '<p>' + escapeHtml(p.descripcion) + '</p>' +
            '<button type="button" class="btn ' + (p.destacado ? 'btn-gold' : 'btn-primary') + ' btn-tier" data-amount="' + p.monto + '" data-cat="' + escapeHtml(cat) + '">Probar aporte ' + amt + '</button>' +
          '</div>'
        );
      }).join('');
    }
    if (sel) {
      sel.innerHTML = demoPlans.map((p) => {
        if (p.es_libre || Number(p.monto || 0) <= 0) {
          const lbl = p.titulo || 'Aporte Libre';
          return '<option value="' + escapeHtml(lbl) + '">' + escapeHtml(lbl) + '</option>';
        }
        const label = p.titulo + ' ($' + Number(p.monto).toLocaleString('es-CO') + ')';
        return '<option value="' + escapeHtml(label) + '">' + escapeHtml(label) + '</option>';
      }).join('');
    }
  }

  function renderWinners() {
    const box = document.getElementById('winnersList');
    if (!box) return;
    box.innerHTML = demoWinners.map((w) =>
      '<article class="winner-card">' +
        '<div class="winner-info">' +
          '<div class="winner-meta">' +
            '<span class="winner-pill-prize">🏆 ' + escapeHtml(w.premio) + '</span>' +
            '<span class="winner-pill-ticket">🎟️ Boleta #' + escapeHtml(w.boleta) + '</span>' +
            '<span class="winner-pill-date">📅 ' + escapeHtml(w.fecha_sorteo) + '</span>' +
          '</div>' +
          '<h3>' + escapeHtml(w.nombre) + '</h3>' +
          '<p class="winner-review">' + escapeHtml(w.resena) + '</p>' +
        '</div>' +
        '<div class="winner-slider">' +
          '<div class="winner-slider-head"><span>📸 Registro fotográfico de entrega</span><span>1 / 1</span></div>' +
          '<div class="winner-slider-stage"><img src="' + escapeHtml(w.fotos[0]) + '" alt="Entrega premio demo" /></div>' +
        '</div>' +
      '</article>'
    ).join('');
  }

  function renderGallery() {
    const mount = document.getElementById('galleryMediaMount');
    const titleEl = document.getElementById('galleryTitle');
    const descEl = document.getElementById('galleryDesc');
    const counterEl = document.getElementById('galleryCounter');
    const dotsEl = document.getElementById('galleryDots');
    if (!mount) return;
    if (state.galleryIndex >= demoGallery.length) state.galleryIndex = 0;
    if (state.galleryIndex < 0) state.galleryIndex = demoGallery.length - 1;
    const item = demoGallery[state.galleryIndex];
    counterEl.textContent = (state.galleryIndex + 1) + ' / ' + demoGallery.length;
    titleEl.textContent = item.titulo;
    descEl.textContent = item.descripcion;
    mount.innerHTML = '<img src="' + escapeHtml(item.url) + '" alt="' + escapeHtml(item.titulo) + '" />';
    dotsEl.innerHTML = demoGallery.map((_, idx) =>
      '<button type="button" class="gallery-dot ' + (idx === state.galleryIndex ? 'active' : '') + '" data-gidx="' + idx + '" aria-label="Slide ' + (idx + 1) + '"></button>'
    ).join('');
  }

  function initEvents() {
    document.getElementById('galleryPrev').addEventListener('click', () => { state.galleryIndex--; renderGallery(); });
    document.getElementById('galleryNext').addEventListener('click', () => { state.galleryIndex++; renderGallery(); });
    document.getElementById('galleryDots').addEventListener('click', (e) => {
      const dot = e.target.closest('.gallery-dot');
      if (!dot) return;
      state.galleryIndex = Number(dot.dataset.gidx || 0);
      renderGallery();
    });

    const destGrid = document.getElementById('misionDestinosGrid');
    if (destGrid) {
      destGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.destino-card');
        if (!card) return;
        openDemoDestinoModal(Number(card.dataset.didx || 0));
      });
    }
    const btnDestPrev = document.getElementById('btnDestinosPrev');
    const btnDestNext = document.getElementById('btnDestinosNext');
    if (btnDestPrev && destGrid) {
      btnDestPrev.addEventListener('click', () => destGrid.scrollBy({ left: -Math.max(260, destGrid.clientWidth * 0.8), behavior: 'smooth' }));
    }
    if (btnDestNext && destGrid) {
      btnDestNext.addEventListener('click', () => destGrid.scrollBy({ left: Math.max(260, destGrid.clientWidth * 0.8), behavior: 'smooth' }));
    }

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
      btnRandomTicket.addEventListener('click', runRandomTicketRoulette);
    }

    document.getElementById('ticketGrid').addEventListener('click', (e) => {
      if (isRouletteRunning) return;
      const btn = e.target.closest('.ticket-btn');
      if (!btn) return;
      const num = btn.dataset.num;
      const num2 = btn.dataset.num2;
      const num3 = btn.dataset.num3;
      const est = btn.dataset.estado;
      const labelPair = [num, num2, num3].filter(Boolean).join(' / ');

      if (est === 'disponible') {
        openReserveModalForTicket(num, num2, num3);
      } else {
        const t = state.tickets.find((x) => x.numero === num) || {};
        document.getElementById('infoTicketBadge').textContent = est === 'vendida' ? 'Boleta Vendida' : 'Boleta Reservada';
        document.getElementById('infoTicketNums').textContent = labelPair;
        document.getElementById('infoTicketStatus').textContent = est === 'vendida' ? '🟢 Vendida (Pagada)' : '🟡 Reservada';
        document.getElementById('infoTicketName').textContent = t.nombre_mask || 'De*****';
        document.getElementById('infoTicketPhone').textContent = t.celular_mask || '********';
        openModal('ticketInfoModal');
      }
    });

    let demoViaticoMode = '0';
    let demoPrivacyTargetId = 'reserveDataConsent';
    const demoUpdateTotal = () => {
      const customInp = document.getElementById('reserveViaticosCustom');
      const extra = demoViaticoMode === 'custom'
        ? Math.max(0, Math.round(Number(customInp ? customInp.value : 0) || 0))
        : Math.max(0, Math.round(Number(demoViaticoMode || 0) || 0));
      const lbl = document.getElementById('reserveTotalLabel');
      const val = document.getElementById('reserveTotalValue');
      if (lbl) {
        lbl.textContent = extra > 0
          ? ('Total a coordinar (boleta + $' + extra.toLocaleString('es-CO') + ' viáticos):')
          : 'Total a coordinar (boleta):';
      }
      if (val) val.textContent = '$' + (40000 + extra).toLocaleString('es-CO') + ' COP';
    };
    const demoChips = document.getElementById('reserveViaticosChips');
    if (demoChips) {
      demoChips.addEventListener('click', (e) => {
        const chip = e.target.closest('.viatico-chip');
        if (!chip) return;
        demoViaticoMode = chip.dataset.viatico || '0';
        demoChips.querySelectorAll('.viatico-chip').forEach((b) => b.classList.toggle('active', b === chip));
        const cw = document.getElementById('reserveViaticosCustomWrap');
        if (cw) cw.style.display = demoViaticoMode === 'custom' ? 'block' : 'none';
        demoUpdateTotal();
      });
    }
    const demoCustomInp = document.getElementById('reserveViaticosCustom');
    if (demoCustomInp) demoCustomInp.addEventListener('input', demoUpdateTotal);

    document.getElementById('reserveForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const consentChk = document.getElementById('reserveDataConsent');
      if (consentChk && !consentChk.checked) {
        return showToast('Debes aceptar el uso de tus datos personales para continuar.');
      }
      const num = document.getElementById('reserveTicketInput').value;
      const nombre = document.getElementById('reserveName').value.trim();
      const celular = document.getElementById('reservePhone').value.trim();
      const target = state.tickets.find((x) => x.numero === num);
      if (target) {
        target.estado = 'reservada';
        target.nombre_mask = maskName(nombre);
        target.celular_mask = maskPhone(celular);
      }
      document.getElementById('successTicketNum').textContent = target ? [target.numero, target.numero2, target.numero3].filter(Boolean).join(' / ') : num;
      document.getElementById('reserveFormView').style.display = 'none';
      document.getElementById('reserveSuccessView').style.display = 'block';
      renderStats();
      renderTickets();
      showToast('¡Reserva simulada en memoria local (Demo)!');
    });

    document.getElementById('btnDemoCopyNequi').addEventListener('click', () => {
      showToast('Nequi de demostración: 300 000 0000 (ficticio)');
    });
    document.getElementById('btnDemoCopyBreb').addEventListener('click', () => {
      showToast('Bre-B de demostración: 0000000000 (ficticio)');
    });

    function openDonationDemo(amount, cat) {
      document.getElementById('donationForm').reset();
      document.getElementById('donCategory').value = cat;
      if (amount) document.getElementById('donAmount').value = amount;
      document.getElementById('donationFormView').style.display = 'block';
      document.getElementById('donationSuccessView').style.display = 'none';
      openModal('donationModal');
    }

    document.getElementById('tiersGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-tier');
      if (!btn) return;
      openDonationDemo(btn.dataset.amount, btn.dataset.cat);
    });

    const btnOpenPrivacy = document.getElementById('btnOpenPrivacyModal');
    if (btnOpenPrivacy) {
      btnOpenPrivacy.addEventListener('click', () => {
        demoPrivacyTargetId = 'reserveDataConsent';
        openModal('privacyPolicyModal');
      });
    }
    const btnOpenPrivacyDon = document.getElementById('btnOpenPrivacyModalDonation');
    if (btnOpenPrivacyDon) {
      btnOpenPrivacyDon.addEventListener('click', () => {
        demoPrivacyTargetId = 'donationDataConsent';
        openModal('privacyPolicyModal');
      });
    }
    const btnAcceptPrivacy = document.getElementById('btnAcceptPrivacy');
    if (btnAcceptPrivacy) {
      btnAcceptPrivacy.addEventListener('click', () => {
        const chk = document.getElementById(demoPrivacyTargetId || 'reserveDataConsent');
        if (chk) chk.checked = true;
        closeModal('privacyPolicyModal');
      });
    }

    document.getElementById('donationForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const donConsent = document.getElementById('donationDataConsent');
      if (donConsent && !donConsent.checked) {
        return showToast('Debes aceptar el uso de tus datos personales para continuar.');
      }
      document.getElementById('donationFormView').style.display = 'none';
      document.getElementById('donationSuccessView').style.display = 'block';
      showToast('Simulación completada (sin guardar en base de datos).');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const coupleEl = document.getElementById('demoCouplePhoto');
    if (coupleEl && demoCouplePhoto) coupleEl.src = demoCouplePhoto;
    const posterEl = document.getElementById('demoPosterImg');
    if (posterEl && demoPosterImg) posterEl.src = demoPosterImg;

    flightMap = new window.PanamaFlightMap.FlightMap('flightMapCanvas', {
      planeImageUrl: demoConfig.DEFAULT_PLANE_IMAGE || 'img/avion-pareja.png',
      colombiaImageUrl: demoConfig.DEFAULT_COLOMBIA_IMAGE || 'img/colombia.png',
      panamaImageUrl: demoConfig.DEFAULT_PANAMA_IMAGE || 'img/panama.png',
      demoClickEnabled: true,
      onDemoStateChange: (demoPct, label) => {
        document.getElementById('progressPct').textContent = demoPct + '%';
        document.getElementById('progressBarFill').style.width = demoPct + '%';
        showToast(label);
      }
    });

    renderStats();
    renderTickets();
    renderTiers();
    renderDemoDestinations();
    renderWinners();
    renderGallery();
    initEvents();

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
  });
})();
