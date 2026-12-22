
const http = require("http");
const WebSocket = require("ws");

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end("AT Gaming Arena Sync Server Running");
});

const wss = new WebSocket.Server({ server });

const rooms = new Map();

wss.on("connection", (ws) => {
  let currentRoom = null;

  ws.on("message", (message) => {
    try {
      const data = JSON.parse(message);

      if (data.type === "join") {
        const room = String(data.room || "");

        if (!/^[a-zA-Z0-9_-]{1,50}$/.test(room)) return;

        if (currentRoom) return;

        if (!rooms.has(room)) rooms.set(room, new Set());

        const clients = rooms.get(room);

        if (clients.size >= 2) {
          ws.send(JSON.stringify({ type: "room-full" }));
          return;
        }

        currentRoom = room;
        clients.add(ws);

        ws.send(JSON.stringify({
          type: "joined",
          peers: clients.size
        }));

        clients.forEach((peer) => {
          if (peer !== ws && peer.readyState === WebSocket.OPEN) {
            peer.send(JSON.stringify({ type: "peer-joined" }));
          }
        });

        return;
      }

      if (!currentRoom) return;

      const clients = rooms.get(currentRoom);

      if (!clients) return;

      clients.forEach((peer) => {
        if (peer !== ws && peer.readyState === WebSocket.OPEN) {
          peer.send(JSON.stringify(data));
        }
      });

    } catch (error) {
      console.log("Invalid message");
    }
  });

  ws.on("close", () => {
    if (!currentRoom) return;

    const clients = rooms.get(currentRoom);

    if (clients) {
      clients.delete(ws);

      clients.forEach((peer) => {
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
  console.log("AT Gaming Arena server running on port " + PORT);
});
