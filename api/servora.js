import { createClient } from '../online/database.mjs';
import { createHostedApp } from '../online/app.mjs';

let app;
export default {
  async fetch(request) {
    try {
      if (!app) {
        const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
        if (!url || !authToken) return new Response('Bitte TURSO_DATABASE_URL und TURSO_AUTH_TOKEN in Vercel einrichten.', {status:503});
        const databaseUrl = new URL(url);
        if (!['https:', 'libsql:'].includes(databaseUrl.protocol) || databaseUrl.username || databaseUrl.password) {
          return new Response('Die Datenbank-URL aus dem Turso-Dashboard prüfen.', {status:503});
        }
        const remoteUrl = url.replace(/^libsql:/, 'https:');
        app = createHostedApp(createClient({url:remoteUrl,authToken}), process.env);
      }
      const url = new URL(request.url);
      if (url.protocol !== 'https:') return new Response('HTTPS erforderlich.', {status:400});
      const route = url.searchParams.get('__servora_route');
      if (route !== null) {
        if (!route.startsWith('/') || route.startsWith('//') || route.includes('\\')) return new Response(null,{status:400});
        url.pathname = route;
        url.searchParams.delete('__servora_route');
      }
      return await app(new Request(url, request));
    } catch (error) {
      console.error('SERVORA-Anfrage fehlgeschlagen', error.code || error.name);
      return new Response('SERVORA kann die Anfrage derzeit nicht abschliessen. Bitte Datenbankverbindung und Konfiguration prüfen.', {status:503,headers:{'Cache-Control':'no-store'}});
    }
  }
};
