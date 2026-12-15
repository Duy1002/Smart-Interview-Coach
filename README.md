# Smart Interview Coach (Hệ thống Hỗ trợ Luyện Phỏng vấn Thông minh)

> **BÀI TẬP LỚN – MÔN TƯƠNG TÁC NGƯỜI–MÁY (HCI) • NHÓM 11**  
> *Smart Interview Coach: A Lightweight Multimodal Interview Practice System*

---

## 1. Giới thiệu đề tài

**Smart Interview Coach** là ứng dụng web hỗ trợ người dùng luyện trả lời phỏng vấn trong môi trường mô phỏng đa phương thức (Multimodal). Hệ thống kết hợp phân tích thời gian thực từ **Webcam** (hướng mặt, tư thế đầu) và **Microphone** (nhận diện giọng nói STT, tốc độ nói WPM, phát hiện từ đệm ngập ngừng tiếng Việt).

Hệ thống tuân thủ nghiêm ngặt các nguyên lý **Tương tác Người - Máy (HCI)**:
* **Cảnh báo không gây xao nhãng:** Áp dụng cửa sổ thời gian trượt (*sliding window*), thời gian hồi (*cooldown $\ge 15$ giây*) và hạn mức tối đa (*3 cảnh báo / 5 phút*).
* **Hỗ trợ 2 chế độ thử nghiệm (User Study):**
  * **Chế độ A:** Chỉ xem báo cáo tổng kết cuối buổi (không hiện cảnh báo khi nói).
  * **Chế độ B:** Nhận phản hồi thời gian thực tinh tế + xem báo cáo tổng kết.
* **Quyền riêng tư & Đạo đức:** Xử lý cục bộ, không lưu trữ video/audio thô, không suy luận cảm xúc/tính cách hay chấm điểm tuyển dụng.

---

## 2. Phân công nhiệm vụ thành viên (Nhóm 11)

| Mã sinh viên | Họ và tên | Phụ trách chính | Sản phẩm đầu ra |
| :--- | :--- | :--- | :--- |
| **24021434** | **Nguyễn Trung Dũng** | **Xử lý âm thanh & Tích hợp hệ thống** | Module Audio/STT, đếm từ đệm, tính WPM; Backend WebSocket Orchestrator & bản demo End-to-End. |
| **24021450** | **Nguyễn Tường Duy** | **Phân tích thị giác & Cơ chế phản hồi** | Module Computer Vision (MediaPipe Face Landmarker, ước lượng Yaw/Pitch/Roll, sliding window lệch đầu). |
| **24021410** | **Đỗ Văn Đức** | **Ngân hàng câu hỏi & Trợ lý AI** | Ngân hàng câu hỏi phỏng vấn theo chủ đề, kịch bản phỏng vấn. |
| **24021633** | **Hoàng Thị Thi** | **Giao diện, báo cáo & Kiểm thử** | Thiết kế UI/UX; Dashboard & Timeline; tổ chức User Study, đánh giá SUS. |

---

## 3. Kiến trúc Hệ thống End-to-End (Model Service Architecture)

Hệ thống được thiết kế theo mô hình **Microservices / Model Service** tách biệt, có thể chạy độc lập hoặc triển khai đồng loạt qua Docker:

