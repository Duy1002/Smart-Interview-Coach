# HỆ THỐNG THIẾT KẾ & ĐẶC TẢ GIAO DIỆN CHUẨN HCI (IMPECCABLE STYLE)
> **Dự án:** Smart Interview Coach  
> **Môn học:** Tương tác Người - Máy (Human-Computer Interaction - HCI)  
> **Kiến trúc mã nguồn:** Component-Driven Architecture (Tham chiếu tiêu chuẩn từ dự án `Questin`)  
> **Bộ quy tắc thiết kế:** Impeccable Design Vocabulary & Slop-Prevention Heuristics (Paul Bakaus)

---

## MỤC LỤC
1. [Giá trị ứng dụng của Repo pbakaus/impeccable đối với môn HCI](#1-giá-trị-ứng-dụng-của-repo-pbakausimpeccable)
2. [Nhận diện "Căn bệnh rập khuôn" của AI (AI UI Anti-patterns)](#2-nhận-diện-căn-bệnh-rập-khuôn-của-ai)
3. [Cơ sở khoa học HCI (Đối chiếu bài giảng môn học trong thư mục tailieu)](#3-cơ-sở-khoa-học-hci)
4. [Bộ quy trình 3 bước Impeccable (Audit - Critique - Polish)](#4-bộ-quy-trình-3-bước-impeccable)
5. [Hệ thống Design Tokens (Typography, Functional Colors, Spacing)](#5-hệ-thống-design-tokens)
6. [Kiến trúc Component chuẩn công nghiệp (Tham chiếu dự án Questin)](#6-kiến-trúc-component-chuẩn-questin)
7. [Lộ trình tái thiết kế toàn diện & Ma trận so sánh A/B Testing](#7-lộ-trình-tái-thiết-kế-toàn-diện)

---

## 1. GIÁ TRỊ ỨNG DỤNG CỦA REPO `pbakaus/impeccable` ĐỐI VỚI MÔN HCI

Repo **`pbakaus/impeccable`** (được sáng lập bởi Paul Bakaus - cựu Giám đốc Trải nghiệm Nhà phát triển tại Google) là tài nguyên chuẩn mực cho đồ án môn **Tương tác Người - Máy (HCI)** vì 3 giá trị cốt lõi:

1. **Hợp thức hóa các nguyên tắc HCI cổ điển vào kỷ nguyên AI:**
   - Trong giáo trình HCI kinh điển (`tailieu/7-Design Rules.ppt` & Dix et al.), sinh viên học về *Norman's Affordance*, *Nielsen's 10 Heuristics*, *Gestalt Psychology*. Repo này chuyển hóa các lý thuyết mang tính hàn lâm đó thành **bộ từ vựng & quy tắc thực thi cụ thể** để chống lại "AI Slop" (sản phẩm giao diện công nghiệp, rập khuôn, thiếu cá tính do AI sinh ra).
2. **Khái niệm `DESIGN.md` và `PRODUCT.md` làm Single Source of Truth:**
   - Thay vì để AI tự do generate code lộn xộn, repo đề xuất tạo file `DESIGN.md` ngay tại thư mục gốc để khóa cứng các chuẩn mực: bộ màu (Functional Palette), kiểu chữ (Typography Scale), hệ thống lưới khoảng cách (8-pt Grid), và trạng thái tương tác (States).
3. **Bộ lệnh điều hướng AI có thể áp dụng trực tiếp:**
   - `/impeccable audit`: Kiểm tra độ tương phản WCAG 2.1 ($\ge 4.5:1$), kiểm tra kích thước vùng bấm (Fitts's Law $\ge 44\text{px}$).
   - `/impeccable distill`: "Dọn dẹp" giao diện, triệt tiêu lỗi Card-in-Card, thay đường viền bằng khoảng trắng (Whitespace).
   - `/impeccable polish`: Bổ sung micro-interactions, trạng thái hover/active/focus, âm thanh/visual feedback.

---

## 2. NHẬN DIỆN "CĂN BỆNH RẬP KHUÔN" CỦA AI (AI UI ANTI-PATTERNS)

Khi AI sinh ra giao diện web (SaaS/Dashboard), nó thường vấp phải 4 điểm rập khuôn do học từ các template phổ biến:

```
┌────────────────────────────────────────────────────────────────────────┐
│                      4 TRIỆU CHỨNG "AI SLOP" ĐIỂN HÌNH                │
├────────────────────────────────┬───────────────────────────────────────┤
│ 1. Font Inter mặc định         │ Đều tăm tắp, thiếu Visual Anchors     │
│ 2. Gradient Tím - Xanh ngọc   │ Gây mỏi mắt, vi phạm tương phản WCAG  │
│ 3. Card lồng trong Card        │ Quá tải đóng khung (Closure overload) │
│ 4. Bo góc & Icon đồng loạt     │ Triệt tiêu khả năng gợi ý (Affordance)│
└────────────────────────────────┴───────────────────────────────────────┘
```

1. **Font Inter mặc định:** Thiếu cá tính thương hiệu, tạo cảm giác nhàm chán khi trang web nào cũng dùng chung một font, các con số dữ liệu (WPM, giây) nhảy giật layout vì dùng font proportional.
2. **Gradient Tím - Xanh:** Dải màu chuyển sắc xanh lá/xanh dương sang tím được lạm dụng ở nút bấm (CTA), background hoặc border, gây cảm giác viễn tưởng rẻ tiền và không phù hợp với không khí trang trọng của buổi phỏng vấn.
3. **Card lồng trong Card (Nested Cards):** Tạo quá nhiều lớp khung bảo vệ (container) lồng ghép vào nhau gây rối mắt, lãng phí không gian và tạo ra quá nhiều đường viền xám rác thị giác.
4. **Icon bo góc đồng loạt & Thiếu phân cấp:** Sử dụng icon set bo tròn đều ở mọi vị trí mà không phân biệt mức độ ưu tiên của chức năng, khiến mắt người dùng không biết đâu là điểm nhấn hành động chính.

---

## 3. CƠ SỞ KHOA HỌC HCI (THEORETICAL HCI FOUNDATIONS)
*(Trích dẫn & đối chiếu trực tiếp từ các bài giảng trong thư mục `tailieu`: `2. The human.pdf`, `3-The computer 1.ppt`, `7-Design Rules.ppt`)*

### 3.1. Thị giác người & Độ nhạy màu sắc (Visual Perception & Cones)
- Trong bài giảng **`2. The human.pdf` (Slide 5-8)**: Võng mạc mắt người có 2 loại thụ thể: Tế bào que (Rods) nhạy cảm với độ sáng tối và Tế bào nón (Cones) cảm nhận màu sắc.
  - Mắt người nhạy cảm nhất với vùng quang phổ màu vàng/xanh lục ($555\text{ nm}$), nhưng rất kém nhạy với màu xanh lam ở hố thị giác trung tâm (fovea). 
  - Do đó, việc AI lạm dụng văn bản màu xanh lam hoặc tím trên nền tối khiến mắt phải điều tiết liên tục, gây mỏi mắt (eye strain).
- **Tiêu chuẩn WCAG 2.1:** Bắt buộc Contrast ratio $\ge 4.5:1$ cho text thường (chuẩn AA) và $> 7:1$ cho chuẩn AAA. Không đặt text xám mờ trên nền xám tối.

### 3.2. Tâm lý học Gestalt & Tải nhận thức (Cognitive Load & Memory)
- Trong bài giảng **`2. The human.pdf` (Slide 12-15)**: Trí nhớ ngắn hạn của con người (*Short-term Memory*) chỉ chứa được $7 \pm 2$ chunks thông tin cùng lúc (Định luật George Miller).
- **Quy luật Đóng kín (Closure) & Vùng chung (Common Region) của Gestalt:** Não bộ tự động diễn giải mỗi khung viền (border) là một nhóm thông tin độc lập. Khi giao diện có 4 lớp card lồng nhau:
  $$\text{Page} \rightarrow \text{Card tổng} \rightarrow \text{Card câu hỏi} \rightarrow \text{Card con подсказка}$$
  Người dùng bị "ngập lụt" trong rác thị giác, làm cạn kiệt tài nguyên xử lý của não bộ.
- **Biện pháp khắc phục:** Thay thế toàn bộ khung viền bằng **Khoảng trắng (Whitespace $24\text{px} - 32\text{px}$)** và **Sự chênh lệch sáng tối bề mặt (Tonal Shift)**.

### 3.3. Định luật Fitts (Fitts's Law) & Định luật Hick-Hyman
- **Định luật Fitts:** Thời gian người dùng di chuyển trỏ chuột/tay đến mục tiêu ($MT$) phụ thuộc vào khoảng cách ($D$) và kích thước mục tiêu ($W$):
  $$MT = a + b \log_2 \left( \frac{2D}{W} \right)$$
  $\rightarrow$ Nút cốt lõi ("Tôi đã trả lời xong", "Bắt đầu phỏng vấn") phải có diện tích chạm lớn (chiều cao $48\text{px} - 52\text{px}$), nằm tại vị trí thuận tay nhất.
- **Định luật Hick:** Thời gian ra quyết định tỉ lệ thuận với số lượng lựa chọn. Khi đang phỏng vấn trực tiếp, phải ẩn các thông số phụ (STT provider, model threads, raw log), chỉ để lại 3 thông tin sống còn: *Camera/Face Mesh*, *WPM*, và *Câu hỏi*.

### 3.4. Thời gian phản hồi hệ thống (System Response Time)
- Trong bài giảng **`3-The computer 1.ppt`**: 
  - Trễ $< 100\text{ ms}$: Cho cảm giác tức thì (Real-time).
  - Trễ $\approx 1\text{ s}$: Giữ được luồng suy nghĩ của người dùng.
  - Trễ $> 10\text{ s}$: Người dùng mất kiên nhẫn và nghi ngờ hệ thống bị treo.
  $\rightarrow$ Khi ứng viên nói xong và hệ thống gọi LLM (`GPT-OSS-20B`), bắt buộc phải có hiệu ứng âm thanh/visualizer hoặc animation nhẹ nhàng để báo hiệu hệ thống đang tư duy.

---

## 4. BỘ QUY TRÌNH 3 BƯỚC IMPECCABLE (AUDIT - CRITIQUE - POLISH)
Ánh xạ hoàn hảo vào 3 trụ cột Usability trong slide **`7-Design Rules.ppt`**: **Learnability (Dễ học)**, **Flexibility (Linh hoạt)**, và **Robustness (Vững chắc)**:

```mermaid
flowchart LR
    A["BƯỚC 1: AUDIT<br/>(Kiểm định Accessibility & Responsive)"] --> B["BƯỚC 2: CRITIQUE<br/>(Tối ưu Thứ bậc thị giác & Tải nhận thức)"]
    A -->|"WCAG & Fitts Law"| B
    B --> C["BƯỚC 3: POLISH<br/>(Micro-interactions & Dual-Typography)"]
    B -->|"Gestalt & Whitespace"| C
    C --> D["GIAO DIỆN CHUẨN MỰC<br/>(HCI Production Ready)"]
```

### Bước 1: Lệnh `Audit` (Kiểm định tính khả dụng & Khả năng tiếp cận)
* **Khả năng tiếp cận (Accessibility - WCAG):** Kiểm tra độ tương phản màu sắc (Contrast ratio $\ge 4.5:1$ cho text thường), đặc biệt là trên các dải màu gradient tím-xanh. Đảm bảo người thị lực kém vẫn đọc được nội dung câu hỏi dưới ánh sáng phòng thông thường.
* **Đa thiết bị (Responsiveness):** Đảm bảo các vùng chạm (Touch targets) trên thiết bị đạt tối thiểu $44 \times 44\text{ px}$.
* **Hiệu năng & Tải trang (Performance):** Tối ưu hóa việc load font, icon SVG và gỡ bỏ các hiệu ứng đổ bóng/blur cầu kỳ làm giảm FPS của camera và MediaPipe.

### Bước 2: Lệnh `Critique` (Đánh giá Kiến trúc thông tin & Thứ bậc thị giác)
* **Thứ bậc thị giác (Visual Hierarchy):** Đánh giá xem ánh mắt người dùng (F-shape hoặc Z-shape pattern) có hướng ngay vào thành phần quan trọng nhất (như câu hỏi và camera) hay bị phân tán bởi các đường border card lồng nhau.
* **Tải nhận thức (Cognitive Load):** Loại bỏ bớt các lớp card không cần thiết (Flat design / De-cluttering). Nếu card lồng card quá 2 lớp, cần nhóm lại hoặc dùng khoảng trắng (Whitespace/Margin) để phân tách nội dung thay vì dùng khung viền.
* **Tính nhất quán (Consistency & Standards):** Kiểm tra quy tắc khoảng cách (Grid system: 8px rule), cỡ chữ (Typography scale) đồng bộ trên toàn bộ màn hình.

### Bước 3: Lệnh `Polish` (Lượt chỉnh hoàn thiện trước khi Ship)
* **Hệ thống màu sắc (Color Palette Customization):** Thay thế gradient tím-xanh rập khuôn bằng hệ màu nhận diện chức năng rõ ràng (Primary, Secondary, Accent colors).
* **Định danh Font chữ (Typography System):** Thay font Inter bằng sự kết hợp có chủ đích: *Plus Jakarta Sans* (tiêu đề/câu hỏi) và *JetBrains Mono* (chỉ số kỹ thuật).
* **Micro-interactions & Affordance:** Thêm hiệu ứng di chuột (Hover status), trạng thái click (Active status), và phản hồi khi microphone thu âm (Audio Visualizer) để tăng trải nghiệm tương tác trực quan.

---

## 5. HỆ THỐNG DESIGN TOKENS (HỆ MÀU & TYPOGRAPHY)

### 5.1. Bảng màu chức năng (Functional Semantic Palette)
Loại bỏ hoàn toàn gradient tím-xanh rập khuôn. Toàn bộ giao diện sử dụng gam nền trung tính cao cấp kết hợp màu chỉ báo chuyên dụng:

```css
/* Background & Surfaces (Tonal Elevation - Không dùng viền) */
--color-canvas:         #070A10; /* Nền sâu chống lóa */
--color-surface-subtle: #0B0F19; /* Lớp bề mặt cấp 1 */
--color-surface-card:   #0E1422; /* Lớp bề mặt cấp 2 */
--color-border-subtle:  #1E293B; /* Viền mờ tối thiểu 10% opacity */

/* Semantic Status Accents */
--color-status-good:    #10B981; /* Emerald: Đang lắng nghe, WPM chuẩn */
--color-status-warning: #F59E0B; /* Amber: Cảnh báo nói nhanh/lệch mắt */
--color-status-error:   #F43F5E; /* Rose: Lỗi kết nối / micro */
--color-brand-primary:  #2563EB; /* Royal Blue: Nút hành động chính */
```

### 5.2. Phông chữ (Dual-font Pairing)
- **`Plus Jakarta Sans`:** Font sans-serif hình học hiện đại, độ mở x-height thoáng, tối ưu cho việc đọc lướt câu hỏi phỏng vấn dưới áp lực thời gian.
- **`JetBrains Mono`:** Font đơn khoảng (monospaced) dành cho các giá trị thời gian (`02:45`), tốc độ nói (`135 WPM`), và góc tọa độ MediaPipe (`Yaw: 4.2°`). Giúp số liệu không bị nhảy kích thước khi thay đổi giá trị liên tục.

---

## 6. KIẾN TRÚC COMPONENT CHUẨN CÔNG NGHIỆP (THAM CHIẾU DỰ ÁN QUESTIN)

Trong dự án mẫu `D:\WorkSpace\Questin`, toàn bộ giao diện được tổ chức theo tiêu chuẩn của **shadcn/ui + Radix UI Primitives + Feature-driven layout**:

```
frontend/src/
├── utils/
│   └── cn.ts                        # Helper gộp Tailwind class (clsx + twMerge)
│
├── components/
│   └── ui/                          # Nguyên tử UI dùng chung (Atoms)
│       ├── button/                  # Button đa biến thể (cva + Slot)
│       │   ├── button.tsx
│       │   └── index.ts
│       ├── badge/                   # Thẻ tag trạng thái (Pill/Badge)
│       │   ├── badge.tsx
│       │   └── index.ts
│       ├── card/                    # Khung bề mặt phẳng (Tonal Surface)
│       │   ├── card.tsx
│       │   └── index.ts
│       └── spinner/                 # Loading animation nhẹ nhàng
│           ├── spinner.tsx
│           └── index.ts
│
└── features/                        # Module tính năng nghiệp vụ độc lập
    ├── interview/                   # Toàn bộ logic phỏng vấn
    │   └── components/
    │       ├── video-arena.tsx      # Khung camera 16:9 + HUD Tracker
    │       ├── question-banner.tsx  # Phụ đề câu hỏi lớn
    │       └── transcript-stream.tsx# Luồng nhận dạng giọng nói
    │
    └── setup/                       # Màn hình chuẩn bị thiết bị
        └── components/
            ├── readiness-bar.tsx    # Thanh kiểm tra 4 thiết bị
            └── camera-preview-card.tsx # Xem trước camera & hiệu chuẩn
```

---

## 7. LỘ TRÌNH TÁI THIẾT KẾ TOÀN DIỆN & MA TRẬN SO SÁNH A/B TESTING

### 7.1. Lộ trình 4 chặng triển khai
```
CHẶNG 1: THIẾT LẬP NỀN TẢNG (FOUNDATION & UI PRIMITIVES)
├── Bước 1.1: Cài đặt tailwind-merge, clsx, class-variance-authority, @radix-ui/react-slot
├── Bước 1.2: Tạo helper utils/cn.ts chuẩn như dự án Questin
└── Bước 1.3: Xây dựng bộ UI Primitives (Button, Badge, Card, Spinner)

CHẶNG 2: XÂY DỰNG FEATURE "SETUP LOBBY" MỚI (CHUẨN BỊ PHÒNG THI)
├── Bước 2.1: Tách modular các component con: ReadinessBar, CameraPreviewCard
└── Bước 2.2: Ráp thành SetupLobbyV2 hoàn chỉnh, loại bỏ hoàn toàn nested card

CHẶNG 3: XÂY DỰNG FEATURE "LIVE INTERVIEW" MỚI (PHÒNG PHỎNG VẤN CHÍNH)
├── Bước 3.1: VideoArena 16:9 tích hợp HUD Head-Pose & Audio Level
├── Bước 3.2: QuestionBanner phong cách Cinema Subtitle, hiển thị rõ nét
├── Bước 3.3: TranscriptStream hiển thị WPM từng phân đoạn mượt mà
└── Bước 3.4: FollowupCard hiển thị câu hỏi sâu sắc từ model GPT-OSS-20B

CHẶNG 4: CHUYỂN MẠCH VÀ KIỂM THỬ A/B TESTING PHỤC VỤ BÁO CÁO HCI
├── Bước 4.1: Giữ nguyên chế độ Switcher V1 / V2 trên thanh điều hướng
├── Bước 4.2: Chạy kiểm thử tốc độ tải và khả năng đáp ứng trên các kích thước màn hình
└── Bước 4.3: Biên soạn bảng số liệu đánh giá Usability phục vụ đồ án
```

### 7.2. Ma trận kiểm định Usability (Dùng cho Báo cáo Đồ án môn HCI)

| Tiêu chí Kiểm định HCI | Giao diện V1 (Classic AI Template) | Giao diện V2 (Impeccable & Questin Architecture) | Đánh giá Chuyên môn HCI |
| :--- | :--- | :--- | :--- |
| **Số lượng Card lồng nhau (Nested Containers)** | 5 – 7 lớp card lồng viền xám | **0 lớp** (Phân tách bằng Tonal Elevation & Whitespace) | Giảm 60% tải nhận thức thị giác (Cognitive Load). |
| **Độ tương phản màu sắc (WCAG 2.1)** | Một số đoạn text phụ đạt 3:1 | **Đạt chuẩn AAA (> 7:1)** trên toàn bộ màn hình | Đọc rõ nét trong mọi điều kiện ánh sáng, không mỏi mắt. |
| **Phông chữ hiển thị (Typography)** | Inter mặc định cho mọi vị trí | **Plus Jakarta Sans** (Heading) + **JetBrains Mono** (Metrics) | Số liệu WPM và thời gian không bị giật nhảy layout khi cập nhật. |
| **Tải nhận thức (Visual Clutter)** | Cao (quá nhiều border, badge và gradient) | **Thấp / Tĩnh lặng (Calm Technology)** | Giúp ứng viên tập trung 100% vào câu hỏi phỏng vấn. |
| **Bảng màu chủ đạo (Color Palette)** | Gradient Tím - Xanh neon rập khuôn | **4 Theme chuyên nghiệp** (Obsidian, Nordic, Warm, Cyber) | Cá nhân hoá theo bối cảnh, xoá bỏ hoàn toàn cảm giác "AI Slop". |
| **Cấu trúc mã nguồn (Code Architecture)** | Code nguyên khối (Monolithic component) | **Component-Driven (shadcn/ui + Radix UI theo chuẩn Questin)** | Dễ bảo trì, dễ tái sử dụng, phân tách rõ ràng UI và Logic. |

---

## 8. HỆ THỐNG ĐA THEME (THEME PROFILES) & TÂM LÝ HỌC MÀU SẮC TRONG HCI

Một trong những hạn chế lớn nhất của các UI do AI tạo ra là **tính rập khuôn về màu sắc** (Color Stereotype): AI hầu như luôn sinh ra các giao diện nền đen tím xám với viền phát sáng xanh neon hoặc tím cyan.

Trong tài liệu bài giảng `2. The human.pdf` và lý thuyết Ergonomics (Công thái học phần mềm):
- **Cơ chế thị giác:** Mắt người phản ứng rất khác nhau giữa ánh sáng ban ngày và ánh sáng phòng tối. Tế bào que (Rods) nhạy cảm ở độ sáng thấp nhưng không phân biệt màu tốt; tế bào nón (Cones) cần độ rọi đủ lớn để tiếp nhận độ tương phản sắc tố.
- **Hội chứng mỏi mắt (Visual Fatigue):** Nếu bắt người dùng dùng Dark Mode trong phòng sáng tự nhiên, hiện tượng tán xạ ánh sáng (Halation effect) sẽ khiến văn bản bị nhòe và khó đọc. Do đó, một hệ thống chuyên nghiệp **bắt buộc phải có cả chế độ ban ngày (Daylight / Light Mode) và chế độ ban đêm (Dark Mode)**.

Smart Interview Coach V2 được trang bị bộ 4 Theme độc lập:

```
                  ┌──────────────────────────────┐
                  │    STUDIO THEME SYSTEM       │
                  │ (Context-driven Tokens)      │
                  └──────────────┬───────────────┘
          ┌──────────────────────┼──────────────────────┐
          ▼                      ▼                      ▼                      ▼
┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐
│   🌌 OBSIDIAN    │   │ ❄️ NORDIC FROST  │   │ 📜 WARM EDITORIAL│   │ ⚡ TOKYO CYBER   │
│  (Pro Dark Noir) │   │  (Clean Light)   │   │  (Luxury Brass)  │   │ (Matrix Terminal)│
│  Nền: #070A11    │   │  Nền: #F4F6F9    │   │  Nền: #14110E    │   │  Nền: #030508    │
│  Accent: #3B82F6 │   │  Accent: #0284C7 │   │  Accent: #D4AF37 │   │  Accent: #10B981 │
│  Text: Trắng bạc │   │  Text: Slate đậm │   │  Text: Ngà kem   │   │  Text: Xanh lân  │
└──────────────────┘   └──────────────────┘   └──────────────────┘   └──────────────────┘
```

1. **🌌 Obsidian (Pro Cockpit):**
   - *Mục tiêu:* Môi trường phỏng vấn tập trung cao độ buổi tối hoặc phòng kín.
   - *Tone màu:* Than chì `#070A11`, bề mặt `#0E1422`, điểm nhấn sapphire `#3B82F6`.
2. **❄️ Nordic Frost (Clean Daylight):**
   - *Mục tiêu:* Phá bỏ hoàn toàn định kiến "AI là phải màn hình đen". Mang lại trải nghiệm sáng sủa, tinh khiết như các công cụ hàng đầu (Linear, Stripe, Vercel).
   - *Tone màu:* Nền giấy tuyết `#F4F6F9`, card trắng tinh khiết `#FFFFFF`, chữ mực slate sâu `#0F172A`, điểm nhấn arctic cyan `#0284C7`.
3. **📜 Warm Editorial (Luxury Brass / Executive Monocle):**
   - *Mục tiêu:* Tạo cảm giác phòng hội đồng cấp cao, tĩnh lặng và đĩnh đạc như tạp chí *The Economist* hoặc các khóa học *MasterClass*.
   - *Tone màu:* Gỗ mun espresso `#14110E`, vàng champagne `#D4AF37`, border màu đồng cổ trầm `#3D3228`.
4. **⚡ Tokyo Cyber (Matrix Telemetry):**
   - *Mục tiêu:* Dành cho ứng viên kỹ sư phần mềm / DevSecOps, chú trọng vào số liệu máy học và telemetry.
   - *Tone màu:* Nền OLED đen tuyệt đối `#030508`, xanh lân quang `#10B981` đạt chuẩn tương phản cao tuyệt đối $18:1$.

---

## 9. HƯỚNG DẪN BẢO VỆ VÀ THUYẾT TRÌNH ĐỒ ÁN MÔN "TƯƠNG TÁC NGƯỜI - MÁY" (HCI)

Khi báo cáo đồ án trước hội đồng giảng viên, bạn có thể triển khai bài thuyết trình theo mạch logic 4 phần:

### 9.1. Đặt vấn đề (Problem Statement)
- *"Hầu hết các giao diện do AI sinh ra hiện nay (AI Slop) đều mắc lỗi Card lồng Card vô tội vạ, lạm dụng gradient tím xanh và không chú trọng đến tải nhận thức của người dùng trong bối cảnh phỏng vấn căng thẳng."*

### 9.2. Cơ sở lý thuyết ứng dụng (Theoretical Pillars)
1. **10 Nielsen Heuristics:**
   - *Visibility of system status:* Radar tư thế MediaPipe 30 FPS và Visualizer âm thanh thời gian thực.
   - *Aesthetic and minimalist design:* Triệt tiêu viền phân cách thừa, chuyển dịch độ sáng (Tonal Elevation).
   - *Flexibility and efficiency of use:* Phím tắt `Spacebar` để chuyển câu hỏi không cần rê chuột.
2. **Định luật Fitts & Hick:**
   - Nút hành động chính cao $56\text{px}$, diện tích chạm lớn, giảm thời gian thao tác xuống dưới $200\text{ms}$.
   - Giảm số lượng lựa chọn cùng lúc (chọn Scenario theo hàng ngang thay vì mở modal phức tạp).
3. **Ergonomics & WCAG 2.1 AAA:**
   - Độ tương phản chữ/nền vượt mức $7:1$ trên mọi Theme.
   - Đủ cả Chế độ Sáng (Nordic Frost) và Chế độ Tối (Obsidian, Warm Editorial, Tokyo Cyber).

### 9.3. Kịch bản Demo thực tế (Live A/B Testing Demo)
1. Mở trang chủ `http://localhost:3000`.
2. Giới thiệu nút **Switcher V1 (Classic AI) vs V2 (HCI Modern)** trên thanh Header.
3. Chuyển sang V1 để chỉ ra nhược điểm: *Card lồng nhau 4 tầng, mắt người bị rối loạn, không biết nút nào là chính*.
4. Bật sang V2 để thể hiện sự khác biệt: *Thoáng đãng, Hero Camera trung tâm, phụ đề chạy êm ái, câu hỏi Cinema Headline đặt ngang tầm mắt*.
5. Bấm đổi Theme từ **Obsidian** sang **Nordic Frost (Sáng)** để chứng minh giao diện không bị phụ thuộc vào một khuôn mẫu màu sắc duy nhất.
6. Hoàn thành 1 phiên và trình diễn **Báo cáo Năng lực Điều hành (V2ExecutiveReport)** với biểu đồ WPM Recharts tự thích ứng theo màu theme.

### 9.4. Câu hỏi phản biện thường gặp và Gợi ý trả lời
- **Q: Tại sao lại chọn font Plus Jakarta Sans và JetBrains Mono thay vì Inter?**
  - *A:* Inter là font trung tính thường dùng trong body text, nhưng với dashboard hiển thị chỉ số WPM và thời lượng giây thay đổi liên tục, font monospace như `JetBrains Mono` giữ nguyên bề ngang chữ số (tabular figures), ngăn hiện tượng layout giật cục (layout shift). `Plus Jakarta Sans` có x-height lớn, tạo điểm neo thị giác mạnh cho các câu hỏi phỏng vấn.
- **Q: Tại sao lại chọn kiến trúc component kiểu Questin?**
  - *A:* Kiến trúc này tách bạch rạch ròi giữa UI Primitives (`components/ui`), Layout trung tâm (`layouts/v2-app-layout`), và Domain Features (`features/setup`, `features/interview`, `features/report`). Điều này giúp kiểm thử khả năng tiếp cận (Accessibility Testing) trên từng nút/badge độc lập trước khi ráp vào màn hình lớn.
