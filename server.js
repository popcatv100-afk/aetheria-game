const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.get("/health", (_req, res) => res.json({ ok: true, game: "Aetheria" }));

const rooms = new Map();
const classes = {
  warrior: { name: "นักรบ", hp: 32, mp: 8, atk: 7, color: "#d66a55" },
  mage: { name: "นักเวท", hp: 20, mp: 22, atk: 9, color: "#8d7be8" },
  ranger: { name: "นักธนู", hp: 25, mp: 12, atk: 7, color: "#5eae83" },
  rogue: { name: "นักฆ่า", hp: 24, mp: 14, atk: 8, color: "#d2a34c" }
};
const monsters = [
  { name: "ผีดิบแห่งป่าหมอก", hp: 22, atk: 5, xp: 20 },
  { name: "หมาป่าเงา", hp: 18, atk: 6, xp: 18 },
  { name: "อสูรเฝ้าประตู", hp: 35, atk: 8, xp: 35 }
];

function code() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({length: 5}, () => chars[Math.floor(Math.random()*chars.length)]).join("");
}
function log(room, text) {
  room.logs.push({ text, time: Date.now() });
  if (room.logs.length > 60) room.logs.shift();
}
function snapshot(room) {
  return {
    code: room.code,
    players: [...room.players.values()].map(p => ({ id:p.id, name:p.name, classKey:p.classKey, className:p.className, hp:p.hp, maxHp:p.maxHp, mp:p.mp, maxMp:p.maxMp, level:p.level, xp:p.xp, x:p.x, y:p.y, isHost:p.isHost })),
    monster: room.monster,
    logs: room.logs.slice(-30),
    started: room.started
  };
}
function publish(room) { io.to(room.code).emit("state", snapshot(room)); }

io.on("connection", socket => {
  socket.on("createRoom", ({name, classKey}, cb) => {
    let roomCode = code();
    while (rooms.has(roomCode)) roomCode = code();
    const room = { code: roomCode, players: new Map(), logs: [], monster: null, started: false, turn: 0 };
    rooms.set(roomCode, room);
    addPlayer(room, socket, name, classKey, true);
    log(room, `ยินดีต้อนรับสู่เอเธเรีย ${name || "นักผจญภัย"}! หมอกดำกำลังปกคลุมหมู่บ้านชายแดน...`);
    cb && cb({ok:true, code:roomCode});
    publish(room);
  });

  socket.on("joinRoom", ({roomCode, name, classKey}, cb) => {
    const room = rooms.get(String(roomCode || "").trim().toUpperCase());
    if (!room) return cb && cb({ok:false, error:"ไม่พบห้องนี้ ตรวจรหัสห้องอีกครั้ง"});
    if (room.players.size >= 4) return cb && cb({ok:false, error:"ห้องนี้เต็มแล้ว (สูงสุด 4 คน)"});
    addPlayer(room, socket, name, classKey, false);
    log(room, `${name || "นักผจญภัย"} เข้าร่วมปาร์ตี้แล้ว`);
    cb && cb({ok:true, code:room.code});
    publish(room);
  });

  function addPlayer(room, socket, name, classKey, isHost) {
    const c = classes[classKey] || classes.warrior;
    const player = { id:socket.id, name:String(name || "นักผจญภัย").slice(0,18), classKey:classes[classKey]?classKey:"warrior", className:c.name, hp:c.hp, maxHp:c.hp, mp:c.mp, maxMp:c.mp, atk:c.atk, level:1, xp:0, x:2 + room.players.size, y:3, isHost };
    room.players.set(socket.id, player);
    socket.join(room.code);
    socket.data.roomCode = room.code;
  }

  socket.on("startAdventure", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    room.started = true;
    log(room, "DM: เสียงระฆังดังจากหมู่บ้านเอเธเรีย ชาวบ้านกระซิบว่ามีบางสิ่งตื่นขึ้นในป่าต้องห้าม");
    log(room, "ภารกิจ: สำรวจป่าหมอกและค้นหาต้นตอของเสียงเรียก");
    publish(room);
  });

  socket.on("move", ({dx,dy}) => {
    const room = rooms.get(socket.data.roomCode); if (!room || !room.started) return;
    const p = room.players.get(socket.id); if (!p) return;
    const nx = Math.max(0, Math.min(9, p.x + Math.sign(Number(dx)||0)));
    const ny = Math.max(0, Math.min(7, p.y + Math.sign(Number(dy)||0)));
    p.x = nx; p.y = ny;
    if (Math.random() < 0.18 && !room.monster) {
      const m = monsters[Math.floor(Math.random()*monsters.length)];
      room.monster = {...m};
      log(room, `DM: ${p.name} ได้ยินเสียงกิ่งไม้หัก! ${m.name} ปรากฏตัว!`);
    } else {
      log(room, `${p.name} เคลื่อนที่ไปยังตำแหน่งใหม่`);
    }
    publish(room);
  });

  socket.on("roll", () => {
    const room = rooms.get(socket.data.roomCode); if (!room) return;
    const p = room.players.get(socket.id); if (!p) return;
    const n = 1 + Math.floor(Math.random()*20);
    log(room, `${p.name} ทอย D20 ได้ ${n} ${n===20 ? "— คริติคอล!" : n===1 ? "— พลาดอย่างน่าเสียดาย!" : ""}`);
    publish(room);
  });

  socket.on("attack", () => {
    const room = rooms.get(socket.data.roomCode); if (!room || !room.monster) return;
    const p = room.players.get(socket.id); if (!p) return;
    const roll = 1 + Math.floor(Math.random()*20);
    const damage = roll===20 ? p.atk*2 : roll===1 ? 0 : p.atk + (roll>=15?3:0);
    room.monster.hp -= damage;
    log(room, `${p.name} ทอยได้ ${roll} และโจมตี ${room.monster.name} สร้างความเสียหาย ${damage}`);
    if (room.monster.hp <= 0) {
      log(room, `DM: ${room.monster.name} ล้มลง! ปาร์ตี้ได้รับชัยชนะ`);
      for (const pl of room.players.values()) { pl.xp += room.monster.xp; if (pl.xp >= pl.level*40) { pl.xp = 0; pl.level++; pl.maxHp += 4; pl.hp = pl.maxHp; log(room, `${pl.name} เลื่อนเป็นเลเวล ${pl.level}!`); } }
      room.monster = null;
    } else {
      const target = [...room.players.values()][Math.floor(Math.random()*room.players.size)];
      if (target) { target.hp = Math.max(0, target.hp - room.monster.atk); log(room, `${room.monster.name} สวนกลับใส่ ${target.name} ${room.monster.atk} หน่วย`); }
    }
    publish(room);
  });

  socket.on("disconnect", () => {
    const roomCode = socket.data.roomCode;
    const room = rooms.get(roomCode); if (!room) return;
    const p = room.players.get(socket.id);
    if (p) { room.players.delete(socket.id); log(room, `${p.name} ออกจากห้องแล้ว`); }
    if (!room.players.size) rooms.delete(roomCode); else publish(room);
  });
});

server.listen(PORT, "0.0.0.0", () => console.log(`Aetheria server listening on ${PORT}`));
