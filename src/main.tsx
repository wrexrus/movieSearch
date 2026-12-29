import {Insights} from './components/Insights'
import {calendarDay,savedInfo} from './lib/recap'
import {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {FiSearch,FiX,FiBookmark,FiInfo,FiCheck,FiCornerUpLeft,FiDownload,FiUpload,FiShuffle} from 'react-icons/fi'
import {exportLibrary,importLibrary} from './lib/backup'
import {sample} from './fixtures'
import {get,search} from './lib/search'
import {Poster,Stars,Providers,Details,watchUrl,external} from './components/Details'
import type {Movie,Info,Saved} from './types'
import '@fontsource/patrick-hand/latin-400.css'
import './style.css'

import {Together} from './components/Together'
import {MovieAI,TasteNote,installId} from './components/MovieAI'
declare const API:string, APP_VERSION:string
declare const DEMO:boolean, WEB:boolean
if(WEB && 'serviceWorker' in navigator){
  const workers=navigator.serviceWorker
  void workers.register('/sw.js',{updateViaCache:'none'}).then(reg=>{
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden)void reg.update().catch(()=>{})
    })
  }).catch(()=>{})
}
const storage=globalThis.chrome?.storage
function pick(items:Movie[],previous?:number){
  const pool=items.length>1?items.filter(m=>m.id!==previous):items
  return pool[Math.floor(Math.random()*pool.length)]
}
type Start={saved?:Saved[]}
async function startup():Promise<Start>{
  if(!storage) return {saved:JSON.parse(window.localStorage.getItem('saved')||'[]')}
  const {saved}=await storage.local.get('saved') as Start
  await storage.local.remove('last')
  return {saved}
}

