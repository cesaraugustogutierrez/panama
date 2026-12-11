/**
 * Lógica principal de la página pública de Crowdfunding (index.html)
 */
(function () {
  let state = {
    config: Object.assign({}, window.PANAMA_CONFIG.DEFAULTS),
    tickets: [],
    stats: { totalBoletas: 0, disponibles: 0, reservadas: 0, vendidas: 0, porcentajeAvance: 0 },
    filter: 'all',
    search: ''
  };

  let flightMap = null;

  function formatCOP(val) {
    return '$' + Number(val || 0).toLocaleString('es-CO') + ' COP';
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function openModal(id) {
    document.getElementById(id).classList.add('open');
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
  }

  function updateTimeLabel() {
    const lbl = document.getElementById('timeModeLabel');
    if (!lbl || !flightMap) return;
    const night = flightMap.isNight();
    const hour = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    lbl.textContent = night ? `· 🌙 Noche (${hour})` : `· ☀️ Día (${hour})`;
  }

  function applyConfig() {
    const c = state.config;
    document.getElementById('heroTitle').textContent = c.titulo_hero || window.PANAMA_CONFIG.DEFAULTS.titulo_hero;
    document.getElementById('heroSubtitle').textContent = c.subtitulo_hero || window.PANAMA_CONFIG.DEFAULTS.subtitulo_hero;
    document.getElementById('ticketPriceDisplay').textContent = formatCOP(c.precio_boleta || 50000);
    document.getElementById('ticketBonusNote').textContent = c.info_sorteo || '';

    const rawNequi = String(c.nequi_numero || '3188741217').replace(/\D/g, '');
    const formattedNequi = rawNequi.length === 10
      ? rawNequi.slice(0, 3) + ' ' + rawNequi.slice(3, 6) + ' ' + rawNequi.slice(6)
      : rawNequi;
    document.getElementById('nequiNumberDisplay').textContent = formattedNequi;
    document.getElementById('nequiHolderDisplay').textContent = 'Titular: ' + (c.nequi_titular || '');
    document.getElementById('modalNequiNum').textContent = formattedNequi;

    document.getElementById('coupleNames').textContent = c.nombres_pareja || '';
    document.getElementById('coupleCareer').textContent = c.carrera_pareja || '';
    document.getElementById('coupleStory').textContent = c.historia_pareja || '';
    document.getElementById('tripMeaning').textContent = c.significado_viaje || '';

    document.getElementById('termsPremios').textContent = c.terminos_premios || window.PANAMA_CONFIG.DEFAULTS.terminos_premios;
    document.getElementById('termsSorteos').textContent = c.terminos_sorteos || window.PANAMA_CONFIG.DEFAULTS.terminos_sorteos;
    document.getElementById('termsReclamo').textContent = c.terminos_reclamo || window.PANAMA_CONFIG.DEFAULTS.terminos_reclamo;
    document.getElementById('termsGenerales').textContent = c.terminos_generales || window.PANAMA_CONFIG.DEFAULTS.terminos_generales;

    if (flightMap) {
      flightMap.loadPlaneImage(c.avion_imagen_url || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE);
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

  function renderTickets() {
    const grid = document.getElementById('ticketGrid');
    const empty = document.getElementById('ticketEmpty');
    const q = state.search.trim().toLowerCase();

    const filtered = state.tickets.filter((t) => {
      if (state.filter !== 'all' && t.estado !== state.filter) return false;
      if (q) {
        const hay = `${t.numero} ${t.numero2 || ''}`.toLowerCase();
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
      const est = t.estado || 'disponible';
      const labelPair = t.numero2 ? `${t.numero} / ${t.numero2}` : t.numero;
      return `
        <button class="ticket-btn ${est}" data-num="${t.numero}" data-num2="${t.numero2 || ''}" data-estado="${est}" title="Boleta ${labelPair} - ${statusLabels[est] || est}">
          <span class="ticket-nums">
            <span>${t.numero}</span>
            ${t.numero2 ? `<span class="ticket-num-divider"></span><span>${t.numero2}</span>` : ''}
          </span>
          <span class="ticket-sub">${statusLabels[est] || est}</span>
        </button>
      `;
    }).join('');
  }

  async function loadData() {
    try {
      const res = await window.PanamaAPI.getPublicData();
      if (!res.ok) throw new Error(res.error || 'Error cargando datos');
      state.config = Object.assign({}, window.PANAMA_CONFIG.DEFAULTS, res.config || {});
      state.tickets = res.tickets || [];
      state.stats = res.stats || state.stats;
      applyConfig();
      renderStats();
      renderTickets();
    } catch (err) {
      showToast('No se pudieron cargar los datos: ' + err.message);
    }
  }

  function initEvents() {
    // Cerrar modales
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.remove('open');
      });
    });

    // Selector Día / Noche / Auto del mapa
    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.theme-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (flightMap) {
          flightMap.setThemeMode(btn.dataset.theme);
          updateTimeLabel();
        }
      });
    });

    // Filtros y búsqueda de boletas
    document.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.filter = btn.dataset.filter;
        renderTickets();
      });
    });

    document.getElementById('ticketSearch').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderTickets();
    });

    // Clic en cualquier boleta de la cuadrícula
    document.getElementById('ticketGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('.ticket-btn');
      if (!btn) return;
      const num = btn.dataset.num;
      const num2 = btn.dataset.num2;
      const est = btn.dataset.estado || 'disponible';
      const displayLabel = num2 ? `${num} / ${num2}` : num;

      if (est === 'disponible') {
        document.getElementById('modalTicketNum').textContent = displayLabel;
        document.getElementById('reserveTicketInput').value = num;
        document.getElementById('reserveTicketInput').dataset.num2 = num2 || '';
        document.getElementById('reserveForm').reset();
        document.getElementById('reserveFormView').style.display = 'block';
        document.getElementById('reserveSuccessView').style.display = 'none';
        openModal('reserveModal');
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

    // Enviar reserva de boleta
    document.getElementById('reserveForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputEl = document.getElementById('reserveTicketInput');
      const numero = inputEl.value;
      const num2 = inputEl.dataset.num2 || '';
      const displayLabel = num2 ? `${numero} / ${num2}` : numero;
      const nombre = document.getElementById('reserveName').value.trim();
      const celular = document.getElementById('reservePhone').value.trim();
      const submitBtn = document.getElementById('btnSubmitReserve');

      submitBtn.disabled = true;
      submitBtn.textContent = 'Reservando...';

      try {
        const res = await window.PanamaAPI.reserveTicket({ numero, nombre, celular });
        if (!res.ok) throw new Error(res.error || 'No se pudo reservar');

        document.getElementById('successTicketNum').textContent = displayLabel;
        const wa = String(state.config.whatsapp_numero || '').replace(/\D/g, '');
        const msg = encodeURIComponent(`Hola! Acabo de reservar la boleta ${displayLabel} para la Misión Académica a Panamá. Mi nombre es ${nombre}.`);
        document.getElementById('waReserveLink').href = 'https://wa.me/' + wa + '?text=' + msg;

        document.getElementById('reserveFormView').style.display = 'none';
        document.getElementById('reserveSuccessView').style.display = 'block';
        showToast(`¡Boleta ${displayLabel} reservada con éxito!`);
        await loadData();
      } catch (err) {
        showToast(err.message);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '✅ Confirmar Reserva';
      }
    });

    // Copiar Nequi
    document.getElementById('btnCopyNequi').addEventListener('click', async () => {
      const num = state.config.nequi_numero || '';
      try {
        await navigator.clipboard.writeText(num);
        showToast('Número Nequi copiado: ' + num);
      } catch {
        showToast('Nequi: ' + num);
      }
    });

    // Abrir modal de aporte desde categorías o botón libre
    function openDonationWith(amount, cat) {
      document.getElementById('donationForm').reset();
      document.getElementById('donCategory').value = cat;
      if (amount) document.getElementById('donAmount').value = amount;
      document.getElementById('donationFormView').style.display = 'block';
      document.getElementById('donationSuccessView').style.display = 'none';
      openModal('donationModal');
    }

    document.querySelectorAll('.btn-tier').forEach((btn) => {
      btn.addEventListener('click', () => {
        openDonationWith(btn.dataset.amount, btn.dataset.cat);
      });
    });

    document.getElementById('btnCustomDonation').addEventListener('click', () => {
      openDonationWith('', 'Aporte Libre');
    });

    // Enviar aporte voluntario
    document.getElementById('donationForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnSubmitDonation');
      const payload = {
        categoria: document.getElementById('donCategory').value,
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
        const msg = encodeURIComponent(`Hola! Acabo de registrar un aporte voluntario de ${formatCOP(payload.monto)} (${payload.categoria}) por Nequi para su viaje a Panamá. Soy ${payload.nombre}.`);
        document.getElementById('waDonationLink').href = 'https://wa.me/' + wa + '?text=' + msg;

        document.getElementById('donationFormView').style.display = 'none';
        document.getElementById('donationSuccessView').style.display = 'block';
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
    flightMap = new window.PanamaFlightMap.FlightMap('flightMapCanvas');
    updateTimeLabel();
    initEvents();
    loadData();
  });
})();
