{
let SONGS = [];
const COLORS = ["#ff3d8b","#8a4dff","#12a594","#f26b1d","#c2338f","#3b6fff","#43a047"];
const $ = s => document.getElementById(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const color = s => COLORS[[...s.id].reduce((a,c)=>a+c.charCodeAt(0),0) % COLORS.length];

/* ---------- Apple-Hörprobe (30 Sek.) + YouTube-Joker (unsichtbar) ---------- */
const au = new Audio(); au.preload = "auto";
const prev = {};               // Song-ID -> Hörproben-URL
let spinEl = null, mode = null;
const jsonp = url => new Promise((res, rej) => {
  const cb = "cb" + Math.random().toString(36).slice(2), sc = document.createElement("script");
  const t = setTimeout(() => { delete window[cb]; sc.remove(); rej(new Error("timeout")); }, 8000);
  window[cb] = d => { clearTimeout(t); delete window[cb]; sc.remove(); res(d); };
  sc.onerror = () => { clearTimeout(t); rej(new Error("net")); };
  sc.src = url + "&callback=" + cb; document.head.appendChild(sc);
});
function fetchPreview(s){
  if (!s || !s.am || prev[s.id]) return Promise.resolve(prev[s?.id]);
  return jsonp(`https://itunes.apple.com/lookup?id=${encodeURIComponent(s.am)}&country=de`)
    .then(d => (prev[s.id] = d.results?.[0]?.previewUrl || null)).catch(() => null);
}
const spin = on => { if (spinEl) spinEl.classList.toggle("spin", on); };
au.addEventListener("playing", () => mode === "preview" && spin(true));
au.addEventListener("pause", () => mode === "preview" && spin(false));
au.addEventListener("ended", () => { spin(false); note("Die Hörprobe ist zu Ende. Noch unsicher? Nimm den Joker!"); });

let yt = null, ready = false, loaded = null, alt = 0;
window.onYouTubeIframeAPIReady = () => {
  yt = new YT.Player("yt", { width: 200, height: 200,
    playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0 },
    events: {
      onReady: () => { ready = true; },
      onStateChange: e => { if (mode === "yt") spin(e.data === YT.PlayerState.PLAYING); },
      onError: () => {
        const s = loaded; if (!s) return;
        if (alt + 1 < s.yt.length) { alt++; yt.loadVideoById({ videoId: s.yt[alt], startSeconds: s.start || 0 }); }
        else note("Dieses Video lässt sich nicht abspielen. Bitte in der Verwaltung einen anderen YouTube-Link eintragen.");
      }
    }
  });
};
function cue(s){ fetchPreview(s); }
function playSong(s, disc){
  stop(); spinEl = disc;
  if (!s.am) return joker(s, disc);
  const go = url => { if (!url) { note("Für diesen Song gibt es keine Hörprobe. Nimm den Joker."); return; }
    mode = "preview"; if (au.src !== url) au.src = url;
    au.play().catch(() => note("Bitte nochmal auf Anhören tippen.")); };
  if (prev[s.id]) go(prev[s.id]); else { note("Lade Hörprobe …"); fetchPreview(s).then(u => { note(""); go(u); }); }
}
function joker(s, disc){
  stop(); spinEl = disc;
  if (!s.yt?.length) { note("Für diesen Song ist kein Joker hinterlegt."); return; }
  if (!ready) { note("Der Joker lädt noch, bitte gleich nochmal tippen."); return; }
  mode = "yt";
  if (loaded !== s) { loaded = s; alt = 0; yt.loadVideoById({ videoId: s.yt[0], startSeconds: s.start || 0 }); }
  else yt.playVideo();
  note("Joker: ganzer Song von YouTube. Vorher kann kurz Werbung laufen.");
}
function stop(){ au.pause(); if (ready) yt.pauseVideo(); document.querySelectorAll(".disc").forEach(d=>d.classList.remove("spin")); }
function note(t){ ($("listen").classList.contains("on") ? $("lrev") : $("msg")).textContent = t; }
const amLink = s => s.am ? ` <a class="lnk" href="https://music.apple.com/de/song/${encodeURIComponent(s.am)}" target="_blank" rel="noopener">In Apple Music öffnen</a>` : "";

/* ---------- Spiel ---------- */
let line = [], deck = [], cur = null, pick = null, score = 0, phase = "start";
const shuffle = a => { for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]} return a; };