function App({saved=[]}:Start){
  const [invite,setInvite]=useState(()=>WEB?new URLSearchParams(location.search).get('invite')??new URLSearchParams(location.hash.slice(1)).get('together'):null)
  const [update,setUpdate]=useState(false)
  useEffect(()=>{
    if(!WEB||!('serviceWorker' in navigator))return
    const workers=navigator.serviceWorker
    const check=()=>workers.controller?.postMessage('version')
    const receive=(e:MessageEvent)=>{if(e.source===workers.controller&&e.data?.movieee)setUpdate(e.data.movieee!==APP_VERSION)}
    workers.addEventListener('controllerchange',check)
    workers.addEventListener('message',receive)
    check()
    return ()=>{workers.removeEventListener('controllerchange',check);workers.removeEventListener('message',receive)}
  },[])
  const fileInput=useRef<HTMLInputElement>(null)
  const [notice,setNotice]=useState('')
  const [importing,setImporting]=useState(false)
  async function restore(file:File){
    setImporting(true)
    setNotice('')
    setSaveError('')
    try{
      const {added,skipped}=await importLibrary(file,library)
      if(added.length && !await persist([...added,...library])) return
      if(added.length) setWatchedTab(added.every(item=>item.watched))
      setNotice('Added '+added.length+(skipped?'. Kept '+skipped+' existing entries.':'.'))
    }catch{setNotice('Could not read this backup. Choose a Movieee JSON file up to 12 MB.')}
    finally{setImporting(false)}
  }
  const [library,setLibrary]=useState(saved)
  const [showList,setShowList]=useState(false)
  const [watchedTab,setWatchedTab]=useState(false)
  const watched=library.filter(item=>item.watched)
  const later=library.filter(item=>!item.watched)
  const visible=watchedTab?watched:later
  const [saveError,setSaveError]=useState('')
  async function persist(next:Saved[]){
    try{
      if(storage) await storage.local.set({saved:next})
      else window.localStorage.setItem('saved',JSON.stringify(next))
      setLibrary(next)
      setSaveError('')
      return true
    }catch{setSaveError('Could not update your library. Please retry.');return false}
  }
  function remove(id:number){void persist(library.filter(item=>item.movie.id!==id))}
  async function move(entry:Saved){
    const target=!entry.watched
    const ok=await persist([{...entry,watched:target,watchedOn:target?calendarDay():undefined},...library.filter(item=>item.movie.id!==entry.movie.id)])
    if(ok) setWatchedTab(target)
  }
  function stars(entry:Saved){
    return <><Stars entry={entry} rate={rating=>persist(library.map(item=>{
      if(item!==entry) return item
      const updated={...item}
      if(rating) updated.rating=rating
      else delete updated.rating
      return updated
    }))}/><TasteNote key={entry.movie.id} entry={entry} save={note=>persist(library.map(item=>item===entry?{...entry,note}:item))}/></>
  }
  const autoSearch=useRef(false)
  const [query,setQuery]=useState('')
  const [movies,setMovies]=useState<Movie[]>([])
  const [active,setActive]=useState(0)
  const [movie,setMovie]=useState<Movie|null>(null)
  const current=library.find(item=>item.movie.id===movie?.id)
  const [info,setInfo]=useState<Info|null>(null)
  const [message,setMessage]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const [smart,setSmart]=useState(false)
  const [thinking,setThinking]=useState(false)
  const smartRequest=useRef<AbortController|null>(null)
  async function explore(){
    if(thinking||!query.trim())return
    const controller=new AbortController()
    smartRequest.current=controller
    const timer=setTimeout(()=>controller.abort(),48000)
    setThinking(true);setMessage('Finding matches…');setMovies([]);setActive(0)
    try{
      const response=await fetch((WEB?'':API)+'/api/ai',{method:'POST',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'natural',question:query.trim(),install:installId()})})
      const data=await response.json()
      if(smartRequest.current!==controller)return
      if(!response.ok){setMessage(data.error||'Please try again.');return}
      setMovies(data.films);setMessage('')
    }catch{if(smartRequest.current===controller)setMessage('Could not reach AI. Please retry.')}
    finally{clearTimeout(timer);if(smartRequest.current===controller)setThinking(false)}
  }
  useEffect(()=>{
    if(!movie || !info) return
    const entry=library.find(item=>item.movie.id===movie.id)
    if(!entry) return
    const fresh=savedInfo(info,entry.info)
    if(JSON.stringify(entry.info)!==JSON.stringify(fresh)){
      void persist(library.map(item=>item===entry?{...entry,movie,info:fresh}:item))
    }
  },[movie,info,library])
  function change(value:string,selected:Movie|null=null){
    smartRequest.current?.abort();smartRequest.current=null;setThinking(false)
    if(selected)setSmart(false)
    setShowList(false)
    autoSearch.current=false
    setQuery(value);setMovie(selected?{...selected}:null);setInfo(null);setMovies([]);setActive(0);setMessage('')
  }
  const [selectionId,reselect]=useState(0)
  useEffect(()=>{
    if(!storage||!chrome.windows?.getCurrent)return
    let active=true
    let key=''
    async function consume(){
      if(!active||!key)return
      const query=(await storage.session.get(key))[key]
      if(!active||typeof query!=='string'||!query)return
      await storage.session.remove(key)
      if(!active)return
      change(query)
      setSmart(false)
      autoSearch.current=true
      reselect(n=>n+1)
    }
    function changed(changes:Record<string,chrome.storage.StorageChange>,area:string){
      if(area==='session'&&changes[key]?.newValue)void consume()
    }
    void chrome.windows.getCurrent().then(win=>{
      if(!active)return
      key='pendingSearch:'+win.id
      storage.onChanged.addListener(changed)
      void consume()
    })
    return ()=>{active=false;storage.onChanged.removeListener(changed)}
  },[])
  useEffect(()=>{
    if(smart)return
    const q=query.trim()
    if(!movie && q.length<2 && !autoSearch.current) return
    const controller=new AbortController()
    const signal=controller.signal
    const timer=setTimeout(async()=>{
      setMessage(movie?'Finding watch options…':'Searching…')
      try{
        if(movie){
          const result=DEMO?sample[movie.id]||{}:await get('movie/'+movie.id+'?v=5',signal)
          if(!signal.aborted){setInfo(result);setMessage('')}
        }else{
          const list=await search(q,signal)
          if(signal.aborted) return
          if(autoSearch.current){
            const exact=list.filter(m=>m.title.toLowerCase()===q.toLowerCase())
            if(exact.length===1 && exact[0]===list[0]){
              change(list[0].title,list[0])
              return
            }
          }
          setMovies(list);setMessage(list.length?'':'No matches. Try a shorter title.')
        }
      }catch(error){
        if(!signal.aborted) setMessage(error instanceof TypeError?'Cannot reach the movie service. Please retry.':String(error))
      }
    },movie || autoSearch.current?0:300)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[query,movie,smart,selectionId])
  if(invite!==null){
    function leave(){window.history.replaceState(null,'','/');setInvite(null)}
    return <main className="mobile invite-page">
      <h1>Watch <span>Together</span></h1>
      <section className="movie-ai ai-panel">
        <Together guest={invite||'invalid'} open={m=>{leave();change(m.title,m)}} install={installId}/>
      </section>
      <footer><button onClick={leave}>Open Movieee</button><a href="/privacy.html" target="_blank" rel="noreferrer">AI privacy</a></footer>
    </main>
  }
  return <main className={WEB?'mobile':'panel'}>
    <h1>Search your fav <span>movieee!</span></h1>
    <div className="search flex items-center gap-3">
      {smart?<button aria-label="Run AI search" disabled={thinking||!query.trim()} onClick={explore}><FiSearch size={20}/></button>:<FiSearch size={20} aria-hidden/>}
      <input autoFocus={!WEB} ref={input} className="min-w-0 flex-1" placeholder={smart?"Hindi thrillers under 2 hours…":"Search a movie…"} aria-label="Search a movie" maxLength={100}
        role="combobox" aria-expanded={!showList && !!movies.length} aria-controls="choices" aria-activedescendant={!showList && movies.length?'m'+active:undefined}
        value={query} onChange={e=>change(e.target.value)} onKeyDown={e=>{
          if(showList){
            if(e.key==='Escape') setShowList(false)
            return
          }
          if(e.key==='Escape') change('')
          if(e.key==='Enter'&&smart&&!movies.length&&!e.nativeEvent.isComposing)void explore()
          if(!movies.length) return
          if(e.key==='Enter') change(movies[active].title,movies[active])
          if(['ArrowDown','ArrowUp'].includes(e.key)){
            e.preventDefault()
            setActive((active+(e.key==='ArrowDown'?1:-1)+movies.length)%movies.length)
          }
        }}/>
      {query && <button aria-label="Clear" onClick={()=>{change('');input.current?.focus()}}><FiX aria-hidden/></button>}
      {!DEMO&&!movie&&!showList&&<button className="smart" aria-label="AI search" title="Search by mood, language or runtime" aria-pressed={smart} onClick={()=>{change(query);setSmart(!smart);input.current?.focus()}}><span><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d="M8 3Q9 10 15 11Q9 12 8 18Q7 12 1 11Q7 10 8 3Z M15 1v6m-3-3h6"/></svg>AI</span></button>}
      <button className="library" aria-label="Movie library" title="Watch Later & Watched" aria-expanded={showList}
        onClick={()=>{setNotice('');setShowList(!showList)}}><FiBookmark aria-hidden/>{library.length>0 && <small>{library.length}</small>}</button>
      <button className="help" aria-label="How to use" aria-describedby="tips"><FiInfo aria-hidden/></button>
    </div>
    <div id="tips" role="tooltip">
      <strong>Find a movie</strong> Type a title. Tap AI to describe a movie, then press Enter or tap the magnifier. {WEB?'Install from Chrome’s menu with Add to Home screen.':'Right-click selected text to search here. Switch tabs without losing your movie.'}<br/>
      <strong>Pick for me</strong> draws from Watch Later.<br/>
      <strong>Watch in India</strong> Check ratings and trailers. Click a platform to search it or see TMDB watch options.<br/>
      <strong>Library</strong> Open the bookmark to see Watch Later and Watched. Open Watched for Movie DNA and Movie Wrapped. Click the same star to clear a rating. Export saves both lists and ratings. Import adds new movies and keeps existing entries.
    </div>
    {showList && !watchedTab && <div className="pick-tools">
      <button disabled={!visible.length} onClick={()=>{
        const choice=pick(visible.map(s=>s.movie),movie?.id)
        if(choice) change(choice.title,choice)
      }}><FiShuffle/> Pick for me</button>
    </div>}
    {!DEMO&&!smart&&!showList&&(!query||movie)&&<MovieAI key={movie?.id||0} movie={movie||undefined} library={library} open={m=>change(m.title,m)}/>}
    {saveError && <small role="alert">{saveError}</small>}
    {showList?<div className="saved-list" inert={importing}>
      <div className="shelves">
        <button aria-pressed={!watchedTab} onClick={()=>setWatchedTab(false)}>Watch Later <small>{later.length}</small></button>
        <button aria-pressed={watchedTab} onClick={()=>setWatchedTab(true)}>Watched <small>{watched.length}</small></button>
        <div className="backup">
          <button aria-label="Export library" title="Export both lists and ratings" onClick={()=>exportLibrary(library)}><FiDownload/></button>
          <button aria-label="Import library" title="Import new movies from JSON" onClick={()=>fileInput.current?.click()}><FiUpload/></button>
          <input hidden ref={fileInput} type="file" accept=".json,application/json" onChange={event=>{
            const file=event.target.files?.[0]
            event.target.value=''
            if(file) void restore(file)
          }}/>
        </div>
      </div>
      {watchedTab&&<Insights watched={watched} merge={details=>persist(library.map(entry=>{
        const data=details.get(entry.movie.id)
        return data?{...entry,info:savedInfo(data,entry.info)}:entry
      }))}/>}
      {notice && <small role="status" className="block">{notice}</small>}
      {!visible.length && <small>{watchedTab?'Movies you mark as watched will appear here.':'Choose Watch Later on a movie to save it here.'}</small>}
      {visible.map(entry=>{
        const {movie:m,info:d}=entry
        const names=[...new Set(Object.values(d.groups||{}).flat())]
        return <section key={m.id}>
          <button className="pick" onClick={()=>change(m.title,m)}><Poster path={m.poster}/><span>{m.title} <small>{m.year}</small></span></button>
          <button aria-label={'Remove '+m.title} title="Remove from library" onClick={()=>remove(m.id)}><FiX/></button>
          <div className="shelf-actions">
            {entry.watched && stars(entry)}
            <button className="move" onClick={()=>move(entry)}>
              {entry.watched?<><FiCornerUpLeft/> Watch Later</>:<><FiCheck/> Mark watched</>}
            </button>
          </div>
          {entry.watched&&<label className="watched-date">Watched on <input type="date" aria-label={"Watched on for "+m.title} max={calendarDay()} value={entry.watchedOn||""} onChange={e=>{
            const date=e.target.value
            if(date<=calendarDay())void persist(library.map(item=>item===entry?{...entry,watchedOn:date||undefined}:item))
          }}/></label>}
          {names.length?<Providers movie={m} info={d} names={names}/>:
            <a className="more" {...external} href={watchUrl(m,d)}>View watch options</a>}
        </section>
      })}
    </div>:<>
    {DEMO && <small>Sample data · Try “Interstelar”</small>}
    {smart&&!query&&<small>Describe what you want, then tap search. <a className="blue" href="privacy.html" target="_blank" rel="noopener noreferrer">AI privacy</a></small>}
    <div role="status">{message}</div>
    <div id="choices" role="listbox">{movies.map((m,i)=>
      <button key={m.id} role="option" id={'m'+i} aria-selected={active===i} onMouseEnter={()=>setActive(i)}
        onClick={()=>change(m.title,m)}><Poster path={m.poster}/><span className="truncate">{m.title}{smart&&<small className="match-reason">{(m as Movie & {reason:string}).reason}</small>}</span> <small>{m.year}</small></button>)}</div>
    {movie && info && <Details movie={movie} info={info}>
      {!current?.watched && <button className="save" aria-pressed={!!current}
        title={current?'Remove from Watch Later':'Save to Watch Later'}
        onClick={()=>{if(current) remove(movie.id)
          else {setWatchedTab(false);void persist([{movie,info:savedInfo(info)},...library])}}}>
        {current?<FiCheck/>:<FiBookmark/>}{current?'Saved':'Watch Later'}
      </button>}
      <button className="move" aria-pressed={!!current?.watched}
        title={current?.watched?'Move back to Watch Later':'Mark watched'}
        onClick={()=>move(current||{movie,info:savedInfo(info)})}>
        <FiCheck/>{current?.watched?'Watched':'Mark watched'}
      </button>
      {current?.watched && stars(current)}
    </Details>}
    </>}
    <div className="build-label">{update?<button onClick={()=>location.reload()}>Update ready · Reload Movieee</button>:<>Movieee v{APP_VERSION}{DEMO?" · Offline test":WEB?" · Web":API.startsWith("http:")?" · Local":" · Extension"}</>}</div>
  </main>
}
startup().catch(()=>({})).then(props=>createRoot(document.getElementById('root')!).render(<App {...props}/>))



