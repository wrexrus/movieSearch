// Only construct URLs on known hosts. A provider name from TMDB is display data.
const searches:[RegExp,string][]=[
  [/^Netflix\b/i,'https://www.netflix.com/search?q='],
  [/^(Amazon (Prime Video|Video)|Prime Video)\b/i,'https://www.primevideo.com/search?phrase='],
  [/^(JioHotstar|Hotstar|Disney\+ Hotstar)$/i,'https://www.hotstar.com/in/explore?search_query='],
  [/^Apple TV/i,'https://tv.apple.com/in/search?term='],
  [/^YouTube\b/i,'https://www.youtube.com/results?search_query='],
  [/^Sony ?LIV$/i,'https://www.sonyliv.com/search?searchTerm='],
  [/^ZEE5$/i,'https://www.zee5.com/search?q=']
]

export function providerSearch(name:string,title:string){
  const base=searches.find(([pattern])=>pattern.test(name))?.[1]
  return base && base+encodeURIComponent(title)
}
