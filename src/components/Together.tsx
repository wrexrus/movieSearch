import {useEffect,useState} from 'react'
import type {Movie} from '../types'
import {Poster} from './Details'
declare const API:string
const key='movieeeInvite'
type Pick=Movie & {reason:string}
type Room={id:string,expires:number,film?:Pick}

export function Together({guest,open,install}:{guest:string,open:(film:Movie)=>void,install:()=>string}){
  const [room,setRoom]=useState<Room|undefined>(()=>{
    try{
      const saved=JSON.parse(window.localStorage.getItem(key)||'null')
      if(!guest&&saved?.expires>Date.now())return saved
    }catch{}
  })
  const [text,type]=useState('')
  const [busy,wait]=useState(false)
  const [notice,report]=useState('')
  const origin=location.protocol==='chrome-extension:'?API:location.origin
  const link=origin+'/?invite='+room?.id
  const [expired,expire]=useState(false)
  async function submit(action:'read'|'create'|'join',signal?:AbortSignal){
    if(action!=='read'||!room) {wait(true);report('')}
    try{
      const join=action==='join'
      const body=join?{mode:'together',question:text,room:guest,install:install()}:
        {action,id:guest||room?.id,text:action==='create'?text:undefined}
      const res=await fetch(origin+(join?'/api/ai':'/api/invite'),{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
        signal:signal||AbortSignal.timeout(48000)
      })
      const data=await res.json()
      if(signal?.aborted)return
      if(res.status===410||res.status===400&&action==='read'){expire(true);report('');return}
      if(!res.ok){report(data.error||'Please retry.');return}
      if(action==='read'&&!guest&&room&&!data.film)return
      report('')
      const next=join?{...room!,film:data.films[0]}:data
      if(!guest)window.localStorage.setItem(key,JSON.stringify({id:next.id,expires:next.expires}))
      setRoom(next)

      if(action!=='read') type('')
    }catch{if(!signal?.aborted)report('Could not connect. Please retry.')}
    finally{if(!signal?.aborted)wait(false)}
  }
  useEffect(()=>{
    const controller=new AbortController()
    if(guest&&!/^[a-f0-9-]{36}$/.test(guest)){expire(true);return}
    if(guest||room)void submit('read',controller.signal)
    return ()=>controller.abort()
  },[guest])
  const film=room?.film
  useEffect(()=>{
    if(!room||expired)return
    const timeout=setTimeout(()=>expire(true),Math.max(0,room.expires-Date.now()))
    const controller=new AbortController()
    let reading=false
    async function refresh(){
      if(document.visibilityState==='hidden'||reading||film||guest)return
      reading=true
      await submit('read',controller.signal)
      reading=false
    }
    const timer=setInterval(refresh,10000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);clearTimeout(timeout);controller.abort();document.removeEventListener('visibilitychange',refresh)}
  },[room,expired,guest])
  function restart(){setRoom(undefined);window.localStorage.removeItem(key);report('');expire(false)}
  if(expired)return <div className="together"><strong>This invite has expired or is invalid.</strong>
    {guest?<small>Ask your friend for a new link.</small>:<button type="button" onClick={restart}>Create a new invite</button>}</div>
  return <div className="together">
    {film&&<strong>Your movie together</strong>}
    {film?<button type="button" className="ai-film" onClick={()=>open(film)}>
      <Poster path={film.poster}/><span><strong>{film.title} {film.year}</strong><br/>{film.reason}</span>
    </button>:room&&!guest?<>
      <strong>Waiting for your friend…</strong>
      <small>Share the link with one friend. Your pick appears here automatically. You can reopen Watch Together later.</small>
      <input readOnly aria-label="Invite link" value={link} onFocus={e=>e.target.select()}/>
      <button type="button" className="ai-submit" onClick={async()=>{
        try{await navigator.clipboard.writeText(link);report('Link copied.')}
        catch{report('Select and copy the link above.')}
      }}>Copy link</button>
      {typeof navigator!=='undefined'&&navigator.share&&<button type="button" onClick={async()=>{
        try{await navigator.share({title:"Watch Together",text:"Let’s pick a movie together!",url:link})}catch{report("You can also copy the link.")}
      }}>Share</button>}
      <small>Expires at {new Date(room.expires).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</small>
    </>:guest&&!room?<button type="button" disabled={busy} onClick={()=>submit('read')}>{busy?'Opening…':'Retry invite'}</button>:<>
      {guest&&<strong>A friend invited you to pick a movie.</strong>}
      <small>{guest?'Tell us what you’re in the mood for. We’ll combine both tastes and show you the same movie.':'Describe your mood, then send a two-hour link to one friend.'} Anyone with the link can see the shared pick and reason. Leave out private details.</small>
      <textarea rows={2} maxLength={300} aria-label="Your preferences" value={text} disabled={busy}
        onChange={e=>type(e.target.value)} placeholder="I love funny mysteries…"/>
      <button type="button" className="ai-submit" disabled={!text.trim()||busy}
        onClick={()=>submit(guest?'join':'create')}>{busy?'Working…':guest?'Find our movie':'Create link'}</button>
    </>}
    {room&&!guest&&<button type="button" disabled={busy} onClick={restart}>Start over</button>}
    <small role="status">{notice}</small>
  </div>
}
