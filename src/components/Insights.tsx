import {useEffect,useRef,useState} from 'react'
import {FiActivity,FiGift,FiShare2} from 'react-icons/fi'
import {get} from '../lib/search'
import {installId} from './MovieAI'
import {calendarDay,highlights,recapCard,summarize} from '../lib/recap'
import type {Saved,Info} from '../types'
declare const DEMO:boolean,API:string

type View='dna'|'wrapped'
type Props={watched:Saved[],merge:(details:Map<number,Info>)=>Promise<boolean>}
export function Insights({watched,merge}:Props){
  const [view,show]=useState<View>()
  const [period,select]=useState('')
  const [attempt,retry]=useState(0)
  const [loading,setLoading]=useState(false)
  const [error,report]=useState('')
  const save=useRef(merge)
  save.current=merge
  const missing=watched.filter(e=>!e.info.directors||!e.info.genres)
  useEffect(()=>{
    if(DEMO||!view||!missing.length)return
    const controller=new AbortController()
    const signal=controller.signal
    async function sync(){
      setLoading(true)
      // Save small batches so closing the popup keeps completed work.
      for(let i=0;i<missing.length;i+=5){
        const batch=missing.slice(i,i+5)
        const details=new Map<number,Info>()
        await Promise.all(batch.map(async ({movie})=>{
          try{details.set(movie.id,await get('facts/'+movie.id,AbortSignal.any([signal,AbortSignal.timeout(10000)])))}catch{}
        }))
        if(signal.aborted)return
        if(!details.size||!await save.current(details))break
        if(i+5<missing.length)await new Promise(resolve=>setTimeout(resolve,5300))
        if(signal.aborted)return
      }
      setLoading(false)
    }
    void sync()
    return ()=>{controller.abort();setLoading(false)}
  },[!!view,attempt])
  const dates=watched.flatMap(e=>e.watchedOn?[e.watchedOn]:[])
  const today=calendarDay()
  const periods=[...new Set([today,...dates].flatMap(d=>[d.slice(0,4),d.slice(0,7)]))].sort().reverse()
  const s=summarize(watched,view==='wrapped'?period:'')
  async function share(){
    report('')
    try{
      const file=await recapCard(s)
      if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'My Movie Wrapped'})
      else{
        const link=document.createElement('a')
        link.href=URL.createObjectURL(file);link.download=file.name;link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      }
    }catch(e){if((e as Error).name!=='AbortError')report('Could not share your card. Try again.')}
  }
  const summary=JSON.stringify({films:s.count,totalMinutes:s.minutes,knownRuntimes:s.timed,rated:s.rated,average:s.mean,genreMix:s.dna}).slice(0,400)
  return <div className="insights">
    <div className="insight-tabs">
      <button aria-expanded={view==='dna'} onClick={()=>show(view==='dna'?undefined:'dna')}><FiActivity/> Movie DNA</button>
      <button aria-expanded={view==='wrapped'} onClick={()=>show(view==='wrapped'?undefined:'wrapped')}><FiGift/> Movie Wrapped</button>
    </div>
    {view&&<div className="recap">
      {view==='wrapped'&&<select aria-label="Wrapped period" value={period} onChange={e=>select(e.target.value)}>
        <option value="">All time</option>
        {periods.map(p=><option key={p} value={p}>{summarize([],p).label}</option>)}
      </select>}
      {loading&&<small role="status">Looking up movie details… {watched.length-missing.length}/{watched.length}</small>}
      {!!missing.length&&!loading&&!DEMO&&<button onClick={()=>retry(attempt+1)}>Retry missing details ({missing.length})</button>}
      {!s.count?<p>{watched.length?'No dated films in this period.':'Mark a movie watched to get started.'}</p>:view==='dna'?<>
        <h3>Your genre mix</h3>
        {s.dna.map(({name,percent})=><div className="genre-row" key={name}>
          <span>{name}</span><b>{percent}%</b>
          <div><div style={{width:percent+'%'}}/></div>
        </div>)}
        <small>Based on {s.tagged} of {s.count} films. Each rating weights a film from 1 to 5. Unrated films count as 3. Genres can overlap.</small>
      </>:<>
        {highlights(s).map(([name,value])=><div className="metric" key={name}><span>{name}</span><b>{value}</b></div>)}
        {!!s.top.length&&<h3>Top rated</h3>}
        {s.top.map(e=><div className="metric" key={e.movie.id}><span>{e.movie.title}</span><b>{e.rating}/5</b></div>)}
        <button className="share-card" disabled={loading} onClick={share}><FiShare2/> Share or save card</button>
        {error&&<small>{error}</small>}
      </>}
      {view==='wrapped'&&dates.length<watched.length&&<small>{watched.length-dates.length} {watched.length-dates.length===1?'film has':'films have'} no date. Add dates below for monthly and yearly recaps.</small>}
      {s.count>0&&!DEMO&&!loading&&<Portrait key={summary} summary={summary}/>}
    </div>}
  </div>
}

function Portrait({summary}:{summary:string}){
  const [message,set]=useState('')
  const [busy,wait]=useState(false)
  const [done,finish]=useState(false)
  async function ask(){
    wait(true);set('')
    try{
      const r=await fetch((location.protocol==='chrome-extension:'?API:'')+'/api/ai',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(48000),
        body:JSON.stringify({install:installId(),mode:'portrait',question:summary})
      })
      const data=await r.json()
      set(data.answer||data.error||'Please retry.');finish(!!data.answer)
    }catch{set('Could not reach AI. Try again.')}
    finally{wait(false)}
  }
  return <div className="portrait">
    {!done&&<><button disabled={busy} onClick={ask}>{busy?'Writing…':'Describe my taste'}</button>
      <small>AI uses only your viewing stats.</small></>}
    <p role="status">{message}</p>
  </div>
}
