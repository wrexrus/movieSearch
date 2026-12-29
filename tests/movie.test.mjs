import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {readdirSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import worker from '../worker/worker.mjs'

test('invalid and rate-limited requests do not call movie APIs',async t=>{
  const upstream=t.mock.method(globalThis,'fetch',async()=>Response.json({}))
  const limiter={limit:async()=>({success:false})}
  const env={TMDB_TOKEN:'test',SEARCH_LIMIT:limiter,DETAIL_LIMIT:limiter}
  for(const [path,status] of [['search?q=',400],['movie/0',404],['search?q=Dune',429],['movie/123',429]]){
    const result=await worker.fetch(new Request('https://local/api/'+path),env)
    assert.equal(result.status,status)
  }
  assert.equal(upstream.mock.callCount(),0)
})

test('offline popup handles typos, selection, clearing and empty results',async()=>{
  const {window}=new JSDOM('<div id="root"></div>')
  globalThis.window=window
  globalThis.MutationObserver=window.MutationObserver
  globalThis.document=window.document
  const file=readdirSync('test-popup/assets').find(f=>f.endsWith('.js'))
  await import('../test-popup/assets/'+file)
  await wait(80)
  const input=document.querySelector('input')
  async function type(value){
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,value)
    input.dispatchEvent(new window.Event('input',{bubbles:true}))
    await wait(400)
  }
  await type('Interstelar')
  assert.match(document.querySelector('[role=option]').textContent,/Interstellar/)
  input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
  await wait(60)
  assert.match(document.body.textContent,/8.7\/10/)
  assert.match(document.body.textContent,/Netflix/)
  const links=[...document.querySelectorAll('.watch-links a')].map(el=>new URL(el.href))
  assert.deepEqual(links.map(link=>link.hostname),['www.justwatch.com','tbcpl.lol'])
  assert.doesNotMatch(document.body.textContent,/Reddit/i)
  assert.doesNotMatch(document.body.textContent,/Pick me a movie|Free to watch/)
  assert.ok(document.querySelector('a[href*="tbcpl.lol"]'))
  assert.equal(document.querySelector('a[href*="t.me/share"]'),null)
  document.querySelector('[aria-label=Clear]').click()
  await wait(40)
  assert.equal(input.value,'')
  await type('zzzzzzzz')
  assert.match(document.body.textContent,/No matches/)
  window.close()
})

