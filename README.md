# SignMate

Ứng dụng học Ngôn ngữ ký hiệu Việt Nam của nhóm PIPIEN.

| Thư mục | Thành phần |
| --- | --- |
| `frontend` | Giao diện React và Nginx |
| `backend` | Spring Boot, PostgreSQL và Docker Compose |
| `HandSign` | API chấm động tác qua camera |
| `fast-api-trans-vsl` | API dịch ký hiệu và tra cứu từ vựng |

## Chuẩn bị lần đầu

Mở Docker Desktop ở chế độ Linux containers. Từ thư mục gốc, sao chép mẫu cấu hình rồi đặt `DATABASE_PASSWORD` trong file mới:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
```

Tải model HandSign một lần với Python 3.10–3.12:

```powershell
Push-Location .\HandSign
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
.\.venv-handsign\Scripts\python.exe .\scripts\download_model.py
Pop-Location
```

Tải dữ liệu video đầy đủ cho API dịch nếu cần. Các luồng gọi Ollama Cloud dùng
`OLLAMA_API_KEY` trong `fast-api-trans-vsl/.env`.

```powershell
Push-Location .\fast-api-trans-vsl
python .\scripts\download_kaggle_dataset.py
Pop-Location
```

## Chạy bằng Docker

Các lệnh dưới đây chạy trong thư mục `backend`.

```powershell
docker compose -p signmate up -d --build
```

Mở [SignMate](http://localhost:3080). Sau lần build đầu, dùng `docker compose -p signmate up -d`
để chạy lại hoặc `docker compose -p signmate stop` để dừng.

Khi chỉ sửa giao diện, chạy `docker compose -p signmate up -d --build --no-deps frontend`.
Xem [README frontend](frontend/README.md) nếu Docker báo `exec format error`.

Máy mới tạo cơ sở dữ liệu PostgreSQL riêng. Để dùng lại dữ liệu DEMO đã có,
khôi phục từ bản sao lưu hoặc gắn đúng volume hiện có trên cùng máy chủ.
Mật khẩu, bản sao cơ sở dữ liệu, trọng số model và bộ video tải đầy đủ được chuẩn bị riêng.

## Giấy phép

Mã nguồn SignMate do chủ sở hữu phát hành được cấp phép theo [MIT](LICENSE).
Mã nguồn, mô hình, bộ dữ liệu và tài nguyên của bên thứ ba tuân theo điều khoản của nguồn tương ứng.
