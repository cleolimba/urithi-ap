/* URITHI — App mobile (sans framework)
   - Navigation réelle
   - Scan simulé + progress bar
   - Historique auto
   - Carte SVG avec markers cliquables
*/

const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));

const state = {
  connected: true,
  scanning: false,
  scanProgress: 0,
  selectedId: null,
  plan: "sub",
  profile: {
    name: localStorage.getItem("urithi_name") || "",
    email: localStorage.getItem("urithi_email") || ""
  },
  history: loadHistory()
};

function loadHistory(){
  try{
    const raw = localStorage.getItem("urithi_history");
    return raw ? JSON.parse(raw) : [];
  }catch{
    return [];
  }
}
function saveHistory(){
  localStorage.setItem("urithi_history", JSON.stringify(state.history));
}
function toast(msg){
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._id);
  toast._id = setTimeout(()=> t.classList.remove("show"), 2200);
}

/* ---------- Navigation ---------- */
function go(screen){
  $$(".screen").forEach(sc => sc.classList.toggle("active", sc.dataset.screen === screen));
  $$(".tab").forEach(tb => tb.classList.toggle("active", tb.dataset.nav === screen));
  // En navigation, on re-render les zones qui dépendent de l’état
  renderAll();
}

function wireNavigation(){
  // bottom tabs
  $$(".tab").forEach(btn => btn.addEventListener("click", ()=> go(btn.dataset.nav)));

  // buttons with data-nav
  $$("[data-nav]").forEach(btn => btn.addEventListener("click", ()=> go(btn.dataset.nav)));
}

/* ---------- Helpers de données ---------- */
function rand(min, max){ return Math.random()*(max-min)+min; }
function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function nowLabel(){
  const d = new Date();
  const dd = String(d.getDate()).padStart(2,"0");
  const mm = String(d.getMonth()+1).padStart(2,"0");
  const yy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2,"0");
  const mi = String(d.getMinutes()).padStart(2,"0");
  return `${dd}/${mm}/${yy} ${hh}:${mi}`;
}

function makeFinding(){
  const types = [
    {type:"Métal", icon:"🧲"},
    {type:"Os", icon:"🦴"},
    {type:"Pierre", icon:"🗿"}
  ];

  const t = pick(types);
  const depth = (Math.round(rand(0.5, 4.5)*2)/2).toFixed(1);
  const frag = pick(["Faible","Moyen","Élevé"]);
  const zone = $("#zone") ? $("#zone").value : "Zone B — Tranchée";

  // coordonnées “carte” (varient selon zone)
  let x = rand(60, 260), y = rand(60, 200);
  if(zone.includes("A")) { x = rand(60, 160); y = rand(60, 160); }
  if(zone.includes("B")) { x = rand(110, 220); y = rand(90, 210); }
  if(zone.includes("C")) { x = rand(160, 270); y = rand(60, 170); }

  const id = `f_${Date.now()}_${Math.floor(Math.random()*1000)}`;
  return {
    id,
    date: nowLabel(),
    type: t.type,
    icon: t.icon,
    depth: `${depth} m`,
    fragility: frag,
    suggestion: suggestionFor(t.type, frag),
    x: Math.round(x),
    y: Math.round(y),
    zone
  };
}

function suggestionFor(type, frag){
  if(frag === "Élevé") return "Extraction délicate recommandée (brossage fin + stabilisation).";
  if(type === "Métal") return "Extraction recommandée (outil fin + contrôle du signal).";
  if(type === "Os") return "Extraction très prudente (protéger, éviter vibrations).";
  return "Extraction possible (stabiliser la zone avant retrait).";
}

/* ---------- Scan (simulation réelle) ---------- */
let scanTimer = null;

