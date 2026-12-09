# 🤟 SignMate

**Learn signs. Practice together. Connect with confidence.**

A Vietnamese sign language learning app built for **AISC 2026** — featuring guided lessons, camera-based practice, sign translation, and peer connection.

**React 19 · Vite 8 · Tailwind CSS 4 · Spring Boot · FastAPI**

[🚀 Setup & run](#2--setup--run) · [📦 Build](#4--build--preview) · [🔧 Troubleshooting](#6--troubleshooting)

## 1. 🧰 Requirements

The Docker setup uses **Windows + PowerShell**, Git, and Docker Desktop in Linux
container mode. Teammates using the shared host only need a browser.

For the optional development setup, install these tools on your machine:

| Install | Version / configuration |
| --- | --- |
| Git | Available in PATH |
| Node.js + npm | Node.js 22.13+ within 22.x, or 24+ |
| Java JDK | 17; set `JAVA_HOME` to the JDK folder |
| Python | 3.11, 64-bit; add to PATH |

Internet access is required for dependencies, AI models, and the video dataset. All frontends in the shared demo connect to one SignMate backend. Docker runs the backend and PostgreSQL on the designated host.

| Repository | Service | Port |
| --- | --- | --- |
| [Frontend](.) | Web interface | `5173` |
| [Backend](../backend) | Accounts, lessons, progress | `8080` |
| [HandSign](https://github.com/quan14333/HandSign) | Camera practice evaluation | `8002` |
| [fast-api-trans-vsl](https://github.com/tapu25z/fast-api-trans-vsl) | Text, speech, and sign video translation | `8003` |

## 2. 🚀 Setup & run

Lần đầu, làm theo [hướng dẫn cài đặt ở README chính](../README.md#chạy-trên-một-máy-mới-windows).
Để build lại sau khi sửa frontend, chạy từ thư mục gốc `SignMate`:

```powershell
cd backend
$env:BUILDX_BUILDER = "signmate-builder"
docker compose -p signmate up -d --build --no-deps frontend
```

Mở [localhost:3080](http://localhost:3080).

## 3. ⚡ Run again

**Chạy lại**

```powershell
docker compose -p signmate up -d --no-build
```

Mở [localhost:3080](http://localhost:3080). Máy cùng mạng mở `http://<IP-máy-chủ>:3080`.

**Dừng**

```powershell
docker compose -p signmate stop
```

## Sửa giao diện nhanh khi Docker đang chạy

Giữ SignMate chạy trong Docker. Mở PowerShell tại thư mục `frontend`:

```powershell
npm ci
npm run dev:docker
```

Chạy `npm ci` lần đầu hoặc khi `package-lock.json` thay đổi. Mở [localhost:5173](http://localhost:5173). Vite tự cập nhật giao diện khi lưu file và chuyển các yêu cầu API sang SignMate Docker ở cổng 3080. Nếu đã đổi cổng Docker, đặt `$env:SIGNMATE_WEB_PORT` theo cổng đó trước khi chạy Vite.

## 4. 📦 Build & preview

Inside `frontend`, stop the dev server and run:

```powershell
npm run build
npm run preview -- --port 5173 --strictPort
```

Open **[localhost:5173](http://localhost:5173)**. Keep the backend and both AI services running.

| Command | Result |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production frontend files in `dist/` |
| `npm run preview` | Local preview of the build |
| `npm run lint` | ESLint checks |

### 🌐 Deploy

- Set `VITE_*` values before building; rebuild after changing them.
- Serve `dist/` over HTTPS with an `index.html` fallback for frontend routes.
- Point `VITE_API_BASE_URL` to the deployed backend and set its `CORS_ALLOWED_ORIGINS` to the frontend origin.
- Route `/handsign` to HandSign and `/vsl` to the translation API, stripping those prefixes and forwarding media requests too. Vite's local proxy is not included in `dist/`.
- Alternatively, configure the two AI URLs and their services' CORS settings. Place public HandSign access behind an authenticated gateway with request limits.

The frontend build contains only the web interface; deploy the backend and AI services separately. Never put API keys or server passwords in `VITE_*` variables or commit `.env` files.

## 5. 🗄️ Optional isolated local databases

The setup above uses a shared Docker host. The options below start a separate local demo with its own database. Run only one backend on port `8080` at a time.

### H2

For an isolated local environment, run `powershell -ExecutionPolicy Bypass -File .\run-local.ps1` inside the backend repository. Keep its `data/` folder to preserve local data.

### PostgreSQL

Install PostgreSQL, then run inside the backend repository:

```powershell
.\setup-postgres.ps1
.\run-postgres.ps1
```

Setup asks for the administrator's `postgres` password and creates the `signmate` role/database if missing. The run command uses the **`signmate` password**. The setup script defaults to PostgreSQL 18.

### Docker

Start Docker Desktop with Linux containers. Inside the backend repository, copy `.env.example` to `.env`, set your own `DATABASE_PASSWORD`, then run:

```powershell
docker compose up --build -d backend
```

Compose starts the backend and PostgreSQL; run the frontend and AI services separately. Stop with `docker compose down`; avoid `-v` to keep database data.

H2, local PostgreSQL, and Docker use separate databases. See the [backend setup guide](../backend/README.md) for configuration details.

## 6. 🔧 Troubleshooting

| Problem | Fix |
| --- | --- |
| Command not found | Check the required version and PATH, then open a new terminal. For Java, also check `JAVA_HOME` and `javac`. |
| PowerShell blocks scripts | For this trusted checkout, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in the current terminal. |
| Registration/login fails | Check backend health and `VITE_API_BASE_URL`. For 401/403 responses, sign in again. |
| Accounts or friends differ between machines | Check that every frontend uses the shared Docker host through `VITE_API_BASE_URL`. |
| Shared backend fails to start | On the Docker host, run `docker compose -p signmate logs --tail 100 backend`. |
| Flyway: applied migration not resolved locally: 2 | On the restored Docker host, set `SIGNMATE_FLYWAY_LOCATIONS=classpath:db/migration,classpath:db/seed` in the backend `.env` and run the shared backend startup command again. |
| CORS error | Use `http://localhost:5173`, or update backend `CORS_ALLOWED_ORIGINS` to match your frontend origin and restart. |
| Port already in use | Stop the previous service with `Ctrl+C`. |
| H2 database locked | Stop the previous backend or disconnect the database viewer; do not delete the database file. |
| Practice API fails | Check HandSign on port `8002`, its `/lessons` endpoint, and the downloaded model. |
| Translation fails | Check port `8003`, the Ollama key, network access, model downloads, and dataset videos. Read the translation terminal's error. |
| Dataset download interrupted | Rerun `scripts/download_kaggle_dataset.py` with the translation environment's Python. |
| `fastdtw` installation fails | Use Python 3.11 64-bit; install Microsoft C++ Build Tools if the pip error requests a C++ compiler. |
| Camera/microphone unavailable | Allow browser permissions and use localhost or HTTPS, including on phones. |
| Environment changes not applied | Check `.env.local` overrides, restart Vite, and rebuild if previewing `dist/`. |

## 👥 Contributors

- [Trần Thị Hồng Thanh](https://github.com/ThankTran)
- [Nguyễn Ngọc Lan Anh](https://github.com/ngnlananh)
- [Đào Thị Mai Chi](https://github.com/maichidao)

## 📄 License

[MIT License](LICENSE).