function newGame(){ if (SONGS.length < 2) return; deck = shuffle(SONGS.slice()); line = [deck.pop()]; score = 0; next(); }
function next(){
  stop(); pick = null; $("msg").textContent = "";
  if (!deck.length) { cur = null; phase = "end"; render(); return; }
  cur = deck.pop(); phase = "guess"; cue(cur); render();
}
function lock(){
  if (pick === null) return;
  const lo = pick>0 ? line[pick-1].year : -Infinity, hi = pick<line.length ? line[pick].year : Infinity;
  const ok = cur.year >= lo && cur.year <= hi;
  stop();
  if (ok) { score++; line.splice(pick,0,cur); cur.fresh = true; }
  phase = ok ? "right" : "wrong"; render();
}

function render(){
  $("score").textContent = score + (score===1 ? " Punkt" : " Punkte");
  let h="", p="", b="";
  if (phase==="start"){ h="Bereit?"; p="Ein Song liegt schon als Startkarte im Zeitstrahl. Danach kommt Runde für Runde ein neuer."; b=`<button class="main" data-a="go">Spiel starten</button>`; }
  else if (phase==="guess"){
    h="Welches Jahr?"; p="Hör rein und wähle dann eine Lücke im Zeitstrahl.";
    b=`<button data-a="play">▶ Anhören</button><button data-a="stop">Pause</button>${cur.yt?.length?`<button data-a="joker">Joker</button>`:""}<button class="main" data-a="lock" ${pick===null?"disabled":""}>Einloggen</button>`;
  }
  else if (phase==="right"||phase==="wrong"){
    const ok = phase==="right";
    h = ok ? "Richtig!" : "Knapp daneben";
    p = `${esc(cur.artist)} – „${esc(cur.title)}“ ist von ${cur.year}.`;
    b = `<button class="main" data-a="next">${deck.length?"Nächster Song":"Ergebnis"}</button>${amLink(cur)}`;
    $("msg").innerHTML = ok ? `<span class="ok">+1 Punkt, die Platte bleibt im Regal.</span>` : `<span class="bad">Diese Platte fliegt leider raus.</span>`;
  }
  else { const n=SONGS.length-1; h = score===n ? "Alles richtig, Susu!" : "Geschafft!"; p=`${score} von ${n} Songs richtig eingeordnet.`; b=`<button class="main" data-a="go">Nochmal spielen</button>`; }
  $("h").textContent=h; $("p").innerHTML=p; $("btns").innerHTML=b;
  $("disc").querySelector("b").textContent = (phase==="right"||phase==="wrong") ? cur.year : "?";

  const g = phase==="guess"; let r="";
  line.forEach((s,i)=>{
    if (g) r+=`<button class="gap${pick===i?" sel":""}" data-g="${i}" aria-label="Vor ${esc(s.title)} einordnen">+</button>`;
    r+=`<div class="card${s.fresh?" new":""}" style="background:${color(s)}"><span class="y">${s.year}</span><span><div class="t">${esc(s.title)}</div><div class="a">${esc(s.artist)}</div></span></div>`;
  });
  if (g) r+=`<button class="gap${pick===line.length?" sel":""}" data-g="${line.length}" aria-label="Ans Ende einordnen">+</button>`;
  if (!line.length) r=`<p class="hint">Noch leer – starte das Spiel.</p>`;
  $("row").innerHTML=r; line.forEach(s=>delete s.fresh);
  $("rowhint").style.visibility = g ? "visible" : "hidden";
}
function renderList(){ $("list").innerHTML = SONGS.slice().sort((a,b)=>a.year-b.year).map(s=>`<tr><td>${esc(s.title)}</td><td>${esc(s.artist)}</td><td class="n">${s.year}</td></tr>`).join(""); }

document.addEventListener("click", e=>{
  const t = e.target.closest("[data-a],[data-g]"); if (!t) return;
  if (t.dataset.g!==undefined){ pick=+t.dataset.g; render(); return; }
  ({ go:newGame, play:()=>playSong(cur,$("disc")), joker:()=>joker(cur,$("disc")), stop, lock, next })[t.dataset.a]?.();
});

