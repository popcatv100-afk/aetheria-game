const socket = io();
const $ = id => document.getElementById(id);
let currentCode = null, myId = null, latestState = null;
socket.on("connect", () => { myId = socket.id; });
function profile(){ return {name:$("playerName").value.trim() || "นักผจญภัย", classKey:$("classChoice").value}; }
function enterResult(result){ if(!result || !result.ok){ $("lobbyError").textContent = result?.error || "เกิดข้อผิดพลาด"; return; } currentCode=result.code; $("roomLabel").textContent=currentCode; $("lobby").classList.add("hidden"); $("game").classList.remove("hidden"); }
$("createBtn").onclick=()=>{ $("lobbyError").textContent=""; socket.emit("createRoom",profile(),enterResult); };
$("joinBtn").onclick=()=>{ $("lobbyError").textContent=""; socket.emit("joinRoom",{...profile(),roomCode:$("roomCode").value},enterResult); };
$("copyBtn").onclick=async()=>{try{await navigator.clipboard.writeText(currentCode);$("copyBtn").textContent="คัดลอกแล้ว";}catch(e){$("copyBtn").textContent=currentCode;}};
$("startBtn").onclick=()=>socket.emit("startAdventure");
$("rollBtn").onclick=()=>socket.emit("roll");
$("attackBtn").onclick=()=>socket.emit("attack");
document.querySelectorAll("[data-move]").forEach(b=>b.onclick=()=>{const [dx,dy]=b.dataset.move.split(",").map(Number);socket.emit("move",{dx,dy});});
socket.on("state",state=>{latestState=state;render(state);});
function render(s){
  $("roomLabel").textContent=s.code;$("count").textContent=`${s.players.length}/4`;
  $("players").innerHTML=s.players.map(p=>`<div class="player"><strong>${esc(p.name)} · ${esc(p.className)} ${p.isHost?"★":""}</strong><div class="stats">เลเวล ${p.level} · HP ${p.hp}/${p.maxHp} · MP ${p.mp}/${p.maxMp} · XP ${p.xp}</div><div class="bar"><i style="width:${Math.max(0,p.hp/p.maxHp*100)}%"></i></div></div>`).join("");
  const tiles=[];for(let y=0;y<8;y++)for(let x=0;x<10;x++){const p=s.players.find(q=>q.x===x&&q.y===y);tiles.push(`<div class="tile ${((x*3+y*7)%11===0)?"wall":""}">${p?"🧙":((x*5+y*3)%17===0?"🌲":"")}</div>`);} $("map").innerHTML=tiles.join("");
  $("logs").innerHTML=s.logs.map(l=>`<div class="log">${esc(l.text)}</div>`).join("");$("logs").scrollTop=$("logs").scrollHeight;
  if(s.monster){$("monsterBox").classList.remove("hidden");$("monsterBox").innerHTML=`👹 <b>${esc(s.monster.name)}</b><br>HP: ${Math.max(0,s.monster.hp)}`;}else $("monsterBox").classList.add("hidden");
  $("startBtn").classList.toggle("hidden",s.started);
  $("attackBtn").disabled=!s.monster;
}
function esc(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