```
┌───────────────────────────────────────────────────────────────────────┐
│               FRONTEND SERVICE (React + Vite + Tailwind)              │
│                [Docker Host Port 3000 / Vite Dev 5173]                │
│                                                                       │
│  - Client-side MediaPipe: Ước lượng Yaw, Pitch, Roll (từ code Duy)    │
│  - Web Audio API: Thu âm PCM16 16kHz mono stream qua WebSocket       │
│  - 3 Màn hình: Setup Lobby ➔ Live Interview ➔ Post-Session Dashboard  │
└───────────────────────┬─────────────────────────────────────▲─────────┘
         audio_chunk    │ JSON Vision                         │ Realtime Alerts,
         + PCM16 Binary │ Metrics                             │ WPM, Transcripts &
                        │                                     │ Session Summary
                        ▼                                     │
┌─────────────────────────────────────────────────────────────┴─────────┐
│               BACKEND ORCHESTRATOR HUB (FastAPI)                      │
│             [Docker Host Port 8008 → Container Port 8000]             │
│                                                                       │
│  - WebSocket Gateway `/ws/session`: Quản lý phiên & đồng bộ thời gian  │
│  - Silero VAD (ONNX): Phát hiện tiếng nói & gom phát ngôn (utterances)│
│  - Speech Metrics: Đếm từ đệm tiếng Việt ("ừm", "à"), rolling WPM     │
│  - Alert Engine: Cooldown 15s, Max 3 alerts/5m, Ghi log Timeline      │
└───────────────────────┬───────────────────────────────────────────────┘
                        │ Gọi HTTP POST /v1/audio/transcriptions
                        ▼
┌───────────────────────────────────────────────────────────────────────┐
│            MODEL SERVICE: GIPFORMER STT (sherpa-onnx)                 │
│          [Nội bộ Docker Port 8091 / Local Host Port 8091]             │
│                                                                       │
│  - OpenAI-compatible STT endpoint (kế thừa từ dự án VoiceAgent)       │
│  - Mô hình Gipformer 1.5 RNN-T tối ưu tiếng Việt chạy CPU cực nhẹ    │
│  - Giữ nguyên các âm ngập ngừng và từ đệm ("ừm", "ờ", "à", "hừm")    │
└───────────────────────────────────────────────────────────────────────┘
```

---

## 4. Cấu trúc thư mục Monorepo

```
Smart-Interview-Coach/
├── docker-compose.yml          # Điều phối 3 container: model-service, backend, frontend
├── README.md                   # Tài liệu hướng dẫn chi tiết
│
├── model-service/              # Model Service: STT Gipformer tiếng Việt (sherpa-onnx)
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── gipformer_stt/
│       ├── main.py             # FastAPI OpenAI-compatible transcription endpoint
│       └── recognizer.py       # Tải mô hình & giải mã âm thanh
│
├── backend/                    # Backend Orchestrator & Event Synchronizer
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py             # Khởi chạy server FastAPI
│       ├── config.py           # Cấu hình ngưỡng WPM, Cooldown, từ đệm
│       ├── api/
│       │   ├── routes.py       # REST API ngân hàng câu hỏi & trạng thái
│       │   └── websocket.py    # WebSocket xử lý song song âm thanh & thị giác
│       ├── core/
│       │   ├── questions.py    # Ngân hàng 5 câu hỏi phỏng vấn mẫu
│       │   └── alert_engine.py # Bộ lọc Cooldown 15s & hạn mức 3 alert/5 phút
│       └── services/
│           ├── audio_vad.py    # Gom utterance & chuyển đổi WAV/PCM16
│           ├── silero.py       # Silero VAD (ONNX) phát hiện tiếng nói
│           ├── incremental_stt.py # Giải mã tăng dần & ghép mốc thời gian từ
│           ├── stt_client.py   # Client kết nối sang model-service STT
│           ├── llm_coach.py    # Sinh câu hỏi follow-up (OpenAI-compatible / fallback)
│           ├── speech_metrics.py # Thuật toán đếm từ đệm & tính WPM
│           └── session_manager.py# Quản lý phiên, đồng bộ timeline, xuất báo cáo
│
└── frontend/                   # Ứng dụng Web người dùng
    ├── Dockerfile
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    └── src/
        ├── App.tsx             # Điều hướng 3 màn hình
        ├── types/              # Định nghĩa kiểu dữ liệu TypeScript
        ├── hooks/
        │   ├── useAudioRecorder.ts    # Thu âm PCM16 gửi qua socket
        │   ├── useMediaPipePose.ts    # MediaPipe Face Landmarker & góc lệch
        │   └── useInterviewSession.ts # Kết nối WebSocket & nhận cảnh báo
        └── components/
            ├── SetupLobby.tsx         # Màn hình chuẩn bị & test Cam/Mic
            ├── LiveSession.tsx        # Màn hình phỏng vấn trực tiếp
            ├── Dashboard.tsx          # Màn hình báo cáo tổng kết sau buổi
            ├── AudioVisualizer.tsx    # Sóng âm thanh động
            └── CalmAlertToast.tsx     # Cảnh báo êm ái gó-c trên màn hình
```

