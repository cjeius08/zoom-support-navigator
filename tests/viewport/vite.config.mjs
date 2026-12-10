import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
export default defineConfig({
 base:'/',
 plugins:[{name:'isolated-viewport-qa-fixture',enforce:'pre',resolveId(source){if(/(?:^|\/)lib\/supabaseClient(?:\.js)?$/.test(source)||/^\.\/supabaseClient(?:\.js)?$/.test(source))return fileURLToPath(new URL('./supabaseFixture.js',import.meta.url))}},react()],
 define:{'import.meta.env.VITE_OZZIE_EMERGENCY_404':'"false"'},
 server:{host:'127.0.0.1',port:4179,strictPort:true}
})
