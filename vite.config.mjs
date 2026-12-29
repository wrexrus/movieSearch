import {defineConfig,loadEnv} from 'vite'
import tailwind from '@tailwindcss/vite'
import {readFileSync,readdirSync,copyFileSync,writeFileSync} from 'node:fs'

const version='0.9.1'
export default defineConfig(({mode})=>{
  const demo=mode==='fixtures'
  const web=mode==='pwa'
  const beta=mode==='beta'
  const config=loadEnv(mode,process.cwd())
  if(beta && !config.VITE_API_URL?.startsWith('https://')) throw Error('Beta requires a deployed HTTPS VITE_API_URL')
  const local=mode==='development'
  const api=new URL(local?'http://127.0.0.1:8787':config.VITE_API_URL || 'https://search-movieee.searchmovie.workers.dev')
  if(!local && (api.protocol!=='https:' || ['127.0.0.1','localhost','[::1]'].includes(api.hostname))) throw Error('Use a deployed HTTPS Worker or run npm run build:local')
  const icons=Object.fromEntries([16,32,48,128].map(size=>[size,'icon'+size+'.png']))
  return {
    publicDir:web?'pwa':'public',
    define:{APP_VERSION:JSON.stringify(version),API:JSON.stringify(api.origin), DEMO:demo, BETA:beta, WEB:web},
    build:{outDir:web?'web-dist':demo?'test-popup':beta?'beta':local?'dist-local':'dist'},
    server:{proxy:{'/api':api.origin}},
    plugins:[tailwind(),web?{
      name:'mobile',
      transformIndexHtml(html){return html.replace('</head>','<meta name="referrer" content="no-referrer"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#fffdf8"></head>')},
      writeBundle(){
        for(const f of ['tmdb.svg','privacy.html','Patrick-Hand-LICENSE.txt']) copyFileSync('public/'+f,'web-dist/'+f)
        copyFileSync('web-dist/index.html','web-dist/update.html')
        const files=readdirSync('web-dist',{recursive:true}).filter(f=>!['assets','update.html','index.html','sw.js'].includes(f)).map(f=>'/'+f.replaceAll('\\','/'))
        writeFileSync('web-dist/sw.js','const files='+JSON.stringify(['/',...files])+';\n'+
          'const version="movieee-'+Date.now()+'";\n'+
          'const appVersion='+JSON.stringify(version)+';\n'+readFileSync('src/sw.js','utf8'))
      }
    }:{
      name:'extension-manifest',
      generateBundle(){
        this.emitFile({type:'asset',fileName:'manifest.json',source:JSON.stringify({
          manifest_version:3,name:'Search your fav movieee!'+(beta?' Beta':demo?' Offline test':local?' Local':''),version,icons,
          minimum_chrome_version:'116',
          permissions:['contextMenus','storage','sidePanel'],
          side_panel:{default_path:'index.html'},
          background:{service_worker:'background.js'},
          action:{default_title:'Open Movieee in the side panel',default_icon:icons},
          host_permissions:demo?[]:[api.origin+'/*']
        },null,2)})
      }
    }]
  }
})

