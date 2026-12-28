import {invites} from './rooms.mjs'
export {DailyBudget} from './budget.mjs'
import {assistant} from './assistant.mjs'
const json = (data,status=200) => Response.json(data,{status})

async function read(url,headers) {
  const response = await fetch(url,{headers,signal:AbortSignal.timeout(6000)})
  if (!response.ok) throw Error('Upstream failed')
  return response.json()
}

function endpoint(request){
  const url=new URL(request.url)
  const search=url.pathname==='/api/search'
  if(!search && !/^\/api\/(?:movie|facts)\/[1-9]\d{0,9}$/.test(url.pathname)) return json({},404)
  const q=url.searchParams.get('q')?.trim()
  if(search && (!q || q.length>100 || /[\x00-\x1f]/.test(q))) return json({error:'Invalid title'},400)
  // Discard arbitrary parameters so equivalent requests share one cache entry.
  url.search=''
  if(search) url.searchParams.set('q',q)
  return url
}

async function resolve(url,env) {
  const tmdb = path => read('https://api.themoviedb.org/3'+path,{
    Authorization:'Bearer '+env.TMDB_TOKEN
  })
  if(url.pathname==='/api/search'){
    const data=await tmdb('/search/movie?include_adult=false&query='+encodeURIComponent(url.searchParams.get('q')))
    return json(data.results.map(({id,title,release_date,original_title,vote_count,poster_path})=>({
      poster:poster_path || null,
      id,title,year:release_date?.slice(0,4)||'',original:original_title,votes:vote_count
    })))
  }
  const id=url.pathname.split('/').pop()

  const facts=m=>({runtime:m.runtime||undefined,genres:m.genres?.map(g=>g.name)||[],
    directors:[...new Set((m.credits?.crew||[]).filter(c=>c.job==='Director').map(c=>c.name).filter(Boolean))]})
  if(url.pathname.startsWith('/api/facts/'))return json(facts(await tmdb('/movie/'+id+'?append_to_response=credits')))
  const ratings=async(imdb)=>{
    if(!imdb || !env.OMDB_KEY) return {imdb,ratingsError:!env.OMDB_KEY}
    try {
      const data=await read('https://www.omdbapi.com/?'+new URLSearchParams({i:imdb,apikey:env.OMDB_KEY}))
      if(data.Response==='False') throw Error()
      return {imdb,score:Number(data.imdbRating)||null,
        rt:data.Ratings?.find(r=>r.Source==='Rotten Tomatoes')?.Value}
    } catch {return {imdb,ratingsError:true}}
  }
  const availability=async()=>{
    const {results}=await tmdb('/movie/'+id+'/watch/providers')
    const india=results.IN||{}
    const groups={}
    const logos={}
    for(const key of ['flatrate','free','ads','rent','buy']){
      const names=india[key]?.map(p=>p.provider_name)
      for(const provider of india[key]||[]){
        if(provider.logo_path) logos[provider.provider_name]=provider.logo_path
      }
      if(names?.length) groups[key]=[...new Set(names)]
    }
    return {groups,logos,link:india.link}
  }
  const details=async()=>{
    const movie=await tmdb('/movie/'+id+'?append_to_response=videos,reviews,credits')
    // Sample the first page only. Exclude unrated reviews and repeat authors.
    const scores=new Map()
    for(const review of movie.reviews?.results||[]){
      const rating=review.author_details?.rating
      const author=review.author_details?.username||review.author
      if(author && !scores.has(author) && review.content?.trim() &&
          Number.isFinite(rating) && rating>=0 && rating<=10) scores.set(author,rating)
    }
    const reviewers=scores.size
    const reviewScore=reviewers>=3?
      Math.round([...scores.values()].reduce((a,b)=>a+b,0)*10/reviewers)/10:undefined
    const trailers=(movie.videos?.results||[]).filter(v=>
      v.site==='YouTube' && v.type==='Trailer' && /^[\w-]{11}$/.test(v.key))
    const trailer=trailers.find(v=>v.official) || trailers[0]
    return {tmdbScore:movie.vote_average,reviewScore,reviewers,...facts(movie),
      trailer:trailer?.key,...await ratings(movie.imdb_id)}
  }
  const [scores,watch]=await Promise.all([
    details().catch(()=>({ratingsError:true})),
    availability().catch(()=>({watchError:true}))
  ])
  return json({...scores,...watch})
}

export default {
  async fetch(request,env,ctx){
    if(new URL(request.url).pathname==='/api/invite') return invites(request,env)
    if(new URL(request.url).pathname==='/api/ai') return assistant(request,env)
    if(request.method!=='GET') return json({},405)
    const url=endpoint(request)
    if(url instanceof Response) return url
    if(!env.TMDB_TOKEN) return json({error:'Movie service unavailable.'},503)
    try{
      const cache=globalThis.caches?.default
      const key=new Request(url.href+(url.search?'':'?schema=6'))
      const hit=await cache?.match(key)
      if(hit) return hit
      const limiter=url.pathname.startsWith('/api/movie/')?env.DETAIL_LIMIT:env.SEARCH_LIMIT
      if(limiter){
        const result=await limiter.limit({key:request.headers.get('CF-Connecting-IP')||'local'})
        if(!result.success) return json({error:'Too many requests. Try again in a minute.'},429)
      }
      const response=await resolve(url,env)
      if(response.ok){
        const data=await response.clone().json()
        if(!data.watchError && !data.ratingsError){
          response.headers.set('Cache-Control','public, max-age='+(Array.isArray(data)?3600:21600))
          if(cache) ctx.waitUntil(cache.put(key,response.clone()))
        }
      }
      return response
    }catch{return json({error:'Movie service unavailable. Try again shortly.'},502)}
  }
}

