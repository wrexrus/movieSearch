const menu='find-movie'
chrome.runtime.onInstalled.addListener(()=>{
  chrome.contextMenus.create({id:menu,title:'Search your fav movieee!',contexts:['selection']})
})

// A window-wide panel keeps the same document when a link opens a new tab.
chrome.action.onClicked.addListener(tab=>chrome.sidePanel.open({windowId:tab.windowId}))

chrome.contextMenus.onClicked.addListener(async ({menuItemId,selectionText},tab)=>{
  if(menuItemId!==menu||!tab)return
  const query=selectionText?.trim().replace(/\s+/g,' ').slice(0,100)
  if(!query)return
  // Open synchronously while Chrome still recognises the menu gesture.
  const opening=chrome.sidePanel.open({windowId:tab.windowId})
  await Promise.all([opening,chrome.storage.session.set({['pendingSearch:'+tab.windowId]:query})])
})
