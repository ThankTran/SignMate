# Video call giữa hai mạng

Hai thiết bị phải mở **cùng một SignMate qua HTTPS**, đăng nhập hai tài khoản khác nhau
và dùng chung backend/database. `http://localhost` chỉ dùng để thử trên chính máy đó;
truy cập bằng `http://192.168.x.x` trên điện thoại không đủ điều kiện cấp quyền camera.

## TURN có sẵn (dịch vụ cloud)

Điền vào `backend/.env`:

```dotenv
TURN_URL=turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp,turns:turn.example.com:5349?transport=tcp
TURN_USERNAME=your-provider-username
TURN_CREDENTIAL=your-provider-password
TURN_SHARED_SECRET=
TURN_ICE_TRANSPORT_POLICY=all
```

Dùng chính xác URL/port và tài khoản do nhà cung cấp cấp; bỏ URL TLS nếu dịch vụ không hỗ trợ.
TURN cần truy cập được từ Internet. Không dùng `localhost`, `backend`, `turn` hoặc IP LAN
làm hostname TURN cho hai thiết bị khác mạng.

Từ thư mục `backend`, áp dụng cấu hình:

```powershell
docker compose up -d --build backend frontend
```

Frontend lấy cấu hình bằng API đăng nhập `GET /api/calls/ice-config`, có `Cache-Control: no-store`.
Sau khi đã build phiên bản này, thay TURN chỉ cần `docker compose up -d backend`
và bắt đầu cuộc gọi mới; không cần build lại frontend. Nếu chạy ngoài Docker/Vercel,
đặt cùng các biến `TURN_*` trong môi trường tiến trình backend.

Không cần đặt `VITE_TURN_*` trong Docker. Các biến đó chỉ dành cho ghi đè khi phát triển,
được nhúng vào JavaScript lúc build và sẽ thay cấu hình runtime nếu có.

## Tự chạy Coturn trên Linux VPS

File `docker-compose.turn.yml` chạy độc lập với stack AI, dùng host networking trên Linux.
Copy file này và tạo `.env` bên cạnh trên VPS:

```dotenv
TURN_REALM=turn.example.com
TURN_EXTERNAL_IP=203.0.113.10
TURN_SHARED_SECRET=replace-with-a-long-random-secret
```

Thay domain, IP ví dụ bằng máy chủ thật. Với VPS có NAT 1:1, Coturn có thể cần
`TURN_EXTERNAL_IP=public-ip/private-interface-ip`. DNS trỏ về IP public của VPS.
Mở firewall/security group: **3478 TCP + UDP**, **49160–49200 UDP**.
NAT phải giữ nguyên ánh xạ port cho dải relay. Khởi động:

```sh
docker compose --env-file .env -f docker-compose.turn.yml up -d
```

Ở backend SignMate, dùng cùng secret:

```dotenv
TURN_URL=turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp
TURN_SHARED_SECRET=the-same-secret-as-coturn
TURN_USERNAME=
TURN_CREDENTIAL=
TURN_ICE_TRANSPORT_POLICY=all
```

Backend tạo username chứa thời điểm hết hạn và HMAC-SHA1 tương thích Coturn, hiệu lực
24 giờ từ khi vào phòng. Shared secret không gửi xuống trình duyệt.
Đồng bộ giờ VPS/backend. Cuộc gọi vượt 24 giờ cần vào lại để lấy thông tin mới.