test('right-click, blank reopening, ratings and library backup round trip',async t=>{
  let installed,clicked,menu,opened,toolbar,listener
  function area(){
    const data={}
    return {get:async()=>({...data}),set:async v=>Object.assign(data,v),remove:async k=>delete data[k]}
  }
  const storage={local:area(),session:area()}
  globalThis.chrome={
    storage,runtime:{onInstalled:{addListener:f=>installed=f}},
    contextMenus:{create:m=>menu=m,onClicked:{addListener:f=>clicked=f}},
    windows:{getCurrent:async()=>({id:5})},
    action:{onClicked:{addListener:f=>toolbar=f}},
    sidePanel:{open:async({windowId})=>{opened=windowId}}
  }
  storage.onChanged={addListener:f=>listener=f,removeListener:()=>{}}
  await import('../test-popup/background.js')
  await toolbar({windowId:7})
  assert.equal(opened,7)
  installed()
  assert.deepEqual(menu.contexts,['selection'])
  await storage.local.set({last:{title:'Inception',id:27205}})
  const select=selectionText=>clicked({menuItemId:menu.id,selectionText},{windowId:5})
  await select(' 3   Idiots ')
  assert.equal(opened,5)
  const file=readdirSync('test-popup/assets').find(f=>f.endsWith('.js'))
  async function popup(id){
    const {window}=new JSDOM('<div id="root"></div>')
    Object.assign(globalThis,{window,document:window.document,MutationObserver:window.MutationObserver})
    await import('../test-popup/assets/'+file+'?popup='+id)
    await wait(160)
  }
  await popup(1)
  assert.match(document.querySelector('h2').textContent,/3 Idiots/)
  document.querySelector('.save').click()
  await wait(40)
  assert.equal((await storage.local.get()).saved.length,1)
  assert.equal((await storage.local.get()).last,undefined)
  assert.deepEqual(await storage.session.get(),{})
  await select('Interstellar')
  listener({'pendingSearch:5':{newValue:'Interstellar'}},'session')
  await wait(150)
  assert.match(document.querySelector('h2').textContent,/Interstellar/)
  await popup(2)
  assert.equal(document.querySelector('input').value,'')
  assert.equal(document.querySelector('article'),null)
  document.querySelector('.library').click()
  await wait(40)
  assert.equal(new URL(document.querySelector('.saved-list .providers a').href).searchParams.get('phrase'),'3 Idiots')
  async function click(selector){
    document.querySelector(selector).click()
    await wait(45)
  }
  await click('.pick-tools button')
  assert.match(document.querySelector('h2').textContent,/3 Idiots/)
  await click('.library')
  await click('.move')
  assert.equal((await storage.local.get()).saved[0].watched,true)
  assert.equal((await storage.local.get()).saved[0].rating,undefined)
  assert.equal(document.querySelector('.shelves button').textContent,'Watch Later 0')
  await click('[aria-label="4 out of 5"]')
  await click('.taste button')
  const note=document.querySelector('.taste textarea')
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(note,'Loved the friendship')
  note.dispatchEvent(new window.Event('input',{bubbles:true}))
  await click('.taste form button')
  assert.equal((await storage.local.get()).saved[0].note,'Loved the friendship')
  await popup('rated')
  assert.equal(document.querySelector('input').value,'')
  await click('.library')
  assert.equal(document.querySelector('.pick'),null)
  await click('.shelves > button:nth-child(2)')
  assert.equal(document.querySelector('.stars small').textContent,'4/5')
  assert.match(document.querySelector('.watched-date input').value,/^\d{4}-\d{2}-\d{2}$/)
  await click('.insight-tabs button:first-child')
  assert.match(document.querySelector('.recap').textContent,/Comedy100%/)
  await click('.insight-tabs button:last-child')
  assert.match(document.querySelector('.recap').textContent,/2h 51m/)
  assert.match(document.querySelector('.recap').textContent,/Rajkumar Hirani/)
  assert.match(document.querySelector('.recap').textContent,/3 Idiots4\/5/)
  await click('[aria-label="5 out of 5"]')
  assert.equal((await storage.local.get()).saved[0].rating,5)
  await click('[aria-label="5 out of 5"]')
  assert.equal((await storage.local.get()).saved[0].rating,undefined)
  await click('.move')
  assert.equal((await storage.local.get()).saved[0].watched,false)
  assert.equal(document.querySelectorAll('.pick').length,1)
  document.querySelector('[aria-label="Remove 3 Idiots"]').click()
  await wait(40)
  assert.deepEqual((await storage.local.get()).saved,[])
  const sample=[
    {movie:{title:'Dune',year:'2021',id:438631},info:{}},
    {movie:{title:'3 Idiots',year:'2009',id:20453,poster:'/test.jpg'},info:{runtime:171,directors:['Rajkumar Hirani'],genres:['Drama'],groups:{flatrate:['Prime Video']}},watchedOn:'2025-03-12',watched:true,rating:4,note:'Loved the friendship'}
  ]
  await storage.local.set({saved:sample})
  await popup('export')
  await click('.library')
  let blob
  t.mock.method(URL,'createObjectURL',value=>{blob=value;return 'blob:backup'})
  t.mock.method(window.HTMLAnchorElement.prototype,'click',function(){
    assert.match(this.download,/\.json$/)
  })
  await click('[aria-label="Export library"]')
  const backup=JSON.parse(await blob.text())
  assert.deepEqual(backup.saved,sample)
  window.close(); await storage.local.remove('saved')
  await popup('import')
  await click('.library')
  async function restore(data){
    const input=document.querySelector('input[type=file]')
    Object.defineProperty(input,'files',{configurable:true,value:[new File([JSON.stringify(data)],'backup.json')]})
    input.dispatchEvent(new window.Event('change',{bubbles:true}))
    await wait(60)
    return (await storage.local.get()).saved
  }
  const restored=await restore(backup)
  assert.equal(restored.length,2)
  assert.equal(restored[1].rating,4)
  assert.equal(restored[1].watchedOn,'2025-03-12')
  assert.deepEqual(restored[1].info.directors,['Rajkumar Hirani'])
  assert.equal(restored[1].note,'Loved the friendship')
  assert.equal(restored[1].watched,true)
  assert.equal(restored[0].watched,false)
  backup.saved[1].rating=2
  assert.deepEqual(await restore(backup),restored)
  backup.saved[0].movie.id=12345
  backup.saved[1].rating=9
  assert.deepEqual(await restore(backup),restored)
  assert.match(document.querySelector('[role=status]').textContent,/Could not read/)
  assert.equal((await storage.local.get()).last,undefined)
  await select('Dune')
  await popup(3)
  assert.equal(document.querySelectorAll('[role=option]').length,2)
  window.close()
  delete globalThis.chrome
})