/* ---------- Hörmodus für QR-Karten (#song-id) ---------- */
let lsong = null;
function listen(){
  const id = decodeURIComponent(location.hash.slice(1));
  lsong = SONGS.find(x=>x.id===id) || null;
  $("listen").classList.toggle("on", !!lsong);
  stop();
  if (!lsong) return;
  $("ldisc").querySelector("b").textContent="?"; $("lrev").textContent="";
  cue(lsong);
}
$("listen").addEventListener("click", e=>{
  const a = e.target.closest("[data-l]")?.dataset.l; if (!a) return;
  if (a==="play") playSong(lsong, $("ldisc"));
  if (a==="joker") joker(lsong, $("ldisc"));
  if (a==="stop") stop();
  if (a==="show"){ $("ldisc").querySelector("b").textContent=lsong.year; $("lrev").innerHTML=`<b>${esc(lsong.artist)} – „${esc(lsong.title)}“</b><br>${lsong.year}<br>${amLink(lsong)}`; }
});
$("lback").addEventListener("click", ()=>{ history.replaceState(null,"",location.pathname); lsong=null; listen(); });
window.addEventListener("hashchange", listen);

/* ---------- QR-Scanner im Browser (nächste Karte) ---------- */
let stream = null, scanning = false, detector = null;
const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
async function openScan(){
  stop();
  $("scan").classList.add("on"); $("scanmsg").textContent = "Halte den QR-Code der nächsten Karte in den Rahmen.";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
  } catch (e) {
    $("scanmsg").textContent = "Die Kamera ist nicht freigegeben. Erlaube den Kamerazugriff für diese Seite oder scanne mit der normalen Kamera-App.";
    return;
  }
  const v = $("cam"); v.srcObject = stream; await v.play().catch(()=>{});
  if ("BarcodeDetector" in window) { try { detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch { detector = null; } }
  scanning = true; requestAnimationFrame(tick);
}
function closeScan(){
  scanning = false; $("scan").classList.remove("on");
  if (stream) { stream.getTracks().forEach(t=>t.stop()); stream = null; }
}
let busy = false;
async function tick(){
  if (!scanning) return;
  const v = $("cam");
  if (!busy && v.readyState >= 2 && v.videoWidth) {
    busy = true;
    try {
      let text = null;
      if (detector) { const r = await detector.detect(v); text = r[0]?.rawValue || null; }
      else if (window.jsQR) {
        const w = 480, h = Math.round(v.videoHeight * w / v.videoWidth); cv.width = w; cv.height = h;
        cx.drawImage(v, 0, 0, w, h); const r = jsQR(cx.getImageData(0,0,w,h).data, w, h, { inversionAttempts: "dontInvert" }); text = r?.data || null;
      }
      if (text) found(text);
    } catch {}
    busy = false;
  }
  if (scanning) requestAnimationFrame(tick);
}
function found(text){
  let id = null;
  try { const u = new URL(text); if (u.pathname.replace(/\/$/,"") === location.pathname.replace(/\/$/,"").replace(/\/index\.html$/,"")) id = u.hash.slice(1); } catch {}
  if (!id || !SONGS.some(s=>s.id===id)) { $("scanmsg").textContent = "Das ist keine Hitstrahl-Karte. Versuch es nochmal."; return; }
  if (navigator.vibrate) navigator.vibrate(80);
  closeScan();
  if (location.hash.slice(1) === id) listen(); else location.hash = id;
  setTimeout(()=>{ if (lsong) { $("lrev").textContent = "Karte erkannt!"; playSong(lsong, $("ldisc")); } }, 150);
}
$("lscan").addEventListener("click", openScan);
$("scanclose").addEventListener("click", closeScan);

render();
fetch("https://api.github.com/repos/MightyB79/hitstrahl-susu-edition/contents/songs.json?ref=main&t="+Date.now(),{headers:{Accept:"application/vnd.github.raw+json"},cache:"no-store"}).then(r=>r.ok?r.json():Promise.reject()).catch(()=>fetch("songs.json?t="+Date.now(),{cache:"no-store"}).then(r=>r.json())).then(d=>{ SONGS = d.filter(s=>s.am || s.yt?.length); renderList(); listen(); })
  .catch(()=>{ $("p").textContent = "Die Songliste konnte nicht geladen werden."; });
}