function startScan(){
  if(state.scanning) return;
  state.scanning = true;
  state.scanProgress = 0;
  toast("Scan démarré.");
  updateLive("Scan en cours", "Balayage du terrain…");

  scanTimer = setInterval(()=>{
    state.scanProgress = Math.min(100, state.scanProgress + Math.floor(rand(6, 14)));

    // À certains paliers on “détecte” un objet
    if([30, 60, 90].some(p => state.scanProgress >= p && !state.history.some(h=>h._p===p))){
      const f = makeFinding();
      f._p = [30,60,90].find(p=>state.scanProgress>=p) || null;
      state.history.unshift(f);
      state.selectedId = f.id;
      saveHistory();
      toast(`Objet détecté : ${f.type} (${f.depth})`);
      updateLive("Scan en cours", `Objet détecté (${f.type}) à ${f.depth}`);
    }

    if(state.scanProgress >= 100){
      stopScan(true);
    }
    renderScanUI();
    renderDashboard();
    renderHistory();
    renderMap();
    renderAnalysis();
  }, 420);
}

function stopScan(auto=false){
  if(!state.scanning) return;
  clearInterval(scanTimer);
  scanTimer = null;
  state.scanning = false;
  toast(auto ? "Scan terminé." : "Scan arrêté.");
  updateLive("Arrêté", auto ? "Balayage terminé." : "Scan stoppé.");
  renderScanUI();
}

function updateLive(stateTxt, msg){
  const s = $("#liveState");
  const m = $("#liveMsg");
  if(s) s.textContent = stateTxt;
  if(m) m.textContent = msg;
}

function renderScanUI(){
  $("#scanBar").style.width = `${state.scanProgress}%`;
  $("#scanPct").textContent = `${state.scanProgress}%`;

  if(state.scanning){
    $("#scanState").textContent = "Scan : en cours…";
    $("#scanHint").textContent = "URITHI collecte les signaux et marque les points détectés.";
    $("#btnStartScan").disabled = true;
    $("#btnControlStart").disabled = true;
    $("#btnControlStop").disabled = false;
  }else{
    $("#scanState").textContent = "Scan : arrêté";
    $("#scanHint").textContent = "Appuie sur “Démarrer scan” pour simuler un balayage du terrain.";
    $("#btnStartScan").disabled = false;
    $("#btnControlStart").disabled = false;
    $("#btnControlStop").disabled = true;
  }
}

/* ---------- Dashboard ---------- */
function renderDashboard(){
  // compteur “aujourd’hui” : ici on simule “aujourd’hui” par les entrées récentes,
  // mais on garde simple : nombre total
  $("#kpiToday").textContent = String(state.history.length);

  const last = state.history[0];
  $("#kpiLast").textContent = last ? `${last.type} • ${last.depth}` : "Aucun";

  // connexion
  const pill = $("#connPill");
  const dot = pill.querySelector(".dot");
  const txt = $("#connText");

  if(state.connected){
    dot.classList.remove("dot--danger");
    dot.classList.add("dot--ok");
    txt.textContent = "Connecté";
  }else{
    dot.classList.remove("dot--ok");
    dot.classList.add("dot--danger");
    txt.textContent = "Non connecté";
  }
}

/* ---------- Carte (markers SVG) ---------- */
function renderMap(){
  const g = $("#markers");
  if(!g) return;
  g.innerHTML = "";

  // on place max 8 markers pour rester lisible
  state.history.slice(0,8).forEach((h, idx)=>{
    const pin = document.createElementNS("http://www.w3.org/2000/svg", "g");
    pin.setAttribute("transform", `translate(${h.x} ${h.y})`);
    pin.setAttribute("data-id", h.id);
    pin.style.cursor = "pointer";

    const c1 = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c1.setAttribute("r", "8");
    c1.setAttribute("fill", "#FF5C6C");
    const c2 = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c2.setAttribute("r", "14");
    c2.setAttribute("fill", "#FF5C6C");
    c2.setAttribute("opacity", ".18");

    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("y", "4");
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("font-size", "10");
    t.setAttribute("font-weight", "900");
    t.setAttribute("fill", "#140c09");
    t.textContent = String(idx+1);

    pin.appendChild(c2);
    pin.appendChild(c1);
    pin.appendChild(t);

    pin.addEventListener("click", ()=>{
      state.selectedId = h.id;
      renderAnalysis();
      toast(`Ouvert : ${h.type}`);
      go("analysis");
    });

    g.appendChild(pin);
  });
}

