{
const REPO = "MightyB79/hitstrahl-susu-edition", FILE = "songs.json", API = `https://api.github.com/repos/${REPO}/contents/${FILE}`;
const $ = s => document.getElementById(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store = { get(k){try{return localStorage.getItem(k)||""}catch{return ""}}, set(k,v){try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch{}} };
let songs = [], sha = null, dirty = false;
// anonyme GitHub-Adresse für Commits, damit keine private E-Mail im öffentlichen Repo landet
const ANON = { name: "MightyB79", email: "245556126+MightyB79@users.noreply.github.com" };

const ytId = s => { s = (s||"").trim(); if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/); return m ? m[1] : null; };
const amId = s => { s = String(s||"").trim(); if (/^\d{5,}$/.test(s)) return +s;
  const m = s.match(/[?&]i=(\d+)/) || s.match(/\/song\/(?:[^/]+\/)?(\d+)/); return m ? +m[1] : null; };
const amUrl = id => id ? `https://music.apple.com/de/song/${id}` : "";
const jsonp = url => new Promise((res, rej) => {
  const cb = "cb" + Math.random().toString(36).slice(2), sc = document.createElement("script");
  const t = setTimeout(() => { delete window[cb]; sc.remove(); rej(new Error("timeout")); }, 8000);
  window[cb] = d => { clearTimeout(t); delete window[cb]; sc.remove(); res(d); };
  sc.onerror = () => { clearTimeout(t); rej(new Error("net")); };
  sc.src = url + "&callback=" + cb; document.head.appendChild(sc);
});
const ytUrl = id => id ? `https://youtu.be/${id}` : "";
const slug = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/ß/g,"ss").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40);
const b64 = str => { const b = new TextEncoder().encode(str); let s=""; b.forEach(x=>s+=String.fromCharCode(x)); return btoa(s); };
const unb64 = str => new TextDecoder().decode(Uint8Array.from(atob(str.replace(/\n/g,"")), c=>c.charCodeAt(0)));
const status = (t, cls="") => { $("st").className = "st "+cls; $("st").textContent = t; };
const hdr = () => { const t = store.get("gh-token"); return t ? { Authorization: "Bearer "+t, Accept: "application/vnd.github+json" } : { Accept: "application/vnd.github+json" }; };

const COLORS = ["#ff3d8b","#8a4dff","#12a594","#f26b1d","#c2338f","#3b6fff","#43a047"];
function renderStats(){
  const ok = songs.filter(s => s.year > 1900 && s.year < 2100);
  const ys = ok.map(s => s.year);
  const decs = new Set(ys.map(y => Math.floor(y/10)*10));
  const card = (n, t, big) => `<div class="stat${big?" big":""}"><b>${esc(n)}</b><span>${esc(t)}</span></div>`;
  $("stats").innerHTML = card(songs.length, songs.length===1?"Song im Spiel":"Songs im Spiel", true)
    + (ys.length ? card(Math.min(...ys), "ältester") + card(Math.max(...ys), "neuester") + card(decs.size, decs.size===1?"Jahrzehnt":"Jahrzehnte") : "")
    + card(songs.filter(s=>s.yt?.length).length, "mit Joker");
  // Quer-Zeitstrahl
  if (!ok.length){ $("tl").innerHTML = `<p class="hint" style="padding:0 16px">Noch keine Songs mit Jahr.</p>`; $("tl").style.height="auto"; return; }
  // jede Jahreszahl mit Songs bekommt eine Spalte; Lücken zwischen den Jahren werden zusammengeschoben
  const years = [...new Set(ys)].sort((a,b)=>a-b);
  const COL = 116, GAP = 34, PAD = 24, ROW = 42, CW = 104;
  const colX = new Map(); let cur = PAD, gaps = [];
  years.forEach((y,i) => { if (i && y - years[i-1] > 1) { gaps.push({ x: cur + GAP/2, n: y - years[i-1] - 1 }); cur += GAP; } colX.set(y, cur + COL/2); cur += COL; });
  const W = cur + PAD;
  const byYear = new Map(years.map(y => [y, ok.filter(s=>s.year===y).sort((a,b)=>a.artist.localeCompare(b.artist))]));
  const maxN = Math.max(...[...byYear.values()].map(v=>v.length));
  const nUp = Math.ceil(maxN/2), nDn = Math.floor(maxN/2);
  const axis = nUp * ROW + 12, H = axis + 30 + nDn * ROW + 4;
  let h = `<div class="axis" style="top:${axis}px"></div>`;
  gaps.forEach(g => h += `<div class="tick gap" style="left:${g.x}px;top:${axis-6}px" title="${g.n} Jahr(e) ohne Song">···</div>`);
  const idx = new Map(songs.map((s,i)=>[s,i]));
  years.forEach(y => {
    const cx = colX.get(y);
    h += `<div class="tick${y%10===0?" dec":""}" style="left:${cx}px;top:${axis+10}px">${y}</div>`;
    byYear.get(y).forEach((s,k) => {
      const up = k % 2 === 0, l = Math.floor(k/2), c = COLORS[idx.get(s) % COLORS.length];
      const ty = up ? axis - (l+1)*ROW : axis + 30 + l*ROW;
      h += `<div class="chip" style="left:${cx}px;top:${ty}px;background:${c}" title="${esc(s.artist)} – ${esc(s.title)} (${s.year})"><b>${esc(s.title)}</b>${esc(s.artist)}</div>`;
    });
  });
  $("tl").style.width = W + "px"; $("tl").style.height = H + "px"; $("tl").innerHTML = h;
}
let open = -1, q = "", sortBy = "year";

