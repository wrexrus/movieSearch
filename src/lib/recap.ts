import type {Saved,Info} from '../types'

export function calendarDay(date=new Date()){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}

export function savedInfo(data:Info,previous:Saved['info']={}):Saved['info']{
  const merged={...previous}
  if(!data.watchError&&data.groups)Object.assign(merged,{groups:data.groups,logos:data.logos,link:data.link})
  if(data.runtime)merged.runtime=data.runtime
  if(data.genres)merged.genres=data.genres
  if(data.directors)merged.directors=data.directors
  return merged
}

function ranking(counts:Map<string,number>){
  return [...counts].sort(([a,x],[b,y])=>y-x||a.localeCompare(b))
}

export function summarize(items:Saved[],period:string){
  const films=items.filter(e=>e.watched&&(!period||e.watchedOn?.startsWith(period)))
  const rated=films.filter(e=>e.rating).sort((a,b)=>b.rating!-a.rating!)
  const mean=rated.length?(rated.reduce((n,e)=>n+e.rating!,0)/rated.length).toFixed(1):''
  const genres=new Map<string,number>(),points=new Map<string,number>(),directors=new Map<string,number>()
  let minutes=0,timed=0,weight=0,tagged=0
  for(const {info,rating} of films){
    if(info.runtime){minutes+=info.runtime;timed++}
    const value=rating||3
    if(info.genres?.length){weight+=value;tagged++}
    for(const name of new Set(info.genres)){
      genres.set(name,(genres.get(name)||0)+1)
      points.set(name,(points.get(name)||0)+value)
    }
    for(const name of new Set(info.directors))directors.set(name,(directors.get(name)||0)+1)
  }
  const dna=ranking(points).slice(0,5).map(([name,value])=>({name,percent:Math.round(100*value/weight)}))
  const director=ranking(directors)[0]
  const genre=ranking(genres)[0]
  const duration=minutes?Math.floor(minutes/60)+'h '+minutes%60+'m':'—'
  const label=period.length===7?new Date(period+'-01T12:00:00').toLocaleDateString('en',{month:'long',year:'numeric'}):period||'All time'
  return {count:films.length,mean,minutes,timed,tagged,duration,dna,director,genre,label,top:rated.slice(0,3),rated:rated.length}
}

export type Recap=ReturnType<typeof summarize>
export function highlights(s:Recap){
  return [
    ['Movies watched',String(s.count)],
    [s.timed===s.count?'Total runtime':'Runtime · '+s.timed+' of '+s.count,s.duration],
    ['Average rating',s.mean?s.mean+' / 5':'—'],
    ['Most watched genre',s.genre?.[0]||'—'],
    ['Most watched director',s.director?.[0]||'—']
  ]
}

export async function recapCard(s:Recap){
  const canvas=document.createElement('canvas')
  canvas.width=1080;canvas.height=1350
  const c=canvas.getContext('2d')!
  c.fillStyle='#fff8e6';c.fillRect(0,0,1080,1350)
  c.fillStyle='#ffda74';c.fillRect(0,0,1080,340)
  function text(value:string,x:number,y:number,size:number,color='#24211c',width=900){
    c.font='bold '+size+'px system-ui,sans-serif'
    c.fillStyle=color;c.fillText(value,x,y,width)
  }
  text('MOVIEEE     /     '+s.label.toUpperCase(),80,105,36)
  text('Movie Wrapped',74,245,109)
  for(let i=0;i<12;i++){
    c.beginPath();c.arc(45+90*i,340,13,0,Math.PI*2);c.fill()
  }
  highlights(s).forEach(([label,value],i)=>{
    text(label,80,460+103*i,32,'#615746',400)
    c.textAlign='right';text(value,1000,460+103*i,44,'#24211c',490);c.textAlign='left'
  })
  c.fillStyle='#184c39';c.fillRect(0,956,1080,394)
  text(s.top.length?'MY TOP RATINGS':'MY WATCHLIST',80,1035,32,'#ffda74')
  s.top.forEach(({movie,rating},i)=>text(movie.title+'   ·   '+rating+'/5',80,1115+i*76,47,'#fff8e6'))
  if(!s.top.length)text(s.count+(s.count===1?' film':' films')+'  ·  '+s.label,80,1160,56,'#fff8e6')
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject()))
  return new File([blob],'Movieee-Wrapped.png',{type:'image/png'})
}
