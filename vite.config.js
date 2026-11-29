import {copyFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

const path = relative => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  root:path("./src/"),
  base:"/build/",
  plugins:[
    react(), tailwind(),
    {
      name:"study-desk-entry",
      writeBundle() {
        copyFileSync(path("./web/build/index.html"),path("./web/index.html"));
      }
    }
  ],
  build:{outDir:path("./web/build/"), emptyOutDir:true}
});
