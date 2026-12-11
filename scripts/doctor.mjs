import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');
const problems = [];
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) problems.push('Instala Node 22.18 o una versión posterior compatible con node:sqlite.');
try { await import('node:sqlite'); } catch { problems.push('Este Node no dispone de node:sqlite.'); }
if (!existsSync('node_modules/vite')) problems.push('Faltan dependencias. Ejecuta npm ci.');
const apiPort = Number(process.env.PORT || 3001);
const webPort = Number(process.env.WEB_PORT || 5173);
for (const [name, port] of [['PORT', apiPort], ['WEB_PORT', webPort]]) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push(`${name} debe estar entre 1 y 65535.`);
}
if (apiPort === webPort) problems.push('PORT y WEB_PORT deben ser diferentes.');
try {
  const url = new URL(process.env.APP_URL || 'http://localhost:5173');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) problems.push('APP_URL debe ser una URL HTTP/HTTPS sin credenciales.');
} catch { problems.push('APP_URL no es una URL válida.'); }
console.log(`Node: ${process.version}`);
console.log(`Datos: ${resolve(process.env.DATABASE_PATH || './data/huella.sqlite')}`);
console.log(`Desarrollo: http://localhost:${webPort}`);
console.log(`API: http://localhost:${apiPort}/api/health`);
console.log('Opciones de dirección para una demo en la misma red (comprueba acceso desde el teléfono):');
for (const entries of Object.values(networkInterfaces())) for (const entry of entries ?? []) {
  if (entry.family === 'IPv4' && !entry.internal) console.log(`  http://${entry.address}:${webPort}`);
}
if (problems.length) { for (const problem of problems) console.error(`Pendiente: ${problem}`); process.exitCode = 1; }
else console.log('Configuración básica válida. Ejecuta npm run dev. Esto no comprueba conectividad externa ni despliegue.');
