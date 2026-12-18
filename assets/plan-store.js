// 「我的志願」收藏清單：只存在這個瀏覽器的 localStorage（不會傳到伺服器）。
// 落點工具頁負責加入／移除，/plan/ 頁負責顯示與分析；兩邊共用這個檔案。
(function(){
"use strict";
const KEY = "ptw_plan_v1", MAX = 30;
let mem = [];                       // 瀏覽器不讓存（無痕模式等）時，至少這個分頁內還能用
const subs = [];
function read(){
  try{
    const s = localStorage.getItem(KEY);
    if(s){ const a = JSON.parse(s); if(Array.isArray(a)) return mem = a.filter(x=>x && typeof x.id==="string" && typeof x.c==="string"); }
  }catch(e){}
  return mem.slice();
}
function write(a){
  mem = a.slice();
  let saved = true;
  try{ localStorage.setItem(KEY, JSON.stringify(a)); }catch(e){ saved = false; }
  subs.forEach(f=>{ try{ f(); }catch(e){} });
  return saved;
}
// item = {c:校系代碼, i:樂器（音樂組才有）, s:學校, n:校系名稱, k:類別}
function idOf(it){ return it.c + (it.i ? "|" + it.i : ""); }
const PlanStore = {
  MAX,
  list: read,
  count: ()=>read().length,
  has: id => read().some(x=>x.id===id),
  idOf,
  add(it){
    const a = read(), id = idOf(it);
    if(a.some(x=>x.id===id)) return {ok:true, saved:true};
    if(a.length >= MAX) return {ok:false, reason:"max"};
    a.push({id, c:String(it.c), i:it.i||"", s:String(it.s||""), n:String(it.n||""), k:String(it.k||"")});
    return {ok:true, saved:write(a)};
  },
  remove(id){ return write(read().filter(x=>x.id!==id)); },
  toggle(it){ const id = idOf(it); if(PlanStore.has(id)){ PlanStore.remove(id); return {ok:true, now:false}; } const r = PlanStore.add(it); return {ok:r.ok, now:r.ok, reason:r.reason, saved:r.saved}; },
  move(id, dir){
    const a = read(), i = a.findIndex(x=>x.id===id), j = i + dir;
    if(i < 0 || j < 0 || j >= a.length) return;
    const t = a[i]; a[i] = a[j]; a[j] = t; write(a);
  },
  clear(){ return write([]); },
  onChange(f){ subs.push(f); },
};
window.addEventListener("storage", e=>{ if(e.key === KEY){ read(); subs.forEach(f=>{ try{ f(); }catch(x){} }); } });
window.PlanStore = PlanStore;
})();
