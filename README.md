# Rifity — Plataforma de Gestión de Movilidades Académicas Universitarias

**Rifity** es una aplicación web diseñada para la gestión integral de **movilidades académicas universitarias** y campañas digitales de financiación estudiantil. Permite a instituciones, docentes coordinadores y estudiantes organizar, dar seguimiento y financiar misiones académicas nacionales e internacionales de forma transparente y centralizada.

## Funcionalidades principales

- **Gestión de campañas y roles:** Administración de múltiples campañas académicas con perfiles diferenciados para administradores, profesores coordinadores y estudiantes.
- **Página pública por estudiante:** Cada participante cuenta con su propio espacio web para presentar el propósito de su movilidad, mostrar el avance hacia su meta en tiempo real y recibir apoyo.
- **Control de boletería y aportes voluntarios:** Gestión de reservas, pagos, abonos por cuotas, planes de aporte voluntario y patrocinios.
- **Seguimiento de requisitos de viaje:** Panel de control para que los docentes definan requisitos académicos o administrativos y los estudiantes reporten su cumplimiento con evidencias privadas.
- **Panel administrativo y reportes:** Seguimiento consolidado por campaña y por estudiante, control de recaudo y asistencia para el registro de boletas.

## Arquitectura

- **Frontend:** Aplicación web estática (HTML, CSS y JavaScript) publicada con dominio personalizado.
- **Backend y almacenamiento:** Google Apps Script y Google Sheets privados, con autenticación basada en hashes (`SHA-256`), tokens temporales de sesión y resguardo de secretos en propiedades del servidor.

## Acceso

- Sitio principal: [rifity.cesargutierrez.app](https://rifity.cesargutierrez.app)
- Las credenciales de acceso se administran de forma privada desde el panel de administración y nunca se almacenan en este repositorio.
