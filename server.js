
const http = require("http");
const WebSocket = require("ws");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("AT Gaming Arena Sync Server Running");
});

const wss = new WebSocket.Server({ server });
const rooms = new Map();

const PAIR_CODE = process.env.SYNC_PAIR_CODE || "ATGA2026";

wss.on("connection", (ws, req) => {
  const url = new URL(req.url, "http://localhost");

  let currentRoom = url.searchParams.get("room");
  const code = url.searchParams.get("code");

  // Also support the older join-message test client.
  if (currentRoom && code !== PAIR_CODE) {
    ws.close(1008, "Invalid pair code");
    return;
  }

  if (currentRoom && !/^[a-zA-Z0-9_-]{1,50}$/.test(currentRoom)) {
    ws.close(1008, "Invalid room");
    return;
  }

  function joinRoom(room) {
    if (!/^[a-zA-Z0-9_-]{1,50}$/.test(room)) return false;
    if (currentRoom) return false;

    if (!rooms.has(room)) rooms.set(room, new Set());

    const clients = rooms.get(room);

    if (clients.size >= 2) {
      ws.send(JSON.stringify({ type: "room-full" }));
      return false;
    }

    currentRoom = room;
    clients.add(ws);

    clients.forEach(peer => {
      if (peer !== ws && peer.readyState === WebSocket.OPEN) {
        peer.send(JSON.stringify({ type: "peer-joined" }));
        peer.send(JSON.stringify({ type: "request-state" }));
      }
    });

    return true;
  }

  if (currentRoom) {
    const room = currentRoom;
    currentRoom = null;

    if (!joinRoom(room)) {
      ws.close();
      return;
    }
  }

  ws.on("message", message => {
    try {
      const data = JSON.parse(message.toString());

      if (data.type === "join") {
        if (!currentRoom) joinRoom(String(data.room || ""));
        return;
      }

      if (!currentRoom) return;

      const clients = rooms.get(currentRoom);
      if (!clients) return;

      // Convert the website's initial hello snapshot into state.
      const outgoing = data.type === "hello"
        ? { type: "state", data: data.data }
        : data;

      clients.forEach(peer => {
        if (peer !== ws && peer.readyState === WebSocket.OPEN) {
          peer.send(JSON.stringify(outgoing));
        }
      });

    } catch (error) {
      console.log("Invalid message received");
    }
  });

  ws.on("close", () => {
    if (!currentRoom) return;

    const clients = rooms.get(currentRoom);

    if (clients) {
      clients.delete(ws);

      clients.forEach(peer => {
        if (peer.readyState === WebSocket.OPEN) {
          peer.send(JSON.stringify({ type: "peer-left" }));
        }
      });

      if (clients.size === 0) rooms.delete(currentRoom);
    }
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log("AT Gaming Arena Sync Server running on port " + PORT);
});

