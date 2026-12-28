import {roomStorage} from './rooms.mjs'
const personalLimit=5
const appLimit=400
const pacific=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'})

async function hash(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}

// One Durable Object per Pacific day, shared across all Worker locations.
export class DailyBudget{
  constructor(ctx){this.storage=ctx.storage}
  async fetch(request){
    if(new URL(request.url).pathname==='/room') return roomStorage(this.storage,request)
    const {action,user,key,result,ticket}=await request.json()
    const db=this.storage
    if(action==='save'){
      await db.put(key,{result,until:Date.now()+3600000})
      return Response.json({})
    }
    const state=await db.transaction(async tx=>{
      const entry=key?await tx.get(key):null
      const hit=entry?.until>Date.now()?entry.result:null
      let total=await tx.get('total')||0
      let used=await tx.get(user)||0
      const pendingKey='pending:'+user
      const now=Date.now()
      const pending=(await tx.get(pendingKey)||[]).filter(p=>p.until>now)
      const index=pending.findIndex(p=>p.ticket===ticket)
      let blocked=false
      if(['commit','cancel'].includes(action)&&index>=0){
        pending.splice(index,1)
        if(action==='commit') await tx.put(user,++used)
        await tx.put(pendingKey,pending)
      }
      if(action==='retry'){
        if(index<0||total>=appLimit) blocked=true
        else await tx.put('total',++total)
      }
      if(action==='reserve'&&!hit){
        if(used+pending.length>=personalLimit||total>=appLimit) blocked=true
        else {
          pending.push({ticket,until:now+90000})
          await tx.put({total:++total,[pendingKey]:pending})
        }
      }
      return {hit,blocked,usage:{remaining:personalLimit-used-pending.length,limit:personalLimit,appRemaining:appLimit-total,appLimit}}
    })
    if(action==='reserve'&&!await db.getAlarm()) await db.setAlarm(Date.now()+27*3600000)
    return Response.json(state)
  }
  async alarm(){await this.storage.deleteAll()}
}

export async function budgetClient(env,request,body,question,model){
  const day=pacific.format(new Date())
  const ns=env.DAILY
  const stub=ns.get(ns.idFromName(day))
  const valid=typeof body.install==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.install)
  const identity=valid?body.install.toLowerCase():'legacy:'+request.headers.get('CF-Connecting-IP')
  const user='user:'+await hash(day+identity)
  const eligible=valid&&!body.personal&&!body.profile&&!body.previous&&['recommend','find','ask','natural'].includes(body.mode)
  const key=eligible?'answer:'+await hash(JSON.stringify([user,model,body.mode,body.id,question,body.spoilers===true])):null
  const ticket=crypto.randomUUID()
  async function call(action,result){
    const response=await stub.fetch('https://budget/',{method:'POST',body:JSON.stringify({action,user,key,result,ticket})})
    if(!response.ok) throw Error('Budget unavailable')
    return response.json()
  }
  return {call,key}
}
