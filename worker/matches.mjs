const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const providers={netflix:8,primevideo:119,amazonprimevideo:119,amazonprime:119,prime:119,sonyliv:237,jiohotstar:2336,hotstar:2336,zee5:232,appletvplus:350}
export const filterSchema={
  language:{type:'string'},minutes:{type:'integer'},service:{type:'string'},genre:{type:'string'}
}
export const instructions=' Extract only explicit constraints in these additional JSON fields: language (original ISO 639-1 code or empty), minutes (inclusive maximum runtime in minutes, subtract one for strictly under, 0 if none), service (subscription provider name in India or empty), genre (one TMDB genre in English or empty). Do not infer constraints from examples. Prefer films meeting all requested criteria.'

export async function matches(tmdb,films,filters){
  const {language,minutes,service,genre}=filters||{}
  const provider=service&&normalize(service)
  const results=await Promise.allSettled(films.map(async s=>{
    const title=typeof s?.title==='string'?s.title.trim().slice(0,100).replace(/\s*\(\d{4}\)$/,''):''
    const year=Number(s?.year)
    if(!title||!Number.isInteger(year)||year<1880||year>new Date().getFullYear()+1) return
    const data=await tmdb('/search/movie?include_adult=false&query='+encodeURIComponent(title)+'&primary_release_year='+year)
    const m=data.results.find(m=>!m.adult&&[m.title,m.original_title].some(t=>t&&normalize(t)===normalize(title)))
    if(!m||language&&m.original_language!==language.toLowerCase()) return
    const facts=[]
    if(minutes>0||provider||genre){
      const details=await tmdb('/movie/'+m.id+'?append_to_response=watch/providers')
      if(genre&&!details.genres?.some(g=>normalize(g.name)===normalize(genre))) return
      if(minutes>0&&(!details.runtime||details.runtime>minutes)) return
      if(details.runtime) facts.push(details.runtime+' min')
      if(provider){
        const listings=details['watch/providers']?.results?.IN?.flatrate||[]
        const match=listings.find(p=>normalize(p.provider_name)===provider||providers[provider]&&p.provider_id===providers[provider])
        if(!match) return
        facts.push(match.provider_name)
      }
    }
    const reason=typeof s.reason==='string'?s.reason.slice(0,200):''
    return {id:m.id,title:m.title,year:m.release_date?.slice(0,4)||'',poster:m.poster_path,reason:[...facts,reason].filter(Boolean).join(' · ')}
  }))
  const found=results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[])
  if(!found.length&&results.some(r=>r.status==='rejected')) throw Error('TMDB unavailable')
  return [...new Map(found.map(m=>[m.id,m])).values()]
}
