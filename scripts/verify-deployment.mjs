import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'

const origin = 'https://search-movieee.searchmovie.workers.dev'
const html = readFileSync('web-dist/index.html', 'utf8')
const paths = ['/', '/update', '/sw.js', ...Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), match => match[1])]
const assets = paths.map(path => {
  const file = path === '/' ? '/index.html' : path === '/update' ? '/update.html' : path
  return [path, readFileSync('web-dist' + file)]
})

async function check() {
  for (const [path, expected] of assets) {
    const response = await fetch(origin + path, {cache: 'no-store', signal: AbortSignal.timeout(8000)})
    if (!response.ok || !Buffer.from(await response.arrayBuffer()).equals(expected)) {
      throw Error(path + ' does not match the new build (HTTP ' + response.status + ')')
    }
  }
  // Exercise the Worker route without contacting TMDB or spending an AI credit.
  const api = await fetch(origin + '/api/search', {signal: AbortSignal.timeout(8000)})
  if (api.status !== 400 || (await api.json()).error !== 'Invalid title') {
    throw Error('Unexpected movie API validation response')
  }
}

// Static assets may reach different Cloudflare locations at different times.
for (let attempt = 1; attempt <= 18; attempt++) {
  try {
    await check()
    console.log('Verified the deployed build and API at ' + origin)
    break
  } catch (error) {
    if (attempt === 18) throw error
    console.log(error.message + '. Retrying in 10 seconds.')
    await delay(10000)
  }
}
