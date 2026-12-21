const express = require("express");
const http = require("node:http");
const path = require("node:path");
const { Server } = require("socket.io");

if (process.env.NODE_ENV !== "production") require("dotenv").config();

const { createHmac, randomUUID } = require("node:crypto");

// Optional coturn REST credentials. Only send expiring credentials to paired peers.
function temporaryRelay() {
  const { TURN_URL, TURN_SHARED_SECRET } = process.env;
  if (!TURN_SHARED_SECRET || !/^turns?:[^@\s]+$/.test(TURN_URL || "")) return;
  const username = Math.floor(Date.now() / 1000 + 900) + ":" + randomUUID();
  const credential = createHmac("sha1", TURN_SHARED_SECRET).update(username).digest("base64");
  return { urls: TURN_URL, username, credential };
}

const app = express();
app.disable("x-powered-by");
app.get("/health", (_, res) => res.send("ok"));
app.use(express.static(path.resolve(__dirname, "../../client/dist")));

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 128 * 1024,
  allowRequest(req, done) {
    const origin = req.headers.origin;
    done(null, !origin || origin === "https://" + req.headers.host ||
      (process.env.NODE_ENV !== "production" && origin === process.env.CLIENT_URL));
  },
});

// The default adapter removes disconnected sockets from their rooms.
const members = room => [...(io.sockets.adapter.rooms.get(room) || [])];

io.on("connection", socket => {
  let room;
  socket.on("join-room", id => {
    if (typeof id !== "string" || !/^[A-F0-9]{24}$/.test(id)) {
      return socket.emit("room-error", "Invalid room ID");
    }
    const next = "room:" + id;
    if (room && room !== next) return socket.emit("room-error", "Reload to change rooms");
    const users = members(next);
    if (!room && users.length >= 2) return socket.emit("room-error", "Room is full");
    const firstJoin = !room;
    room = next;
    socket.join(room);
    const state = { roomId: id, users: members(room) };
    socket.emit("room-joined", { ...state, turn: state.users.length === 2 ? temporaryRelay() : undefined });
    if (firstJoin) socket.to(room).emit("user-joined", { ...state, turn: state.users.length === 2 ? temporaryRelay() : undefined });
  });

  for (const [event, key] of [
    ["webrtc-offer", "offer"], ["webrtc-answer", "answer"], ["ice-candidate", "candidate"],
  ]) {
    socket.on(event, data => {
      if (!room || typeof data?.roomId !== "string" || room !== "room:" + data.roomId) return;
      const users = members(room);
      if (users.length !== 2 || !users.includes(socket.id)) return;
      if (key === "offer" && users[0] !== socket.id) return;
      if (key === "answer" && users[1] !== socket.id) return;
      const signal = data[key];
      if (!signal || typeof signal !== "object") return;
      socket.to(room).emit(event, { [key]: signal, senderId: socket.id });
    });
  }

  socket.on("disconnect", () => {
    if (room) io.to(room).emit("user-left", { userId: socket.id, users: members(room) });
  });
});

server.listen(process.env.PORT || 5000, () => console.log("PeerDrop listening"));
