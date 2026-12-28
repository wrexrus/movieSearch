// Room IDs are bearer capabilities. Only the Worker can read the host prompt.
export async function roomStorage(db,request){
  const {action,text,film}=await request.json()
  if(action==='create'){
    const expires=Date.now()+7200000
    await db.setAlarm(expires)
    await db.put('room',{text,expires})
    return Response.json({expires})
  }
  const response=await db.transaction(async tx=>{
    const current=await tx.get('room')
    if(!current||current.expires<=Date.now()) return {expired:true}
    if(action==='publish'&&!current.film){
      const result={expires:current.expires,film}
      await tx.put('room',result)
      return {...result,won:true}
    }
    return current
  })
  return Response.json(response)
}

export function roomClient(env,id){
  if(typeof id!=='string'||!/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return
  const stub=env.DAILY.get(env.DAILY.idFromName('room:'+id))
  return async (action,fields={})=>{
    const res=await stub.fetch('https://budget/room',{method:'POST',body:JSON.stringify({action,...fields})})
    if(!res.ok) throw Error('Room unavailable')
    return res.json()
  }
}

export async function invites(request,env){
  const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
  if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json')||
    Number(request.headers.get('content-length')??Infinity)>3000) return send({error:'Invalid invite request.'},400)
  const body=await request.json().catch(()=>null)
  const create=body?.action==='create'
  const id=create?crypto.randomUUID():body?.id
  const room=roomClient(env,id)
  const text=typeof body?.text==='string'?body.text.trim().slice(0,300):''
  if(!room||(create&&!text)) return send({error:'Enter your preferences first.'},400)
  try{
    const ip=request.headers.get('CF-Connecting-IP')||'local'
    if(!(await env.SEARCH_LIMIT.limit({key:'invites:'+ip})).success) return send({error:'Please try again shortly.'},429)
    const {film,expires,expired}=await room(create?'create':'read',{text})
    if(expired) return send({error:'Invite expired. Create another link.'},410)
    return send({id,expires,film})
  }catch{return send({error:'Could not open this invite.'},503)}
}
