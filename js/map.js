/**
 * Mapa Interactivo Tierra: Cali (UNIAJC, Colombia) -> Ciudad de Panamá
 * - Modo Día / Noche automático según la zona horaria de Colombia (America/Bogota).
 * - El avión avanza proporcionalmente al % de boletas vendidas.
 * - Soporta imagen personalizable de 1000x1000 px escalada limpiamente.
 */
window.PanamaFlightMap = (function () {
  class FlightMap {
    constructor(canvasId, options = {}) {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.progress = 0;       // 0..1 objetivo
      this.displayProgress = 0; // 0..1 animado suavemente
      this.themeMode = 'auto'; // 'auto' | 'day' | 'night'
      this.stats = { vendidas: 0, totalBoletas: 0, porcentajeAvance: 0 };
      this.planeImg = new Image();
      this.planeLoaded = false;
      this.planeSrc = options.planeImageUrl || window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE;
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
      this.bindEvents();
      this.resize();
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

    loadPlaneImage(src) {
      const targetSrc = src && src.trim() ? src.trim() : window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE;
      this.planeSrc = targetSrc;
      this.planeLoaded = false;
      const img = new Image();
      if (!targetSrc.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        this.planeImg = img;
        this.planeLoaded = true;
      };
      img.onerror = () => {
        if (targetSrc !== window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE) {
          this.loadPlaneImage(window.PANAMA_CONFIG.DEFAULT_PLANE_IMAGE);
        }
      };
      img.src = targetSrc;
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
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, parent.clientWidth || parent.getBoundingClientRect().width || 720);
      const h = Math.max(360, Math.min(500, Math.round(w * 0.52)));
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

    // Proyección geográfica aproximada de la región (Lon: -83.5 a -72.0, Lat: 1.5 a 11.5)
    project(lon, lat) {
      const minLon = -83.5, maxLon = -72.0;
      const minLat = 1.5, maxLat = 11.2;
      const x = ((lon - minLon) / (maxLon - minLon)) * this.width;
      const y = (1 - (lat - minLat) / (maxLat - minLat)) * this.height;
      return { x, y };
    }

    getRoutePoints() {
      const cali = this.project(-76.532, 3.4516);
      const panama = this.project(-79.5199, 8.9824);
      // Punto de control suave hacia el Pacífico/Golfo de Panamá para una trayectoria aérea realista
      const ctrl = {
        x: (cali.x + panama.x) * 0.5 - this.width * 0.06,
        y: (cali.y + panama.y) * 0.5 - this.height * 0.04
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
      const planePos = this.pointOnCurve(this.displayProgress, cali, ctrl, panama);
      const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const mouse = { x: mx, y: my };

      if (dist(mouse, planePos) < 48) {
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
        this.canvas.style.cursor = 'default';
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
      this.displayProgress += (this.progress - this.displayProgress) * 0.06;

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
      for (let lon = -83; lon <= -72; lon += 2) {
        const a = this.project(lon, 1.5);
        const b = this.project(lon, 11.2);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (let lat = 2; lat <= 11; lat += 2) {
        const a = this.project(-83.5, lat);
        const b = this.project(-72.0, lat);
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

      // 2. Masas continentales (Colombia, Panamá y Costa Rica estilizados)
      const landFill = night ? '#122645' : '#2E9E6B';
      const landFillPanama = night ? '#173259' : '#38B27A';
      const landStroke = night ? 'rgba(96, 165, 250, 0.45)' : 'rgba(255, 255, 255, 0.55)';

      // Colombia (occidente, centro y costa Caribe)
      const colombiaPoly = [
        [-77.8, 8.6], [-77.3, 8.2], [-76.8, 7.9], [-76.5, 8.5], [-75.6, 9.5],
        [-75.5, 10.4], [-74.8, 11.0], [-73.5, 11.2], [-72.0, 11.2], [-72.0, 1.5],
        [-78.9, 1.5], [-78.7, 2.0], [-77.9, 2.7], [-77.1, 3.8], [-77.4, 4.4],
        [-77.3, 5.5], [-77.7, 6.4], [-78.0, 7.2]
      ];
      this.drawPolygon(colombiaPoly, landFill, landStroke, 1.8);

      // Cordillera de los Andes (relieve decorativo en Colombia)
      const andesPoly = [
        [-77.1, 1.5], [-76.2, 3.6], [-75.6, 5.8], [-74.8, 7.5],
        [-73.5, 6.5], [-74.5, 4.2], [-75.3, 1.5]
      ];
      this.drawPolygon(andesPoly, night ? 'rgba(30, 58, 105, 0.5)' : 'rgba(34, 134, 88, 0.55)', null);

      // Istmo de Panamá + extremo sur de Costa Rica
      const panamaPoly = [
        [-83.5, 9.6], [-82.6, 9.5], [-81.7, 9.0], [-80.6, 9.1], [-79.9, 9.35],
        [-79.1, 9.55], [-78.1, 9.15], [-77.5, 8.65], [-77.8, 8.0], [-78.1, 7.3],
        [-78.4, 7.8], [-78.6, 8.3], [-79.3, 8.95], [-79.7, 8.7], [-80.1, 8.2],
        [-80.4, 7.4], [-80.9, 7.3], [-81.1, 7.8], [-81.9, 8.2], [-82.8, 8.2],
        [-83.5, 8.6]
      ];
      this.drawPolygon(panamaPoly, landFillPanama, landStroke, 1.8);

      // Canal de Panamá (línea celeste brillante cruzando el istmo)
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

      // Etiquetas de océanos y países
      ctx.save();
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillStyle = night ? 'rgba(148, 197, 255, 0.45)' : 'rgba(255, 255, 255, 0.6)';
      const pCaribe = this.project(-77.8, 10.4);
      ctx.fillText('MAR CARIBE', pCaribe.x, pCaribe.y);
      const pPac = this.project(-81.8, 5.2);
      ctx.fillText('OCÉANO PACÍFICO', pPac.x, pPac.y);

      ctx.font = '700 13px Inter, system-ui, sans-serif';
      ctx.fillStyle = night ? 'rgba(226, 232, 240, 0.5)' : 'rgba(255, 255, 255, 0.78)';
      const pColLbl = this.project(-75.2, 4.9);
      ctx.fillText('COLOMBIA', pColLbl.x, pColLbl.y);
      const pPanLbl = this.project(-81.6, 8.65);
      ctx.fillText('PANAMÁ', pPanLbl.x, pPanLbl.y);
      ctx.restore();

      // Luces de ciudades secundarias en modo noche
      if (night) {
        const cities = [
          [-75.56, 6.24], // Medellín
          [-74.07, 4.71], // Bogotá
          [-75.51, 10.39], // Cartagena
          [-77.07, 3.88], // Buenaventura
          [-79.9, 9.35]   // Colón
        ];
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

      // 4. Pines de Cali y Ciudad de Panamá
      this.drawPin(cali.x, cali.y, 'Cali (UNIAJC)', '#F5B800', night, 'right');
      this.drawPin(panama.x, panama.y, 'Ciudad de Panamá', '#22C55E', night, 'left');

      // 5. Avión personalizable (1000x1000 px escalado) con vuelo y rotación muy suave
      const planePos = this.pointOnCurve(this.displayProgress, cali, ctrl, panama);
      const bobY = Math.sin(this.animTime * 2.1) * 4.5;
      const tiltRad = Math.sin(this.animTime * 1.35) * 0.06; // Rotación sutil de vuelo (~±3.4°)
      const planeSize = w < 520 ? 112 : 148;

      ctx.save();
      ctx.translate(planePos.x, planePos.y + bobY);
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
        ctx.drawImage(this.planeImg, -planeSize / 2, -planeSize / 2, planeSize, planeSize);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // 6. Tooltip interactivo al pasar el mouse
      if (this.hoverTarget) {
        this.drawTooltip(cali, panama, planePos, night);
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
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      const textW = ctx.measureText(label).width;
      const padX = 9;
      const boxW = textW + padX * 2;
      const boxH = 24;
      const bx = align === 'left' ? x - boxW - 12 : x + 12;
      const by = y - boxH / 2;

      ctx.fillStyle = night ? 'rgba(10, 25, 55, 0.88)' : 'rgba(10, 46, 122, 0.88)';
      this.roundRectPath(ctx, bx, by, boxW, boxH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, bx + padX, by + 16);
      ctx.restore();
    }

    drawTooltip(cali, panama, planePos, night) {
      const ctx = this.ctx;
      let anchor = planePos;
      let title = '';
      let sub = '';

      if (this.hoverTarget === 'plane') {
        const km = Math.round(this.displayProgress * 690);
        title = `Avance del vuelo: ${this.stats.porcentajeAvance || 0}%`;
        sub = `${this.stats.vendidas || 0} de ${this.stats.totalBoletas || 0} boletas vendidas · ${km} / 690 km`;
      } else if (this.hoverTarget === 'cali') {
        anchor = cali;
        title = 'Origen: Cali, Colombia';
        sub = 'Institución Universitaria Antonio José Camacho';
      } else if (this.hoverTarget === 'panama') {
        anchor = panama;
        title = 'Destino: Ciudad de Panamá';
        sub = 'Misión Académica 25 al 30 de mayo de 2027';
      }

      ctx.save();
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      const w1 = ctx.measureText(title).width;
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      const w2 = ctx.measureText(sub).width;
      const bw = Math.max(w1, w2) + 24;
      const bh = 46;
      let bx = Math.max(12, Math.min(this.width - bw - 12, anchor.x - bw / 2));
      let by = anchor.y - bh - 36;
      if (by < 12) by = anchor.y + 34;

      ctx.fillStyle = night ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
      this.roundRectPath(ctx, bx, by, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = night ? 'rgba(148, 163, 184, 0.35)' : 'rgba(10, 46, 122, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = night ? '#F8FAFC' : '#0A2E7A';
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.fillText(title, bx + 12, by + 19);

      ctx.fillStyle = night ? '#CBD5E1' : '#475569';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillText(sub, bx + 12, by + 35);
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
