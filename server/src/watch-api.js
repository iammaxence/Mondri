import { spawn } from 'node:child_process'
import { unwatchFile, watchFile } from 'node:fs'
import process from 'node:process'
import { URL, fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('./workspaces.js', import.meta.url))
const dependencies = ['./boardArchives.js', './boardArchiveSchema.js', './boardArchiveLimits.js']
  .map(path => fileURLToPath(new URL(path, import.meta.url)))
const sources = [source, ...dependencies]
let child
let restart = false

function start() {
  child = spawn(process.execPath, [source], { stdio: 'inherit' })
  child.once('exit', () => {
    child = undefined
    if (restart) {
      restart = false
      start()
    }
  })
}

start()

function onChange(current, previous) {
  if (!current.nlink || current.mtimeMs === previous.mtimeMs) {
    return
  }
  if (!child) {
    start()
  } else if (!restart) {
    restart = true
    child.kill()
  }
}

sources.forEach(path => watchFile(path, { interval: 300 }, onChange))

function stop() {
  sources.forEach(path => unwatchFile(path, onChange))
  restart = false
  child?.kill()
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)
