import * as http from "http";
const PORT = 3000;

const apiFunctions = {
    add: (a:number, b:number) => a+b,
    greeting:(name:string)=> `こんにちは、${name}さん`,
    getServerStatus: ()=>({ status: "OK", uptime: process.uptime() }), // process.uptime() returns the time the current Node process has been running.
};

const server = http.createServer((req, res) => {
    console.log("got req", req);
    res.setHeader("Access-COntrol-Allow-Origin", "*");
    res.setHeader("Access-COntrol-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {res.end(); return};

    if (req.url === "/rpc" && req.method === "POST") {
        let body = "";
        req.on("data", chunk => body += chunk);
        req.on("end", ()=>{
            try {
                const { method, args } = JSON.parse(body);
                console.log(`\n RPC受信: 関数${method}が引数 ${args}でリモート呼び出し`);

                if (method in apiFunctions) {
                    const fn = apiFunctions[method as keyof typeof apiFunctions];
                    const result = fn(...args); // call func
                    res.writeHead(200, {"Content-Type": "application/json"});
                    res.end(JSON.stringify({ result }));
                } else {
                    res.writeHead(400);
                    res.end(JSON.stringify({error: "Invalid JSON"}));
                }   
            } catch (err) {
                res.writeHead(400);
                res.end(JSON.stringify({error: "Invalid JSON"}));
            }
        });
        return;
    }

    res.writeHead(404).end();
});

server.listen(PORT);
