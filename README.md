# Smart Interview Coach

> **Bài tập lớn môn Tương tác Người – Máy (INT2041 1) • Nhóm 11**  
> Hệ thống hỗ trợ luyện phỏng vấn đa phương thức tiếng Việt không gây xao nhãng  
> **Trải nghiệm trực tuyến:** [https://smart-interview-coach.japaneast.cloudapp.azure.com](https://smart-interview-coach.japaneast.cloudapp.azure.com) (link chính) · [https://20-243-153-67.sslip.io/](https://20-243-153-67.sslip.io/) (dự phòng) · **Mã nguồn:** [github.com/Duy1002/Smart-Interview-Coach](https://github.com/Duy1002/Smart-Interview-Coach)

---

## 1. Giới thiệu dự án

**Smart Interview Coach** là ứng dụng web giúp sinh viên và ứng viên tự luyện trả lời phỏng vấn trực tuyến trước camera và micro. Hệ thống kết hợp theo dõi đa phương thức theo thời gian thực gồm **tốc độ nói (Rolling WPM 5s)**, **11 từ đệm tiếng Việt**, và **hướng quay đầu 3D (Head Pose làm Gaze Proxy)**, đồng thời cung cấp **câu hỏi đào sâu thích ứng (LLM Coach)** và **giọng đọc AI ngoại tuyến (VieNeu-TTS)**.

Các điểm nổi bật theo nguyên tắc Tương tác Người – Máy (HCI):
- **Cảnh báo ngoại biên không gây xao nhãng:** Thay popup chữ / âm thanh bíp bằng viền sáng Glow quanh khung camera kèm bộ lọc **Cooldown ≥ 15 giây**, hạn mức **≤ 3 cảnh báo / 5 phút** và ngưỡng trượt hướng đầu **4s / 3s** (chỉ nhắc khi quay mặt đi quá 3 giây).
- **Hai chế độ phản hồi (A/B):** Cho phép người dùng chọn **Chế độ Yên tĩnh (Mode A)** hoặc **Chế độ Cảnh báo trực tiếp (Mode B)**.
- **Quyền riêng tư (Privacy-by-Design):** Thị giác máy tính xử lý hoàn toàn trên trình duyệt (không gửi hay lưu video gốc); âm thanh PCM16 chỉ xử lý trên RAM nội bộ container và hỗ trợ xóa dữ liệu phiên 1 chạm.

---

## 2. Thành viên & Đóng góp (Nhóm 11)

| STT | Họ và tên | MSSV | Đóng góp | Nhiệm vụ chính |
| :-: | :--- | :---: | :---: | :--- |
| 1 | **Nguyễn Trung Dũng** | 24021434 | **25%** | Kiến trúc 3 tầng React – FastAPI – STT; thu âm PCM16 16 kHz, Silero VAD ONNX & Energy VAD; Model Service Gipformer 1.5; thuật toán WPM & 11 từ đệm tiếng Việt; WebSocket Orchestrator, Docker Compose & đo kiểm định lượng. |
| 2 | **Nguyễn Tường Duy** | 24021450 | **25%** | Module thị giác máy tính phía Client (MediaPipe Face Landmarker); thuật toán ước lượng Yaw/Pitch/Roll, hiệu chuẩn góc 1 chạm, 3 tư thế ngồi & mức nhạy; cửa sổ trượt 4s/3s & cổng kiểm định chất lượng 3 tầng. |
| 3 | **Đỗ Văn Đức** | 24021410 | **25%** | Nghiên cứu HCI (Persona, HTA, User Journey, Norman 7 bước, QOC, 10 Heuristic Nielsen) & tổ chức User Study đối chứng A/B (SUS); xây dựng 5 kịch bản chuẩn hóa, LLM Coach + fallback cục bộ & giọng đọc VieNeu-TTS. |
| 4 | **Hoàng Thị Thi** | 24021633 | **25%** | Thiết kế & cải tiến 4 màn hình giao diện V2 Studio (Welcome, Setup + Consent, Live Studio, Dashboard + Timeline); hỗ trợ HCI, User Study A/B, xây dựng bộ kịch bản câu hỏi; tổng hợp báo cáo & video demo. |

---

## 3. Công nghệ & Mô hình sử dụng

> **Lưu ý về mô hình AI:** Toàn bộ 4 mô hình lõi đều là **mô hình nguồn mở huấn luyện sẵn (pre-trained open-source checkpoints)** được tích hợp chạy cục bộ (ONNX/WASM) — nhóm **không finetune lại trọng số**, mà tập trung thiết kế pipeline đa phương thức, tối ưu suy luận và hiệu chỉnh ngưỡng/hậu xử lý cho tiếng Việt.

| Thành phần | Công nghệ & Mô hình sử dụng |
| :--- | :--- |
| **Frontend Web (Port 3000)** | React, TypeScript, Vite, Tailwind CSS, Web Audio API (`PCM16 16 kHz` thu âm & Jitter-Buffered Playback) |
| **Thị giác máy tính (Client)** | `@mediapipe/tasks-vision` — checkpoint pre-trained `face_landmarker.task` (float16), chạy cục bộ trên trình duyệt (GPU → fallback CPU) |
| **Backend Orchestrator** | FastAPI, WebSocket (`/ws/session`), Silero VAD ONNX (`snakers4/silero-vad`) + Energy VAD, Alert Engine |
| **STT tiếng Việt (Port 8091 nội bộ)** | Pre-trained `g-group-ai-lab/gipformer1.5-68M-rnnt` (Hugging Face) chạy qua `k2-fsa/sherpa-onnx` trên CPU (4 luồng) |
| **TTS ngoại tuyến** | Gói open-source `vieneu` (**VieNeu-TTS**, ONNX int8 CPU, giọng nữ `"Trúc Ly"` 48 kHz) với 2 đường: Pre-warm Cache (~0 ms) + Streaming |
| **Trợ lý hỏi đào sâu (LLM Coach)** | OpenAI-compatible LLM API (2 tầng Primary + Backup, xoay vòng key, timeout 8s) + Rule-based Fallback cục bộ |
| **Đóng gói & Triển khai** | Docker & Docker Compose (`frontend`, `backend`, `model-service`) |

---

## 4. Hướng dẫn truy cập, cài đặt và chạy chương trình

### Cách 1 – Truy cập trực tiếp bản triển khai sẵn (Khuyên dùng)
1. Mở trình duyệt **Chrome** hoặc **Edge** và truy cập trực tiếp một trong hai đường dẫn sau:
   - Link chính: **[https://smart-interview-coach.japaneast.cloudapp.azure.com](https://smart-interview-coach.japaneast.cloudapp.azure.com)**
   - Link dự phòng: **[https://20-243-153-67.sslip.io/](https://20-243-153-67.sslip.io/)**
2. Cấp quyền **Camera** và **Micro** khi trình duyệt yêu cầu để bắt đầu kiểm tra góc nhìn và luyện phỏng vấn ngay mà không cần cài đặt.

*(Trong trường hợp máy chủ demo tạm ngừng hoặc không truy cập được, vui lòng tự build và chạy cục bộ theo **Cách 2** hoặc **Cách 3** bên dưới.)*

---

### Cách 2 – Tự build và khởi chạy bằng Docker Compose

**Yêu cầu:** Đã cài đặt **Git** và **Docker Desktop**.

1. **Clone mã nguồn và tạo file cấu hình môi trường:**
   ```bash
   git clone https://github.com/Duy1002/Smart-Interview-Coach.git
   cd Smart-Interview-Coach
   cp .env.example .env
   ```
   *(Tùy chọn: Mở `.env` để điền `LLM_API_KEYS` / `LLM_BACKUP_API_KEYS` nếu muốn dùng LLM sinh câu hỏi đào sâu qua API; nếu để trống, hệ thống vẫn chạy ổn định bằng Rule Fallback cục bộ.)*

2. **Build và khởi động 3 container (`model-service`, `backend`, `frontend`):**
   ```bash
   docker compose up --build
   ```
   *(Lần đầu khởi động sẽ tự tải checkpoint `gipformer1.5-68M-rnnt` và pre-warm 30 câu hỏi VieNeu-TTS vào volume `huggingface_cache`.)*

3. **Truy cập ứng dụng trên trình duyệt:**
   - **Ứng dụng Web (Frontend):** http://localhost:3000
   - **Backend API Docs (Swagger):** http://localhost:8008/docs
   - **Kiểm tra trạng thái Backend + STT:** http://localhost:8008/health

---

### Cách 3 – Chạy trực tiếp trên máy Local (không dùng Docker)

**Yêu cầu:** Python `3.11+` và Node.js `20+`.

1. **Khởi chạy Model Service (STT Gipformer 1.5 — cổng `8091`):**
   ```bash
   cd model-service
   pip install -e .
   uvicorn gipformer_stt.main:app --host 0.0.0.0 --port 8091
   ```

2. **Khởi chạy Backend Orchestrator (FastAPI — cổng `8000`):**
   *(Mở terminal mới tại thư mục gốc dự án; cần đặt `STT_BASE_URL=http://localhost:8091` nếu chạy ngoài Docker.)*
   ```bash
   cd backend
   pip install -r requirements.txt
   python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```

3. **Khởi chạy Frontend (Vite — cổng `5173`):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Sau đó mở trình duyệt tại **http://localhost:5173**.
