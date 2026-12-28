import {Together} from './Together'
import {useEffect,useRef,useState} from 'react'
import {FiMessageCircle,FiX,FiEdit3} from 'react-icons/fi'
import type {Movie,Saved} from '../types'
import {Poster} from './Details'
declare const API:string
export function installId(){
  const store=window.localStorage
  const id=store.getItem('aiInstall')||crypto.randomUUID()
  store.setItem('aiInstall',id)
  return id
}
type Mode='tonight'|'together'|'recommend'|'find'|'ask'|'fit'
type Suggestion=Movie & {reason:string}
type Turn={question:string,answer:string}
const titles={tonight:'Tonight’s Pick',together:'Watch Together',recommend:'Recommend for me',find:'Forgot the title?',ask:'Ask Movieee',fit:'Will I like this?'}
const hints={tonight:'Optional mood or preferences…',together:'',recommend:'A clever mystery for tonight…',find:'Describe a scene, actor or plot…',ask:'What makes this film unusual?',fit:'I like slow mysteries but dislike gore…'}

export function TasteNote({entry,save}:{entry:Saved,save:(note:string)=>Promise<boolean>}){
  const [editing,edit]=useState(false)
  const [value,setValue]=useState(entry.note||'')
  return <div className="taste">
    {editing?<form onSubmit={async e=>{
      e.preventDefault()
      if(await save(value.trim())) edit(false)
    }}>
      <textarea aria-label="Taste note" maxLength={160} rows={2} value={value} onChange={e=>setValue(e.target.value)}
        placeholder="Loved the ending, disliked the slow start…"/>
      <button>Save note</button> <button type="button" onClick={()=>{setValue(entry.note||'');edit(false)}}>Cancel</button>
      {entry.note&&<button type="button" onClick={async()=>{if(await save('')){setValue('');edit(false)}}}>Delete</button>}
    </form>:<button type="button" onClick={()=>edit(true)}><FiEdit3/> {entry.note||'What stood out?'}</button>}
  </div>
}

export function MovieAI({movie,library,open}:{movie?:Movie,library:Saved[],open:(m:Movie)=>void}){
  const endpoint=(location.protocol==='chrome-extension:'?API:'')+'/api/ai'
  const modes:Mode[]=movie?['ask','fit']:['recommend','tonight','together','find']
  const [mode,setMode]=useState<Mode>()
  const [personal,setPersonal]=useState(false)
  const [spoilers,setSpoilers]=useState(false)
  const [question,type]=useState('')
  const [chat,setChat]=useState<Turn[]>([])
  const [films,setFilms]=useState<Suggestion[]>([])
  const [error,report]=useState('')
  const [busy,wait]=useState(false)
  const task=useRef<AbortController|null>(null)
  useEffect(()=>()=>task.current?.abort(),[])
  const watched=library.filter(e=>e.watched)
  const later=library.filter(e=>!e.watched)
  const signals=watched.filter(e=>(e.rating||e.note)&&e.movie.id!==movie?.id)
    .sort((a,b)=>Number(!!b.note)-Number(!!a.note)||Math.abs((b.rating||3)-3)-Math.abs((a.rating||3)-3))
  const sample=[...signals.slice(0,5),...later.filter(e=>e.movie.id!==movie?.id).slice(0,3)]
  const prompt=question.trim()
  function reset(next?:Mode){
    task.current?.abort()
    task.current=null
    wait(false);report('');type('');setChat([]);setFilms([]);setMode(next);setSpoilers(false);setPersonal(false)
  }
  async function send(){
    if(!mode||mode==='together'||busy) return
    const controller=new AbortController()
    task.current=controller
    const timer=setTimeout(()=>controller.abort(),48000)
    wait(true);report('');setFilms([])
    const useLibrary=personal&&mode!=='find'
    const profile=useLibrary?sample.map(({movie,watched,rating,note})=>({
      id:movie.id,title:movie.title.slice(0,90),year:movie.year,watched,rating,note
    })):undefined
    const last=chat.at(-1)
    try{
      const response=await fetch(endpoint,{
        method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({mode,install:installId(),id:movie?.id,question:prompt,personal:useLibrary,profile,spoilers,
          previous:mode==='ask'&&last?last.question+' '+last.answer:undefined})
      })
      const data=await response.json()
      if(task.current!==controller)return
      if(!response.ok){report(data.error||'AI is unavailable right now.');return}
      if(data.answer){
        setChat([...chat,{question:prompt||titles[mode],answer:data.answer}].slice(-4))
        type('')
      }else{
        const picks:Suggestion[]=data.films.filter((m:Movie)=>mode==='find'||!watched.some(e=>e.movie.id===m.id))
        if(!picks.length) report('No verified matches. Try another clue or preference.')
        else setFilms(picks.slice(0,mode==='tonight'?1:3))
      }
    }catch{
      if(task.current===controller)report('Could not reach AI. Try again or use movie search.')
    }finally{
      clearTimeout(timer)
      if(task.current===controller)wait(false)
    }
  }
  return <div className="movie-ai">
    <div className={movie?"ai-tabs":"ai-tabs home-tabs"}>{modes.map((m,i)=><button key={m} aria-expanded={mode===m} onClick={()=>reset(mode===m?undefined:m)}>
      {i===0&&<FiMessageCircle aria-hidden/>}{titles[m]}</button>)}</div>
    {mode&&<form className="ai-panel" onSubmit={e=>{e.preventDefault();void send()}}>
      <button type="button" className="ai-close" aria-label="Close AI" onClick={()=>reset()}><FiX/></button>
      <a className="blue" href="privacy.html" target="_blank" rel="noopener noreferrer">AI privacy</a>
      {mode==='together'?<Together guest="" open={open} install={installId}/>:<>
      {mode!=='find'&&sample.length>0&&<button type="button" className="ai-option" aria-pressed={personal} disabled={busy}
        onClick={()=>{setPersonal(!personal);setChat([]);setFilms([])}}>Use {sample.length} library {sample.length===1?'title':'titles'} with ratings and notes</button>}
      {mode==='ask'&&<button type="button" className="ai-option" aria-pressed={spoilers} disabled={busy}
        onClick={()=>{setSpoilers(!spoilers);setChat([])}}>Allow spoilers</button>}
      {mode==='fit'&&!personal&&<small>Describe your taste or use rated movies from your library.</small>}
      <div aria-live="polite">
        {chat.map((turn,i)=><details key={i} open={i===chat.length-1}><summary>{turn.question}</summary><p>{turn.answer}</p></details>)}
        {films.map(f=><button type="button" className="ai-film" key={f.id} onClick={()=>open({id:f.id,title:f.title,year:f.year,poster:f.poster})}>
          <Poster path={f.poster}/><span><strong>{f.title} {f.year}</strong>{later.some(e=>e.movie.id===f.id)&&' · Watch Later'}<br/>{f.reason}</span>
        </button>)}
        {error&&<p>{error}</p>}
      </div>
      <textarea maxLength={400} rows={2} aria-label={titles[mode]} disabled={busy} value={question}
        placeholder={hints[mode]} onChange={e=>type(e.target.value)}/>
      <button className="ai-submit" disabled={busy||(!prompt&&mode!=='tonight'&&mode!=='recommend'&&!(mode==='fit'&&personal))}>
        {busy?'Thinking…':mode==='tonight'?'Pick one':mode==='find'?'Find matches':mode==='ask'?'Ask':mode==='fit'?'Check my match':'Suggest movies'}
      </button>
      </>}
    </form>}
  </div>
}
