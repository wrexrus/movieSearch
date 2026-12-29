import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
// Explicit, opt-in smoke test. Uses four Gemini requests, or five with --limits or --quota-only.
import {JSDOM} from 'jsdom'
import {readdirSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import assert from 'node:assert/strict'
const origin='https://search-movieee.searchmovie.workers.dev'
const guestUrl=process.env.MOVIEEE_TEST_INVITE
const web=!!guestUrl||process.argv.includes('--web')
const folder=web?'web-dist':process.argv.includes('--demo')?'demo':'dist'
const limits=process.argv.includes('--limits')
const records=[]
const {window}=new JSDOM('<div id="root"></div>',{pretendToBeVisual:true,url:guestUrl||(web?origin:'chrome-extension://local/index.html')})
const http=globalThis.fetch
// jsdom treats chrome-extension URLs as opaque. Give this synthetic popup
// its own Web Storage instance, as an installed extension would have.
if(!web){
  const storage=new JSDOM('',{url:'https://popup.invalid'}).window.localStorage
  Object.defineProperty(window,'localStorage',{value:storage})
}
const saved=[{movie:{title:'Arrival',year:'2016',id:329865},info:{},watched:true,rating:5,note:'Enjoyed the emotional science fiction'}]
if(web)window.localStorage.setItem('saved',JSON.stringify(saved))
const local={saved}
if(!web)globalThis.chrome={storage:{local:{get:async()=>local,set:async data=>Object.assign(local,data),remove:async()=>{}},session:{get:async()=>({})}}}
Object.assign(globalThis,{window,document:window.document,location:window.location,MutationObserver:window.MutationObserver,
  fetch:async(path,init)=>{
    const response=await http(new URL(path,origin),init).catch(e=>{console.error(e.message);throw e})
    if(path.includes('/facts/'))console.log('Movie details',response.status)
    if(path.endsWith('/api/ai')){
      const body=JSON.parse(init.body)
      const data=await response.clone().json()
      console.log(folder,body.mode,response.status,data.cached,data.usage,data.error||'')
      if(body.mode!=='usage') records.push({body,data,status:response.status})
      if(body.personal) assert.equal(body.profile[0].note,process.argv.includes('--new')?'Enjoyed the emotional science fiction':'Loved the emotional science fiction')
      if(response.status!==200&&body.mode==='usage')console.error('Usage failed')
    }
    return response
  }})
await import('../'+folder+'/assets/'+readdirSync(folder+'/assets').find(f=>f.endsWith('.js')))
async function find(selector){
  for(let i=0;i<500;i++){
    const el=document.querySelector(selector)
    if(el)return el
    await pause(100)
  }
  throw Error(document.body.textContent.slice(-400))
}
async function click(s){(await find(s)).click();await pause(80)}
async function prompt(text){
  const el=await find('.ai-panel textarea')
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(el,text)
  el.dispatchEvent(new window.Event('input',{bubbles:true}))
  await pause(60)
  await click('.ai-submit')
}
if(process.argv.includes('--insights'))await insights()
else if(guestUrl)await guestCheck()
else if(process.argv.includes('--new')) await discovery()
else if(process.argv.includes('--quota-only')) await quotaOnly()
else await features()
window.close()

async function quotaOnly(){
  await click('.ai-tabs button:last-child')
  let cached
  for(const clue of ['A rat cooks in Paris','A clownfish searches for his son','A robot cleans an abandoned Earth','A house floats away with balloons','An ogre rescues a princess']){
    await prompt(clue)
    await find('.ai-submit:not(:disabled)')
    const row=records.at(-1)
    assert.equal(row.data.usage.remaining,5-records.length)
    if(row.status===200&&row.data.films.length)cached=row
    else console.warn('No usable result',row.status)
  }
  assert.equal(records.length,5)
  assert.ok(cached)
  await checkLimit(cached)
}

async function features(){
  await click('.library')
  await click('.shelves button:nth-child(2)')
  await click('.taste button')
  const note=await find('.taste textarea')
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(note,'Loved the emotional science fiction')
  note.dispatchEvent(new window.Event('input',{bubbles:true}))
  await pause(80)
  await click('.taste form button')
  assert.equal((web?JSON.parse(window.localStorage.getItem('saved')):local.saved)[0].note,'Loved the emotional science fiction')
  console.log(folder,'taste note saved')
  await click('.library')
  await click('.ai-tabs button:first-child')
  await click('.ai-option')
  await prompt('Thoughtful sci-fi movies')
  console.log((await find('.ai-film')).textContent)
  assert.ok(!document.querySelector('.ai-film').textContent.startsWith('Arrival 2016'))
  await click('.ai-tabs button:last-child')
  await prompt('A soldier relives the same eight minutes on a train trying to stop a bomb')
  assert.match((await find('.ai-film')).textContent,/Source Code/)
  await click('.ai-film')
  await find('article')
  await click('.ai-tabs button:first-child')
  await prompt('Who directed this movie?')
  assert.match((await find('.ai-panel details p')).textContent,/Duncan Jones/i)
  await click('.ai-tabs button:last-child')
  await click('.ai-option')
  await prompt('Would I like this based on my taste?')
  console.log((await find('.ai-panel details p')).textContent)
  if(limits){
    assert.deepEqual(records.map(r=>r.data.usage.remaining),[4,3,2,1])
    assert.equal(records[0].body.profile[0].note,'Loved the emotional science fiction')
    await click('.ai-tabs button:first-child')
    await prompt('Which year was this film released?')
    assert.match((await find('.ai-panel details p')).textContent,/2011/)
    assert.doesNotMatch(document.querySelector('.ai-panel').textContent,/app-wide|left today/)
    const last=records[4].data.usage
    assert.equal(last.appLimit,400)
    await checkLimit(records[2])
  }
}

async function checkLimit(cached){
  console.log('Waiting for the one-minute IP window to clear')
  await pause(65000)
  await click('.ai-close')
  await click(cached.body.mode==='find'?'.ai-tabs button:last-child':'.ai-tabs button:first-child')
  await prompt(cached.body.mode==='find'?'A toy cowboy meets a space ranger':'What is the runtime in minutes?')
  assert.match((await find('.ai-panel [aria-live] > p')).textContent,/Daily limit reached/)
  assert.equal(records[5].status,429)
  await prompt(cached.body.question)
  await find('.ai-submit:not(:disabled)')
  assert.deepEqual(records[6].data.films??records[6].data.answer,cached.data.films??cached.data.answer)
  assert.equal(records[6].data.cached,true)
  assert.doesNotMatch(document.querySelector('.ai-panel').textContent,/app-wide|left today/)
  assert.equal(records[6].data.usage.remaining,0)
  assert.equal(new Set(records.map(r=>r.body.install)).size,1)
  assert.ok(records[0].body.install)
  const search=await http(origin+'/api/search?q=Inception')
  assert.ok((await search.json()).some(m=>m.title==='Inception'))
  console.log('Daily rejection, cached answer at zero and regular search passed')
}

async function discovery(){
  async function enter(selector,value){
    const el=await find(selector)
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value)
    el.dispatchEvent(new window.Event('input',{bubbles:true}))
    await pause(100)
  }
  if(!process.argv.includes('--invite-only')){
  await click('.smart')
  await enter('[role=combobox]','English animated movies under 110 minutes')
  await click('[aria-label="Run AI search"]')
  console.log((await find('[role=option]')).textContent)
  assert.ok(records[0].data.films.every(f=>parseInt(f.reason)<110))
  await click('[aria-label=Clear]')
  await click('.smart')
  await click('.home-tabs button:nth-child(2)')
  await click('.ai-option')
  await prompt('Hopeful science fiction')
  console.log('Tonight', (await find('.ai-film')).textContent)
  assert.equal(document.querySelectorAll('.ai-film').length,1)
  assert.doesNotMatch(document.body.textContent,/app-wide|left today/)
  }
  await click('.home-tabs button:nth-child(3)')
  await enter('.together textarea','I like comedy and adventure')
  await click('.together .ai-submit')
  const invite=new URL((await find('.together input')).value)
  assert.equal(invite.origin,origin)
  const id=invite.searchParams.get('invite')
  assert.ok(id)
  const landing=await http(invite)
  assert.ok(landing.ok)
  assert.ok((await landing.text()).includes(readdirSync('web-dist/assets').find(f=>f.endsWith('.js'))))
  const status=async()=>http(origin+'/api/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}).then(r=>r.json())
  assert.equal((await status()).text,undefined)
  const guest=await promisify(execFile)(process.execPath,['tests/ai-live.mjs'],{env:{...process.env,MOVIEEE_TEST_INVITE:invite.href},timeout:65000})
  console.log(guest.stdout)
  const picked=await find('.together .ai-film')
  const shared=await status()
  assert.ok(picked.textContent.includes(shared.film.title))
  console.log('Host automatically received',shared.film.title)
  await click('.ai-close')
}

async function guestCheck(){
  const input=await find('.invite-page textarea')
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(input,'I like animation for the family')
  input.dispatchEvent(new window.Event('input',{bubbles:true}))
  await pause(100)
  await click('.together .ai-submit')
  const picked=await find('.together .ai-film')
  assert.equal(records[0].body.profile,undefined)
  console.log('Guest matched',picked.textContent)
  await click('.together .ai-film')
  await find('article')
  assert.equal(location.search,'')
}

async function insights(){
  await click('.library')
  await click('.shelves button:nth-child(2)')
  await click('.insight-tabs button:first-child')
  await find('.genre-row')
  assert.match(document.querySelector('.recap').textContent,/Science Fiction100%/)
  assert.equal(records.length,0)
  await click('.insight-tabs button:last-child')
  const panel=await find('.recap')
  assert.match(panel.textContent,/Denis Villeneuve/)
  assert.match(panel.textContent,/1 film has no date/)
  assert.equal(document.querySelector('.watched-date input').value,'')
  assert.ok(document.querySelector('.share-card'))
  console.log(folder,panel.textContent.slice(0,190))
  await click('.portrait button')
  await find('.portrait p:not(:empty)')
  assert.ok(records[0].data.answer)
  assert.doesNotMatch(JSON.stringify(records[0].body),/Arrival|Enjoyed|329865/)
  console.log(records[0].data.answer)
}
