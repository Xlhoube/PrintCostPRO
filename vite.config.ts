import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkgJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, './package.json'), 'utf8')
) as { version?: string };

const appVersion = pkgJson.version || '4.1.0';
const commitShort = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 7);
const buildTimestamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
const buildId = `${appVersion}-${commitShort || buildTimestamp}`;

function pwaBuildStampPlugin(): Plugin {
  return {
    name: 'pwa-build-stamp',
    closeBundle() {
      const distDir = path.resolve(__dirname, './dist');
      const swPath = path.join(distDir, 'sw.js');
      if (fs.existsSync(swPath)) {
        const swContent = fs.readFileSync(swPath, 'utf8');
        fs.writeFileSync(swPath, swContent.replace(/__PCP_BUILD_VERSION__/g, buildId), 'utf8');
      }
      const versionPath = path.join(distDir, 'version.json');
      fs.writeFileSync(
        versionPath,
        JSON.stringify(
          {
            version: appVersion,
            buildId,
            builtAt: new Date().toISOString(),
          },
          null,
          2
        ),
        'utf8'
      );
    },
  };
}

export default defineConfig({
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [react(), tailwindcss(), pwaBuildStampPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react/')) {
            return 'icons';
          }
          if (id.includes('node_modules/appwrite/')) {
            return 'appwrite';
          }
          if (id.includes('node_modules/jspdf')) {
            return 'pdf-export';
          }
          return undefined;
        },
      },
    },
  },
});
