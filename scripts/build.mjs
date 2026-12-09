import { cp, mkdir, readFile, rm, writeFile, readdir, lstat, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

const source = fileURLToPath(new URL('../', import.meta.url))
const dest = path.join(source, 'dist')

async function walk(root) {
  const found = []
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const location = path.join(root, entry.name)
    if (entry.isDirectory()) found.push(...await walk(location))
    else if (entry.isFile()) found.push(location)
    else throw new Error('Release inputs must be ordinary files: ' + location)
  }
  return found.sort()
}

const files = ['index.html', ...await walk(path.join(source, 'app')), ...await walk(path.join(source, 'data'))]
const staged = files.map(file => path.resolve(source, file))
for (const file of staged) {
  if (file.endsWith('.js')) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' })
}
try {
  const expected = path.join(await realpath(source), 'dist')
  const info = await lstat(dest)
  if (info.isSymbolicLink() || await realpath(dest) !== expected) throw new Error('dist must be a local output directory.')
  await rm(dest, { recursive: true, force: true })
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}
await mkdir(dest)
const manifest = {}
for (const file of staged) {
  const relative = path.relative(source, file)
  const output = path.join(dest, relative)
  await mkdir(path.dirname(output), { recursive: true })
  await cp(file, output)
  const bytes = await readFile(output)
  manifest[relative.split(path.sep).join('/')] = {
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex')
  }
}
await writeFile(path.join(dest, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log('Built ' + staged.length + ' files into dist.')
