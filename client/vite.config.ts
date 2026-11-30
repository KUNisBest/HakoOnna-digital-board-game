import { defineConfig, searchForWorkspaceRoot } from "vite";
import react from "@vitejs/plugin-react";

const serverTarget = process.env.HAKO_SERVER_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: {
      allow: [searchForWorkspaceRoot(process.cwd())],
    },
    proxy: {
      "/socket.io": {
        target: serverTarget,
        ws: true,
      },
      "/api": {
        target: serverTarget,
      },
    },
  },
});
