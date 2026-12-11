import { existsSync } from 'node:fs';
import { createApp } from './app.mjs';
if (existsSync('.env')) process.loadEnvFile('.env');
const port = Number(process.env.PORT || 3001);
const runtime = createApp({
  databasePath: process.env.DATABASE_PATH || './data/huella.sqlite',
  appUrl: process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  production: process.env.NODE_ENV === 'production',
  social: {
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    githubClientId: process.env.GITHUB_CLIENT_ID || '',
    githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  },
});
const server = runtime.app.listen(port, '0.0.0.0', () => console.log(`Huella SD API: http://localhost:${port}`));
function stop() { server.close(() => { runtime.close(); process.exit(0); }); }
process.on('SIGTERM', stop); process.on('SIGINT', stop);
