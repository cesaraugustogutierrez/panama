import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

function readUtf8(relPath) {
  return fs.readFileSync(path.join(root, relPath), 'utf8').replace(/\r\n/g, '\n').trimEnd();
}

function writeUtf8(relPath, content) {
  fs.writeFileSync(path.join(root, relPath), content, 'utf8');
  console.log('Synced:', relPath);
}

writeUtf8('gas/AppScript.html', `<script>\n${readUtf8('js/app.js')}\n</script>\n`);
writeUtf8('gas/AdminScript.html', `<script>\n${readUtf8('js/admin.js')}\n</script>\n`);
writeUtf8('gas/MapScript.html', `<script>\n${readUtf8('js/map.js')}\n</script>\n`);
writeUtf8(
  'gas/Styles.html',
  `<style>\n${readUtf8('css/styles.css')}\n\n${readUtf8('css/admin.css')}\n</style>\n`
);

// Sincronizar el bloque <script> inline de gas/Demo.html con js/demo.js
const demoHtmlPath = path.join(root, 'gas/Demo.html');
const demoHtml = fs.readFileSync(demoHtmlPath, 'utf8').replace(/\r\n/g, '\n');
const marker = "<?!= include('MapScript'); ?>\n  <script>";
const markerIdx = demoHtml.indexOf(marker);
const endTagIdx = demoHtml.lastIndexOf('</script>');
if (markerIdx !== -1 && endTagIdx !== -1 && endTagIdx > markerIdx) {
  const before = demoHtml.slice(0, markerIdx + marker.length);
  const after = demoHtml.slice(endTagIdx);
  const nextDemoHtml = `${before}\n${readUtf8('js/demo.js')}\n  ${after}`;
  fs.writeFileSync(demoHtmlPath, nextDemoHtml, 'utf8');
  console.log('Synced inline script:', 'gas/Demo.html');
}
