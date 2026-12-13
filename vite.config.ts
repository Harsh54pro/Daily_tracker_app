import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
export default defineConfig({base:process.env.BASE_PATH || '/',plugins:[react(),{name:'private-local-workbook',configureServer(server){server.middlewares.use('/__local/workbook',(_req,res)=>{res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');if(fs.existsSync('private/workbook.json'))res.end(fs.readFileSync('private/workbook.json'));else {res.statusCode=404;res.end('{}')}})}}],server:{port:5173,strictPort:true}})
