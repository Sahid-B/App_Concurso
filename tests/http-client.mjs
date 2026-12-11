import { Agent, request } from 'node:http';
import { Readable } from 'node:stream';

// Cliente HTTP real de las pruebas, compartido por archivo. Conserva conexiones
// mientras vive el servidor y expone el código de transporte si no puede conectar.
const agent = new Agent({keepAlive: true, maxFreeSockets: 1});
export async function testFetch(url, options = {}) {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('content-length')) headers.set('content-length', String(Buffer.byteLength(options.body)));
  return new Promise((resolve, reject) => {
    let connected = false;
    const outgoing = request(url, {agent, method: options.method || 'GET', headers: Object.fromEntries(headers), signal: options.signal || AbortSignal.timeout(10_000)}, incoming => {
      const responseHeaders = new Headers();
      for (let index = 0; index < incoming.rawHeaders.length; index += 2) responseHeaders.append(incoming.rawHeaders[index], incoming.rawHeaders[index + 1]);
      resolve(new Response(incoming.statusCode === 204 ? null : Readable.toWeb(incoming), {status: incoming.statusCode, headers: responseHeaders}));
    });
    outgoing.on('socket', socket => { connected = !socket.connecting; if (socket.connecting) socket.once('connect', () => { connected = true; }); });
    outgoing.on('error', error => reject(new Error(`${options.method || 'GET'} ${new URL(url).pathname}: ${error.code} (conectado=${connected}, puerto=${new URL(url).port})`, {cause: error})));
    outgoing.end(options.body);
  });
}
