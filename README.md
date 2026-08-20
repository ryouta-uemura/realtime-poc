このrepoは主にGeminiによる生成を原本とした私の手による拙い写経により作成されておりますため、ミスやエラーが混入している可能性があります。
また深夜テンションによる変なコメントや脳への定着を強めるための冗長なコメントが含まれています。
その代わりに、オーガニックで体に優しく、温かみのあるコードとなっております。

# realtime通信方式のdemo
チャットアプリを題材に取り,以下の4つの通信方式を対応しました。
- Long Polling
- Server-Sent Events
- websocket
- WebRTC

なお、インジェクション(XSS)し放題であることが確認されております.

# WebRTCの拡張
## 会話
せっかくなのでチャットだけでなく音声対話できる機能を追加.

## TURN導入
ネットワークポリシーの厳しい環境などにおいて、WebRTCが機能しないことが判明したため、
TURNサーバーを導入し、同一環境における成功を確認しました。
(これを今書いている際だいぶ忘れてるけども、Signalingが失敗しちゃってた気がする, 理由はなんでだっけか. )

# realtime通信の手実装
honoのライブラリを使って実装すると、socketの操作などがかなり隠蔽されてしまい、
面白くなかったので手で実装してみました.
今見るとSSEの方のデモちょっと微妙かな. 

# HTTP1.0, HTTP1.1, HTTP2.0の違い
socketの生成数などを主に比較しました.

# HTTP2.0のお手製実装
1. frameの作成と解釈処理を実装
2. Request-Response単位のHead of Line Blockingが解消されることを検証するdemo
3. TODO: HPACK対応

# gRPC
ただただライブラリを使ってgRPCサーバーを立てて, 4つの通信方式で遊びました.
- callUnary
- callServerStream
- callClientStream
- callBiStream
