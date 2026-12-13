# Reglas de Sincronización Automática (`panama`)

## Contexto del proyecto

- **Repositorio GitHub:** `https://github.com/cesaraugustogutierrez/panama.git` (rama `main`, despliega GitHub Pages).
- **Google Apps Script:** Script ID `1qLtt5AzQkEhfiox0E1o8KLJyXWrmJwQOk9LKIz_-LxGFTasQQq_lNI9W` (`rootDir: gas` en `.clasp.json`).
- **Deployment Web App fijo en producción:** `AKfycbxksT0L3wSrX-xZ9M5efT_VMbUZH9GYd3tGyTrzMhK0-F6P3AS_apnbAooYx-rG3Jsn` (usado en `js/config.js`).
- **CLI de Apps Script en Windows PowerShell:** Usar siempre `clasp.cmd` (no `clasp`), porque la política de ejecución de PowerShell bloquea `clasp.ps1`.

## Auto-Pull al iniciar una tarea de cambios

Antes de empezar a editar archivos en una nueva solicitud del usuario:

1. Revisar `git status`.
2. Si el árbol de trabajo está limpio, ejecutar automáticamente `git pull origin main` para traer los últimos cambios hechos en la oficina o en casa.
3. Si hay cambios locales sin commit o conflictos al hacer pull, detenerse y avisar al usuario antes de sobrescribir nada.
4. Si el usuario indica que hizo cambios directamente en el editor web de Apps Script, verificar primero descargando en una carpeta temporal o revisando `git diff` tras `clasp.cmd pull`, asegurándose de conservar `gas/Code.gs` (evitar archivos duplicados `gas/Code.js`).

## Auto-Push y despliegue automático al terminar cambios

Al finalizar cualquier cambio solicitado en el proyecto (y tras verificar que no haya errores), sincronizar automáticamente sin esperar a que el usuario lo pida:

1. Revisar `git status` y `git diff --stat`; asegurarse de no incluir archivos sensibles (`.clasprc.json`, `.env`, credenciales).
2. Ejecutar `git add` de los archivos correspondientes, `git commit -m "<mensaje claro en estilo conventional commits>"` y `git push origin main`.
3. Si se modificó algún archivo dentro de `gas/` (`Code.gs`, `*.html`, `appsscript.json`):
   - Ejecutar `clasp.cmd push` (si el manifest `appsscript.json` cambió y solicita confirmación, usar `clasp.cmd push -f`).
   - Actualizar el deployment Web App existente para mantener intacta la URL en `js/config.js`:
     `clasp.cmd deploy -i AKfycbxksT0L3wSrX-xZ9M5efT_VMbUZH9GYd3tGyTrzMhK0-F6P3AS_apnbAooYx-rG3Jsn -d "<resumen corto del cambio>"`
   - **Nunca** crear un deployment nuevo sin `-i AKfycbxksT0L3wSrX-xZ9M5efT_VMbUZH9GYd3tGyTrzMhK0-F6P3AS_apnbAooYx-rG3Jsn` salvo instrucción explícita del usuario.
4. Informar brevemente al usuario el hash del commit subido a GitHub y, si hubo cambios en `gas/`, la nueva versión desplegada en Apps Script.

**Excepción:** Si el usuario pide explícitamente probar solo en local o no subir aún, omitir el push/deploy.
