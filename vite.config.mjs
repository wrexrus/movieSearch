import {defineConfig,loadEnv} from 'vite'
import tailwind from '@tailwindcss/vite'

export default defineConfig(({mode})=>{
  const demo=mode==='demo'
  const beta=mode==='beta'
  const config=loadEnv(mode,process.cwd())
  if(beta && !config.VITE_API_URL?.startsWith('https://')) throw Error('Beta requires a deployed HTTPS VITE_API_URL')
  const api=new URL(loadEnv(mode,process.cwd()).VITE_API_URL || 'http://127.0.0.1:8787')
  if(api.protocol!=='https:' && api.hostname!=='127.0.0.1') throw Error('Use HTTPS for deployment')
  const icons=Object.fromEntries([16,32,48,128].map(size=>[size,'icon'+size+'.png']))
  return {
    define:{API:JSON.stringify(api.origin), DEMO:demo, BETA:beta},
    build:{outDir:demo?'demo':beta?'beta':'dist'},
    server:{proxy:{'/api':api.origin}},
    plugins:[tailwind(),{
      name:'extension-manifest',
      generateBundle(){
        this.emitFile({type:'asset',fileName:'manifest.json',source:JSON.stringify({
          manifest_version:3,name:'Search your fav movieee!'+(beta?' Beta':''),version:'0.4.0',icons,
          permissions:['contextMenus','storage'],
          background:{service_worker:'background.js'},
          action:{default_popup:'index.html',default_icon:icons},
          host_permissions:demo?[]:[api.origin+'/*']
        },null,2)})
      }
    }]
  }
})
