import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiPort = Number(env.PORT || 3001);
  const webPort = Number(env.WEB_PORT || 5173);
  for (const port of [apiPort, webPort]) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT y WEB_PORT deben ser puertos entre 1 y 65535.');
  }
  if (apiPort === webPort) throw new Error('PORT y WEB_PORT deben ser diferentes.');
  return {
    plugins: [react()],
    server: { port: webPort, strictPort: true, proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
  };
});
