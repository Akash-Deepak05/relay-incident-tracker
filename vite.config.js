import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    watch: { ignored: ['**/.data/**', '**/.local/**'] },
    fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.data/**', '**/.local/**', '*.{crt,pem}'] },
  },
});
