# Rumbo a Panamá 2027 — Crowdfunding UNIAJC

Página de crowdfunding y panel de administración para la **Misión Académica y Empresarial Internacional: Panamá 2027 - 1** de la **Institución Universitaria Antonio José Camacho (UNIAJC)**.

## Arquitectura
- **Frontend (GitHub Pages):** `index.html` (página pública) y `admin.html` (panel administrativo).
- **Backend (Google Apps Script + Google Sheets):** `gas/Code.gs` vinculado al Script ID `1qLtt5AzQkEhfiox0E1o8KLJyXWrmJwQOk9LKIz_-LxGFTasQQq_lNI9W`.

## Puesta en marcha (2 pasos)

1. **Publicar el Web App de Google Apps Script (si aún no está publicado):**
   - Abre el proyecto con `clasp.cmd open-script` (o desde tu Google Sheet en *Extensiones → Apps Script*).
   - Ejecuta una vez la función `inicializarHojas` para autorizar permisos (Sheets + Drive) y crear las pestañas `Boletas`, `Aportes` y `Config`.
   - Clic en **Implementar → Nueva implementación → Aplicación web**:
     - Ejecutar como: **Yo**
     - Quién tiene acceso: **Cualquier persona**
   - Copia la URL terminada en `/exec` y pégala en `js/config.js` dentro de `GAS_API_URL`.

2. **Activar GitHub Pages:**
   - En GitHub → `Settings → Pages → Source: Deploy from a branch → main / (root)`.
   - Tu página quedará disponible en `https://cesaraugustogutierrez.github.io/panama/` y el panel admin en `https://cesaraugustogutierrez.github.io/panama/admin.html`.

## PIN inicial de administración
- **PIN por defecto:** `panama2027` (puedes cambiarlo desde la pestaña *Configuración* del panel).
