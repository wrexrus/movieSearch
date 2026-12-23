const menu='find-movie'
chrome.runtime.onInstalled.addListener(()=>{
  chrome.contextMenus.create({id:menu,title:'Search your fav movieee!',contexts:['selection']})
})

chrome.contextMenus.onClicked.addListener(async ({menuItemId,selectionText},tab)=>{
  if(menuItemId!==menu) return
  const query=selectionText?.trim().replace(/\s+/g,' ').slice(0,100)
  if(!query) return
  await chrome.storage.session.set({pendingSearch:query})
  try{
    await chrome.action.openPopup({windowId:tab.windowId})
  }catch{
    await chrome.tabs.create({url:chrome.runtime.getURL('index.html')})
  }
})
