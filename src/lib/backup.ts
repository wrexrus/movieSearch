import type {Saved} from '../types'

const format='movieee-library'
export function exportLibrary(saved:Saved[]){
  const json=JSON.stringify({format,version:1,saved})
  const url=URL.createObjectURL(new Blob([json],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download='movieee-library-'+new Date().toISOString().slice(0,10)+'.json'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),30000)
}

function check(valid:unknown):asserts valid{
  if(!valid) throw Error('Invalid backup')
}
function record(value:unknown):value is Record<string,unknown>{
  return !!value && typeof value==='object' && !Array.isArray(value)
}
function image(value:unknown){
  return typeof value==='string' && /^\/[\w.-]+\.(jpg|png|webp)$/i.test(value)
}

// Reconstruct only fields the popup uses. Never import arbitrary storage keys.
function readEntry(value:unknown):Saved{
  check(record(value) && record(value.movie) && record(value.info))
  const {id,title,year,poster}=value.movie
  const {watched,rating,note}=value
  check(note===undefined || (typeof note==='string' && note.length<=160))
  check(typeof id==='number' && Number.isSafeInteger(id) && id>0 && id<1e10)
  check(typeof title==='string' && title.trim() && typeof year==='string' && /^(\d{4})?$/.test(year))
  check(poster==null || (typeof poster==='string' && image(poster)))
  check(watched===undefined || typeof watched==='boolean')
  check(rating===undefined || (typeof rating==='number' && Number.isInteger(rating) && rating>=1 && rating<=5))
  const info:Saved['info']={}
  const {groups,logos,link,runtime}=value.info
  const date=value.watchedOn
  if(date!==undefined){
    check(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
  }
  if(runtime!==undefined){check(typeof runtime==='number'&&Number.isSafeInteger(runtime)&&runtime>0);info.runtime=runtime}
  for(const key of ['genres','directors'] as const){
    const list=value.info[key]
    if(list!==undefined){check(Array.isArray(list)&&list.every(s=>typeof s==='string'&&s.trim()&&s.length<=200));info[key]=[...new Set(list)]}
  }
  if(groups!==undefined){
    check(record(groups))
    info.groups={}
    for(const [key,names] of Object.entries(groups)){
      check(['flatrate','free','ads','rent','buy'].includes(key))
      check(Array.isArray(names) && names.every(n=>typeof n==='string' && n.trim()))
      info.groups[key]=names
    }
  }
  if(logos!==undefined){
    check(record(logos))
    info.logos=Object.create(null)
    for(const [name,path] of Object.entries(logos)){
      check(typeof path==='string' && image(path))
      info.logos![name]=path
    }
  }
  if(typeof link==='string' && link.startsWith('https://www.themoviedb.org/movie/'+id)) info.link=link
  return {movie:{id,title,year,poster},info,watched:watched??false,rating,note,watchedOn:watched?date:undefined}
}

export async function importLibrary(file:File,current:Saved[]){
  check(file.size<=12*1024*1024)
  const data=JSON.parse(await file.text())
  check(data?.format===format && data.version===1 && Array.isArray(data.saved))
  const ids=new Set(current.map(entry=>entry.movie.id))
  const added:Saved[]=[]
  for(const row of data.saved){
    const entry=readEntry(row)
    if(ids.has(entry.movie.id)) continue
    ids.add(entry.movie.id)
    added.push(entry)
  }
  return {added,skipped:data.saved.length-added.length}
}

