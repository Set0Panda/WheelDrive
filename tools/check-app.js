// Is everything the game needs kept for offline play? On the game page's console:
//   await import('/tools/check-app.js'); await checkApp()
// Pass the list of files on disk to find any missing from sw.js.
window.checkApp = async (disk = []) => {
  await navigator.serviceWorker.ready; const c = await caches.open((await caches.keys()).find((k) => k.startsWith('wheeldrive-'))), kept = (await c.keys()).map((r) => new URL(r.url).pathname.slice(1));
  const used = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && !u.pathname.startsWith('/tools/')).map((u) => u.pathname.slice(1));
  return { controlled: !!navigator.serviceWorker.controller, kept: kept.length, missing: [...new Set([...used, ...disk])].filter((f) => !kept.includes(f)) };
};