/* ---------- Historique ---------- */
function renderHistory(){
  const list = $("#historyList");
  if(!list) return;

  if(state.history.length === 0){
    list.innerHTML = `<div class="muted">Aucune découverte pour l’instant. Lance un scan.</div>`;
    return;
  }

  list.innerHTML = "";
  state.history.forEach(h=>{
    const row = document.createElement("div");
    row.className = "item";
    row.innerHTML = `
      <div class="badgeicon">${h.icon}</div>
      <div>
        <div class="item__title">${h.type} • ${h.depth}</div>
        <div class="item__sub">${h.date} — ${h.zone} — Fragilité : ${h.fragility}</div>
      </div>
      <div class="item__pill">Voir</div>
    `;
    row.addEventListener("click", ()=>{
      state.selectedId = h.id;
      renderAnalysis();
      toast("Analyse mise à jour.");
      go("analysis");
    });
    list.appendChild(row);
  });
}

/* ---------- Analyse ---------- */
function renderAnalysis(){
  const obj = state.history.find(h=>h.id === state.selectedId);
  const aType = $("#aType"), aDepth = $("#aDepth"), aFrag = $("#aFrag");

  if(!obj){
    aType.textContent = "—";
    aDepth.textContent = "—";
    aFrag.textContent = "—";
    $("#aSuggest").querySelector(".suggest__text").textContent =
      "Sélectionne un objet depuis la carte ou l’historique.";
    return;
  }

  aType.textContent = obj.type;
  aDepth.textContent = obj.depth;
  aFrag.textContent = obj.fragility;

  $("#aSuggest").querySelector(".suggest__text").textContent = obj.suggestion;
}

/* ---------- Paiement ---------- */
function wirePayment(){
  $$(".plan").forEach(p=>{
    p.addEventListener("click", ()=>{
      $$(".plan").forEach(x=>x.classList.remove("active"));
      p.classList.add("active");
      state.plan = p.dataset.plan;

      const label = state.plan === "sub" ? "Abonnement mensuel"
                  : state.plan === "one" ? "Achat d’analyse"
                  : "Location robot";
      $("#paySummary").textContent = `Sélection : ${label}`;
    });
  });

  $("#btnPay").addEventListener("click", ()=>{
    toast("Paiement simulé ✅ (démo)");
  });
}

/* ---------- Profil ---------- */
function wireProfile(){
  $("#pName").value = state.profile.name;
  $("#pEmail").value = state.profile.email;

  $("#btnSaveProfile").addEventListener("click", ()=>{
    state.profile.name = $("#pName").value.trim();
    state.profile.email = $("#pEmail").value.trim();
    localStorage.setItem("urithi_name", state.profile.name);
    localStorage.setItem("urithi_email", state.profile.email);
    toast("Profil enregistré ✅");
  });
}

/* ---------- Contrôle UI ---------- */
function wireControl(){
  const depth = $("#depth");
  const depthTxt = $("#depthTxt");
  if(depth){
    depth.addEventListener("input", ()=>{
      depthTxt.textContent = `${Number(depth.value).toFixed(1)} m`;
    });
    depthTxt.textContent = `${Number(depth.value).toFixed(1)} m`;
  }

  $("#btnControlStart").addEventListener("click", startScan);
  $("#btnControlStop").addEventListener("click", ()=> stopScan(false));
}

/* ---------- Dashboard boutons ---------- */
function wireDashboard(){
  $("#btnStartScan").addEventListener("click", startScan);
}

/* ---------- Help ---------- */
function wireHelp(){
  $("#btnHelp").addEventListener("click", ()=>{
    toast("URITHI : app démo. Lance un scan → des objets apparaissent sur la carte & l’historique.");
  });
}

/* ---------- Render all ---------- */
function renderAll(){
  renderDashboard();
  renderScanUI();
  renderHistory();
  renderMap();
  renderAnalysis();
}

/* ---------- Init ---------- */
function init(){
  wireNavigation();
  wireDashboard();
  wireControl();
  wirePayment();
  wireProfile();
  wireHelp();

  // état initial
  renderAll();
  $("#btnControlStop").disabled = true;
}
init();