---

## 5. Hướng dẫn chạy dự án

### Cách 1: Khởi chạy bằng Docker Compose (Khuyên dùng - Nhanh & Đầy đủ nhất)

Chỉ cần cài đặt [Docker Desktop](https://www.docker.com/) và mở Terminal tại thư mục `Smart-Interview-Coach`:

```powershell
# (Tùy chọn) Sao chép file cấu hình môi trường nếu muốn bật LLM follow-up
Copy-Item .env.example .env

# Build và khởi chạy cả 3 service
docker compose up --build
```

> **Ghi chú biến môi trường:** Tính năng gợi ý câu hỏi nối tiếp sử dụng `LLM_API_KEYS` (cùng `LLM_API_BASE_URL`, `LLM_MODEL`) trong file `.env` ở thư mục gốc. Nếu để trống `LLM_API_KEYS`, hệ thống tự động dùng fallback theo luật offline.

Sau khi các container khởi động thành công:
* **Giao diện người dùng (Frontend):** Truy cập `http://localhost:3000`
* **Backend API & Swagger Docs:** Truy cập `http://localhost:8008/docs` (Docker ánh xạ cổng `8008:8000`)
* **Backend & STT Readiness Check:** Truy cập `http://localhost:8008/health` (Model Service chạy nội bộ tại `model-service:8091` trong mạng Docker)

---

### Cách 2: Chạy trực tiếp trên máy Local (Không dùng Docker)

#### Bước 1: Khởi chạy Model Service (STT)
```powershell
cd model-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
uvicorn gipformer_stt.main:app --host 0.0.0.0 --port 8091
```

#### Bước 2: Khởi chạy Backend Orchestrator
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:STT_BASE_URL = "http://localhost:8091"
# Chạy ở cổng 8008 để khớp mặc định của Frontend, hoặc dùng --port 8000 kèm biến VITE_* ở Bước 3
python -m uvicorn app.main:app --host 0.0.0.0 --port 8008 --reload
```

#### Bước 3: Khởi chạy Frontend
```powershell
cd frontend
npm ci
# Nếu Backend chạy ở cổng 8000 thay vì 8008, thiết lập trước khi chạy dev/build:
# $env:VITE_API_BASE_URL = "http://localhost:8000"
# $env:VITE_WS_URL = "ws://localhost:8000/ws/session"
npm run dev
```
Truy cập `http://localhost:5173` trên trình duyệt.

---

## 6. Quy cách Gói tin WebSocket (`ws://localhost:8008/ws/session`)

Mọi thông điệp JSON qua `/ws/session` đều dùng envelope thống nhất (`type`, `session_id`, `timestamp_ms`, `data`). Xem đặc tả đầy đủ tại [docs/api-contract.md](docs/api-contract.md).

### 1. Bắt đầu phiên (Client ➔ Server)
```json
{
  "type": "start_session",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp_ms": 1700000000000,
  "data": {
    "mode": "B" // "A": Không cảnh báo realtime, "B": Bật cảnh báo realtime
  }
}
```
Server phản hồi `session_started` trước khi client bắt đầu stream dữ liệu phiên.

### 2. Dữ liệu âm thanh (Client ➔ Server)
Mỗi **Binary Frame (Raw PCM16 16kHz mono)** phải đi ngay sau 1 gói metadata JSON `audio_chunk`:
```json
{
  "type": "audio_chunk",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp_ms": 1700000000100,
  "data": {
    "encoding": "pcm_s16le",
    "sample_rate_hz": 16000,
    "channels": 1,
    "byte_length": 4096
  }
}
```

### 3. Dữ liệu thị giác (Client ➔ Server)
```json
{
  "type": "vision_metric",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp_ms": 1700000000500,
  "data": {
    "yaw": 28.4,
    "pitch": 4.1,
    "is_deviated": true,
    "face_detected": true,
    "landmarks_reliable": true
  }
}
```

### 4. Kết quả STT & Chỉ số lời nói (Server ➔ Client)
```json
{
  "type": "speech_segment",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp_ms": 1700000012500,
  "data": {
    "segment_id": "seg-01",
    "revision": 2,
    "is_final": true,
    "timestamp": 12.5,
    "speech_start_sec": 8.7,
    "speech_end_sec": 12.5,
    "processed_at_sec": 13.1,
    "transcript": "tôi tên là dũng à ừm sinh viên năm cuối",
    "duration_sec": 3.8,
    "word_count": 10,
    "wpm": 157.9,
    "segment_wpm": 157.9,
    "wpm_window_sec": 7.0,
    "fillers": ["à", "ừm"],
    "word_timestamps": []
  }
}
```
Ngoài ra, server gửi định kỳ `wpm_update` (tốc độ nói theo cửa sổ trượt) và thông báo `error` nếu có lỗi STT/VAD/giao thức.

### 5. Cảnh báo thời gian thực (Server ➔ Client - Chỉ ở Chế độ B)
```json
{
  "type": "realtime_alert",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp_ms": 1700000015200,
  "data": {
    "category": "speech",
    "code": "WPM_TOO_FAST",
    "message": "Bạn đang nói hơi nhanh (182 WPM). Hãy hít thở sâu và điều chỉnh lại nhịp nói nhé!",
    "timestamp": 15.2,
    "sound": false
  }
}
```

### 6. Kết thúc phiên & Báo cáo tổng kết (Client ➔ Server ➔ Client)
Client gửi `stop_session` (dùng cùng envelope với `"data": {}`), server xử lý phần âm thanh còn lại và trả về `session_summary`:
```json
{
  "type": "session_summary",
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp_ms": 1700000180000,
  "data": {
    "session_id": "550e8400-e29b-41d4-a716-446655440000",
    "mode": "B",
    "total_duration_sec": 180.0,
    "average_wpm": 142.5,
    "gaze_contact_percentage": 88.5,
    "fillers": {
      "total_count": 5,
      "rate_per_min": 1.67,
      "breakdown": { "ừm": 3, "à": 2 }
    },
    "transcripts": [],
    "timeline_events": [],
    "recommendations": [],
    "alerts_summary": {},
    "data_completeness": {
      "has_speech": true,
      "has_vision": true,
      "stt_failed_count": 0,
      "is_partial": false
    }
  }
}
```

---

## 7. Liên kết & Tương thích với bài tập các thành viên khác

1. **Với bạn Duy (Vision):**
   * Code frontend `useMediaPipePose.ts` đã chuyển giao đầy đủ công thức hình học của Duy: các landmark 1, 152, 33, 263, 61, 291; ngưỡng `YAW_THRESHOLD = 25.0`, `PITCH_THRESHOLD = 20.0`; sliding window 6.0s (lệch $\ge 5.0$s). Duy có thể bổ sung thêm landmark hoặc chỉnh sửa tham số tại hook này.
2. **Với bạn Đức (Ngân hàng câu hỏi):**
   * Danh sách câu hỏi nằm gọn trong `backend/app/core/questions.py` và có REST API `/api/questions`. Đức có thể mở rộng thêm hàng trăm câu hỏi theo các ngành nghề khác nhau một cách dễ dàng.
3. **Với bạn Thi (UI/UX & Usability Testing):**
   * Đã xây dựng sẵn 3 màn hình chuẩn (Lobby, Session, Dashboard) và nút gạt chuyển đổi **Chế độ A vs Chế độ B** để bạn Thi tổ chức thực hiện khảo sát người dùng và đánh giá thang đo SUS thuận tiện nhất.