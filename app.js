{
const SONGS = window.SONGS || [];
const COLORS = ["#ff4f86","#7b3fe4","#0f9d8a","#e0662b","#2c6fd6","#c2338f","#3f8f2f"];
const $ = s => document.getElementById(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const color = s => COLORS[[...s.id].reduce((a,c)=>a+c.charCodeAt(0),0) % COLORS.length];

/* ---------- YouTube-Player (unsichtbar) ---------- */
let yt = null, ready = false, loaded = null, alt = 0, spinEl = null, pendingPlay = false;
window.onYouTubeIframeAPIReady = () => {
  yt = new YT.Player("yt", { width: 200, height: 200,
    playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0 },
    events: {
      onReady: () => { ready = true; const s = active(); if (s) cue(s); },
      onStateChange: e => {
        if (spinEl) spinEl.classList.toggle("spin", e.data === YT.PlayerState.PLAYING);
      },
      onError: () => {
        const s = loaded; if (!s) return;
        if (alt + 1 < s.yt.length) { alt++; yt.loadVideoById({ videoId: s.yt[alt], startSeconds: s.start || 0 }); }
        else note("Dieses Video lässt sich nicht abspielen. Bitte eine andere YouTube-ID in songs.js eintragen.");
      }
    }
  });
};
function cue(s){
  if (!ready || loaded === s) return;
  loaded = s; alt = 0; yt.cueVideoById({ videoId: s.yt[0], startSeconds: s.start || 0 });
}
function playSong(s, disc){
  spinEl = disc;
  if (!ready) { note("Der Player lädt noch, bitte gleich nochmal tippen."); return; }
  if (loaded !== s) { loaded = s; alt = 0; yt.loadVideoById({ videoId: s.yt[0], startSeconds: s.start || 0 }); }
  else yt.playVideo();
}
function stop(){ if (ready) yt.pauseVideo(); document.querySelectorAll(".disc").forEach(d=>d.classList.remove("spin")); }
function note(t){ ($("listen").classList.contains("on") ? $("lrev") : $("msg")).textContent = t; }
const active = () => lsong || cur;

/* ---------- Spiel ---------- */
let line = [], deck = [], cur = null, pick = null, score = 0, phase = "start";
const shuffle = a => { for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]} return a; };

function newGame(){ deck = shuffle(SONGS.slice()); line = [deck.pop()]; score = 0; next(); }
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
    b=`<button data-a="play">▶ Anhören</button><button data-a="stop">Pause</button><button class="main" data-a="lock" ${pick===null?"disabled":""}>Einloggen</button>`;
  }
  else if (phase==="right"||phase==="wrong"){
    const ok = phase==="right";
    h = ok ? "Richtig!" : "Knapp daneben";
    p = `${esc(cur.artist)} – „${esc(cur.title)}“ ist von ${cur.year}.`;
    b = `<button class="main" data-a="next">${deck.length?"Nächster Song":"Ergebnis"}</button>`;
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
$("list").innerHTML = SONGS.slice().sort((a,b)=>a.year-b.year).map(s=>`<tr><td>${esc(s.title)}</td><td>${esc(s.artist)}</td><td class="n">${s.year}</td></tr>`).join("");

document.addEventListener("click", e=>{
  const t = e.target.closest("[data-a],[data-g]"); if (!t) return;
  if (t.dataset.g!==undefined){ pick=+t.dataset.g; render(); return; }
  ({ go:newGame, play:()=>playSong(cur,$("disc")), stop, lock, next })[t.dataset.a]?.();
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
  if (a==="stop") stop();
  if (a==="show"){ $("ldisc").querySelector("b").textContent=lsong.year; $("lrev").innerHTML=`<b>${esc(lsong.artist)} – „${esc(lsong.title)}“</b><br>${lsong.year}`; }
});
$("lback").addEventListener("click", ()=>{ history.replaceState(null,"",location.pathname); lsong=null; listen(); });
window.addEventListener("hashchange", listen);

render(); listen();
}
