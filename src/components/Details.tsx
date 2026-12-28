import {useState} from 'react'
import {FiArrowUpRight,FiFilm,FiPlay,FiStar} from 'react-icons/fi'
import {SiImdb,SiRottentomatoes,SiReddit} from 'react-icons/si'
import {providerSearch} from '../lib/providers'
import type {Movie,Info,Saved} from '../types'
const imageBase='https://image.tmdb.org/t/p/'
const labels:Record<string,string>={flatrate:'Subscription',free:'Free',ads:'With ads',rent:'Rent',buy:'Buy'}
export const external={target:'_blank',rel:'noopener noreferrer'}

export function Poster({path,large=false}:{path:Movie['poster'],large?:boolean}){
  const [failed,setFailed]=useState(false)
  return <span className={large?'poster cover':'poster'} aria-hidden="true">
    {path && !failed ? <img alt="" referrerPolicy="no-referrer"
      src={imageBase+(large?'w185':'w92')+path} onError={()=>setFailed(true)}/> : <FiFilm/>}
  </span>
}



export function Stars({entry,rate}:{entry:Saved,rate:(rating?:number)=>void}){
  return <div className="stars" role="group" aria-label={'Your rating for '+entry.movie.title}>
    {[1,2,3,4,5].map(n=><button key={n} aria-label={n+' out of 5'} aria-pressed={entry.rating===n}
      title={entry.rating===n?'Clear rating':n+' out of 5'} onClick={()=>rate(entry.rating===n?undefined:n)}>
      <FiStar fill={n<=(entry.rating||0)?'currentColor':'none'}/>
    </button>)}
    <small>{entry.rating?entry.rating+'/5':'Rate'}</small>
  </div>
}
export function watchUrl(m:Movie,d:Info){
  return d.link?.startsWith('https://www.themoviedb.org/')?d.link:
    'https://www.themoviedb.org/movie/'+m.id+'/watch?locale=IN'
}

export function Providers({movie,info,names}:{movie:Movie,info:Info,names:string[]}){
  return <span className="providers">{names.map(name=>{
    const url=providerSearch(name,movie.title)
    const label=url?'Search '+name+' for '+movie.title:'View '+movie.title+' watch options on TMDB'
    return <a key={name} {...external} href={url||watchUrl(movie,info)} title={label} aria-label={label+' ('+name+')'}>
      {info.logos?.[name] && <img alt="" src={imageBase+'w92'+info.logos[name]} referrerPolicy="no-referrer" onError={e=>e.currentTarget.hidden=true}/>}
      {name}</a>
  })}</span>
}

export function Details({movie:m,info:d,children}:{movie:Movie,info:Info,children:React.ReactNode}){
  const minutes=d.runtime||0
  const runtime=[minutes>=60 && Math.floor(minutes/60)+'h',minutes%60!==0 && minutes%60+'m'].filter(Boolean).join(' ')
  const meta=[runtime,d.tmdbScore?'TMDB '+d.tmdbScore.toFixed(1)+'/10':'',...(d.genres||[])].filter(Boolean).join(' · ')
  const groups=Object.entries(d.groups||{}).filter(([,names])=>names.length)
  const watch=watchUrl(m,d)
  const discussion=new URLSearchParams({q:'"'+m.title+'" '+m.year+' movie discussion'})
  return <article>
    <header>
      <Poster large path={m.poster}/>
      <div className="min-w-0">
      <h2><a {...external} href={'https://www.themoviedb.org/movie/'+m.id} title="Open movie on TMDB">{m.title} <small>{m.year} <FiArrowUpRight aria-hidden/></small></a></h2>
      {meta && <small className="metadata">{meta}</small>}
      <div className="ratings" aria-label="Ratings">
        <a {...external} href={d.imdb?'https://www.imdb.com/title/'+d.imdb+'/': 'https://www.imdb.com/find/?q='+encodeURIComponent(m.title)}>
          <SiImdb aria-hidden/>IMDb <b>{d.score?d.score+'/10':'—'}</b></a>
        <a {...external} title="Search Rotten Tomatoes" href={'https://www.rottentomatoes.com/search?search='+encodeURIComponent(m.title)}>
          <SiRottentomatoes aria-hidden/>Rotten Tomatoes <b>{d.rt||'—'}</b></a>
        {d.reviewScore!=null && <a className="review-score" {...external}
          href={'https://www.themoviedb.org/movie/'+m.id+'/reviews'}
          title="Mean of rated written reviews from the first TMDB page, one per author. Minimum 3.">
          <FiStar aria-hidden/>TMDB reviews <b>{d.reviewScore.toFixed(1)}/10</b> <small>({d.reviewers})</small>
        </a>}
      </div>
      {d.ratingsError && <small>Ratings temporarily unavailable</small>}
      <div className="actions">
      {d.trailer && <a className="more trailer" {...external} href={'https://www.youtube.com/watch?v='+d.trailer}>
        <FiPlay aria-hidden/> Watch trailer</a>}
      {children}
      </div>
      </div>
    </header>
    <section><h3>Watch now · India</h3>
      {groups.map(([key,names])=><div key={key} className="flex items-baseline">
        <small className="w-24 shrink-0">{labels[key]}</small>
        <Providers movie={m} info={d} names={names}/>
      </div>)}
      {!groups.length && <p>{d.watchError?'Availability temporarily unavailable':'No Indian providers listed'}</p>}
      <a className="more" href={watch} {...external}>View watch options <FiArrowUpRight aria-hidden/></a>
    </section>
    <nav className="community" aria-label="Explore">
      <a {...external} href={'https://www.reddit.com/search/?'+discussion} title="Find discussions on Reddit"><SiReddit aria-hidden/> Reddit</a>
      <a {...external} href={'https://www.justwatch.com/in/search?q='+encodeURIComponent(m.title)} title="Find streaming options in India">JustWatch <FiArrowUpRight aria-hidden/></a>
      <a {...external} href="https://tbcpl.lol/#cat-movies" title="Third-party directory · Movies &amp; Shows">tbcpl.lol <FiArrowUpRight aria-hidden/></a>
    </nav>
    <details><summary>Streaming data by JustWatch · Credits</summary>
      <img src="/tmdb.svg" width="84" alt="TMDB" className="my-2"/>
      Ratings via OMDb. This product uses the TMDB API but is not endorsed or certified by TMDB.
      {' '}The TMDB reviews score averages one rating per author on the first page of written reviews. It appears with at least three ratings. The count is in parentheses.
      {' '}<a className="blue" {...external} href="privacy.html">Privacy</a>
    </details>
  </article>
}



