/**
 * Mapa Interactivo Dinámico: Origen configurable -> Destino configurable
 * - Modo Día / Noche automático según la zona horaria de Colombia (America/Bogota).
 * - El avión avanza proporcionalmente al % de boletas vendidas y se orienta hacia el destino.
 * - Soporta imagen personalizable de 1000x1000 px escalada limpiamente.
 */
window.RIFITY_CITIES = [
  { id: 'cali', name: 'Cali, Colombia', lat: 3.4516, lng: -76.532, group: 'Colombia' },
  { id: 'bogota', name: 'Bogotá, Colombia', lat: 4.711, lng: -74.0721, group: 'Colombia' },
  { id: 'medellin', name: 'Medellín, Colombia', lat: 6.2442, lng: -75.5812, group: 'Colombia' },
  { id: 'barranquilla', name: 'Barranquilla, Colombia', lat: 10.9685, lng: -74.7813, group: 'Colombia' },
  { id: 'cartagena', name: 'Cartagena, Colombia', lat: 10.391, lng: -75.4794, group: 'Colombia' },
  { id: 'santa-marta', name: 'Santa Marta, Colombia', lat: 11.2408, lng: -74.199, group: 'Colombia' },
  { id: 'bucaramanga', name: 'Bucaramanga, Colombia', lat: 7.1193, lng: -73.1227, group: 'Colombia' },
  { id: 'pereira', name: 'Pereira, Colombia', lat: 4.8133, lng: -75.6961, group: 'Colombia' },
  { id: 'manizales', name: 'Manizales, Colombia', lat: 5.0703, lng: -75.5138, group: 'Colombia' },
  { id: 'armenia', name: 'Armenia, Colombia', lat: 4.5339, lng: -75.6811, group: 'Colombia' },
  { id: 'pasto', name: 'Pasto, Colombia', lat: 1.2136, lng: -77.2811, group: 'Colombia' },
  { id: 'cucuta', name: 'Cúcuta, Colombia', lat: 7.8939, lng: -72.5078, group: 'Colombia' },
  { id: 'san-andres', name: 'San Andrés, Colombia', lat: 12.5847, lng: -81.7006, group: 'Colombia' },
  { id: 'panama', name: 'Ciudad de Panamá', lat: 8.9824, lng: -79.5199, group: 'Centroamérica y Caribe' },
  { id: 'san-jose', name: 'San José, Costa Rica', lat: 9.9281, lng: -84.0907, group: 'Centroamérica y Caribe' },
  { id: 'cdmx', name: 'Ciudad de México', lat: 19.4326, lng: -99.1332, group: 'Centroamérica y Caribe' },
  { id: 'cancun', name: 'Cancún, México', lat: 21.1619, lng: -86.8515, group: 'Centroamérica y Caribe' },
  { id: 'punta-cana', name: 'Punta Cana, Rep. Dominicana', lat: 18.5601, lng: -68.3725, group: 'Centroamérica y Caribe' },
  { id: 'la-habana', name: 'La Habana, Cuba', lat: 23.1136, lng: -82.3666, group: 'Centroamérica y Caribe' },
  { id: 'lima', name: 'Lima, Perú', lat: -12.0464, lng: -77.0428, group: 'Sudamérica' },
  { id: 'cusco', name: 'Cusco, Perú', lat: -13.5319, lng: -71.9675, group: 'Sudamérica' },
  { id: 'quito', name: 'Quito, Ecuador', lat: -0.1807, lng: -78.4678, group: 'Sudamérica' },
  { id: 'guayaquil', name: 'Guayaquil, Ecuador', lat: -2.1709, lng: -79.9224, group: 'Sudamérica' },
  { id: 'buenos-aires', name: 'Buenos Aires, Argentina', lat: -34.6037, lng: -58.3816, group: 'Sudamérica' },
  { id: 'santiago', name: 'Santiago, Chile', lat: -33.4489, lng: -70.6693, group: 'Sudamérica' },
  { id: 'sao-paulo', name: 'São Paulo, Brasil', lat: -23.5505, lng: -46.6333, group: 'Sudamérica' },
  { id: 'rio', name: 'Río de Janeiro, Brasil', lat: -22.9068, lng: -43.1729, group: 'Sudamérica' },
  { id: 'montevideo', name: 'Montevideo, Uruguay', lat: -34.9011, lng: -56.1645, group: 'Sudamérica' },
  { id: 'miami', name: 'Miami, EE. UU.', lat: 25.7617, lng: -80.1918, group: 'Norteamérica y Europa' },
  { id: 'orlando', name: 'Orlando, EE. UU.', lat: 28.5383, lng: -81.3792, group: 'Norteamérica y Europa' },
  { id: 'new-york', name: 'Nueva York, EE. UU.', lat: 40.7128, lng: -74.006, group: 'Norteamérica y Europa' },
  { id: 'toronto', name: 'Toronto, Canadá', lat: 43.6532, lng: -79.3832, group: 'Norteamérica y Europa' },
  { id: 'madrid', name: 'Madrid, España', lat: 40.4168, lng: -3.7038, group: 'Norteamérica y Europa' },
  { id: 'barcelona', name: 'Barcelona, España', lat: 41.3874, lng: 2.1686, group: 'Norteamérica y Europa' },
  { id: 'paris', name: 'París, Francia', lat: 48.8566, lng: 2.3522, group: 'Norteamérica y Europa' },
  { id: 'londres', name: 'Londres, Reino Unido', lat: 51.5072, lng: -0.1276, group: 'Norteamérica y Europa' },
  { id: 'roma', name: 'Roma, Italia', lat: 41.9028, lng: 12.4964, group: 'Norteamérica y Europa' },
  { id: 'amsterdam', name: 'Ámsterdam, Países Bajos', lat: 52.3676, lng: 4.9041, group: 'Norteamérica y Europa' }
];