async function load(){
  status("Lade Songs …");
  try {
    const r = await fetch(API + "?t=" + Date.now(), { headers: hdr(), cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const j = await r.json(); sha = j.sha; songs = JSON.parse(unb64(j.content));
  } catch (e) {
    const r = await fetch("songs.json?t=" + Date.now()); songs = await r.json(); sha = null;
  }
  open = -1; render(); setDirty(false); status("");
}
function setDirty(v){ dirty = v; $("save").disabled = !v; $("savebar").classList.toggle("dirty", v); if (v) status("Ungespeicherte Änderungen"); }
function render(){ renderStats(); renderList(); }

function view(){
  const n = s => (s||"").toLowerCase();
  let v = songs.map((s,i)=>({s,i}));
  if (q) v = v.filter(({s}) => n(s.title+" "+s.artist+" "+s.year).includes(n(q)));
  if (sortBy==="year") v.sort((a,b)=>(a.s.year||9999)-(b.s.year||9999) || n(a.s.artist).localeCompare(n(b.s.artist)));
  if (sortBy==="artist") v.sort((a,b)=>n(a.s.artist).localeCompare(n(b.s.artist)) || (a.s.year-b.s.year));
  if (sortBy==="new") v.reverse();
  return v;
}
function editor(s,i){
  return `<div class="edit" data-i="${i}">
    <label>Titel<input data-k="title" value="${esc(s.title)}"></label>
    <label>Interpret<input data-k="artist" value="${esc(s.artist)}"></label>
    <label>Jahr<input data-k="year" inputmode="numeric" value="${esc(s.year)}"></label>
    <label>Start Joker (Sek.)<input data-k="start" inputmode="numeric" value="${esc(s.start||"")}"></label>
    <label class="wide">Apple-Music-Link (Hörprobe)<input data-k="am" value="${esc(amUrl(s.am))}" placeholder="https://music.apple.com/…"></label>
    <label class="wide">YouTube-Link (Joker)<input data-k="yt0" value="${esc(ytUrl(s.yt?.[0]))}" placeholder="https://www.youtube.com/watch?v=…"></label>
    <label class="wide">YouTube-Ersatz (optional)<input data-k="yt1" value="${esc(ytUrl(s.yt?.[1]))}"></label>
    <div class="wide ops"><button data-op="testyt">▶ Joker testen</button><button data-op="del">Song löschen</button><button class="main" data-op="close">Fertig</button></div>
    <div class="prev wide" hidden></div>
  </div>`;
}
function renderList(){
  const v = view();
  $("count").textContent = q ? `${v.length} von ${songs.length}` : `${songs.length} Songs`;
  $("list").innerHTML = v.map(({s,i}) => `
    <li class="item${open===i?" open":""}" data-i="${i}">
      <div class="line">
        <span class="yr">${esc(s.year||"?")}</span>
        <span class="nm"><b>${esc(s.title||"Neuer Song")}</b><small>${esc(s.artist||"")}</small></span>
        <span class="fl" title="Hörprobe / Joker">${s.am?'<i class="okf">Hörprobe</i>':'<i class="no">Hörprobe fehlt</i>'}${s.yt?.length?'<i class="okf">Joker</i>':''}</span>
        <button class="ic" data-op="test" aria-label="Hörprobe abspielen">▶</button>
        <button class="ic" data-op="toggle" aria-expanded="${open===i}">${open===i?"Zu":"Bearbeiten"}</button>
      </div>
      ${open===i ? editor(s,i) : ""}
    </li>`).join("") || `<li class="hint" style="padding:12px">Keine Treffer.</li>`;
}

$("list").addEventListener("input", e=>{
  const row = e.target.closest(".edit"), k = e.target.dataset.k; if (!row || !k) return;
  const s = songs[+row.dataset.i], v = e.target.value;
  if (k==="title"||k==="artist") s[k]=v;
  if (k==="year") s.year = parseInt(v,10)||"";
  if (k==="start") s.start = parseInt(v,10)||0;
  if (k==="am"){ const id = amId(v); e.target.classList.toggle("bad-in", !!v.trim() && !id); s.am = id || undefined; }
  if (k==="yt0"||k==="yt1"){
    const id = ytId(v), n = k==="yt0"?0:1; const yt = [s.yt?.[0]||null, s.yt?.[1]||null];
    e.target.classList.toggle("bad-in", !!v.trim() && !id);
    yt[n] = v.trim() ? (id || yt[n]) : null; s.yt = yt.filter(Boolean);
  }
  setDirty(true);
  if (k==="title"||k==="artist"||k==="year") { clearTimeout(window._st); window._st = setTimeout(()=>{ renderStats(); const it=row.closest(".item"); it.querySelector(".yr").textContent=s.year||"?"; it.querySelector(".nm b").textContent=s.title||"Neuer Song"; it.querySelector(".nm small").textContent=s.artist; }, 300); }
});
$("list").addEventListener("click", e=>{
  const b = e.target.closest("[data-op]"); if (!b) return;
  const i = +b.closest(".item").dataset.i, s = songs[i];
  const op = b.dataset.op;
  if (op==="toggle"||op==="close"){ open = open===i ? -1 : i; renderList(); if (open===i) b.closest("ul").querySelector(`.item[data-i="${i}"]`)?.scrollIntoView({block:"nearest"}); return; }
  if (op==="del"){
    if (b.dataset.sure){ songs.splice(i,1); open=-1; setDirty(true); render(); status("Song gelöscht – noch speichern."); }
    else { b.dataset.sure="1"; b.textContent="Wirklich löschen?"; }
    return;
  }
  if (op==="test"){
    if (!s.am){ status("Für diesen Song ist kein Apple-Music-Link eingetragen.","bad"); return; }
    if (!au.paused && au.dataset.id==String(s.am)){ au.pause(); b.textContent="▶"; return; }
    document.querySelectorAll('.ic[data-op=test]').forEach(x=>x.textContent="▶");
    jsonp(`https://itunes.apple.com/lookup?id=${s.am}&country=de`).then(d=>{
      const r = d.results?.[0]; if (!r?.previewUrl){ status("Zu diesem Apple-Link gibt es keine Hörprobe.","bad"); return; }
      au.src = r.previewUrl; au.dataset.id = s.am; au.play(); b.textContent="❚❚"; status(`Hörprobe: ${r.artistName} – ${r.trackName}`);
    }).catch(()=>status("Apple Music ist gerade nicht erreichbar.","bad"));
  }
  if (op==="testyt"){
    const p = b.closest(".edit").querySelector(".prev");
    if (!p.hidden){ p.hidden=true; p.innerHTML=""; return; }
    p.hidden=false;
    p.innerHTML = s.yt?.[0] ? `<iframe src="https://www.youtube.com/embed/${encodeURIComponent(s.yt[0])}?autoplay=1&start=${s.start||0}" allow="autoplay; encrypted-media" allowfullscreen></iframe>` : `<span class="bad">Bitte erst einen YouTube-Link eintragen.</span>`;
  }
});
$("filter").addEventListener("input", e=>{ q = e.target.value.trim(); renderList(); });
$("sort").addEventListener("change", e=>{ sortBy = e.target.value; renderList(); });
$("addEmpty").addEventListener("click", ()=>{ songs.push({ id:"", title:"", artist:"", year:"", yt:[] }); open = songs.length-1; q=""; $("filter").value=""; setDirty(true); render(); document.querySelector(".item.open input")?.focus(); });

async function save(){
  if (!store.get("gh-token")) { $("login").open = true; status("Bitte zuerst den GitHub-Schlüssel eintragen (oben).","bad"); return; }
  const bad = songs.findIndex(s=>!String(s.title).trim()||!String(s.artist).trim()||!(s.year>1900&&s.year<2100)||!(s.am||s.yt?.length));
  if (bad>=0){ open = bad; q=""; $("filter").value=""; renderList(); document.querySelector(".item.open")?.scrollIntoView({block:"center"}); status("Bei diesem Song fehlt noch etwas: Titel, Interpret, Jahr und ein Apple- oder YouTube-Link.","bad"); return; }
  const used = new Set(songs.map(s=>s.id).filter(Boolean));
  const code = () => { const A="abcdefghjkmnpqrstuvwxyz23456789", r=crypto.getRandomValues(new Uint8Array(6)); return [...r].map(x=>A[x%A.length]).join(""); };
  for (const s of songs) if (!s.id){ let id; do id=code(); while(used.has(id)); s.id=id; used.add(id); }
  const clean = songs.map(s=>{ const o={ id:s.id, title:String(s.title).trim(), artist:String(s.artist).trim(), year:s.year }; if (s.am) o.am=s.am; o.yt=s.yt||[]; if (s.start) o.start=s.start; return o; });
  const body = "[\n" + clean.map(o=>"  "+JSON.stringify(o)).join(",\n") + "\n]\n";
  status("Speichere …");
  try {
    const r = await fetch(API, { method:"PUT", headers:{...hdr(),"Content-Type":"application/json"},
      body: JSON.stringify({ message:"Songliste aktualisiert", content:b64(body), ...(sha?{sha}:{}), author: ANON, committer: ANON }) });
    const j = await r.json();
    if (!r.ok) throw new Error(r.status===401?"Der Schlüssel ist ungültig oder abgelaufen.":r.status===409?"Die Liste wurde inzwischen woanders geändert. Bitte Seite neu laden.":r.status===403||r.status===404?"Der Schlüssel hat keine Schreibrechte für das Repo.":(j.message||r.status));
    sha = j.content.sha; songs = clean; open=-1; render(); setDirty(false);
    status("Gespeichert. Spiel und Karten zeigen es ab sofort.","ok");
  } catch(e){ status("Nicht gespeichert: "+e.message,"bad"); }
}
$("save").addEventListener("click", save);

const au = new Audio();
let hits = [];
async function find(){
  const t = $("q").value.trim(); if (!t) return;
  $("hits").innerHTML = `<p class="hint">Suche …</p>`;
  try {
    const d = await jsonp(`https://itunes.apple.com/search?country=de&entity=song&limit=8&term=${encodeURIComponent(t)}`);
    hits = d.results || [];
    $("hits").innerHTML = hits.map((r,i)=>{ const dup = songs.some(s=>s.am===r.trackId);
      return `<div class="hit"><img alt="" src="${esc(r.artworkUrl60)}"><div><b>${esc(r.trackName)}</b> – ${esc(r.artistName)}<br><small>${esc(r.collectionName)} · ${esc((r.releaseDate||"").slice(0,4))}</small></div><button class="ic" data-h="${i}" data-hp="1" aria-label="Hörprobe">▶</button>${dup?'<span class="hint">schon drin</span>':`<button class="main" data-h="${i}">Übernehmen</button>`}</div>`; }).join("") || `<p class="hint">Nichts gefunden.</p>`;
  } catch { $("hits").innerHTML = `<p class="hint">Apple Music ist gerade nicht erreichbar.</p>`; }
}
$("find").addEventListener("click", find);
$("q").addEventListener("keydown", e=>{ if (e.key==="Enter") find(); });
$("hits").addEventListener("click", e=>{
  const b = e.target.closest("[data-h]"); if (!b) return; const r = hits[+b.dataset.h];
  if (b.dataset.hp){ if (au.dataset.id==String(r.trackId) && !au.paused) au.pause(); else { au.src=r.previewUrl; au.dataset.id=r.trackId; au.play(); } return; }
  songs.push({ id:"", title:r.trackName.replace(/\s*[-(\[]\s*(\d{4} )?Remaster(ed)?.*$/i,"").trim(), artist:r.artistName, year:parseInt((r.releaseDate||"").slice(0,4),10)||"", am:r.trackId, yt:[] });
  au.pause(); $("hits").innerHTML=""; $("q").value="";
  open = songs.length-1; q=""; $("filter").value=""; setDirty(true); render();
  status("Übernommen. Bitte das Jahr prüfen, ggf. YouTube-Link für den Joker ergänzen, dann speichern.");
  document.querySelector(".item.open")?.scrollIntoView({behavior:"smooth",block:"center"});
});

function tokenUi(){ const has = !!store.get("gh-token"); $("tokstate").textContent = has ? "verbunden ✓" : "nicht verbunden"; $("tokstate").className = has ? "ok" : "bad"; $("login").open = !has; $("tok").value = has ? "••••••••" : ""; }
$("saveTok").addEventListener("click", ()=>{ const v=$("tok").value.trim(); if (v && !v.startsWith("•")) { store.set("gh-token", v); tokenUi(); status("Schlüssel gemerkt.","ok"); load(); } });
$("forget").addEventListener("click", ()=>{ store.set("gh-token",""); tokenUi(); status("Schlüssel entfernt."); });
window.addEventListener("beforeunload", e=>{ if (dirty){ e.preventDefault(); e.returnValue=""; } });
tokenUi(); load();
}
