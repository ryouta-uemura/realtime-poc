import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { ChatMessage } from "../type.js"

const app = new Hono();

let messages: ChatMessage[] = [];
// let waiters: ((msg: ChatMessage) => void)[] = [];
let waiters: {
  resolve: (msg: ChatMessage) => void,
  timeoutId: number,
}[] = [];


app.use("/*", serveStatic({root: "./src/public"}));

app.get('/', (c) => {return c.text("fuck")});

app.get("/api/subscribe", async (c) => {
  // 🔥🔥🔥これがpollingの核心🔥🔥🔥 (resolveが呼ばれるまで、クライアント様を待たせる）
  //　他の部分でresolve勝手に呼べるんだね, 
  // 新しくメッセージが送信されたら、すべての待機中のクライアントのresolveが呼ばれる
  // → 処理がその先に進むから, return c.json()が呼ばれて、クライアント様にmsgが配信される.
  // ⚠️⚠️⚠️ resolveの引数が, promiseしているところに非同期で入る, messageを受け取ったら resolve(msg)してあげる
  const newMessage = await new Promise<ChatMessage>((resolve) => {
    const timeoutId = setTimeout(() => {
      // const index = waiters.indexOf(resolve); // 30秒たってまだこのクライアント様との通信がresolveされてなかったら.
      const remaining = waiters.filter(w => w.resolve === resolve); // 30秒たってまだこのクライアント様との通信がresolveされてなかったら.

      if (remaining.length !== 0) {
        // waiters.splice(index, 1);
        const index = waiters.filter(w => w.resolve !== resolve); // 30秒たってまだこのクライアント様との通信がresolveされてなかったら.
        // 残念ながらクライアント様には、タイムアウトを返す
        resolve({ id: "timeout", user: "system", text: "", timestamp: Date.now()});
      }
    }, 30000); // 30秒が一般的なタイムアウト時間らしい
    waiters.push({resolve, timeoutId}); // コールバックをグローバル変数に追加する
  });


  return c.json(newMessage);
});

const port = 3001;

app.post("/api/send", async (c) => {
  const body = await c.req.json<{user: string; text:string }>();
  const msg: ChatMessage = {
    id: crypto.randomUUID(),
    user: body.user || "Anonymous",
    text: body.text,
    timestamp: Date.now(),
  };

  messages.push(msg);

  // 🔥🔥すべてのpollingしているクライアントにイベントを配信🔥🔥
  // これはバグる,なんでだっけ... なんか新しく貼られた通信を消しちゃってるらしい😭
  // waiters.forEach((resolve) => resolve(msg));
  // waiters = [];

  const currentWaiters = [...waiters];
  waiters = [];
  currentWaiters.forEach((waiter) => {
    waiter.resolve(msg);
    clearTimeout(waiter.timeoutId);
  });

  return c.json({ success: true});
} );

serve({
  fetch: app.fetch,
  port
});

