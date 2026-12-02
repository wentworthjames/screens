/* WJ Screens: stands in for claude.ai so the Hub runs as a normal web page.
   Data comes from data.enc (encrypted with this month's password). View-only. */
(()=>{
const LS={get:k=>{try{return localStorage.getItem(k)}catch(_){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(_){}},del:k=>{try{localStorage.removeItem(k)}catch(_){}}};
if(location.hash==="#lock"){Object.keys(localStorage).filter(k=>k.startsWith("wjs-")).forEach(LS.del);history.replaceState(null,"",location.pathname)}
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const te=new TextEncoder(),td=new TextDecoder();
async function pwKey(pw,env){const base=await crypto.subtle.importKey("raw",te.encode(pw),"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:b64(env.salt),iterations:env.iter},base,{name:"AES-GCM",length:256},false,["decrypt"])}
async function openEnv(key,env){const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64(env.iv)},key,b64(env.ct));return JSON.parse(td.decode(pt))}
const norm=s=>(s||"").trim().toLowerCase().replace(/\s+/g,"-");

/* ---- password gate ---- */
const css=`#wjsGate{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;background:radial-gradient(1200px 700px at 30% 20%,#0b2a52,#040c19 70%);font-family:"Inter Tight",system-ui,sans-serif;color:#fff}
#wjsGate.on{display:flex}#wjsGate form{width:min(92vw,460px);text-align:center}
#wjsGate h1{font-size:30px;font-weight:800;margin:0 0 6px;letter-spacing:-.01em}#wjsGate p{color:#b4becc;margin:0 0 26px;font-size:16px;line-height:1.5}
#wjsGate input{width:100%;box-sizing:border-box;font:inherit;font-size:20px;padding:16px 18px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#fff;text-align:center;outline:none}
#wjsGate input:focus{border-color:#0076c0;box-shadow:0 0 0 3px rgba(0,118,192,.35)}
#wjsGate button{margin-top:14px;width:100%;font:inherit;font-size:18px;font-weight:700;padding:15px;border:0;border-radius:12px;background:#0076c0;color:#fff;cursor:pointer}
#wjsGate button:disabled{opacity:.6}#wjsGate .err{min-height:22px;margin-top:14px;color:#ff8a8a;font-size:15px}
#wjsGate .lk{width:44px;height:44px;margin:0 auto 18px;border-radius:50%;border:2px solid #0076c0;display:grid;place-items:center}
#bA,#adm{display:none!important}`;
const st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
const gate=document.createElement("div");gate.id="wjsGate";
gate.innerHTML=`<form autocomplete="off"><div class="lk"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5bb8f5" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>
<h1>Wentworth James Hub</h1><p id="wjsMsg">Enter this month's password to view the board.</p>
<input id="wjsPw" type="password" placeholder="Password" autocapitalize="none" spellcheck="false"><button id="wjsGo" type="submit">Unlock</button><div class="err" id="wjsErr"></div></form>`;
const mount=()=>document.body.appendChild(gate);document.body?mount():addEventListener("DOMContentLoaded",mount);

/* ---- state ---- */
let snap=null,body=null,assetsDone=false,lastCt="",resolveReady;const ready=new Promise(r=>resolveReady=r);
const blobs={};window.BLOB=id=>blobs[id]||"";
const docL={},colL=[],prevDoc={},prevCol={};

async function fetchEnv(){const r=await fetch("data.enc?t="+Date.now(),{cache:"no-store"});if(!r.ok)throw new Error("HTTP "+r.status);return r.json()}
async function tryOpen(env,pw){try{return await openEnv(await pwKey(pw,env),env)}catch(_){return null}}

async function loadAssets(){if(assetsDone||!body?.assetKey)return;try{
 const env=await (await fetch("assets.enc",{cache:"force-cache"})).json();
 const key=await crypto.subtle.importKey("raw",b64(body.assetKey),"AES-GCM",false,["decrypt"]);
 const files=await openEnv(key,env);Object.entries(files).forEach(([id,f])=>{blobs[id]=URL.createObjectURL(new Blob([b64(f.b64)],{type:f.type}))});assetsDone=true}catch(e){console.warn("assets",e)}}

function accept(b,env){body=b;snap=b.snap||{docs:{},cols:{}};lastCt=env.ct;
 if(b.next?.month&&b.next.password)LS.set("wjs-pw:"+b.next.month,b.next.password);
 window.WJS_BUILT=b.builtAt;emit()}

async function unlockWith(env){ // try stored passwords first
 const pw=LS.get("wjs-pw:"+env.month);if(pw){const b=await tryOpen(env,pw);if(b)return b}return null}

function showGate(msg){$m("wjsMsg").textContent=msg||"Enter this month's password to view the board.";gate.classList.add("on");setTimeout(()=>$m("wjsPw")?.focus(),50)}
const $m=id=>document.getElementById(id);
gate.addEventListener("submit",async e=>{e.preventDefault();const pw=$m("wjsPw").value.trim().toLowerCase();if(!pw)return;$m("wjsGo").disabled=true;$m("wjsErr").textContent="";
 try{const env=await fetchEnv();const b=await tryOpen(env,pw);
  if(!b){$m("wjsErr").textContent="That password isn't right. Check this month's email.";return}
  LS.set("wjs-pw:"+env.month,pw);gate.classList.remove("on");$m("wjsPw").value="";await start(b,env)}
 catch(err){$m("wjsErr").textContent="Can't reach the board right now. Check the internet connection."}
 finally{$m("wjsGo").disabled=false}});

async function start(b,env){LS.set("wjs-seen","1");accept(b,env);await loadAssets();resolveReady();
 try{if(typeof applyBrand==="function")applyBrand()}catch(_){}}

async function boot(){let env;for(let i=0;;i++){try{env=await fetchEnv();break}catch(e){await new Promise(r=>setTimeout(r,Math.min(60000,5000*(i+1))))}}
 const b=await unlockWith(env);if(b)return start(b,env);
 showGate(LS.get("wjs-seen")?"The password has changed for this month. Enter the new one to carry on.":null)}
boot();

/* refresh every 3 minutes */
setInterval(async()=>{if(!body)return;try{const env=await fetchEnv();if(env.ct===lastCt)return;
 const b=await unlockWith(env);if(b){accept(b,env);await loadAssets()}else showGate("The password has changed for this month. Enter the new one to carry on.")}catch(_){}},180000);

/* ---- database stand-in (read-only) ---- */
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const docSnap=p=>{const d=snap?.docs?.[p];return{exists:d!=null,id:p.split("/").pop(),data:()=>clone(d)}};
const ro=()=>Promise.reject(Object.assign(new Error("This screen is view-only. Make changes in the Claude version of the Hub."),{code:"read_only"}));
function colSnap(q){let a=(snap?.cols?.[q.name]||[]).slice();
 if(q.ob){const [f,dir]=q.ob;a.sort((x,y)=>{const A=x[f],B=y[f];return (A>B?1:A<B?-1:0)*(dir==="desc"?-1:1)})}
 if(q.lim)a=a.slice(0,q.lim);
 return{empty:!a.length,size:a.length,docs:a.map(o=>{const {id,...r}=o;return{id,exists:true,data:()=>clone(r)}})}}
function emit(){if(!snap)return;
 Object.keys(docL).forEach(p=>{const h=JSON.stringify(snap.docs?.[p]??null);if(prevDoc[p]===h)return;prevDoc[p]=h;docL[p].forEach(f=>{try{f(docSnap(p))}catch(e){console.error(e)}})});
 colL.forEach(q=>{const h=JSON.stringify(snap.cols?.[q.name]??[]);if(q.h===h)return;q.h=h;try{q.cb(colSnap(q))}catch(e){console.error(e)}})}
function query(name){const q={name,ob:null,lim:0};const api={
 orderBy(f,dir){q.ob=[f,dir||"asc"];return api},limit(n){q.lim=n;return api},where(){return api},
 onSnapshot(cb,err){const e={...q,cb,h:null};colL.push(e);if(snap){e.h=JSON.stringify(snap.cols?.[name]??[]);setTimeout(()=>cb(colSnap(e)),0)}return()=>{const i=colL.indexOf(e);if(i>=0)colL.splice(i,1)}},
 get(){return Promise.resolve(colSnap(q))},doc(id){return docRef(name+"/"+id)},add:ro};return api}
function docRef(p){return{id:p.split("/").pop(),path:p,
 onSnapshot(cb,err){(docL[p]=docL[p]||[]).push(cb);if(snap){prevDoc[p]=JSON.stringify(snap.docs?.[p]??null);setTimeout(()=>cb(docSnap(p)),0)}return()=>{docL[p]=docL[p].filter(x=>x!==cb)}},
 get(){return Promise.resolve(docSnap(p))},set:ro,update:ro,delete:ro}}
const db={doc:docRef,collection:query};

/* ---- voice ----
   Picks the most natural voice the browser has: Edge's "Natural" voices first,
   then Google's online voices, never the old robotic Windows ones if better exist.
   On the screen, press V to hear the next voice; the choice is remembered. */
const VKEY="wjs-voice";
const vScore=v=>{const n=v.name.toLowerCase(),l=(v.lang||"").toLowerCase();let s=0;
 if(!l.startsWith("en"))return -1;if(l==="en-gb")s+=40;
 if(/natural/.test(n))s+=100;if(/online/.test(n))s+=20;if(/google/.test(n))s+=60;
 if(/ryan/.test(n))s+=12;else if(/(sonia|thomas|libby|maisie|male)/.test(n))s+=8;
 if(/microsoft (george|hazel|susan|david|zira|mark)\b/.test(n)&&!/online|natural/.test(n))s-=50;
 if(v.localService===false)s+=5;return s};
const voices=()=>{try{return speechSynthesis.getVoices().filter(v=>vScore(v)>=0).sort((a,c)=>vScore(c)-vScore(a))}catch(_){return[]}};
const pickVoice=()=>{const all=voices(),saved=LS.get(VKEY);return all.find(v=>v.name===saved)||all[0]||null};
try{speechSynthesis.onvoiceschanged=()=>{}}catch(_){}
const speakNow=(text,v,rate)=>new Promise(res=>{try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);if(v){u.voice=v;u.lang=v.lang}else u.lang="en-GB";u.rate=rate||1;u.pitch=1;
 u.onend=res;u.onerror=res;speechSynthesis.speak(u);setTimeout(res,20000)}catch(_){res()}});
const tts={speak:(text,o)=>speakNow(Array.isArray(text)?text.filter(Boolean).join(", "):text,pickVoice(),o&&o.rate)};
function vToast(t){let el=document.getElementById("wjsVt");if(!el){el=document.createElement("div");el.id="wjsVt";el.style.cssText="position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:2147483001;background:rgba(4,12,25,.92);border:1px solid #0076c0;color:#fff;font:600 20px 'Inter Tight',system-ui,sans-serif;padding:14px 22px;border-radius:12px;transition:opacity .4s";document.body.appendChild(el)}
 el.textContent=t;el.style.opacity=1;clearTimeout(el._t);el._t=setTimeout(()=>el.style.opacity=0,5000)}
addEventListener("keydown",e=>{if(e.key!=="v"&&e.key!=="V")return;if(/input|textarea|select/i.test(e.target.tagName))return;
 const all=voices();if(!all.length){vToast("No voices found on this browser");return}
 const cur=pickVoice(),i=all.findIndex(v=>v.name===cur?.name),now=Date.now(),nx=(now-(window._wjsV||0)<15000)?all[(i+1)%all.length]:(cur||all[0]);window._wjsV=now;LS.set(VKEY,nx.name);
 vToast("Voice "+(all.indexOf(nx)+1)+" of "+all.length+": "+nx.name.replace(/ - English.*$/,"").replace(/^Microsoft /,"")+"  (press V again for the next one)");
 speakNow("Ladies and gentlemen, Danny Thomas, perm placement, worth five thousand pounds.",nx,1)},true);


/* ---- self-update: when a new version of the page is published, reload overnight (22:00-05:00) ---- */
(()=>{let base=null;const chk=async()=>{try{const r=await fetch("version.json?t="+Date.now(),{cache:"no-store"});if(!r.ok)return;const v=(await r.json()).v;
 if(base==null){base=v;return}if(v!==base){const h=new Date().getHours();if(h>=22||h<5||location.hash==="#update")location.reload()}}catch(_){}};chk();setInterval(chk,600000)})();
window.claude={use:async n=>{if(n==="db"){await ready;return db}if(n==="tts")return tts;return null}};
})();
