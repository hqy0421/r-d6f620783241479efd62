import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const release = fileURLToPath(new URL('../dist/', import.meta.url))
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8']
])

export function listen(port = 4173) {
  return new Promise((resolve, reject) => {
    const server = createServer(async (request, response) => {
      try {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          response.writeHead(405, { Allow: 'GET, HEAD' }).end()
          return
        }
        const requested = new URL(request.url, 'http://127.0.0.1').pathname
        const leaf = requested === '/' ? '/index.html' : requested
        if (!/^\/(?:app\/|data\/)?[a-zA-Z0-9_/.-]+$/.test(leaf) || leaf.split('/').includes('..')) {
          response.writeHead(404).end()
          return
        }
        const file = path.join(release, leaf.slice(1))
        const type = types.get(path.extname(file))
        if (!type) {
          response.writeHead(404).end()
          return
        }
        const data = await readFile(file)
        response.writeHead(200, {
          'Content-Type': type,
          'Content-Length': data.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        }).end(request.method === 'HEAD' ? undefined : data)
      } catch {
        response.writeHead(404).end()
      }
    })
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await readFile(path.join(release, 'index.html'))
  const server = await listen(Number(process.argv[2] ?? 4173))
  console.log('SchemaFence preview at http://127.0.0.1:' + server.address().port)
}
