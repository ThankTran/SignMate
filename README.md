# SignMate

Ứng dụng học Ngôn ngữ ký hiệu Việt Nam của nhóm PIPIEN.

| Thư mục | Thành phần |
| --- | --- |
| `frontend` | Giao diện React và Nginx |
| `backend` | Spring Boot, PostgreSQL và Docker Compose |
| `HandSign` | API chấm động tác qua camera |
| `fast-api-trans-vsl` | API dịch ký hiệu và tra cứu từ vựng |

Nếu nhóm đã có máy chủ SignMate, mở `http://<IP-máy-chủ>:3080` trong cùng mạng để dùng chung tài khoản và tiến độ. Camera và micro trên máy khác cần địa chỉ HTTPS đáng tin cậy.

## Chạy trên một máy mới (Windows)

### 1. Tải mã nguồn và mở Docker Desktop

Mở Docker Desktop ở chế độ **Linux containers**. Sau đó chạy trong PowerShell:

```powershell
git clone https://github.com/ThankTran/SignMate.git
cd SignMate
docker version
docker compose version
```

Nếu bạn đã clone, mở PowerShell ở thư mục gốc `SignMate` và bắt đầu ở bước 2. Lần đầu cần Internet. Image AI và dữ liệu video có thể dùng nhiều GB trên ổ lưu trữ của Docker và ổ chứa repo.

### 2. Tạo cấu hình PostgreSQL

Từ thư mục gốc `SignMate`:

```powershell
if (-not (Test-Path .\backend\.env)) {
    Copy-Item .\backend\.env.example .\backend\.env
}
notepad .\backend\.env
```

