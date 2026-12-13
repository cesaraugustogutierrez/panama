/**
 * Lógica principal de la página pública de Crowdfunding (index.html)
 */
(function () {
  let state = {
    config: Object.assign({}, window.PANAMA_CONFIG.DEFAULTS),
    tickets: [],
    gallery: [],
    winners: [],
    galleryIndex: 0,
    winnerSlideIndex: {},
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
    const rawBreb = String(c.breb_llave || '1116243119').trim();
    document.getElementById('nequiNumberDisplay').textContent = formattedNequi;
    document.getElementById('brebKeyDisplay').textContent = rawBreb;
    document.getElementById('nequiHolderDisplay').textContent = 'Titular: ' + (c.nequi_titular || '');
    document.getElementById('modalNequiNum').textContent = formattedNequi;
    document.getElementById('modalBrebKey').textContent = rawBreb;

    const wa = String(c.whatsapp_numero || '573188741217').replace(/\D/g, '');
    const videoCallBtn = document.getElementById('btnVideoCallWa');
    if (videoCallBtn && wa) {
      videoCallBtn.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Hola! Quisiera hacer una videollamada rápida antes de consignar para el viaje a Panamá 😊');
    }
    const sponsorWaBtn = document.getElementById('btnSponsorWa');
    if (sponsorWaBtn && wa) {
      sponsorWaBtn.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Hola! Estoy interesado en ser Patrocinador Oficial con el iPhone Pro para el viaje a Panamá.');
    }

    const sponsorBanner = document.getElementById('sponsorBanner');
    const sponsorContent = document.getElementById('sponsorBannerContent');
    if (sponsorBanner && sponsorContent) {
      const spName = String(c.sponsor_nombre || '').trim();
      const spLogo = String(c.sponsor_logo_url || '').trim();
      const spWeb = String(c.sponsor_web_url || '').trim();
      if (spLogo || spName) {
        let inner = '';
        if (spLogo) {
          inner += '<img src="' + escapeHtml(spLogo) + '" alt="' + escapeHtml(spName || 'Patrocinador Oficial') + '" class="sponsor-banner-logo" />';
        }
        if (spName) {
          inner += '<span class="sponsor-banner-name">' + escapeHtml(spName) + '</span>';
        }
        if (isSafeHttpUrl(spWeb)) {
          sponsorContent.innerHTML = '<a href="' + escapeHtml(spWeb) + '" target="_blank" rel="noopener noreferrer" class="sponsor-banner-link">' + inner + '</a>';
        } else {
          sponsorContent.innerHTML = '<div class="sponsor-banner-link">' + inner + '</div>';
        }
        sponsorBanner.style.display = 'flex';
      } else {
        sponsorContent.innerHTML = '';
        sponsorBanner.style.display = 'none';
      }
    }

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

  function toVideoEmbedUrl(url) {
    const u = String(url || '').trim();
    const ytMatch = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) return 'https://www.youtube.com/embed/' + ytMatch[1];
    const driveMatch = u.match(/drive\.google\.com\/file\/d\/([^\/]+)/);
    if (driveMatch) return 'https://drive.google.com/file/d/' + driveMatch[1] + '/preview';
    return '';
  }

  function renderGallery() {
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
          url: window.PANAMA_COUPLE_PHOTO || 'img/cesar-nathaly-caribe.jpg',
          titulo: 'César & Nathaly · Costa Caribe 2.0 (2026-1)',
          descripcion: 'Recuerdo de nuestra experiencia en la Movilidad Académica Costa Caribe 2.0 (2026-1).'
        }];

    if (state.galleryIndex >= list.length) state.galleryIndex = 0;
    if (state.galleryIndex < 0) state.galleryIndex = list.length - 1;

    const item = list[state.galleryIndex];
    counterEl.textContent = (state.galleryIndex + 1) + ' / ' + list.length;
    titleEl.textContent = item.titulo || 'Movilidad Académica Costa Caribe 2.0';
    descEl.textContent = item.descripcion || '';

    if (item.tipo === 'video') {
      const embed = toVideoEmbedUrl(item.url);
      if (embed) {
        mount.innerHTML = '<iframe src="' + embed + '" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe>';
      } else {
        mount.innerHTML = '<div style="text-align:center;color:#fff;padding:24px;"><div style="font-size:3rem;margin-bottom:10px;">🎬</div><p style="margin:0 0 14px;">' + (item.titulo || 'Video Costa Caribe 2.0') + '</p><a href="' + item.url + '" target="_blank" class="btn btn-gold">▶️ Ver video externo</a></div>';
      }
    } else {
      mount.innerHTML = '<img src="' + item.url + '" alt="' + (item.titulo || 'Foto Costa Caribe 2.0') + '" />';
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
    if (list.length === 0) {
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
      const res = await window.PanamaAPI.getPublicData();
      if (!res.ok) throw new Error(res.error || 'Error cargando datos');
      state.config = Object.assign({}, window.PANAMA_CONFIG.DEFAULTS, res.config || {});
      state.tickets = res.tickets || [];
      state.gallery = res.gallery || [];
      state.winners = res.winners || [];
      state.stats = res.stats || state.stats;
      applyConfig();
      renderStats();
      renderTickets();
      renderWinners();
      renderGallery();
    } catch (err) {
      showToast('No se pudieron cargar los datos: ' + err.message);
    }
  }

  function initEvents() {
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

    // Cerrar modales
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.remove('open');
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

    // Copiar Nequi y Bre-B
    document.getElementById('btnCopyNequi').addEventListener('click', async () => {
      const num = state.config.nequi_numero || '3188741217';
      try {
        await navigator.clipboard.writeText(num);
        showToast('Número Nequi copiado: ' + num);
      } catch {
        showToast('Nequi: ' + num);
      }
    });

    document.getElementById('btnCopyBreb').addEventListener('click', async () => {
      const key = state.config.breb_llave || '1116243119';
      try {
        await navigator.clipboard.writeText(key);
        showToast('Llave Bre-B copiada: ' + key);
      } catch {
        showToast('Llave Bre-B: ' + key);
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
        const msg = encodeURIComponent(`Hola! Acabo de registrar un aporte voluntario de ${formatCOP(payload.monto)} (${payload.categoria}) por ${payload.metodo_pago} para su viaje a Panamá. Soy ${payload.nombre}.`);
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
    flightMap = new window.PanamaFlightMap.FlightMap('flightMapCanvas', {
      // [TEMPORAL MUESTRA UNIVERSIDAD] Alternar los 3 estados haciendo clic en el mapa
      demoClickEnabled: true,
      onDemoStateChange: (demoPct, label) => {
        document.getElementById('progressPct').textContent = demoPct + '%';
        document.getElementById('progressBarFill').style.width = demoPct + '%';
        showToast(label);
      }
    });
    initEvents();
    loadData();
  });
})();
