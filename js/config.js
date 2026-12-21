/**
 * Configuración global del frontend (GitHub Pages)
 * Pega aquí la URL de tu Web App de Google Apps Script cuando la publiques.
 */
window.PANAMA_CONFIG = {
  APP_NAME: 'Rifity',
  PUBLIC_SITE_URL: 'https://rifity.cesargutierrez.app',

  // URL de la Web App de Google Apps Script (Deployment @1)
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxksT0L3wSrX-xZ9M5efT_VMbUZH9GYd3tGyTrzMhK0-F6P3AS_apnbAooYx-rG3Jsn/exec',

  // Imagen 1000x1000 px por defecto (pareja sobre el avión, PNG transparente)
  DEFAULT_PLANE_IMAGE: 'img/avion-pareja.png',
  DEFAULT_GENERIC_PLANE_IMAGE: 'img/avion-pareja-default.svg',
  DEFAULT_COLOMBIA_IMAGE: 'img/colombia.png',
  DEFAULT_PANAMA_IMAGE: 'img/panama.png',
  DEFAULT_COUPLE_PHOTO: 'img/cesar-nathaly-caribe.jpg',
  DEFAULT_USER_PHOTO_PLACEHOLDER: 'img/tu-foto-aqui.svg',
  DEFAULT_MISSION_POSTER: 'img/mision-panama-uniajc.jpg',

  // Valores por defecto mientras carga o en modo demo local
  DEFAULTS: {
    tipo_campana: 'universidad',
    modo_menores: 'false',
    viaticos_upsell_activo: 'true',
    viaticos_subtitulo: '100% directo para alimentación, hidratación o transporte local durante el viaje.',
    fecha_sorteo: '2027-03-16',
    color_primario: '',
    color_acento: '',
    ga4_measurement_id: '',
    cantidad_boletas: '40',
    precio_boleta: '40000',
    meta_dinero: '4500000',
    nequi_numero: '3188741217',
    breb_llave: '1116243119',
    nequi_titular: 'César Augusto Gutiérrez',
    whatsapp_numero: '573188741217',
    creator_whatsapp: '573188741217',
    universidad_logo_url: '',
    ciudad_origen: 'Cali, Colombia',
    origen_lat: '3.4516',
    origen_lng: '-76.532',
    ciudad_destino: 'Ciudad de Panamá',
    destino_lat: '8.9824',
    destino_lng: '-79.5199',
    sync_planes_master: 'false',
    sponsor_nombre: '',
    sponsor_logo_url: '',
    sponsor_web_url: '',
    titulo_hero: '¡Ayúdanos a volar a Panamá!',
    subtitulo_hero: 'Misión Académica y Empresarial Internacional UNIAJC 2027-1',
    nombres_pareja: 'César & Nathaly',
    carrera_pareja: 'Estudiantes de 10mo semestre — Facultad de Ingenierías, UNIAJC',
    historia_pareja: 'Somos una pareja apasionada por la ingeniería, el aprendizaje continuo y los sueños en equipo. Esta movilidad académica a Ciudad de Panamá representa el cierre con broche de oro de nuestra formación profesional en la Institución Universitaria Antonio José Camacho.',
    significado_viaje: 'Participar en la Misión Académica y Empresarial Internacional nos permitirá conocer de cerca el ecosistema logístico, tecnológico y empresarial del Canal de Panamá, fortalecer nuestra visión global y traer nuevos conocimientos para aplicar en nuestra región.',
    info_sorteo: 'Gran Rifa: Tiquetes a San Andrés (temporada baja) · 3 oportunidades de ganar · Martes 16 de marzo de 2027 (Premio Mayor Lotería de Cruz Roja).',
    boletas_tag: 'Apóyanos con tu boleta',
    boletas_titulo: 'Elige tu boleta de la suerte',
    boletas_subtitulo: 'Cada boleta cuenta con 3 oportunidades de números de 4 cifras. Haz clic en una boleta gris (disponible) para reservarla, o en una amarilla/verde para verificar el titular protegido.',
    boletas_precio_label: 'Valor de cada boleta:',
    colombia_imagen_url: '',
    avion_imagen_url: '',
    panama_imagen_url: '',
    modo_demo_mapa: 'true',
    sec_boletas: 'true',
    sec_ganadores: 'true',
    sec_aportes: 'true',
    sec_patrocinador_plan: 'true',
    sec_historia: 'true',
    sec_carrusel: 'true',
    sec_mision: 'true',
    sec_terminos: 'true',
    aportes_titulo: '¿Quieres apoyarnos sin comprar boleta?',
    aportes_subtitulo: 'Puedes realizar un aporte voluntario a nuestro Nequi o por llave Bre-B y recibir recompensas especiales de nuestro viaje a Panamá.',
    planes_aportes_json: JSON.stringify([
      {
        id: 'plan-1',
        icono: '📲',
        titulo: 'Grupo Día a Día',
        monto: 50000,
        es_libre: false,
        monto_texto: '',
        descripcion: 'Te agregamos al grupo exclusivo donde compartiremos fotos, videos y el día a día de toda nuestra experiencia académica en Panamá. (También aplica para quienes compren boleta).',
        destacado: false,
        badge: ''
      },
      {
        id: 'plan-2',
        icono: '🎁',
        titulo: 'Recuerdo de Panamá',
        monto: 100000,
        es_libre: false,
        monto_texto: '',
        descripcion: 'Te traemos un souvenir / recuerdo auténtico de Panamá de nuestro viaje, además de tu acceso al grupo exclusivo Día a Día.',
        destacado: false,
        badge: ''
      },
      {
        id: 'plan-3',
        icono: '☕',
        titulo: 'Café Geisha de Panamá',
        monto: 300000,
        es_libre: false,
        monto_texto: '',
        descripcion: 'Te traemos el exclusivo café Geisha de Panamá, reconocido mundialmente como uno de los mejores cafés de especialidad, más acceso al grupo Día a Día.',
        destacado: true,
        badge: '⭐ Edición Especial'
      },
      {
        id: 'plan-libre',
        icono: '✨',
        titulo: 'Aporte Libre',
        monto: 0,
        es_libre: true,
        monto_texto: 'Tú eliges',
        descripcion: 'Apóyanos con el valor que nazca de tu corazón. Cada aporte, sin importar el monto, nos acerca un paso más a nuestra meta.',
        destacado: false,
        badge: ''
      }
    ]),
    patrocinador_badge: '📱 Patrocinador Oficial',
    patrocinador_titulo: 'Patrocinador de Contenido · iPhone Pro',
    patrocinador_subtitulo: 'Patrocinio en especie (iPhone de última categoría Pro)',
    patrocinador_descripcion: 'Sabemos la importancia de compartir contenido de alta calidad de toda nuestra experiencia académica y empresarial en Panamá. Por ese motivo buscamos un patrocinador con un iPhone de última categoría Pro para poder grabar y compartir el mejor contenido.',
    patrocinador_beneficios: '🏷️ Tu logo en nuestras páginas de boletas visible durante toda la campaña.\n🎬 Tu logo al final de cada video que publiquemos de la misión.\n📣 Publicación y pauta de un comercial publicitario después de cada publicación del contenido exclusivo.',
    historia_tag: '¿Quién soy?',
    historia_meta1: '👫 Quiénes somos y qué estudiamos',
    historia_titulo1: 'Un sueño compartido',
    historia_meta2: '✈️ Qué significa para nosotros',
    historia_titulo2: 'Por qué ir a Panamá',
    foto_pareja_url: '',
    foto_pareja_caption: '🇨🇴 César & Nathaly · Costa Caribe 2.0 (2026-1)',
    carrusel_titulo: 'Nuestra Movilidad Académica Costa Caribe 2.0 (2026-1)',
    mision_imagen_url: '',
    mision_tag: 'Institución Universitaria Antonio José Camacho',
    mision_titulo: 'Misión Académica y Empresarial Internacional: Panamá 2027 - 1',
    mision_descripcion: '"Tu punto de encuentro con la innovación global." Una experiencia internacional organizada por la UNIAJC para conectar a futuros ingenieros y egresados con la infraestructura logística y empresarial más importante de la región.',
    mision_fecha: 'Martes 25 al domingo 30 de mayo de 2027',
    mision_dirigido: 'Estudiantes de 10mo semestre de la Facultad de Ingenierías y Egresados de la UNIAJC',
    mision_duracion: '6 días — 5 noches en Ciudad de Panamá',
    mision_enfoque: 'Innovación global, logística internacional, Canal de Panamá y visitas empresariales',
    mision_destinos: 'Ciudad de Panamá, Canal de Panamá, Esclusas de Miraflores, Universidad Tecnológica de Panamá, Empresas de producción, Complejos logísticos y portuarios, Playa Blanca',
    mision_destinos_json: JSON.stringify([
      {
        id: 'dest-1',
        titulo: 'Ciudad de Panamá',
        descripcion: 'Recorrido por la capital panameña, su moderno centro financiero, el Casco Antiguo y su papel como hub de negocios de América Latina.',
        foto_url: ''
      },
      {
        id: 'dest-2',
        titulo: 'Canal de Panamá',
        descripcion: 'Una de las obras de ingeniería más importantes del mundo, pieza clave del comercio marítimo internacional y la logística global.',
        foto_url: ''
      },
      {
        id: 'dest-3',
        titulo: 'Esclusas de Miraflores',
        descripcion: 'Observación directa de la operación de las esclusas y el tránsito de buques interoceánicos, junto con su centro de visitantes.',
        foto_url: ''
      },
      {
        id: 'dest-4',
        titulo: 'Universidad Tecnológica de Panamá',
        descripcion: 'Intercambio académico con docentes, estudiantes y laboratorios de ingeniería en la institución tecnológica líder del país.',
        foto_url: ''
      },
      {
        id: 'dest-5',
        titulo: 'Empresas de producción',
        descripcion: 'Visitas técnicas guiadas para conocer procesos productivos, automatización industrial y estándares internacionales de calidad.',
        foto_url: ''
      },
      {
        id: 'dest-6',
        titulo: 'Complejos logísticos y portuarios',
        descripcion: 'Inmersión en operaciones portuarias, zonas francas y cadenas de suministro que conectan el Pacífico con el Atlántico.',
        foto_url: ''
      },
      {
        id: 'dest-7',
        titulo: 'Playa Blanca',
        descripcion: 'Espacio de integración grupal y descanso frente al Pacífico panameño para cerrar con broche de oro la misión académica.',
        foto_url: ''
      }
    ]),
    terminos_titulo: 'Términos y Condiciones — Gran Rifa: Tiquetes a San Andrés',
    terminos_subtitulo: 'Tiquetes a San Andrés (Para escoger en temporada baja) · Valor del bono: $40.000 COP · 3 oportunidades de ganar.',
    terminos_premios: 'Gran Rifa: Tiquetes a San Andrés (Para escoger en temporada baja).\n\n¿Qué incluye el premio?\n• Dos tiquetes aéreos Cali–San Andrés–Cali (ida y regreso para dos personas).\n• Traslados Hotel–Aeropuerto–Hotel en San Andrés.\n• 4 días y 3 noches de alojamiento.\n• Desayuno y cena diaria.\n• Recorrido a la isla y vuelta en pontón.\n\nNo incluye: Costo de impuesto de ingreso a la isla ni el costo en el muelle.',
    terminos_sorteos: 'Valor del bono: $40.000 COP.\nNúmeros de esta boleta: 3 oportunidades de ganar.\nFecha y modalidad del sorteo: Martes 16 de marzo de 2027, con el Premio Mayor de la Lotería de Cruz Roja.',
    terminos_reclamo: 'Condición: Boleta sin cancelar no participa en el sorteo. Para reclamar el premio, la boleta debe estar pagada al 100% antes del sorteo y presentar documento de identidad y comprobante.\n\nResponsables: Estudiantes que viajan a la Visita Técnica Académica y Carlos Patricio Quiñones (Cel.: 315 447 9776).',
    terminos_generales: 'Al reservar una boleta queda apartada en estado Amarillo (Reservada / Debe). Una vez confirmado el pago total ($40.000 COP), pasa a estado Verde (Vendida / Pagó) y queda habilitada para participar en el sorteo. Campos internos del talonario: Nombre, Dirección y estado Debe / Pagó.'
  }
};