Nếu dùng database trống, tự đặt mật khẩu mạnh ở dòng `DATABASE_PASSWORD`, thay giá trị mẫu. Nếu dùng lại database DEMO trên cùng máy, làm theo mục [Dùng lại dữ liệu DEMO](#dùng-lại-dữ-liệu-demo-trên-cùng-máy) trước khi khởi động. Chỉ người vận hành backend cần giữ mật khẩu này.

### 3. Tải model HandSign một lần

Cài Python 3.10–3.12 và thêm vào PATH nếu máy chưa có. Từ thư mục gốc, chạy:

```powershell
Push-Location .\HandSign
python -m venv .venv-model
.\.venv-model\Scripts\python.exe -m pip install "numpy>=1.26,<2" "huggingface-hub>=0.34,<1"
.\.venv-model\Scripts\python.exe .\scripts\download_model.py
Pop-Location
```

Model nằm ở `HandSign/artifacts/recognition_model/`. Nếu đã có thư mục model đầy đủ từ bản DEMO, có thể sao chép thư mục đó thay cho bước tải.

### 4. Chuẩn bị API dịch đầy đủ (nếu cần)

Các video mẫu đi kèm repo dùng được ngay. Để bổ sung toàn bộ video tra cứu, chạy:

```powershell
Push-Location .\fast-api-trans-vsl
python .\scripts\download_kaggle_dataset.py
Pop-Location
```

Nếu nguồn video đầu tiên không tải được, script thử Kaggle. Khi cần, cài và đăng nhập Kaggle CLI rồi chạy lại. Các chức năng dùng Ollama Cloud cần `fast-api-trans-vsl/.env`, tạo từ `.env.example` và điền `OLLAMA_API_KEY`.

### 5. Chọn builder và chạy lần đầu

Từ thư mục gốc `SignMate`, chạy toàn bộ khối sau trong **cùng một cửa sổ PowerShell**:

```powershell
cd backend
docker buildx inspect signmate-builder *> $null
if ($LASTEXITCODE -ne 0) {
    docker buildx create --name signmate-builder --driver docker-container --driver-opt default-load=true
    if ($LASTEXITCODE -ne 0) { throw "Không tạo được signmate-builder. Kiểm tra Docker Desktop." }
}
$env:BUILDX_BUILDER = "signmate-builder"
docker compose -p signmate config --quiet
if ($LASTEXITCODE -ne 0) { throw "Cấu hình Compose chưa hợp lệ." }
docker compose -p signmate up -d --build
docker compose -p signmate ps
```

`signmate-builder` tránh lỗi `exec /bin/sh: exec format error` đã gặp với builder mặc định trên máy DEMO. Lần build đầu có thể mất vài phút hoặc lâu hơn do phải tải thư viện AI.

### 6. Kiểm tra và mở ứng dụng

Vẫn ở thư mục `backend`:

```powershell
docker compose -p signmate ps
Invoke-RestMethod http://localhost:8080/actuator/health
Invoke-RestMethod http://localhost:3080/vsl/health
```

Khi backend trả `UP`, mở [localhost:3080](http://localhost:3080). Nếu chưa sẵn sàng, chờ thêm rồi kiểm tra log dịch vụ:

```powershell
docker compose -p signmate logs --tail 80 backend handsign vsl
```

## Chạy lại, dừng và cập nhật

Chạy các lệnh sau từ thư mục `backend`.

| Việc cần làm | Lệnh |
| --- | --- |
| Chạy lại bằng các image đã build | `docker compose -p signmate up -d --no-build` |
| Dừng, giữ dữ liệu | `docker compose -p signmate stop` |
| Build lại riêng frontend | `docker compose -p signmate up -d --build --no-deps frontend` |
| Build lại toàn bộ sau khi cập nhật mã | `docker compose -p signmate up -d --build` |

Trước mọi lệnh có `--build`, đặt lại `$env:BUILDX_BUILDER = "signmate-builder"` nếu bạn vừa mở PowerShell mới. Nếu gặp `no configuration file provided`, kiểm tra đang đứng trong thư mục `backend`.

## Dùng lại dữ liệu DEMO trên cùng máy

Volume cũ của DEMO là `signmate-shared_signmate-db`. Muốn dùng đúng dữ liệu đã có, dừng Compose trong bản DEMO trước, rồi sao chép cả `.env` và `docker-compose.override.yml` từ backend DEMO sang thư mục `backend` của bản clone trên **cùng máy chủ**. Chỉ sao chép khi đã xác nhận đó là cấu hình đang dùng cho volume cũ. `.env` cũ chứa mật khẩu PostgreSQL và cấu hình Flyway của bản dữ liệu đã nhập.

Kiểm tra tên volume trước khi chạy:

```powershell
docker volume inspect signmate-shared_signmate-db --format '{{.Name}}'
$config = docker compose -p signmate config --format json | ConvertFrom-Json
$config.volumes.'signmate-db'.name
```

Hai dòng kết quả cần cùng là `signmate-shared_signmate-db`. Trên máy khác, dữ liệu cũ chỉ có thể dùng chung qua máy chủ hiện tại hoặc bằng cách khôi phục bản sao lưu. Giữ các file cấu hình có mật khẩu, database, trọng số model và bộ video tải về ngoài Git.

Để Ollama tạo tình huống cho đề luyện AI, đặt thêm `OLLAMA_API_KEY` trong `backend/.env` khi chạy Compose hoặc trong **Vercel → Environment Variables**. Khi thiếu khóa hoặc dịch vụ trả đề không hợp lệ, backend tạo đề từ danh mục ký hiệu được HandSign hỗ trợ.

## Cập nhật demo EC2

Sau khi commit/push nhánh, tạo PR và merge vào `main`, chạy trong Session Manager:

```bash
sudo -iu ubuntu
cd ~/SignMate
git switch main
git pull --ff-only origin main
bash backend/deploy-ec2.sh
```

Lệnh dành cho EC2 đã có `backend/dc` và `backend/compose.ec2.yaml`. Script tải những video bài học còn thiếu từ nguồn QIPEDC vào `fast-api-trans-vsl/data/kaggle_dataset/videos`, kiểm tra đủ dữ liệu rồi mới build frontend và tạo lại frontend/VSL. Các video có sẵn được giữ lại; dữ liệu bài học được lấy từ `theoryVocabularyMap.json`, không cần tải toàn bộ kho video. Nếu tải thất bại, script dừng trước khi cập nhật container và có thể chạy lại.

Chỉ pull code hoặc build image không tải bộ video ngoài Git. Thiếu các file này khiến phần lý thuyết báo “Thư viện video chưa sẵn sàng” (HTTP 503). Kiểm tra riêng mà không tải:

```bash
python3 fast-api-trans-vsl/scripts/download_kaggle_dataset.py --lessons --check
```

## Triển khai Vercel

Gọi video giữa hai mạng cần TURN và website HTTPS. Xem [cấu hình TURN cho Docker và kiểm tra video call](backend/docs/VIDEO_CALL.md).

1. Tạo một PostgreSQL trống dành riêng cho SignMate. Nếu dùng chung bản Preview với nhóm, tạo một database Preview riêng. Flyway tạo cấu trúc và nạp dữ liệu học có sẵn khi backend khởi động.
2. Import repo GitHub vào **một** project Vercel. Đặt Root Directory ở gốc repo để Vercel đọc [vercel.json](vercel.json).
3. Thêm các biến sau trong **Settings → Environment Variables**, rồi tạo Preview Deployment.

| Biến | Giá trị |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod,vercel` |
| `PORT` | `8080` |
| `DATABASE_URL` | `jdbc:postgresql://HOST:5432/DATABASE?sslmode=require` |
| `DATABASE_USERNAME` | User của database mới |
| `DATABASE_PASSWORD` | Mật khẩu của database mới |
| `CORS_ALLOWED_ORIGINS` | URL HTTPS của site, ví dụ `https://signmate.example.com` |

Vercel cấp `HANDSIGN_API_URL` và `VSL_API_URL` cho Spring Boot qua service bindings. Trình duyệt gọi `/api/*`, `/handsign/*` và `/vsl/*` trên cùng domain. Các lệnh gửi dữ liệu đến AI yêu cầu đăng nhập.

Để kiểm tra routing trên máy bằng Vercel CLI, bật Docker Desktop và chạy từ gốc repo. Các giá trị sau dùng database H2 cục bộ cho lần thử.

```powershell
$env:SPRING_PROFILES_ACTIVE = "local,vercel"
$env:SPRING_DATASOURCE_URL = "jdbc:h2:mem:signmate;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1"
$env:VITE_AI_GATEWAY = "true"
$env:VITE_MEDIA_UPLOAD_MIB = "4"
$env:VITE_API_BASE_URL = "/"
npx vercel@latest dev --local
```

Nếu Windows báo `EPERM` khi Vercel CLI tạo symlink, dùng Preview Deployment để kiểm tra routing hoặc chạy CLI trong môi trường Linux có Docker.

Sau khi lên Preview, thử tải trực tiếp một trang con, mở `/vsl/health`, đăng ký tài khoản, chấm một clip và dịch một câu ngắn. Bản Vercel nhận tệp tối đa 4 MB, giới hạn video ghép ở 3 MiB trước khi mã hóa và dùng bộ clip có trong repo. Dùng Docker Compose cho clip lớn và kho video đầy đủ.

## CI/CD

- GitHub Actions build frontend bằng cấu hình Vercel, chạy Maven `verify` và chạy kiểm thử HandSign/VSL trên CPU khi có push hoặc pull request vào `main`.
- Vercel tiếp tục deploy tự động từ `main`. Sau khi Vercel báo deploy Production thành công, workflow **SignMate Production smoke** kiểm tra trang chủ, xác thực Spring Boot, VSL và HandSign trên domain công khai. Có thể chạy lại từ **GitHub → Actions → SignMate Production smoke → Run workflow**.
- Để chặn phát hành khi CI lỗi, chọn ba check của **SignMate CI** trong **Vercel → Settings → Deployment Checks** sau khi GitHub đã ghi nhận lần chạy đầu. **Production smoke** chạy sau deploy và báo lỗi API.

## Sử dụng SignMate

1. Mở SignMate ở địa chỉ `http://localhost:3080`, chọn **Đăng ký miễn phí**, rồi đăng nhập và hoàn tất thiết lập hồ sơ.
2. Trong **Lộ trình học**, chọn bài phù hợp để xem ký hiệu mẫu và làm bài tập. Bạn có thể quay lại lộ trình để theo dõi tiến độ.
3. Mở **Luyện tập với AI**, chọn **Luyện tập trước camera** và cấp quyền camera cho trình duyệt. Chọn ký hiệu và đưa tay vào khung hình để nhận phản hồi.
4. Trong **Dịch ký hiệu VSL**, nhập nội dung tiếng Việt hoặc chọn từ vựng có sẵn để xem video ký hiệu tương ứng.
5. Trong **Bạn bè**, tìm người dùng khác, gửi lời mời kết bạn và bắt đầu cuộc gọi video để luyện giao tiếp. Cấp quyền camera và micro khi trình duyệt yêu cầu.

## Giấy phép

Mã nguồn SignMate do chủ sở hữu phát hành được cấp phép theo [MIT](LICENSE).
Mã nguồn, mô hình, bộ dữ liệu và tài nguyên của bên thứ ba tuân theo điều khoản của nguồn tương ứng.
