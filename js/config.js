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
    precio_boleta: '50000',
    meta_dinero: '5000000',
    nequi_numero: '3188741217',
    breb_llave: '1116243119',
    nequi_titular: 'César Augusto Gutiérrez',
    whatsapp_numero: '573188741217',
    creator_whatsapp: '573188741217',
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
    info_sorteo: 'Cada boleta incluye 2 oportunidades de números de 4 cifras + acceso al grupo exclusivo del día a día en Panamá.',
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
        descripcion: 'Te agregamos al grupo exclusivo donde compartiremos fotos, videos y el día a día de toda nuestra experiencia académica en Panamá. (También aplica para quienes compren boleta).',
        destacado: false,
        badge: ''
      },
      {
        id: 'plan-2',
        icono: '🎁',
        titulo: 'Recuerdo de Panamá',
        monto: 100000,
        descripcion: 'Te traemos un souvenir / recuerdo auténtico de Panamá de nuestro viaje, además de tu acceso al grupo exclusivo Día a Día.',
        destacado: false,
        badge: ''
      },
      {
        id: 'plan-3',
        icono: '☕',
        titulo: 'Café Geisha de Panamá',
        monto: 300000,
        descripcion: 'Te traemos el exclusivo café Geisha de Panamá, reconocido mundialmente como uno de los mejores cafés de especialidad, más acceso al grupo Día a Día.',
        destacado: true,
        badge: '⭐ Edición Especial'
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
    terminos_titulo: 'Términos y Condiciones',
    terminos_subtitulo: 'Conoce los premios que puedes ganar, los días de sorteo y cómo reclamar tu premio con total transparencia.',
    terminos_premios: 'Premio mayor y premios secos por confirmar según el plan oficial de premios de la rifa de movilidad académica (se actualizarán los montos y detalles exactos al recibir la boletería oficial).',
    terminos_sorteos: 'Cada boleta participa con dos (2) oportunidades de números de 4 cifras. Las fechas exactas, lotería de referencia y horarios de los sorteos se publicarán aquí mismo apenas se confirme la programación oficial.',
    terminos_reclamo: 'Para reclamar cualquier premio, la boleta debe estar pagada al 100% antes del sorteo. El ganador se contactará al celular registrado y deberá presentar su documento de identidad y comprobante de pago.',
    terminos_generales: 'Al reservar una boleta en la página, esta queda apartada en estado Amarillo (Reservada). Una vez confirmado el pago total (efectivo, transferencia o Nequi), pasa a estado Verde (Vendida) y queda habilitada para participar en los sorteos.'
  }
};
