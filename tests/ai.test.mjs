import {DailyBudget} from '../worker/budget.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../worker/worker.mjs'

test('AI validates requests, limits usage, verifies suggestions and respects library opt-in',async t=>{
  const calls=[]
  const ok={limit:async()=>({success:true})}
  const daily=fakeDaily()
  const env={DAILY:daily,AI_LIMIT:ok,AI_TOTAL:ok,GEMINI_API_KEY:'fake-key'}
  let failures=0
  let quota=false
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(url.startsWith('https://api.themoviedb.org/')){
      assert.ok(!JSON.stringify(init).includes('fake-key'))
      return Response.json({results:[{title:'Source Code',id:45612,release_date:'2011-01-01'}]})
    }
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent')
    assert.equal(init.headers['x-goog-api-key'],'fake-key')
    if(failures>0){failures--;return new Response(null,{status:503})}
    if(quota)return new Response(null,{status:429})
    const input=JSON.parse(init.body)
    calls.push(input)
    const text=input.generationConfig.responseJsonSchema?JSON.stringify({films:[
      {title:'Wrong title',year:2011},{title:'Source Code',year:2011,reason:'Time loop'},
      {title:'Source Code',year:2011},{title:'Invalid year',year:123}
    ]}):'An answer'
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})
  })
  function send(body){
    const data=JSON.stringify(body)
    return worker.fetch(new Request('https://local/api/ai',{method:'POST',body:data,headers:{
      'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(data))
    }}),env)
  }
  assert.equal((await send({mode:'ask',id:'../'})).status,400)
  const sample={mode:'recommend',profile:[{id:42,watched:true,rating:4,note:'private detail'}]}
  const result=await send(sample)
  assert.match(result.headers.get('cache-control'),/no-store/)
  assert.deepEqual((await result.json()).films.map(m=>m.id),[45612])
  assert.ok(!JSON.stringify(calls).includes('private detail'))
  await send({...sample,personal:true})
  assert.ok(JSON.stringify(calls[1]).includes('private detail'))
  const chat=await send({mode:'ask',id:45612,question:'Who directed it?'})
  assert.equal((await chat.json()).answer,'An answer')
  const install=crypto.randomUUID()
  const question={install,mode:'find',question:'train'}
  const first=await (await send(question)).json()
  assert.equal(first.usage.remaining,4)
  const repeat=await (await send(question)).json()
  assert.equal(repeat.cached,true)
  assert.deepEqual(first.usage,repeat.usage)
  assert.equal((await (await send({...question,install:crypto.randomUUID()})).json()).cached,false)
  for(let i=0;i<4;i++)assert.equal((await (await send({...sample,install,personal:true})).json()).cached,false)
  assert.equal((await send({...question,question:'different'})).status,429)
  assert.equal((await (await send(question)).json()).cached,true)
  assert.equal((await (await send({mode:'usage',install})).json()).usage.remaining,0)
  const retry={mode:'ask',question:'release?',id:45612,install:crypto.randomUUID()}
  failures=2
  const failed=await send(retry)
  assert.equal(failed.status,503)
  const refunded=(await failed.json()).usage
  assert.equal(refunded.remaining,5)
  failures=1
  const recovered=await (await send(retry)).json()
  assert.equal(recovered.usage.remaining,4)
  assert.equal(recovered.usage.appRemaining,refunded.appRemaining-2)
  assert.equal((await (await send({...retry,mode:'tonight'})).json()).films.length,1)
  quota=true
  assert.equal((await send(sample)).status,429)
  env.AI_LIMIT={limit:async()=>({success:false})}
  assert.equal((await send(sample)).status,429)
  assert.equal(calls.length,11)
})

function fakeDaily(total=0){
  const db={total}
  const storage={transaction:fn=>fn(storage),get:k=>db[k],put:(k,v)=>typeof k==='string'?db[k]=v:Object.assign(db,k),getAlarm:()=>1}
  const obj=new DailyBudget({storage})
  return {idFromName:d=>d,get:()=>({fetch:(url,init)=>obj.fetch(new Request(url,init))})}
}

test('app-wide budget blocks fresh installs too',async()=>{
  const res=await fakeDaily(400).get().fetch('https://budget/',{method:'POST',body:JSON.stringify({action:'reserve',user:'new'})})
  const state=await res.json()
  assert.equal(state.blocked,true)
  assert.equal(state.usage.appRemaining,0)
  assert.equal(state.usage.remaining,5)
})

test('private invitations return the same shared film and expire',async t=>{
  const db=new Map()
  const env={SEARCH_LIMIT:{limit:async()=>({success:true})},DAILY:{idFromName:n=>n,get:n=>{
    if(!db.has(n)){
      const data={}
      const storage={get:k=>data[k],put:(k,v)=>data[k]=v,transaction:f=>f(storage),setAlarm:()=>{}}
      const obj=new DailyBudget({storage})
      db.set(n,{fetch:(url,init)=>obj.fetch(new Request(url,init))})
    }
    return db.get(n)
  }}}
  const send=body=>{
    const payload=JSON.stringify(body)
    return worker.fetch(new Request('https://local/api/invite',{method:'POST',body:payload,headers:{
      'Content-Type':'application/json','Content-Length':String(payload.length)
    }}),env)
  }
  const {id,expires}=await (await send({action:'create',text:'host preference'})).json()
  assert.ok(id)
  assert.deepEqual(await (await send({id})).json(),{id,expires})
  const {roomClient}=await import('../worker/rooms.mjs')
  const room=roomClient(env,id)
  assert.equal((await room('read')).text,'host preference')
  await room('publish',{film:{id:1}})
  assert.equal((await room('publish',{film:{id:2}})).film.id,1)
  assert.deepEqual(await (await send({id})).json(),{id,expires,film:{id:1}})
  t.mock.method(Date,'now',()=>expires+1)
  assert.equal((await send({id})).status,410)
})

test('natural search verifies provider, runtime, genre and original language',async()=>{
  const {matches}=await import('../worker/matches.mjs')
  const tmdb=async path=>path.startsWith('/search')?
    {results:[{title:'Film',id:10,original_language:'hi'}]}:
    {runtime:110,genres:[{name:'Thriller'}],'watch/providers':{results:{IN:{flatrate:[{provider_name:'Netflix'}]}}}}
  const search=filters=>matches(tmdb,[{title:'Film',year:2000}],filters)
  assert.equal((await search({language:'hi',genre:'Thriller',service:'Netflix',minutes:119})).length,1)
  for(const filter of [{language:'en'},{minutes:90},{service:'Prime'},{genre:'Comedy'}])assert.equal((await search(filter)).length,0)
})
