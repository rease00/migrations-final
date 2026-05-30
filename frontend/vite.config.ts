import { defineConfig, loadEnv, type Plugin } from 'vite'
import { reactRouter } from '@react-router/dev/vite'
import path from 'node:path'
import fs from 'node:fs'

const envDir = path.resolve(__dirname, '..')
const envVars = loadEnv('', envDir, '')

const nextPublicEnv = Object.fromEntries(
  Object.entries({ ...envVars, ...process.env })
    .filter(([key]) => key.startsWith('NEXT_PUBLIC_'))
    .map(([key, val]) => [`process.env.${key}`, JSON.stringify(val)])
)

// Resolves @services/XYZ → first match in the service search dirs (dev + build)
function servicesAliasPlugin(): Plugin {
  const searchPaths = [
    path.resolve(__dirname, 'src/services'),
    path.resolve(__dirname, 'src/features/account/services'),
    path.resolve(__dirname, 'src/features/library/services'),
    path.resolve(__dirname, 'src/features/novel/services'),
    path.resolve(__dirname, 'src/features/publishing/services'),
  ]
  return {
    name: 'vite-plugin-services-alias',
    enforce: 'pre',
    resolveId(source) {
      if (!source.startsWith('@services/')) return null
      const name = source.slice('@services/'.length)
      for (const dir of searchPaths) {
        const ts = path.join(dir, `${name}.ts`)
        const tsx = path.join(dir, `${name}.tsx`)
        if (fs.existsSync(ts)) return ts
        if (fs.existsSync(tsx)) return tsx
      }
      return null
    },
  }
}

export default defineConfig({
  plugins: [servicesAliasPlugin(), reactRouter()],
  envDir: path.resolve(__dirname, '..'),
  build: {
    target: 'es2022',
  },
  define: {
    ...nextPublicEnv,
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
  },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, 'src') },
    ],
    dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-router', 'react-router-dom'],
  },
  server: {
    port: Number(process.env.PORT || 3100),
  },
})
