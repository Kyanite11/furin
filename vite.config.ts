import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Dev only: POST /__snap?name=x with a PNG data URL writes .snaps/x.png, so
// artwork frames can be reviewed without a visible browser window.
const snaps = () => ({
  name: 'furin-snaps',
  apply: 'serve' as const,
  configureServer(server: any) {
    server.middlewares.use('/__snap', (req: any, res: any) => {
      if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
      const name = String(new URL(req.url, 'http://x').searchParams.get('name') || 'snap').replace(/[^a-z0-9_-]/gi, '');
      let body = '';
      req.on('data', (c: Buffer) => (body += c));
      req.on('end', () => {
        const dir = path.resolve('.snaps');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${name}.png`), Buffer.from(body.replace(/^data:image\/png;base64,/, ''), 'base64'));
        res.end('ok');
      });
    });
  },
});

// local test tracks live in public/ untracked: never ship them
const dropTests = () => ({
  name: 'furin-drop-tests',
  apply: 'build' as const,
  closeBundle() { for (const f of ['test-loop.wav', 'test-funk.wav']) fs.rmSync(path.resolve('dist', f), { force: true }); },
});

// base './' so the build also runs from a folder (Wallpaper Engine, Lively, file://)
export default defineConfig({
  base: './',
  plugins: [snaps(), dropTests()],
  server: { host: true, allowedHosts: true },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
