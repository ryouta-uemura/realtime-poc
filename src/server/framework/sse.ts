import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { stream, streamSSE } from "hono/streaming";
import { ChatMessage } from "../type.js"

const app = new Hono();
app.use("/*", serveStatic({root: "./src/public"}));

const sseStreams = new Set<any>(); // ⚠️現状はanyを使うしかないそうです、ほんとか？？

app.get('/', (c) => {return c.text("fuck")});

app.get("/api/stream",  (c) => {
  // 🔥🔥🔥 繋ぎっぱなしにするからついてこいよ！ってクライアントに伝える 🔥🔥🔥

  return streamSSE(c, async (stream) => {
      sseStreams.add(stream);
      console.log(`ユーザが接続したぞ, 現在の接続数: ${sseStreams.size}`);

      stream.onAbort(() => {
        sseStreams.delete(stream);
        console.log(`ユーザが切断しちゃった 現在の接続数: ${sseStreams.size}`)
      });
     

      // 再接続までの時間10秒間隔にする, これは整数値でms
      await stream.writeln('retry: 10000')

      //  ⚠️⚠️⚠️ これで接続を保つことにする
      while (true) {
        // export interface SSEMessage {
        //     data: string | Promise<string>;
        //     event?: string;
        //     id?: string;
        //     retry?: number;
        // }
        await stream.writeSSE({ data: "keep-alive" });
        await stream.sleep(30000);
      }
  });
});

const port = 3000;

app.post("/api/send", async (c) => {
  const body = await c.req.json<{user: string; text:string }>();
  const msg: ChatMessage = {
    id: crypto.randomUUID(),
    user: body.user || "Anonymous",
    text: body.text,
    timestamp: Date.now(),
  };

  // やった、イベントが来たぞ
  console.log(`メッセージ受信: ${msg.text} -> 現在の接続者全員に流し込みます`);

  // 🔥🔥 SSE接続をしているクライアントに配信 🔥🔥
  for (const stream of sseStreams) {
    await stream.writeSSE({
        id: msg.id,
        data: JSON.stringify(msg),
        event: "chat-message",
    })
  }

  return c.json({ success: true});
} );

serve({
  fetch: app.fetch,
  // port
  port:3001
}, ()=>{
  console.log("fucking server is fucking")
});
