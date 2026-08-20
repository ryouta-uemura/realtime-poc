import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import * as path from "path";

import { 
    StreamPocServer,
    StreamPocService,
    Request,
    Response,
} from "../gen/src/grpc/poc"

const PORT = 50051;

const server = new grpc.Server();

class StreamPocImpl implements StreamPocServer {
    callUnary(call: grpc.ServerUnaryCall<Request, Response>, callback: grpc.sendUnaryData<Response>): void {
        callback(null, { message: `Hello! ${call.request.message} やまびこunary` });
    }

    callServerStream (call: grpc.ServerWritableStream<Request, Response>):void {
        let count = 1;
        const timer = setInterval(()=>{
            call.write({ message: `server streaming ${count}`});
            count++;
            if (count > 3 ){
                clearInterval(timer);
                call.end();
            }
        }, 300);
    }

    callClientStream(call: grpc.ServerReadableStream<Request, Response>, callback: grpc.sendUnaryData<Response>):void {
        let count = 0;
        call.on("data", (req: Request) => {
            console.log(`[server] ${req.message}を受信した`);
            count++;
        });

        call.on("end", ()=>{
            callback(null, {message: `合計 ${count}このリクエストをもらったよ`});
        });
    }

    callBiStream(call: grpc.ServerDuplexStream<Request, Response>): void{
        call.on("data", (req: Request) => {
            console.log(`[server] ${req.message}を受信した`);
            call.write({message: `やまびこ; ${req.message}`})
        });

        call.on("end", ()=>{
            call.end();
        })
    }
}

server.addService(StreamPocService, new StreamPocImpl() as any);

server.bindAsync(`0.0.0.0:${PORT}`, grpc.ServerCredentials.createInsecure(), (err, port) => {
    if (err) { console.error(err); return; }
    console.log("gRPC Insecure server is running on port:", port);
});


