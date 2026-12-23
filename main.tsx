import {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {FiSearch,FiX,FiBookmark,FiInfo,FiCheck,FiCornerUpLeft,FiDownload,FiUpload} from 'react-icons/fi'
import {exportLibrary,importLibrary} from './backup'
import {sample} from './fixtures'
import {get,search} from './search'
import {Poster,Stars,Providers,Details,watchUrl,external} from './details'
import type {Movie,Info,Saved} from './types'
import '@fontsource/patrick-hand/latin-400.css'
import './style.css'

declare const DEMO:boolean
const storage=globalThis.chrome?.storage
type Start={selection?:string,saved?:Saved[]}
async function startup():Promise<Start>{
  if(!storage) return {saved:JSON.parse(window.localStorage.getItem('saved')||'[]')}
  const {saved}=await storage.local.get('saved') as Start
  await storage.local.remove('last')
  const {pendingSearch}=await storage.session.get('pendingSearch')
  if(typeof pendingSearch==='string' && pendingSearch){
    await storage.session.remove('pendingSearch')
    return {selection:pendingSearch,saved}
  }
  return {saved}
}

function App({selection,saved=[]}:Start){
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
    const ok=await persist([{...entry,watched:target},...library.filter(item=>item.movie.id!==entry.movie.id)])
    if(ok) setWatchedTab(target)
  }
  function stars(entry:Saved){
    return <Stars entry={entry} rate={rating=>persist(library.map(item=>{
      if(item!==entry) return item
      const updated={...item}
      if(rating) updated.rating=rating
      else delete updated.rating
      return updated
    }))}/>
  }
  const autoSearch=useRef(!!selection)
  const [query,setQuery]=useState(selection||'')
  const [movies,setMovies]=useState<Movie[]>([])
  const [active,setActive]=useState(0)
  const [movie,setMovie]=useState<Movie|null>(null)
  const current=library.find(item=>item.movie.id===movie?.id)
  const [info,setInfo]=useState<Info|null>(null)
  const [message,setMessage]=useState('')
  const input=useRef<HTMLInputElement>(null)
  useEffect(()=>{
    if(!movie || !info?.groups || info.watchError) return
    const entry=library.find(item=>item.movie.id===movie.id)
    if(!entry) return
    const fresh={groups:info.groups,logos:info.logos,link:info.link}
    if(JSON.stringify(entry.info)!==JSON.stringify(fresh)){
      void persist(library.map(item=>item===entry?{...entry,movie,info:fresh}:item))
    }
  },[movie,info,library])
  function change(value:string,selected:Movie|null=null){
    setShowList(false)
    autoSearch.current=false
    setQuery(value);setMovie(selected?{...selected}:null);setInfo(null);setMovies([]);setActive(0);setMessage('')
  }
  useEffect(()=>{
    const q=query.trim()
    if(!movie && q.length<2 && !autoSearch.current) return
    const controller=new AbortController()
    const signal=controller.signal
    const timer=setTimeout(async()=>{
      setMessage(movie?'Finding watch options…':'Searching…')
      try{
        if(movie){
          const result=DEMO?sample[movie.id]||{}:await get('movie/'+movie.id+'?v=3',signal)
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
  },[query,movie])
  return <main>
    <h1>Search your fav <span>movieee!</span></h1>
    <div className="search flex items-center gap-3">
      <FiSearch size={20} aria-hidden/>
      <input autoFocus ref={input} className="min-w-0 flex-1" placeholder="Search a movie…" aria-label="Search a movie" maxLength={100}
        role="combobox" aria-expanded={!showList && !!movies.length} aria-controls="choices" aria-activedescendant={!showList && movies.length?'m'+active:undefined}
        value={query} onChange={e=>change(e.target.value)} onKeyDown={e=>{
          if(showList){
            if(e.key==='Escape') setShowList(false)
            return
          }
          if(e.key==='Escape') change('')
          if(!movies.length) return
          if(e.key==='Enter') change(movies[active].title,movies[active])
          if(['ArrowDown','ArrowUp'].includes(e.key)){
            e.preventDefault()
            setActive((active+(e.key==='ArrowDown'?1:-1)+movies.length)%movies.length)
          }
        }}/>
      {query && <button aria-label="Clear" onClick={()=>{change('');input.current?.focus()}}><FiX aria-hidden/></button>}
      <button className="library" aria-label="Movie library" title="Watch Later & Watched" aria-expanded={showList}
        onClick={()=>{setNotice('');setShowList(!showList)}}><FiBookmark aria-hidden/>{library.length>0 && <small>{library.length}</small>}</button>
      <button className="help" aria-label="How to use" aria-describedby="tips"><FiInfo aria-hidden/></button>
    </div>
    <div id="tips" role="tooltip">
      <strong>Find a movie</strong> Type a title or Right-click selected text on a page and search from browser.<br/>
      <strong>Watch in India</strong> Check ratings and trailers. Click a platform to search it or see TMDB watch options.<br/>
      <strong>Library</strong> Open the bookmark to see Watch Later and Watched. Click the same star to clear a rating. Export saves both lists and ratings. Import adds new movies and keeps existing entries.
    </div>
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
          {names.length?<Providers movie={m} info={d} names={names}/>:
            <a className="more" {...external} href={watchUrl(m,d)}>View watch options</a>}
        </section>
      })}
    </div>:<>
    {DEMO && <small>Sample data · Try “Interstelar”</small>}
    <div role="status">{message}</div>
    <div id="choices" role="listbox">{movies.map((m,i)=>
      <button key={m.id} role="option" id={'m'+i} aria-selected={active===i} onMouseEnter={()=>setActive(i)}
        onClick={()=>change(m.title,m)}><Poster path={m.poster}/><span className="truncate">{m.title}</span> <small>{m.year}</small></button>)}</div>
    {movie && info && <Details movie={movie} info={info}>
      {!current?.watched && <button className="save" aria-pressed={!!current}
        title={current?'Remove from Watch Later':'Save to Watch Later'}
        onClick={()=>{if(current) remove(movie.id)
          else {setWatchedTab(false);void persist([{movie,info:{groups:info.groups,logos:info.logos,link:info.link}},...library])}}}>
        {current?<FiCheck/>:<FiBookmark/>}{current?'Saved':'Watch Later'}
      </button>}
      <button className="move" aria-pressed={!!current?.watched}
        title={current?.watched?'Move back to Watch Later':'Mark watched'}
        onClick={()=>move(current||{movie,info:{groups:info.groups,logos:info.logos,link:info.link}})}>
        <FiCheck/>{current?.watched?'Watched':'Mark watched'}
      </button>
      {current?.watched && stars(current)}
    </Details>}
    </>}
  </main>
}
startup().catch(()=>({})).then(props=>createRoot(document.getElementById('root')!).render(<App {...props}/>))


