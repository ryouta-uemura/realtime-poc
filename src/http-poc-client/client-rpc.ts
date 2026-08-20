// proxyというものを使って実装してみる
function createRpcClient(endpoint: string) {
    return new Proxy({} as any, {
        get(target, propKey) {
            const methodName = String(propKey);


            return async function (...args: any[]) {
                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: {"Content-Type": "application/json"},
                    body: JSON.stringify({method: methodName, args}),
                })

                const data = await response.json();
                if (data.error) throw new Error(data.error);
                return data.result;
            }
        },
    });
}

async function main() {
    const rpc = createRpcClient("http://localhost:3000/rpc");

    console.log("--- rpc client started ---");

    const sum = await rpc.add(5,3);
    console.log(`rpc.add(5,3)の結果:${sum}`);
    
    const msg = await rpc.greeting("hage");
    console.log(`rpc.greeting(hage)の結果:${msg}`);
    
    const status = await rpc.getServerStatus();
    console.log(`rpc.getServerStatus()の結果:${JSON.stringify(status)}`);
}

main();
