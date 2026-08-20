import { Hono } from "hono";
import { serve, upgradeWebSocket } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebSocketServer } from "ws";
import { createServer as createHttpsServer } from "node:https";
import { readFileSync } from "node:fs";

type ClientState = {
  ws: any;
  roomId: string;
  userId: string;
  userName: string;
};

const app = new Hono();
app.use("/*", serveStatic({ root: "./src/public" }));

// 接続済みクライアントの逆引き:
// onClose で room から取り除く時に使う。
const wsToClient = new Map<any, ClientState>();

// ルームごとの参加者一覧:
// SFU 風に「同じ room 内だけ」に音声を配るための管理テーブル。
const roomToClients = new Map<string, Set<ClientState>>();

function broadcastToRoom(roomId: string, payload: unknown, exceptWs?: any) {
  const clients = roomToClients.get(roomId);
  if (!clients) return;

  const serialized = JSON.stringify(payload);
  for (const client of clients) {
    if (exceptWs && client.ws === exceptWs) continue;
    client.ws.send(serialized);
  }
}

function leaveClient(ws: any) {
  const state = wsToClient.get(ws);
  if (!state) return;

  wsToClient.delete(ws);
  const roomMembers = roomToClients.get(state.roomId);
  if (roomMembers) {
    roomMembers.delete(state);
    if (roomMembers.size === 0) {
      roomToClients.delete(state.roomId);
    }
  }

  // 退室通知を同じ room の残りメンバーに配信。
  broadcastToRoom(
    state.roomId,
    {
      type: "participant-left",
      userId: state.userId,
      userName: state.userName,
      participants: roomMembers ? roomMembers.size : 0,
    },
    undefined,
  );
}

app.get(
  "/ws-sfu-room",
  upgradeWebSocket(() => {
    return {
      onOpen(event, ws) {
        console.log("[SFU Audio] ws connected");
      },
      onMessage(event, ws) {
        const raw = event.data as string;
        let parsed: any;
        try {
          parsed = JSON.parse(raw);
        } catch {
          ws.send(JSON.stringify({ type: "error", message: "invalid-json" }));
          return;
        }

        // 1) まず room へ join させる。
        if (parsed.type === "join") {
          const roomId = (parsed.roomId || "").trim();
          const userId = (parsed.userId || "").trim();
          const userName = (parsed.userName || "Anonymous").trim();
          if (!roomId || !userId) {
            ws.send(JSON.stringify({ type: "error", message: "missing-room-or-user" }));
            return;
          }

          // 同じ socket の再 join に備え、既存所属を一度外す。
          leaveClient(ws);

          const state: ClientState = { ws, roomId, userId, userName };
          wsToClient.set(ws, state);

          if (!roomToClients.has(roomId)) {
            roomToClients.set(roomId, new Set());
          }
          const members = roomToClients.get(roomId)!;
          members.add(state);

          const memberList = Array.from(members).map((m) => ({
            userId: m.userId,
            userName: m.userName,
          }));

          ws.send(
            JSON.stringify({
              type: "join-ack",
              roomId,
              participants: members.size,
              members: memberList,
            }),
          );

          broadcastToRoom(
            roomId,
            {
              type: "participant-joined",
              userId,
              userName,
              participants: members.size,
            },
            ws,
          );
          return;
        }

        const state = wsToClient.get(ws);
        if (!state) {
          ws.send(JSON.stringify({ type: "error", message: "join-required" }));
          return;
        }

        // 2) 音声チャンク中継:
        // 送信者以外の同 room 全員へ配る。
        if (parsed.type === "audio-chunk") {
          broadcastToRoom(
            state.roomId,
            {
              type: "audio-chunk",
              fromUserId: state.userId,
              fromUserName: state.userName,
              sampleRate: parsed.sampleRate,
              payloadBase64: parsed.payloadBase64,
            },
            ws,
          );
          return;
        }

        if (parsed.type === "leave") {
          leaveClient(ws);
          return;
        }

        ws.send(JSON.stringify({ type: "error", message: "unknown-message-type" }));
      },
      onClose(event, ws) {
        leaveClient(ws);
        console.log("[SFU Audio] ws closed");
      },
      onError(event, ws) {
        console.error("[SFU Audio] ws error", event);
      },
    };
  }),
);

const port = 3003;
const wss = new WebSocketServer({ noServer: true });
const serverOptions = {
  key: readFileSync("key.pem"),
  cert: readFileSync("cert.pem"),
};

serve({
  fetch: app.fetch,
  port,
  hostname: "0.0.0.0",
  createServer: createHttpsServer,
  serverOptions,
  websocket: { server: wss },
});

console.log(`SFU-like audio server running on https://localhost:${port}/webrtc-sfu-audio.html`);
