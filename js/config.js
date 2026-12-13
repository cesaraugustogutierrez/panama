/**
 * Configuración global del frontend (GitHub Pages)
 * Pega aquí la URL de tu Web App de Google Apps Script cuando la publiques.
 */
window.PANAMA_CONFIG = {
  // URL de la Web App de Google Apps Script (Deployment @1)
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxksT0L3wSrX-xZ9M5efT_VMbUZH9GYd3tGyTrzMhK0-F6P3AS_apnbAooYx-rG3Jsn/exec',

  // Imagen 1000x1000 px por defecto (pareja sobre el avión, PNG transparente)
  DEFAULT_PLANE_IMAGE: 'img/avion-pareja.png',
  DEFAULT_COLOMBIA_IMAGE: 'img/colombia.png',
  DEFAULT_PANAMA_IMAGE: 'img/panama.png',

  // Valores por defecto mientras carga o en modo demo local
  DEFAULTS: {
    precio_boleta: '50000',
    meta_dinero: '5000000',
    nequi_numero: '3188741217',
    breb_llave: '1116243119',
    nequi_titular: 'César Augusto Gutiérrez',
    whatsapp_numero: '573188741217',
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
    avion_imagen_url: '',
    terminos_premios: 'Premio mayor y premios secos por confirmar según el plan oficial de premios de la rifa de movilidad académica (se actualizarán los montos y detalles exactos al recibir la boletería oficial).',
    terminos_sorteos: 'Cada boleta participa con dos (2) oportunidades de números de 4 cifras. Las fechas exactas, lotería de referencia y horarios de los sorteos se publicarán aquí mismo apenas se confirme la programación oficial.',
    terminos_reclamo: 'Para reclamar cualquier premio, la boleta debe estar pagada al 100% antes del sorteo. El ganador se contactará al celular registrado y deberá presentar su documento de identidad y comprobante de pago.',
    terminos_generales: 'Al reservar una boleta en la página, esta queda apartada en estado Amarillo (Reservada). Una vez confirmado el pago total (efectivo, transferencia o Nequi), pasa a estado Verde (Vendida) y queda habilitada para participar en los sorteos.'
  }
};
