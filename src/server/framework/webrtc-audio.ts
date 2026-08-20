import { Hono } from "hono";
import { serve, upgradeWebSocket } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebSocketServer } from "ws";
import { createServer as createHttpsServer } from "node:https";
import { readFileSync } from "node:fs";

// webrtc.ts の fork 版:
// - 役割は「音声通話のためのシグナリング中継」
// - 実際の音声データは P2P(WebRTC) で流れる
// - このサーバーは offer/answer/candidate を相手へ渡すだけ
const app = new Hono();

app.get("/webrtc-audio.html", (c) => {
  const html = readFileSync("./src/public/webrtc-audio.html", "utf-8")
    .replaceAll("__TURN_USERNAME__", process.env.TURN_USERNAME ?? "")
    .replaceAll("__TURN_CREDENTIAL__", process.env.TURN_CREDENTIAL ?? "");
  return c.html(html);
});

app.use("/*", serveStatic({ root: "./src/public" }));

// 接続中のシグナリング用 WebSocket クライアント一覧
const wsClients = new Set<any>();

app.get(
  "/ws-signaling",
  upgradeWebSocket(() => {
    return {
      onOpen(event, ws) {
        wsClients.add(ws);
        console.log(`[Audio Signaling] クライアント接続: ${wsClients.size}`);
      },
      onMessage(event, ws) {
        console.log("[Audio Signaling] 受信データ:", event.data);
        const data = event.data as string;

        // 送信元以外へ横流しするだけの最小シグナリング
        // (PoC 前提: 同時に多数ユーザーを扱う設計ではない)
        for (const client of wsClients) {
          if (client === ws) continue;
          client.send(data);
        }
      },
      onClose(event, ws) {
        wsClients.delete(ws);
        console.log(`[Audio Signaling] クライアント切断: ${wsClients.size}`);
      },
    };
  }),
);

// 기존 webrtc.ts は 3001 なので、fork は 3002 に分離
const port = 3002;
const wss = new WebSocketServer({ noServer: true });

// LAN 内でマイク許可を得るために HTTPS で起動する。
// 既存で配置済みの cert.pem / key.pem を使う。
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

console.log(`Audio WebRTC signaling server is running on https://localhost:${port}/webrtc-audio.html`);