window.PanamaFlightMap = (function () {
  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function findCityByName(name) {
    const clean = String(name || '').trim().toLowerCase();
    if (!clean) return null;
    return window.RIFITY_CITIES.find((c) => c.name.toLowerCase() === clean) ||
      window.RIFITY_CITIES.find((c) => clean.includes(c.name.split(',')[0].toLowerCase())) ||
      null;
  }

  function getGenericPlaneFallback() {
    const cfg = window.PANAMA_CONFIG || {};
    return cfg.DEFAULT_GENERIC_PLANE_IMAGE || cfg.DEFAULT_PLANE_IMAGE || 'img/avion-pareja-default.svg';
  }

  class FlightMap {
    constructor(canvasId, options = {}) {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.progress = 0;       // 0..1 objetivo
      this.displayProgress = 0; // 0..1 animado suavemente
      this.themeMode = 'auto'; // 'auto' | 'day' | 'night'
      this.stats = { vendidas: 0, totalBoletas: 0, porcentajeAvance: 0 };
      this.origin = { name: 'Cali, Colombia', lat: 3.4516, lng: -76.532, sub: '' };
      this.dest = { name: 'Ciudad de Panamá', lat: 8.9824, lng: -79.5199, sub: '' };
      this.distanceKm = 690;
      this.isRegionalPanama = true;
      this.bounds = { minLon: -83.5, maxLon: -72.0, minLat: 1.5, maxLat: 11.2 };
      const genericFallback = getGenericPlaneFallback();
      this.planeImg = new Image();
      this.planeLoaded = false;
      this.planeSrc = options.planeImageUrl || genericFallback;
      this._planeSeq = 0;
      this.colombiaImg = new Image();
      this.colombiaLoaded = false;
      this.colombiaSrc = options.colombiaImageUrl || genericFallback;
      this._colombiaSeq = 0;
      this.panamaImg = new Image();
      this.panamaLoaded = false;
      this.panamaSrc = options.panamaImageUrl || genericFallback;
      this._panamaSeq = 0;
      this.lastFlightState = 'colombia';
      this.panamaPopTime = 0;
      this.confetti = [];
      this._confettiTimer = null;
      // [TEMPORAL MUESTRA UNIVERSIDAD] Alternar estados con clic sobre el mapa
      this.demoClickEnabled = options.demoClickEnabled !== false;
      this.onDemoStateChange = typeof options.onDemoStateChange === 'function' ? options.onDemoStateChange : null;
      this.demoStateIndex = null;
      this.hoverTarget = null;
      this.animTime = 0;

      // Estrellas para modo noche
      this.stars = Array.from({ length: 75 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.7 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2
      }));

      // Nubes para modo día
      this.clouds = Array.from({ length: 6 }, (_, i) => ({
        x: (i / 6) + Math.random() * 0.15,
        y: 0.12 + (i % 3) * 0.28 + Math.random() * 0.08,
        scale: 0.65 + Math.random() * 0.55,
        speed: 0.00018 + Math.random() * 0.00015
      }));

      this.loadPlaneImage(this.planeSrc);
      this.loadColombiaImage(this.colombiaSrc);
      this.loadPanamaImage(this.panamaSrc);
      this.bindEvents();
      this.resize();
      if (options.route) this.setRoute(options.route);
      // Observa cambios de tamaño (clave dentro del iframe de Google Apps Script)
      if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(this.canvas.parentElement);
      }
      setTimeout(() => this.resize(), 150);
      setTimeout(() => this.resize(), 600);
      this.loop();
    }

    getColombiaHour() {
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: 'America/Bogota',
          hour: 'numeric',
          hour12: false
        }).formatToParts(new Date());
        const hourPart = parts.find((p) => p.type === 'hour');
        const parsed = parseInt(hourPart ? hourPart.value : '', 10);
        if (!isNaN(parsed)) return parsed % 24;
      } catch (e) {}
      return (new Date().getUTCHours() + 19) % 24;
    }

    isNight() {
      const h = this.getColombiaHour();
      return h < 6 || h >= 18;
    }

    setThemeMode(mode) {
      this.themeMode = mode;
    }

    setRoute(route = {}) {
      const oCity = findCityByName(route.originName);
      const dCity = findCityByName(route.destName);
      const rawOLat = Number(route.originLat);
      const rawOLng = Number(route.originLng);
      const rawDLat = Number(route.destLat);
      const rawDLng = Number(route.destLng);

      const oLat = Number.isFinite(rawOLat) && route.originLat !== '' && route.originLat !== undefined
        ? rawOLat : (oCity ? oCity.lat : 3.4516);
      const oLng = Number.isFinite(rawOLng) && route.originLng !== '' && route.originLng !== undefined
        ? rawOLng : (oCity ? oCity.lng : -76.532);
      const dLat = Number.isFinite(rawDLat) && route.destLat !== '' && route.destLat !== undefined
        ? rawDLat : (dCity ? dCity.lat : 8.9824);
      const dLng = Number.isFinite(rawDLng) && route.destLng !== '' && route.destLng !== undefined
        ? rawDLng : (dCity ? dCity.lng : -79.5199);

      this.origin = {
        name: String(route.originName || (oCity ? oCity.name : 'Cali, Colombia')).trim() || 'Origen',
        lat: oLat,
        lng: oLng,
        sub: String(route.subtitleOrigin || '').trim()
      };
      this.dest = {
        name: String(route.destName || (dCity ? dCity.name : 'Ciudad de Panamá')).trim() || 'Destino',
        lat: dLat,
        lng: dLng,
        sub: String(route.subtitleDest || '').trim()
      };
      this.distanceKm = Math.max(10, Math.round(haversineKm(oLat, oLng, dLat, dLng)));
      this.isRegionalPanama = (
        oLng >= -83.2 && oLng <= -72.3 && oLat >= 1.8 && oLat <= 11.0 &&
        dLng >= -83.2 && dLng <= -72.3 && dLat >= 1.8 && dLat <= 11.0
      );

      if (this.isRegionalPanama) {
        this.bounds = { minLon: -83.5, maxLon: -72.0, minLat: 1.5, maxLat: 11.2 };
      } else {
        const aspect = (this.width && this.height) ? (this.width / this.height) : 1.7;
        let lonSpan = Math.max(24, Math.abs(oLng - dLng) * 1.75);
        let latSpan = Math.max(16, Math.abs(oLat - dLat) * 1.9);
        if (lonSpan / latSpan < aspect * 0.78) {
          lonSpan = latSpan * aspect * 0.85;
        } else if (lonSpan / latSpan > aspect * 1.65) {
          latSpan = lonSpan / (aspect * 1.35);
        }
        const midLon = (oLng + dLng) * 0.5;
        const midLat = (oLat + dLat) * 0.5;
        const minLat = Math.max(-68, midLat - latSpan * 0.5);
        const maxLat = Math.min(78, midLat + latSpan * 0.5);
        const minLon = Math.max(-175, midLon - lonSpan * 0.5);
        const maxLon = Math.min(175, midLon + lonSpan * 0.5);
        this.bounds = { minLon, maxLon, minLat, maxLat };
      }
    }

    setDemoClickEnabled(enabled) {
      this.demoClickEnabled = Boolean(enabled);
      if (!this.demoClickEnabled && !this.hoverTarget && this.canvas) {
        this.canvas.style.cursor = 'default';
      }
    }

    loadImageAsset(targetSrc, fallbackSrc, onReady) {
      const img = new Image();
      if (!targetSrc.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => onReady(img);
      img.onerror = () => {
        if (fallbackSrc && targetSrc !== fallbackSrc) {
          this.loadImageAsset(fallbackSrc, null, onReady);
        }
      };
      img.src = targetSrc;
    }

    loadPlaneImage(src) {
      const fallback = getGenericPlaneFallback();
      const targetSrc = src && src.trim() ? src.trim() : fallback;
      const seq = ++this._planeSeq;
      this.planeSrc = targetSrc;
      this.planeLoaded = false;
      this.loadImageAsset(targetSrc, fallback, (img) => {
        if (seq !== this._planeSeq) return;
        this.planeImg = img;
        this.planeLoaded = true;
      });
    }

    loadColombiaImage(src) {
      const fallback = getGenericPlaneFallback();
      const targetSrc = src && src.trim() ? src.trim() : fallback;
      if (!targetSrc) return;
      const seq = ++this._colombiaSeq;
      this.colombiaSrc = targetSrc;
      this.colombiaLoaded = false;
      this.loadImageAsset(targetSrc, fallback, (img) => {
        if (seq !== this._colombiaSeq) return;
        this.colombiaImg = img;
        this.colombiaLoaded = true;
      });
    }

    loadPanamaImage(src) {
      const fallback = getGenericPlaneFallback();
      const targetSrc = src && src.trim() ? src.trim() : fallback;
      if (!targetSrc) return;
      const seq = ++this._panamaSeq;
      this.panamaSrc = targetSrc;
      this.panamaLoaded = false;
      this.loadImageAsset(targetSrc, fallback, (img) => {
        if (seq !== this._panamaSeq) return;
        this.panamaImg = img;
        this.panamaLoaded = true;
      });
    }

    getFlightState() {
      if (this.progress <= 0.001 && this.displayProgress < 0.03) return 'colombia';
      if (this.progress >= 0.999 && this.displayProgress > 0.96) return 'panama';
      return 'flying';
    }

    // [TEMPORAL MUESTRA UNIVERSIDAD] Alterna manualmente entre los 3 estados haciendo clic en el mapa
    cycleDemoState() {
      if (this.demoStateIndex === null) {
        this.demoStateIndex = this.progress > 0.001 ? 0 : 1;
      } else {
        this.demoStateIndex = (this.demoStateIndex + 1) % 3;
      }
      const states = [
        { pct: 0, label: 'Estado 1/3 · Salida desde ' + this.origin.name + ' (0%)' },
        { pct: 50, label: 'Estado 2/3 · En vuelo hacia ' + this.dest.name + ' (50%)' },
        { pct: 100, label: 'Estado 3/3 · ¡Llegamos a ' + this.dest.name + '! (100%)' }
      ];
      const chosen = states[this.demoStateIndex];
      this.progress = chosen.pct / 100;
      if (chosen.pct === 0) {
        this.displayProgress = 0;
      }
      if (this.onDemoStateChange) {
        this.onDemoStateChange(chosen.pct, chosen.label);
      }
    }

    triggerConfettiBurst(cx, cy, count = 75) {
      const colors = ['#F5B800', '#EF4444', '#2563EB', '#22C55E', '#EC4899', '#FFFFFF', '#38BDF8', '#A855F7'];
      const shapes = ['rect', 'circle', 'ribbon'];
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI + Math.random() * Math.PI * 2;
        const speed = 2.4 + Math.random() * 6.2;
        this.confetti.push({
          x: cx + (Math.random() - 0.5) * 28,
          y: cy + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.6,
          w: 5 + Math.random() * 6,
          h: 4 + Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape: shapes[Math.floor(Math.random() * shapes.length)],
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.28,
          life: 0,
          maxLife: 85 + Math.random() * 65
        });
      }
    }

    updateAndDrawConfetti() {
      if (!this.confetti || this.confetti.length === 0) return;
      const ctx = this.ctx;
      const alive = [];
      for (let i = 0; i < this.confetti.length; i++) {
        const p = this.confetti[i];
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        p.vx *= 0.988;
        p.vy = p.vy * 0.992 + 0.14;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotSpeed;

        const lifeRatio = p.life / p.maxLife;
        const alpha = lifeRatio > 0.7 ? Math.max(0, (1 - lifeRatio) / 0.3) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(1, Math.cos(p.rotation * 1.6));
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ribbon') {
          ctx.fillRect(-p.w * 0.75, -p.h * 0.25, p.w * 1.5, p.h * 0.5);
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
        alive.push(p);
      }
      this.confetti = alive;
    }

    getColombiaCharacterPos(cali, w, h) {
      const size = w < 420 ? 86 : (w < 520 ? 108 : 156);
      const pad = size * 0.52 + 8;
      return {
        size,
        x: Math.max(pad, Math.min(w - pad, cali.x)),
        y: Math.max(pad, Math.min(h - pad, cali.y - size * 0.30))
      };
    }

    getPanamaCharacterPos(panama, w, h) {
      const size = w < 420 ? 94 : (w < 520 ? 116 : 170);
      const pad = size * 0.52 + 8;
      return {
        size,
        x: Math.max(pad, Math.min(w - pad, panama.x)),
        y: Math.max(pad, Math.min(h - pad, panama.y - size * 0.08))
      };
    }

    drawImageContain(img, cx, cy, maxSize) {
      const ratio = img.width && img.height ? img.width / img.height : 1;
      let dw = maxSize;
      let dh = maxSize;
      if (ratio >= 1) {
        dh = maxSize / ratio;
      } else {
        dw = maxSize * ratio;
      }
      this.ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    }

    setProgress(pct, stats) {
      const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
      this.progress = clamped / 100;
      if (stats) this.stats = stats;
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());
      this.canvas.addEventListener('mousemove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        this.checkHover(mx, my);
      });
      this.canvas.addEventListener('mouseleave', () => {
        this.hoverTarget = null;
        this.canvas.style.cursor = 'default';
      });
      // [TEMPORAL MUESTRA UNIVERSIDAD] Clic sobre el mapa alterna los 3 estados
      this.canvas.addEventListener('click', () => {
        if (this.demoClickEnabled) {
          this.cycleDemoState();
        }
      });
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rawW = parent.clientWidth || parent.getBoundingClientRect().width || 720;
      const w = Math.max(240, Math.round(rawW));
      const h = w < 520
        ? Math.max(230, Math.min(300, Math.round(w * 0.72)))
        : Math.max(360, Math.min(500, Math.round(w * 0.52)));
      this.width = w;
      this.height = h;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = '100%';
      this.canvas.style.height = h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    roundRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    // Proyección geográfica dinámica según los límites de la ruta activa
    project(lon, lat) {
      const b = this.bounds || { minLon: -83.5, maxLon: -72.0, minLat: 1.5, maxLat: 11.2 };
      const x = ((lon - b.minLon) / Math.max(1e-6, b.maxLon - b.minLon)) * this.width;
      const y = (1 - (lat - b.minLat) / Math.max(1e-6, b.maxLat - b.minLat)) * this.height;
      return { x, y };
    }

    getRoutePoints() {
      const cali = this.project(this.origin.lng, this.origin.lat);
      const panama = this.project(this.dest.lng, this.dest.lat);
      const midX = (cali.x + panama.x) * 0.5;
      const midY = (cali.y + panama.y) * 0.5;
      const dx = panama.x - cali.x;
      const dy = panama.y - cali.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const arcLift = Math.min(72, len * 0.16);
      const ctrl = this.isRegionalPanama
        ? {
            x: midX - this.width * 0.06,
            y: midY - this.height * 0.04
          }
        : {
            x: midX - (dy / len) * arcLift * (dx >= 0 ? -0.35 : 0.35),
            y: midY - arcLift
          };
      return { cali, panama, ctrl };
    }

    pointOnCurve(t, p0, p1, p2) {
      const inv = 1 - t;
      return {
        x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
        y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y
      };
    }

    checkHover(mx, my) {
      const { cali, panama, ctrl } = this.getRoutePoints();
      const flightState = this.getFlightState();
      let activePos = this.pointOnCurve(this.displayProgress, cali, ctrl, panama);
      if (flightState === 'colombia') {
        activePos = this.getColombiaCharacterPos(cali, this.width, this.height);
      } else if (flightState === 'panama') {
        activePos = this.getPanamaCharacterPos(panama, this.width, this.height);
      }
      const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const mouse = { x: mx, y: my };

      if (dist(mouse, activePos) < 62) {
        this.hoverTarget = 'plane';
        this.canvas.style.cursor = 'pointer';
      } else if (dist(mouse, cali) < 26) {
        this.hoverTarget = 'cali';
        this.canvas.style.cursor = 'pointer';
      } else if (dist(mouse, panama) < 26) {
        this.hoverTarget = 'panama';
        this.canvas.style.cursor = 'pointer';
      } else {
        this.hoverTarget = null;
        this.canvas.style.cursor = this.demoClickEnabled ? 'pointer' : 'default';
      }
    }

    drawPolygon(coords, fill, stroke, lineWidth = 1.5) {
      const ctx = this.ctx;
      ctx.beginPath();
      coords.forEach((pt, idx) => {
        const p = this.project(pt[0], pt[1]);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
    }

    draw() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const night = this.isNight();

      // Animación suave del progreso del avión
      this.displayProgress += (this.progress - this.displayProgress) * 0.085;
      if (Math.abs(this.progress - this.displayProgress) < 0.003) {
        this.displayProgress = this.progress;
      }

      // 1. Océano (Mar Caribe + Océano Pacífico)
      const oceanGrad = ctx.createLinearGradient(0, 0, w, h);
      if (night) {
        oceanGrad.addColorStop(0, '#040B1E');
        oceanGrad.addColorStop(0.5, '#071A38');
        oceanGrad.addColorStop(1, '#051229');
      } else {
        oceanGrad.addColorStop(0, '#0D6EBD');
        oceanGrad.addColorStop(0.45, '#1989D8');
        oceanGrad.addColorStop(1, '#0F5EA8');
      }
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, 0, w, h);

      // Cuadrícula geográfica sutil (paralelos y meridianos)
      ctx.save();
      ctx.strokeStyle = night ? 'rgba(120, 175, 255, 0.08)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      const bnd = this.bounds || { minLon: -83.5, maxLon: -72.0, minLat: 1.5, maxLat: 11.2 };
      const lonStep = Math.max(2, Math.round((bnd.maxLon - bnd.minLon) / 6));
      const latStep = Math.max(2, Math.round((bnd.maxLat - bnd.minLat) / 5));
      for (let lon = Math.ceil(bnd.minLon); lon <= Math.floor(bnd.maxLon); lon += lonStep) {
        const a = this.project(lon, bnd.minLat);
        const b = this.project(lon, bnd.maxLat);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (let lat = Math.ceil(bnd.minLat); lat <= Math.floor(bnd.maxLat); lat += latStep) {
        const a = this.project(bnd.minLon, lat);
        const b = this.project(bnd.maxLon, lat);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.restore();

      // Brillo atmosférico (Sol de día / Estrellas y Luna de noche)
      if (night) {
        this.stars.forEach((s) => {
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(this.animTime * 1.4 + s.phase));
          ctx.fillStyle = `rgba(255, 252, 230, ${twinkle * 0.7})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        });
        // Luna creciente esquina superior izquierda
        ctx.save();
        const mx = w - 68, my = 52;
        const moonGlow = ctx.createRadialGradient(mx, my, 8, mx, my, 48);
        moonGlow.addColorStop(0, 'rgba(255, 245, 195, 0.35)');
        moonGlow.addColorStop(1, 'rgba(255, 245, 195, 0)');
        ctx.fillStyle = moonGlow;
        ctx.beginPath(); ctx.arc(mx, my, 48, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#FFF3C4';
        ctx.beginPath(); ctx.arc(mx, my, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#051229';
        ctx.beginPath(); ctx.arc(mx + 7, my - 4, 14, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        // Brillo solar cálido esquina superior derecha
        const sunGrad = ctx.createRadialGradient(w - 60, 48, 8, w - 60, 48, 120);
        sunGrad.addColorStop(0, 'rgba(255, 236, 153, 0.65)');
        sunGrad.addColorStop(0.35, 'rgba(255, 215, 100, 0.22)');
        sunGrad.addColorStop(1, 'rgba(255, 215, 100, 0)');
        ctx.fillStyle = sunGrad;
        ctx.beginPath(); ctx.arc(w - 60, 48, 120, 0, Math.PI * 2); ctx.fill();
      }

      // 2. Masas continentales
      const landFill = night ? '#122645' : '#2E9E6B';
      const landFillPanama = night ? '#173259' : '#38B27A';
      const landStroke = night ? 'rgba(96, 165, 250, 0.45)' : 'rgba(255, 255, 255, 0.55)';

      if (this.isRegionalPanama) {
        const colombiaPoly = [
          [-77.8, 8.6], [-77.3, 8.2], [-76.8, 7.9], [-76.5, 8.5], [-75.6, 9.5],
          [-75.5, 10.4], [-74.8, 11.0], [-73.5, 11.2], [-72.0, 11.2], [-72.0, 1.5],
          [-78.9, 1.5], [-78.7, 2.0], [-77.9, 2.7], [-77.1, 3.8], [-77.4, 4.4],
          [-77.3, 5.5], [-77.7, 6.4], [-78.0, 7.2]
        ];
        this.drawPolygon(colombiaPoly, landFill, landStroke, 1.8);

        const andesPoly = [
          [-77.1, 1.5], [-76.2, 3.6], [-75.6, 5.8], [-74.8, 7.5],
          [-73.5, 6.5], [-74.5, 4.2], [-75.3, 1.5]
        ];
        this.drawPolygon(andesPoly, night ? 'rgba(30, 58, 105, 0.5)' : 'rgba(34, 134, 88, 0.55)', null);

        const panamaPoly = [
          [-83.5, 9.6], [-82.6, 9.5], [-81.7, 9.0], [-80.6, 9.1], [-79.9, 9.35],
          [-79.1, 9.55], [-78.1, 9.15], [-77.5, 8.65], [-77.8, 8.0], [-78.1, 7.3],
          [-78.4, 7.8], [-78.6, 8.3], [-79.3, 8.95], [-79.7, 8.7], [-80.1, 8.2],
          [-80.4, 7.4], [-80.9, 7.3], [-81.1, 7.8], [-81.9, 8.2], [-82.8, 8.2],
          [-83.5, 8.6]
        ];
        this.drawPolygon(panamaPoly, landFillPanama, landStroke, 1.8);

        const canalStart = this.project(-79.92, 9.36);
        const canalEnd = this.project(-79.55, 8.92);
        ctx.save();
        ctx.strokeStyle = night ? '#38BDF8' : '#7DD3FC';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(canalStart.x, canalStart.y);
        ctx.lineTo(canalEnd.x, canalEnd.y);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.font = w < 480 ? '600 9px Inter, system-ui, sans-serif' : '600 11px Inter, system-ui, sans-serif';
        ctx.fillStyle = night ? 'rgba(148, 197, 255, 0.45)' : 'rgba(255, 255, 255, 0.6)';
        const pCaribe = this.project(-77.8, 10.4);
        ctx.fillText('MAR CARIBE', pCaribe.x, pCaribe.y);
        const pPac = this.project(-81.8, 5.2);
        ctx.fillText('OCÉANO PACÍFICO', pPac.x, pPac.y);

        ctx.font = w < 480 ? '700 11px Inter, system-ui, sans-serif' : '700 13px Inter, system-ui, sans-serif';
        ctx.fillStyle = night ? 'rgba(226, 232, 240, 0.5)' : 'rgba(255, 255, 255, 0.78)';
        const pColLbl = this.project(-75.2, 4.9);
        ctx.fillText('COLOMBIA', pColLbl.x, pColLbl.y);
        const pPanLbl = this.project(-81.6, 8.65);
        ctx.fillText('PANAMÁ', pPanLbl.x, pPanLbl.y);
        ctx.restore();
      } else {
        const worldPolys = [
          [[-168, 65], [-140, 70], [-95, 70], [-60, 46], [-75, 35], [-81, 25], [-95, 18], [-105, 20], [-118, 32], [-125, 49]],
          [[-92, 16], [-83, 15], [-77, 8], [-79, 7], [-85, 10], [-92, 14]],
          [[-84, 22], [-75, 20], [-74, 21], [-83, 23]],
          [[-78, 10], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-40, -22], [-53, -34], [-66, -54], [-74, -50], [-72, -35], [-81, -5], [-78, 2]],
          [[-9, 36], [-3, 43], [3, 43], [14, 45], [26, 41], [35, 55], [28, 70], [10, 63], [4, 53], [-5, 48]],
          [[-17, 15], [-6, 35], [11, 37], [32, 31], [43, 12], [51, 11], [40, -10], [28, -33], [18, -34], [12, -15], [9, 4], [-15, 10]],
          [[28, 41], [42, 42], [60, 58], [105, 72], [140, 62], [132, 42], [118, 24], [100, 13], [80, 9], [68, 24], [52, 26], [35, 34]]
        ];
        worldPolys.forEach((poly, idx) => {
          this.drawPolygon(poly, idx === 2 ? landFillPanama : landFill, landStroke, 1.5);
        });
      }

      // Luces de ciudades secundarias en modo noche
      if (night) {
        const cities = this.isRegionalPanama
          ? [[-75.56, 6.24], [-74.07, 4.71], [-75.51, 10.39], [-77.07, 3.88], [-79.9, 9.35]]
          : [[this.origin.lng, this.origin.lat], [this.dest.lng, this.dest.lat]];
        cities.forEach((c) => {
          const pt = this.project(c[0], c[1]);
          const g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, 10);
          g.addColorStop(0, 'rgba(255, 214, 102, 0.85)');
          g.addColorStop(1, 'rgba(255, 214, 102, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2); ctx.fill();
        });
      } else {
        // Nubes suaves en modo día
        this.clouds.forEach((cl) => {
          cl.x += cl.speed;
          if (cl.x > 1.15) cl.x = -0.15;
          this.drawCloud(cl.x * w, cl.y * h, cl.scale);
        });
      }

      // 3. Ruta curva Cali -> Ciudad de Panamá
      const { cali, panama, ctrl } = this.getRoutePoints();

      // Ruta completa punteada (pendiente)
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = night ? 'rgba(148, 197, 255, 0.45)' : 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cali.x, cali.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, panama.x, panama.y);
      ctx.stroke();
      ctx.restore();

      // Tramo recorrido (dorado luminoso)
      if (this.displayProgress > 0.005) {
        ctx.save();
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255, 213, 79, 0.8)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        const steps = 40;
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * this.displayProgress;
          const pt = this.pointOnCurve(t, cali, ctrl, panama);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 4. Pines de origen y destino dinámicos
      const originAlign = cali.x >= panama.x ? 'right' : 'left';
      const destAlign = panama.x <= cali.x ? 'left' : 'right';
      this.drawPin(cali.x, cali.y, this.origin.name, '#F5B800', night, originAlign);
      this.drawPin(panama.x, panama.y, this.dest.name, '#22C55E', night, destAlign);

      // 5. Renderizado según los 3 estados del vuelo (Colombia 0% | En vuelo 1-99% | Panamá 100%)
      const flightState = this.getFlightState();
      if (flightState === 'panama' && this.lastFlightState !== 'panama') {
        this.panamaPopTime = 0;
        const pAnchor = this.getPanamaCharacterPos(panama, w, h);
        this.triggerConfettiBurst(pAnchor.x, pAnchor.y - 10, 80);
        clearTimeout(this._confettiTimer);
        this._confettiTimer = setTimeout(() => {
          if (this.getFlightState() === 'panama') {
            const pts = this.getRoutePoints();
            const a2 = this.getPanamaCharacterPos(pts.panama, this.width, this.height);
            this.triggerConfettiBurst(a2.x, a2.y - 18, 55);
          }
        }, 420);
      } else if (flightState !== 'panama' && this.lastFlightState === 'panama') {
        clearTimeout(this._confettiTimer);
        this.confetti = [];
      }
      this.lastFlightState = flightState;

      let activeAnchor = this.pointOnCurve(this.displayProgress, cali, ctrl, panama);

      if (flightState === 'colombia') {
        const cPos = this.getColombiaCharacterPos(cali, w, h);
        const idleY = Math.sin(this.animTime * 2.2) * 2.5;
        activeAnchor = { x: cPos.x, y: cPos.y + idleY };

        ctx.save();
        ctx.translate(cPos.x, cPos.y + idleY);
        const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, cPos.size * 0.56);
        halo.addColorStop(0, night ? 'rgba(245, 184, 0, 0.34)' : 'rgba(255, 255, 255, 0.45)');
        halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, cPos.size * 0.56, 0, Math.PI * 2);
        ctx.fill();

        if (this.colombiaLoaded) {
          this.drawImageContain(this.colombiaImg, 0, 0, cPos.size);
        } else if (this.planeLoaded) {
          this.drawImageContain(this.planeImg, 0, 0, cPos.size * 0.85);
        }
        ctx.restore();
      } else if (flightState === 'panama') {
        const pPos = this.getPanamaCharacterPos(panama, w, h);
        this.panamaPopTime = Math.min(1, this.panamaPopTime + 0.045);
        const t = this.panamaPopTime;
        const ease = 1 - Math.pow(1 - t, 3);
        const popScale = 0.65 + 0.35 * ease + Math.sin(t * Math.PI) * 0.10;
        const idleY = Math.sin(this.animTime * 2.4) * 2.5;
        activeAnchor = { x: pPos.x, y: pPos.y + idleY };

        ctx.save();
        ctx.translate(pPos.x, pPos.y + idleY);
        const halo = ctx.createRadialGradient(0, 0, 12, 0, 0, pPos.size * 0.62);
        halo.addColorStop(0, 'rgba(34, 197, 94, 0.36)');
        halo.addColorStop(0.55, 'rgba(245, 184, 0, 0.22)');
        halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, pPos.size * 0.62, 0, Math.PI * 2);
        ctx.fill();

        if (this.panamaLoaded) {
          this.drawImageContain(this.panamaImg, 0, 0, pPos.size * popScale);
        } else if (this.planeLoaded) {
          this.drawImageContain(this.planeImg, 0, 0, pPos.size * 0.85 * popScale);
        }
        ctx.restore();
      } else {
        const bobY = Math.sin(this.animTime * 2.1) * 4.5;
        const tiltRad = Math.sin(this.animTime * 1.35) * 0.06; // Rotación sutil de vuelo (~±3.4°)
        const planeSize = w < 420 ? 82 : (w < 520 ? 102 : 148);
        activeAnchor = { x: activeAnchor.x, y: activeAnchor.y + bobY };

        ctx.save();
        ctx.translate(activeAnchor.x, activeAnchor.y);
        if (panama.x - cali.x > 2) {
          ctx.scale(-1, 1);
        }
        ctx.rotate(tiltRad);

        // Halo suave debajo del avión
        const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, planeSize * 0.52);
        halo.addColorStop(0, night ? 'rgba(255, 213, 79, 0.30)' : 'rgba(255, 255, 255, 0.38)');
        halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, planeSize * 0.52, 0, Math.PI * 2);
        ctx.fill();

        if (this.planeLoaded) {
          this.drawImageContain(this.planeImg, 0, 0, planeSize);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // Explosión de confeti al llegar a Panamá
      this.updateAndDrawConfetti();

      // 6. Tooltip interactivo al pasar el mouse
      if (this.hoverTarget) {
        this.drawTooltip(cali, panama, activeAnchor, night, flightState);
      }
    }

    drawCloud(x, y, scale) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.arc(18, -6, 22, 0, Math.PI * 2);
      ctx.arc(38, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawPin(x, y, label, color, night, align) {
      const ctx = this.ctx;
      const pulse = (Math.sin(this.animTime * 3) + 1) * 0.5;

      ctx.save();
      // Onda pulsante
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.25 + (1 - pulse) * 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8 + pulse * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Punto central
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Etiqueta pill
      const compactPin = this.width < 480;
      ctx.font = compactPin ? '700 10.5px Inter, system-ui, sans-serif' : '700 12px Inter, system-ui, sans-serif';
      const textW = ctx.measureText(label).width;
      const padX = compactPin ? 7 : 9;
      const boxW = textW + padX * 2;
      const boxH = compactPin ? 20 : 24;
      const bxRaw = align === 'left' ? x - boxW - 10 : x + 10;
      const bx = Math.max(8, Math.min(this.width - boxW - 8, bxRaw));
      const by = Math.max(8, Math.min(this.height - boxH - 8, y - boxH / 2));

      ctx.fillStyle = night ? 'rgba(10, 25, 55, 0.88)' : 'rgba(10, 46, 122, 0.88)';
      this.roundRectPath(ctx, bx, by, boxW, boxH, compactPin ? 10 : 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, bx + padX, by + (compactPin ? 13.5 : 16));
      ctx.restore();
    }

    drawTooltip(cali, panama, planePos, night, flightState) {
      const ctx = this.ctx;
      let anchor = planePos;
      let title = '';
      let sub = '';

      if (this.hoverTarget === 'plane') {
        if (flightState === 'colombia') {
          title = 'Salida desde ' + this.origin.name + ' (0%)';
          sub = '¡Apoya con una boleta o aporte para iniciar el vuelo hacia ' + this.dest.name + '!';
        } else if (flightState === 'panama') {
          title = '🎉 ¡Meta cumplida! ¡Llegamos a ' + this.dest.name + '!';
          sub = '100% del vuelo completado · ¡Gracias por tu apoyo!';
        } else {
          const pctShown = Math.round(this.displayProgress * 100);
          const km = Math.round(this.displayProgress * this.distanceKm);
          const aportesCount = Number(this.stats.aportesConfirmados || 0);
          title = 'Avance del vuelo: ' + (this.stats.porcentajeAvance || pctShown) + '%';
          sub = (this.stats.vendidas || 0) + ' boletas' + (aportesCount > 0 ? (' · ' + aportesCount + ' aportes') : '') + ' · ' + km + ' / ' + this.distanceKm + ' km';
        }
      } else if (this.hoverTarget === 'cali') {
        anchor = cali;
        title = 'Origen: ' + this.origin.name;
        sub = this.origin.sub || 'Punto de partida de la campaña';
      } else if (this.hoverTarget === 'panama') {
        anchor = panama;
        title = 'Destino: ' + this.dest.name;
        sub = this.dest.sub || 'Meta oficial de la campaña';
      }

      ctx.save();
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      const w1 = ctx.measureText(title).width;
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      const w2 = ctx.measureText(sub).width;
      const bw = Math.min(Math.max(w1, w2) + 24, this.width - 20);
      const bh = 46;
      const maxTextW = Math.max(40, bw - 24);
      let bx = Math.max(10, Math.min(this.width - bw - 10, anchor.x - bw / 2));
      let by = anchor.y - bh - 36;
      if (by < 10) by = anchor.y + 34;

      ctx.fillStyle = night ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
      this.roundRectPath(ctx, bx, by, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = night ? 'rgba(148, 163, 184, 0.35)' : 'rgba(10, 46, 122, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = night ? '#F8FAFC' : '#0A2E7A';
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.fillText(title, bx + 12, by + 19, maxTextW);

      ctx.fillStyle = night ? '#CBD5E1' : '#475569';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillText(sub, bx + 12, by + 35, maxTextW);
      ctx.restore();
    }

    loop() {
      this.animTime += 0.016;
      this.draw();
      requestAnimationFrame(() => this.loop());
    }
  }

  return { FlightMap };
})();
