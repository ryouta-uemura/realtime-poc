import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import * as path from "path";
import { Response, StreamPocClient } from "../src/grpc/poc";

const PORT = 50051;

const client = new StreamPocClient(
    `localhost:${PORT}`,
    grpc.credentials.createInsecure()
);

async function main() {
    console.log("[client]じっけん開始！");
    
    console.log("\n[test] unary");
    await new Promise((resolve) => {
        client.callUnary({ message: "O~i"}, (err: any, response: Response) => {
            console.log(`[client] unary レスポンス受信: ${response.message}`);
            resolve(null);
            }
        )}
    );

    console.log("\n[test] server stream");
    await new Promise((resolve) => {
        const stream = client.callServerStream({ message: "もっとちょうだい"});
        stream.on("data", (response) => {
            console.log(`[client] server stream受信したよ ${response.message}`);
        });
        stream.on("end", (response) => {
            console.log("[client]もう終わりなのぉ..");
            resolve(null);
        });
    });

    console.log("\n[test] client stream");
    await new Promise ((resolve)=> {
        // method call -> writableなsocketがもらえる って感じ？
        const stream = client.callClientStream((err: any, response: Response) => {
            console.log(`[client] 全部打ち切った後にもらったメッセージ: ${response.message}`);
            resolve(null);
        });
        
        stream.write({ message: "弾丸1発目🔫"});
        stream.write({ message: "弾丸2発目🔫"});
        stream.write({ message: "弾丸3発目🔫"});
        stream.end();
    });
    
    console.log("\n[test] duplex stream");
    await new Promise((resolve)=>{
        const stream = client.callBiStream();
        stream.on("data", (response: Response) => {
            console.log(`[client]duplex やまびこ🔁🔁🔁 ${response.message}`);
        });
        stream.on("end", (response: Response) => {
            console.log("[client] duplex ended...");
            resolve(null);
        });

        stream.write({ message: "オラァ!"});

        let count =0;
        for (let i = 0; i<5; i++){
            setTimeout(()=>{
                stream.write({ message: "テキトーなタイミングで打ち込む"});
                count += 1;

                if (count===5) {
                    stream.end();
                }
            }, Math.random() * 1000);
        }
    });
}

main();
