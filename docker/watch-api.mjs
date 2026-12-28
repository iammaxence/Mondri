import { spawn } from 'node:child_process'
import { unwatchFile, watchFile } from 'node:fs'
import process from 'node:process'
import { URL, fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../server/workspaces.js', import.meta.url))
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

watchFile(source, { interval: 300 }, (current, previous) => {
  if (!current.nlink || current.mtimeMs === previous.mtimeMs) {
    return
  }
  if (!child) {
    start()
  } else if (!restart) {
    restart = true
    child.kill()
  }
})

function stop() {
  unwatchFile(source)
  restart = false
  child?.kill()
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)