Compose mẫu chưa bật TURN TLS. Với mạng chỉ cho TLS/443, dùng dịch vụ TURN có
`turns:...:443?transport=tcp`, hoặc cấu hình Coturn với chứng chỉ hợp lệ và listener TLS
theo [tài liệu Coturn](https://github.com/coturn/coturn/blob/master/examples/etc/turnserver.conf).
Reverse proxy HTTP cho website không thay thế được TURN relay.

## Kiểm tra luồng thật

Nếu chưa có domain/VPS, có thể dùng [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
cho website và đăng ký TURN riêng từ [Open Relay/Metered](https://www.metered.ca/tools/openrelay/).
Tunnel HTTPS phục vụ website/API; media vẫn cần TURN được kiểm tra hoạt động.
Trong buổi chuẩn bị test này, endpoint static-auth công khai không trả về relay candidate;
không dùng credentials chung đó làm cấu hình mặc định.

`scripts/public-call-proxy.mjs` phục vụ bản build tại `frontend/dist` và proxy `/api/*`
đến backend local ở port 18080, chỉ lắng nghe loopback port 3081. Công cụ này không
phục vụ source hoặc `.env`; các route AI không nằm trong phạm vi proxy test này.
Sau khi chạy backend và build frontend với `VITE_API_BASE_URL=/`, chạy:

```powershell
# Từ thư mục gốc SignMate, mỗi tiến trình chạy trong terminal riêng.
node backend/scripts/public-call-proxy.mjs
# Nếu đã có cloudflared trong PATH:
cloudflared tunnel --protocol http2 --url http://127.0.0.1:3081
```

Mở cùng URL HTTPS được cloudflared in ra trên cả hai thiết bị. Link tạm chỉ hoạt động
khi máy chạy backend, proxy và tunnel vẫn bật. Đăng nhập hai tài khoản test khác nhau.
Proxy này chỉ dùng để thử gọi video, không thay thế triển khai Docker/VPS đầy đủ.

1. Đặt `TURN_ICE_TRANSPORT_POLICY=relay`, áp dụng lại backend. Chế độ này buộc media đi
   qua TURN; backend từ chối cấu hình relay thiếu URL hoặc credentials.
2. Mở website HTTPS bằng laptop Wi-Fi và điện thoại 4G/5G, đăng nhập hai tài khoản.
3. Cùng chọn ít nhất một chủ đề trùng nhau và cùng bấm tìm. Hệ thống không tự ghép bot.
   Hoặc gửi lời mời bạn bè và chấp nhận trên thiết bị còn lại.
4. Cả hai vào phòng sau bước kiểm tra thiết bị. Kiểm tra hình và tiếng hai chiều,
   tắt/bật camera/mic, gửi reaction, kết thúc từ một bên.
5. Trong `chrome://webrtc-internals`, selected candidate pair phải có candidate type
   `relay`, đồng thời audio/video `bytesReceived` tăng ở cả hai bên.
6. Trả policy về `all` để ưu tiên đường trực tiếp khi có thể và dùng TURN khi cần.

Trong Network, `/api/matching` phải trả cùng call ID và hai role caller/callee;
`/api/calls/{id}/signals` phải có offer, answer và ICE. Màn tìm mãi: kiểm tra hai tài khoản,
chủ đề chung và backend chung. Đã ghép nhưng không có media: kiểm tra HTTPS/quyền thiết bị,
TURN URL, credentials và firewall. API signaling dùng HTTP polling, không yêu cầu WebSocket.

## Kiểm thử kỹ thuật

```powershell
cd frontend
node --test tests/call-peer.test.js tests/rtc-config.test.js tests/video-call-mode.test.js
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Mở `/tests/webrtc-media.html` trên dev server để thử hai RTCPeerConnection thật với
camera/audio tổng hợp; test kiểm tra RTP hai chiều, reaction, thay media và ICE restart.
Để kiểm tra TURN, trước khi bấm Run đặt `window.__RTC_CONFIG__` trong console thành
cấu hình lấy từ API (gồm `iceServers`, `iceTransportPolicy: "relay"`). Không chia sẻ
credentials/log chưa che thông tin xác thực.

`/tests/webrtc-call-hook.html?call=<call-id>&step=devices` kiểm tra thêm luồng React
thực tế với API đang chạy. Dùng hai browser context đã đăng nhập, cùng call ID từ
matchmaking; bấm Join trên cả hai. Trang này dùng camera/audio tổng hợp, không lấy
thiết bị thật. Có thể trì hoãn request `/api/calls/ice-config` để kiểm tra media đến
trước cấu hình TURN. Các trang test chỉ phục vụ qua dev server, không có trong build Docker.

Đã kiểm chứng local: hai browser context riêng đăng nhập qua HTTP, ghép cùng call ID,
lấy TURN runtime từ Spring Boot, nhận RTP audio/video hai chiều với candidate `relay`,
reaction, thay media, kết thúc đồng bộ. Kiểm tra riêng TURN/UDP, TURN/TCP và ICE restart
bằng Coturn Docker. Đây chưa phải phép thử trên hai thiết bị vật lý Wi-Fi/4G.

```powershell
cd backend
.\invoke-maven.ps1 -B -ntp '-Dtest=CallIceConfigTest,CallConcurrencyTest,ApiIntegrationTest' test
```
