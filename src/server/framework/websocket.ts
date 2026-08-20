import { Hono } from "hono";
import { serve, upgradeWebSocket } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebSocketServer } from "ws";
import { ChatMessage } from "../type.js"

const app = new Hono();
app.use("/*", serveStatic({root: "./src/public"}));

const wsClients = new Set<any>(); // ⚠️anyでいいかなぁ...

app.get('/', (c) => {return c.text("fuck")});

// WebSocketアップグレード用のルート 
// ⚠️(websocketは最初はHTTPを使うんだ)
app.get("/ws",
  upgradeWebSocket((c) => {
    return {
      // WebSocketのリスナーのタイプ
      // export interface WSEvents<T = unknown> {
      //     onOpen?: (evt: Event, ws: WSContext<T>) => void;
      //     onMessage?: (evt: MessageEvent<WSMessageReceive>, ws: WSContext<T>) => void;
      //     onClose?: (evt: CloseEvent, ws: WSContext<T>) => void;
      //     onError?: (evt: Event, ws: WSContext<T>) => void;
      // }
      onOpen(event, ws) {
        wsClients.add(ws);
        console.log(`[WS]ユーザが接続した 今の接続数${wsClients.size}`);
      },
      onMessage(event, ws) {
        console.log(`[WS]受診した生のデータ: `, event.data);
        const data = JSON.parse(event.data as string);
        const msg: ChatMessage = {
          id: crypto.randomUUID(),
          user: data.user || "Anonymous",
          text: data.text,
          timestamp: Date.now()
        };

        // すべての接続先にブロードキャストするよぉ
        for (const client of wsClients) {
          client.send(JSON.stringify(msg)); // ⚠️⚠️⚠️ websocketはメッセージ指向のはずだけど、担保されてる？
        }
      },
      onClose(event, ws) {
        wsClients.delete(ws);
        console.log(`ユーザが接続を切った、今の接続数: ${wsClients.size}`);
      },
      onError(event, ws) {
        console.error("エラーが発生", event);
      }
    }
  })
)

const port = 3000;
const wss = new WebSocketServer({ noServer: true }); 
// noServerは,新しくTCP portを開かないAPI, portを開いてTCPサーバーを待ち受けるのはやらない
serve({
  fetch: app.fetch,
  port,
  websocket: {server: wss } // 通常のhttpサーバに, 紐づける
});
