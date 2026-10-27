# Chạy môi trường Smart Interview Coach

Tài liệu dành cho thành viên mới clone repo. Cách chạy khuyến nghị là Docker Compose vì Docker tự nối Frontend, FastAPI Backend và Model Service vào cùng một mạng.

## 1. Yêu cầu

- Git.
- Docker Desktop đang chạy (Windows/macOS) hoặc Docker Engine và Docker Compose v2 (Linux).
- Trình duyệt hiện đại có hỗ trợ webcam và microphone.
- Kết nối Internet trong lần build đầu để tải image, package và mô hình nhận dạng tiếng nói.
- Các cổng `3000`, `8000`, `8091` chưa bị ứng dụng khác sử dụng.

Model Service có thể mất thời gian khởi động lần đầu để tải mô hình. Docker lưu cache mô hình trong volume `huggingface_cache` để những lần sau không phải tải lại.

## 2. Chạy toàn bộ ứng dụng bằng Docker

Mở PowerShell tại thư mục repo:

```powershell
cd D:\duong-dan\Smart-Interview-Coach
```

Tạo file cấu hình môi trường từ mẫu:

```powershell
Copy-Item .env.example .env
```

`GEMINI_API_KEY` là tùy chọn. Nếu không dùng Gemini, mở `.env` và để giá trị này trống. Nếu có API key, đặt key vào `.env`. Không commit `.env` lên Git.

Build và chạy ba service ở nền:

```powershell
docker compose up --build -d
```

Kiểm tra trạng thái:

```powershell
docker compose ps
```

Chờ `model-service` báo mô hình đã tải và sẵn sàng. Sau đó mở:

| Thành phần | Địa chỉ |
|---|---|
| Frontend | <http://localhost:3000> |
| Backend API docs | <http://localhost:8000/docs> |
| Backend health | <http://localhost:8000/health> |
| Model Service health | <http://localhost:8091/health> |

Mở Frontend bằng `localhost` để trình duyệt cho phép cấp quyền camera và microphone. WebSocket được ứng dụng tự kết nối tới `ws://localhost:8000/ws/session`; không cần mở URL WebSocket trực tiếp trên thanh địa chỉ.

## 3. Xem log, cập nhật và dừng

Theo dõi log của tất cả service:

```powershell
docker compose logs -f
```

Theo dõi riêng một service:

```powershell
docker compose logs -f frontend
docker compose logs -f backend
docker compose logs -f model-service
```

Sau khi thay đổi code, build lại service tương ứng. Ví dụ chỉ cập nhật Frontend:

```powershell
docker compose up --build -d frontend
```

Nếu trình duyệt còn hiện giao diện cũ, tải lại mạnh bằng `Ctrl + F5`.

Dừng các container nhưng giữ cache mô hình:

```powershell
docker compose down
```

Khởi động lại sau đó bằng `docker compose up -d`. Lệnh `docker compose down -v` sẽ xóa cả volume cache mô hình, khiến mô hình cần được tải lại ở lần chạy sau; chỉ dùng khi bạn chủ động muốn xóa cache.

## 4. Chạy trực tiếp trên máy để phát triển

Cần Python 3.11, Node.js 20 và mở ba cửa sổ PowerShell. Cách này vẫn cần chạy Model Service vì Backend gửi âm thanh tới dịch vụ đó.

### Cửa sổ 1 — Model Service

```powershell
cd D:\duong-dan\Smart-Interview-Coach\model-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e .
uvicorn gipformer_stt.main:app --host 0.0.0.0 --port 8091
```

### Cửa sổ 2 — Backend

```powershell
cd D:\duong-dan\Smart-Interview-Coach\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
$env:STT_BASE_URL = "http://localhost:8091"
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Nếu dùng Gemini khi chạy local, đặt biến môi trường trong cửa sổ Backend trước khi chạy Uvicorn:

```powershell
$env:GEMINI_API_KEY = "your_api_key"
```

### Cửa sổ 3 — Frontend

```powershell
cd D:\duong-dan\Smart-Interview-Coach\frontend
npm ci
npm run dev
```

Mở <http://localhost:5173>. Frontend mặc định gọi API tại `http://localhost:8000` và WebSocket tại `ws://localhost:8000/ws/session`.

## 5. Một số lỗi thường gặp

- **Cổng đã được sử dụng:** dừng ứng dụng đang chiếm cổng `3000`, `8000` hoặc `8091`, rồi chạy lại.
- **Frontend mở được nhưng báo lỗi Backend:** kiểm tra `docker compose ps` và xem log Backend; nếu chạy local, xác nhận Backend có `STT_BASE_URL=http://localhost:8091`.
- **Backend health chưa sẵn sàng:** Model Service có thể đang tải mô hình. Theo dõi `docker compose logs -f model-service` rồi thử lại sau khi thấy trạng thái sẵn sàng.
- **Không có tiếng hoặc hình:** cấp quyền microphone và webcam cho `localhost` trong trình duyệt và kiểm tra thiết bị đang được hệ điều hành cho phép.
- **Lệnh Docker không chạy:** mở Docker Desktop, chờ Docker báo đang hoạt động, rồi thử lại.

## 6. Cấu trúc dịch vụ

- `frontend`: React + Vite, dùng Nginx để phục vụ bản build trong Docker.
- `backend`: FastAPI, REST API ở cổng `8000`, WebSocket tại `/ws/session`.
- `model-service`: FastAPI + sherpa-onnx Gipformer STT, cổng `8091`.

Trong Docker, Backend kết nối Model Service qua tên service `model-service`. Khi chạy Backend trực tiếp trên máy, dùng địa chỉ `http://localhost:8091` như hướng dẫn ở trên.
