import Fuse from 'fuse.js'
import {examples} from '../fixtures'
import type {Movie} from '../types'
declare const API:string, DEMO:boolean
export async function get(path:string,signal:AbortSignal){
  const response=await fetch((location.protocol==='chrome-extension:'?API:'')+'/api/'+path,{signal})
  const data=await response.json()
  if(!response.ok) throw Error(data.error)
  return data
}

const recent=new Map<number,Movie>()
export async function search(q:string, signal:AbortSignal){
  const lookup=(s:string):Promise<Movie[]>=>get('search?v=3&q='+encodeURIComponent(s),signal)
  const hits=DEMO?[]:await lookup(q)
  // A misspelling can itself be a real, obscure title.
  const broaden=!DEMO && hits.length<5 && q.length>=4 && !hits.some(m=>
    m.title.toLowerCase()===q.toLowerCase() && (m.votes??0)>100)
  const fallback=broaden?await lookup(q.slice(0,Math.min(8,Math.ceil(q.length*.7)))).catch(()=>[]):[]
  const candidates=DEMO?examples:[...hits,...fallback,...recent.values()]
  const ranked=new Fuse(candidates,{keys:['title','original'],threshold:.38,ignoreLocation:true,includeScore:true})
    .search(q).map(({item,score})=>({
      item, cost:(score??1)-(broaden?Math.min(.14,Math.log10(1+(item.votes??0))*.035):0)
    })).sort((a,b)=>a.cost-b.cost).map(r=>r.item)
  const results=[...new Map([...ranked,...hits].map(m=>[m.id,m])).values()].slice(0,5)
  for(const m of results) recent.set(m.id,m)
  return results
}


