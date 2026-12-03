import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5188,
    strictPort: true,
  },
  // O PeerJS só é importado quando alguém abre o duelo; sem isto o Vite o descobre
  // tarde, reempacota as dependências e a aba aberta perde o import ("Failed to fetch").
  optimizeDeps: {
    include: ['peerjs'],
  },
  preview: {
    host: '127.0.0.1',
    port: 4188,
    strictPort: true,
  },
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 900,
  },
});
