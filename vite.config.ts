import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  // Research archives/captures are not source. Windows can report EBUSY
  // while a large reference image is extracted into this ignored directory.
  server: { watch: { ignored: ["**/artifacts/**"] } },
  build: { rollupOptions: { output: { manualChunks: { three: ["three"] } } } },
});