test('India only, deduplicated providers, IMDb lookup and partial failures',async t=>{
  const req=new Request('https://local/api/movie/123')
  const env={TMDB_TOKEN:'mock',OMDB_KEY:'mock'}
  assert.equal((await worker.fetch(req,{})).status,503)
  let fail=false
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('append_to_response=videos,reviews')) return Response.json({
      reviews:{results:[8,9,7,null,11,2].map((rating,i)=>({
        author:i===5?'a0':'a'+i,content:'Review',author_details:{rating}
      }))},
      imdb_id:'tt123',runtime:125,genres:[{name:'Comedy'}],videos:{results:[
        {site:'YouTube',type:'Trailer',key:'alternative'},
        {site:'YouTube',type:'Trailer',key:'official123',official:true}
      ]}})
    if(url.includes('watch/providers')) return Response.json({results:{US:{rent:[{provider_name:'Other'}]},IN:{flatrate:[{provider_name:'Netflix'},{provider_name:'Netflix'}]}}})
    if(fail) throw Error()
    assert.equal(new URL(url).searchParams.get('i'),'tt123')
    return Response.json({imdbRating:'8.2',Ratings:[{Source:'Rotten Tomatoes',Value:'81%'}]})
  })
  const data=await (await worker.fetch(req,env)).json()
  assert.deepEqual(data.groups,{flatrate:['Netflix']})
  assert.equal(data.rt,'81%')
  assert.equal(data.score,8.2)
  assert.equal(data.runtime,125)
  assert.equal(data.reviewers,3)
  assert.equal(data.reviewScore,8)
  assert.deepEqual(data.genres,['Comedy'])
  assert.equal(data.trailer,'official123')
  fail=true
  const partial=await (await worker.fetch(req,env)).json()
  assert.equal(partial.ratingsError,true)
  assert.deepEqual(partial.groups,data.groups)
})



test('recaps count only watched entries and keep undated titles out of monthly totals',async()=>{
  const {summarize}=await import('../src/lib/recap.ts')
  const data=[
    {watched:true,watchedOn:'2025-03-10',rating:5,info:{runtime:90,genres:['Drama','Comedy']}},
    {watched:true,watchedOn:'2025-02-01',rating:1,info:{runtime:120,genres:['Drama']}},
    {watched:true,info:{genres:['Drama']}},
    {watched:false,info:{runtime:300,genres:['Horror']}}
  ]
  const all=summarize(data,'')
  assert.equal(all.count,3)
  assert.equal(all.mean,'3.0')
  assert.equal(all.timed,2)
  assert.deepEqual(all.dna,[{name:'Drama',percent:100},{name:'Comedy',percent:56}])
  assert.equal(summarize(data,'2025').count,2)
  assert.equal(summarize(data,'2025-03').minutes,90)
  assert.equal(summarize(data,'2024').count,0)
})
