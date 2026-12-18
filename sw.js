// 主畫面 App 的背景程式：只做一件事——沒有網路時，打開頁面改顯示離線提示頁。
// 不快取任何資料或頁面內容（落點資料每年更新，不能讓人看到舊的），其他請求完全不經手。
// 用資料夾形式的網址：Cloudflare 會把 /offline.html 轉址到 /offline，而瀏覽器不接受轉址過的回應當作頁面
const OFFLINE = "/placementtw-brand-demo/offline/";
const CACHE = "ptw-offline-v2";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(OFFLINE, { cache: "reload" }))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE).then((r) => (r && r.redirected ? new Response(r.body, r) : r))));
});
