// Opt-in integration check. Run after npm run build against the deployed Worker.
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {readdirSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'

const {window}=new JSDOM('<div id="root"></div>',{url:'chrome-extension://local/index.html'})
Object.assign(globalThis,{window,document:window.document,location:window.location,MutationObserver:window.MutationObserver})
const folder=process.argv.includes('--beta')?'beta':process.argv.includes('--demo')?'demo':'dist'
const file=readdirSync(folder+'/assets').find(f=>f.endsWith('.js'))
await import('../'+folder+'/assets/'+file)
async function until(selector){
  for(let i=0;i<300;i++){
    const el=document.querySelector(selector)
    if(el) return el
    await wait(60)
  }
  throw Error(document.body.textContent)
}
const input=await until('input')
assert.ok(document.querySelector('.ai-tabs'))
for(const [query,title] of [['Interstelar','Interstellar'],['3 Idiots','3 Idiots'],['Incepton','Inception']]){
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,query)
  input.dispatchEvent(new window.Event('input',{bubbles:true}))
  await wait(50)
  const option=await until('[role=option]')
  console.log(query,'=>',Array.from(document.querySelectorAll('[role=option]'),e=>e.textContent))
  assert.ok(option.textContent.startsWith(title))
  const poster=option.querySelector('.poster img').src
  assert.ok(poster.startsWith('https://image.tmdb.org/t/p/w92/'))
  const response=await fetch(poster,{method:'HEAD'})
  assert.ok(response.ok && response.headers.get('content-type').startsWith('image/'))
  console.log('Poster OK',poster)
  input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
  const article=await until('article')
  const [reddit,justwatch]=[...article.querySelectorAll('.community a')].map(a=>new URL(a.href))
  assert.equal(reddit.hostname,'www.reddit.com')
  assert.ok(reddit.searchParams.get('q').includes(title))
  assert.equal(justwatch.searchParams.get('q'),title)
  assert.equal(article.querySelector('a[href*="t.me/share"]'),null)
  if(title==='Interstellar') assert.match(article.querySelector('.review-score').textContent,/\/10/)
  const meta=article.querySelector('.metadata')?.textContent
  const trailer=article.querySelector('.trailer')?.href
  console.log(meta,trailer)
  assert.match(meta,/\d+[hm].* · /)
  if(title==='Interstellar') assert.match(trailer,/^https:\/\/www.youtube.com\/watch\?v=.{11}$/)
  const cover=article.querySelector('.cover img')
  assert.equal(cover.src,poster.replace('/w92/','/w185/'))
  const logo=article.querySelector('.providers img')
  assert.ok(logo)
  assert.ok(logo.closest('a'))
  for(const a of article.querySelectorAll('.providers a')){
    const url=new URL(a.href)
    assert.equal(url.protocol,'https:')
    if(url.hostname!=='www.themoviedb.org') assert.ok([...url.searchParams.values()].includes(title))
    if(a.textContent==='Netflix') assert.equal(url.hostname,'www.netflix.com')
  }
  for(const img of [cover,logo]){
    const check=await fetch(img.src,{method:'HEAD'})
    assert.ok(check.ok && check.headers.get('content-type').startsWith('image/'))
  }
  cover.dispatchEvent(new window.Event('error'))
  await until('.cover svg')
  console.log([...article.querySelectorAll('section')].map(s=>s.textContent))
  assert.match(article.textContent,/IMDb [0-9.]+\/10/)
  assert.match(article.textContent,/Rotten Tomatoes \d+%/)
  assert.match(article.querySelector('section .more').href,/watch\?locale=IN/)
  assert.ok(article.querySelector('a[href="https://tbcpl.lol/#cat-movies"]'))
  assert.match(article.querySelector('h2 a').href,/themoviedb\.org\/movie\/\d+$/)
  document.querySelector('[aria-label=Clear]').click()
  await wait(50)
}
window.close()

