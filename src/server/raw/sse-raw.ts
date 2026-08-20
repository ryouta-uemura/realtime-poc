// import { serve } from "@hono/node-server";
// import { serveStatic } from "@hono/node-server/serve-static";
// import { Hono } from "hono";
// const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// const app = new Hono();


// // app.use("/*", serveStatic({root: "../../../public"}));
// app.use("/*", serveStatic({root: "./src/public/raw"}));

// app.get("/api/stream", (c) => {
//     const encoder = new TextEncoder(); // これは何？
//     const phrases = ["こ", "ん", "に", "ち", "は", "、", "AIの", "裏側へ", "ようこそ！",
//         "こ", "ん", "に", "ち", "は", "、", "AIの", "裏側へ", "ようこそ！"
//     ];

//     // Web標準のReadbleStreamというもの
//     // https://www.google.com/search?q=mdn+readable+stream&rlz=1C5GCEM_enJP1208JP1212&oq=mdn+readable+stream&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIJCAEQABgTGIAEMggIAhAAGBMYHjIKCAMQABgIGBMYHjIHCAQQABjvBTIKCAUQABiABBiiBNIBCDM3NTlqMGo3qAIAsAIA&sourceid=chrome&ie=UTF-8
//     const stream = new ReadableStream({
//         async start(controller) {
//             controller.enqueue(encoder.encode("[\n"));
//             await delay(400);
        
//             for (let i = 0; i< phrases.length ; i++) {
//                 const isLast = i === phrases.length - 1;
//                 const data = { text: phrases[i]};

//                 // カンマをつけると単体ではパースできないみたい
//                 const chunk = JSON.stringify(data) + (isLast ? "\n" : ",\n");

//                 controller.enqueue(encoder.encode(chunk));
//                 await delay(300);
//             }

//             controller.enqueue(encoder.encode("]"));
//             controller.close();
//         }
//     });

//     // 
//     return c.body(stream, 200, {
//         'Content-Type': `application/json; charset=utf-8`,
//         "X-Content-Type-Options": "nosniff", // ブラウザがバッファリングするのを防ぐ （どこに？受信バッファ？)
//         "Transfer-Encoding": "chunked", // 細切れ
//     });
// });

// serve({
//     fetch: app.fetch,
//     port: 3000, },
//     (info) => {
//         console.log("server running on http://localhost:3000");
// });