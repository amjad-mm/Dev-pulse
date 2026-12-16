import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import localAuthDbPlugin from './local-auth-db.plugin.js';

export default defineConfig({
  plugins: [react(), tailwindcss(), localAuthDbPlugin()],
  resolve: {
    alias: {
      '@': decodeURIComponent(new URL('./src', import.meta.url).pathname),
    },
  },
  server: {
    port: 5173,
    watch: {
      // The local-auth middleware writes signup records into db.json; ignoring
      // it prevents a full page reload right after account creation.
      ignored: ['**/db.json'],
    },
  },
});
