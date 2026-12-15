# BÁO CÁO KIỂM THỬ THỰC NGHIỆM HEAD POSE ESTIMATION TRONG ĐIỀU KIỆN THỰC TẾ

## 1. TỔNG QUAN & MỤC TIÊU KIỂM THỬ

Hệ thống **Smart Interview Coach** sử dụng mô hình thị giác máy tính dựa trên MediaPipe Face Mesh (478 điểm mốc landmark 3D) để ước lượng tư thế đầu (Head Pose Estimation) bao gồm 3 góc xoay không gian:
* **Yaw ($\psi$ / Trục Y)**: Quay đầu sang trái/phải (Left / Right Turn).
* **Pitch ($\theta$ / Trục X)**: Cúi đầu xuống / ngửa đầu lên (Look Down / Up).
* **Roll ($\phi$ / Trục Z)**: Nghiêng đầu sang vai trái/phải (Head Tilt).

Mục tiêu của đợt kiểm thử thực nghiệm này là đánh giá độ ổn định của thuật toán Head Pose trong các điều kiện môi trường thực tế điển hình của người dùng khi tham gia phỏng vấn trực tuyến (đeo kính, góc đặt camera lệch, biến thiên ánh sáng, che khuất một phần khuôn mặt). Báo cáo ghi nhận chi tiết sai số biểu hiện, các ca không chắc chắn (Uncertainty Cases), và đề xuất cơ chế xử lý giảm thiểu cảnh báo sai (False Alerts).

> [!IMPORTANT]
> **TUYỆT ĐỐI KHÔNG KHẲNG ĐỊNH EYE TRACKING (THEO DÕI ÁNH MẮT):**
> Hệ thống chỉ thực hiện **Head Pose Estimation (Ước lượng hướng đầu)** qua các mốc giải phẫu khuôn mặt trên webcam thông thường (RGB 2D). Hệ thống **KHÔNG PHẢI** là thiết bị **Eye Gaze Tracker (Theo dõi chuyển động nhãn cầu)**.
> Theo Giáo trình *Tương tác người - máy* (Ngô Thị Duyên, NXB ĐHQGHN - Mục 2.2.2.6, trang 77–79), thiết bị theo dõi chuyển động mắt đòi hỏi phần cứng quang học chuyên dụng (chiếu tia hồng ngoại tạo điểm phản xạ giác mạc Corneal Reflection / Purkinje Images hoặc camera macro độ phân giải cực cao đo tâm đồng tử Pupil Center). Webcam tiêu chuẩn với độ phân giải và tốc độ khung hình thông thường không đủ độ nhạy để đo chính xác vector hướng nhìn của mắt. Do đó, hệ thống không thể và không được phép đưa ra kết luận người dùng "không nhìn người phỏng vấn" hay "gian lận nhìn tài liệu" chỉ dựa vào tư thế đầu. Cảnh báo và đánh giá chỉ mang tính định hướng giao tiếp mặt đối mặt (Face-to-Face Engagement).

---

## 2. THIẾT LẬP THỰC NGHIỆM & CÁC NGƯỠNG HỆ THỐNG

### 2.1. Cấu hình phần cứng & Phần mềm
* **Webcam**: Tích hợp Laptop 720p / 1080p (30 FPS), góc mở FOV ~70°.
* **Mô hình**: MediaPipe Face Landmark Detection (478 keypoints 3D).
* **Điểm mốc then chốt đo tư thế đầu**:
  * Đỉnh mũi (Nose Tip - Landmark #1)
  * Cằm (Chin - Landmark #152)
  * Khóe mắt trái/phải (Outer Eye Corners - Landmark #33, #263)
  * Khóe miệng trái/phải (Mouth Corners - Landmark #61, #291)
  * Trán giữa lông mày (Glabella - Landmark #10)
* **Giải thuật toán học**: Giải bài toán Perspective-n-Point (PnP) kết hợp ma trận xoay Rodrigues và chuyển đổi sang góc Euler.

### 2.2. Các ngưỡng quyết định (Reference Thresholds)
* **Ngưỡng góc lệch chuẩn (Default Deviation Thresholds)**:
  * $|\text{Yaw}| \ge 25.0^\circ$ (Quay đầu trái/phải quá $25^\circ$).
  * $|\text{Pitch}| \ge 20.0^\circ$ (Cúi/ngửa đầu quá $20^\circ$).
* **Cửa sổ trượt (Sliding Window)**:
  * Độ rộng cửa sổ: $W = 6.0$ giây.
  * Ngưỡng kích hoạt cảnh báo: Tích lũy độ lệch $T_{\text{trigger}} \ge 5.0$ giây liên tục.
* **Cơ chế Gating**:
  * Nếu mất diện mạo (`face_detected == False`) hoặc mốc giải phẫu không tin cậy (`landmarks_reliable == False`), lập tức hủy khung hình và xóa bộ đệm cửa sổ trượt.

---

## 3. KẾT QUẢ 8 CA KIỂM THỬ THỰC TẾ (REAL-WORLD TEST CASES)

Dưới đây là bảng tổng hợp và phân tích chi tiết 8 ca thử nghiệm thực tế:

```mermaid
flowchart TD
    A[Khung hình Video từ Webcam] --> B{Phát hiện khuôn mặt?}
    B -- Không --> C[Gating: Bỏ qua khung hình & Reset Sliding Window]
    B -- Có --> D{Độ tin cậy Landmark >= 0.75?}
    D -- Không Reliable --> C
    D -- Reliable --> E[Ước lượng PnP Head Pose: Yaw, Pitch, Roll]
    E --> F{Góc lệch > Ngưỡng hiệu chuẩn? Yaw>=25° / Pitch>=20°}
    F -- Không --> G[Cập nhật trạng thái Center & Tiêu hao thời gian lệch]
    F -- Có --> H[Đưa vào Cửa sổ trượt 6.0s]
    H --> I{Tích lũy lệch >= 5.0s?}
    I -- Chưa đủ 5s --> J[Chưa cảnh báo - Bộ lọc Debounce]
    I -- Đủ 5.0s --> K{Kiểm tra Cooldown >= 15s & Quota <= 3/5p}
    K -- Vi phạm Cooldown/Quota --> L[Ghi nhận Sự kiện SUPPRESSED]
    K -- Thỏa mãn --> M[Phát cảnh báo Ngoại biên DISPATCHED]
```

### Chi tiết từng ca kiểm thử:

| Ca | Tình huống thử nghiệm | Điều kiện môi trường | Góc Head Pose ghi nhận | Trạng thái Landmark | Hành vi hệ thống | Sai số biểu hiện & Ca không chắc chắn | Khuyến nghị xử lý HCI |
|:---|:-----------------------|:----------------------|:------------------------|:--------------------|:-----------------|:--------------------------------------|:-----------------------|
| **TC-01** | **Đeo kính cận gọng dày / Phản xạ ánh sáng (Glare)** | Người thử nghiệm đeo kính thuốc, đèn phòng huỳnh quang phản xạ chói lóa trên tròng kính che một phần khóe mắt. | Yaw: $-2.5^\circ$, Pitch: $+3.1^\circ$, Roll: $-1.2^\circ$ | `landmarks_reliable`: True (độ tin cậy 0.88). MediaPipe nhận dạng tốt qua mũi, trán, cằm. | Nhận diện bình thường, không kích hoạt cảnh báo lệch. Không phát sinh false positive. | **Sai số $\pm 2.8^\circ$**. Khi ánh sáng phản chiếu cực mạnh làm lóa cả hai mắt, điểm mốc đồng tử có thể nhảy loạn xạ; tuy nhiên do hệ thống dùng điểm mốc toàn mặt (PnP) chứ không phụ thuộc vào đồng tử nên góc đầu vẫn giữ vững. | Khẳng định không phụ thuộc vào nhãn cầu; người đeo kính tham gia phỏng vấn an tâm không bị ảnh hưởng. |
| **TC-02** | **Camera đặt lệch vị trí (Dual-Monitor / Laptop đặt góc $30^\circ$)** | Người dùng nhìn chính diện màn hình phụ lớn phía trước, trong khi camera laptop đặt lệch sang phải một góc $30^\circ$. | Raw Yaw: $+28.5^\circ$, Raw Pitch: $-4.0^\circ$. | `landmarks_reliable`: True (độ tin cậy 0.94). | Nếu không hiệu chuẩn: Bị tính là liên tục lệch đầu. Nhưng với **Bước Hiệu chuẩn Vị trí (Calibration Offset)**, hệ số bù $\Delta\text{Yaw} = -28.5^\circ$ đưa góc về $0.0^\circ$. | **Vùng không chắc chắn (Uncertainty)**: Nếu người dùng không thực hiện hiệu chuẩn ban đầu, hệ thống sẽ phát cảnh báo lệch liên tục. Người dùng có thể quay nhẹ nhìn camera tạo góc $-28^\circ$. | Cung cấp màn hình hướng dẫn Calibration trước phiên: "Nhìn vào màn hình phỏng vấn và nhấn Lưu vị trí chuẩn" để thiết lập góc 0°. |
| **TC-03** | **Camera góc thấp (Laptop để trên bàn nhìn hắt lên)** | Laptop đặt thấp dưới bàn làm việc, người dùng ngồi thẳng nhìn ngang, camera hướng từ dưới cằm hắt lên đỉnh đầu. | Raw Pitch: $-16.5^\circ$, Raw Yaw: $+1.0^\circ$. | `landmarks_reliable`: True (độ tin cậy 0.91). Mốc cằm và lỗ mũi bị phóng đại tỷ lệ góc nhìn phối cảnh (Perspective Distortion). | Góc Pitch thô tiệm cận ngưỡng cảnh báo cúi đầu ($20^\circ$). Khi người dùng hơi gật đầu nhẹ khi trả lời, Pitch vượt $20.0^\circ$. | **Sai số góc Pitch tăng cao ($\pm 4.5^\circ$)** do biến dạng phối cảnh từ góc hắt dưới lên. Dễ gây cảnh báo sai nếu người dùng chỉ gật đầu lịch sự. | Tự động thích ứng ngưỡng Pitch theo hướng hắt lên (tăng biên độ Pitch cho phép lên $25^\circ$), đồng thời áp dụng hiệu chuẩn góc ngồi. |
| **TC-04** | **Ánh sáng thay đổi đột ngột (Ngược sáng cửa sổ vs Thiếu sáng ban đêm)** | 1) Ngược sáng mạnh: Cửa sổ ban ngày sau lưng tạo bóng đen mặt (Silhouette). 2) Tắt đèn phòng, chỉ còn ánh sáng màn hình hắt vào mặt. | Không tính toán được góc ổn định. Yaw dao động: $-15^\circ \to +40^\circ$. | `landmarks_reliable`: False, `face_detected` chập chờn (Confidence < 0.50). | **Gating can thiệp**: Ngay lập tức gắn nhãn `landmarks_reliable = False`, bỏ qua dữ liệu, xóa sạch Sliding Window. **Không kích hoạt cảnh báo**. | **Sai số cực đại (Jitter > $15^\circ$)**. Trong bóng tối hoặc ngược sáng gắt, mạng nơ-ron nhận diện sai vị trí mũi và cằm, tạo góc xoay ảo. | Hệ thống áp dụng nguyên tắc fail-safe: Khi thị giác máy tính không chắc chắn, thà bỏ qua còn hơn đưa ra cảnh báo sai làm gián đoạn người dùng. Hiển thị gợi ý dịu: "Ánh sáng phòng hơi yếu". |
| **TC-05** | **Nghiêng đầu suy nghĩ nhưng mắt vẫn nhìn màn hình (Head Roll vs Gaze)** | Khi suy nghĩ câu hỏi khó, ứng viên nghiêng đầu một góc $18^\circ$ sang vai (Roll), mắt liếc sang cạnh nhưng đầu vẫn hướng về phía trước. | Yaw: $+7.2^\circ$, Pitch: $-4.0^\circ$, Roll: $+18.4^\circ$. | `landmarks_reliable`: True (độ tin cậy 0.93). | Hệ thống chỉ kích hoạt cảnh báo khi Yaw $\ge 25^\circ$ hoặc Pitch $\ge 20^\circ$. Góc Roll được coi là biểu cảm tự nhiên (Natural Gestures), không kích hoạt cảnh báo. | **Bằng chứng rõ rệt về việc KHÔNG PHẢI Eye Tracking**: Đầu nghiêng nhưng mắt vẫn nhìn màn hình. Nếu kết luận ứng viên "mất tập trung" là hoàn toàn sai lệch về mặt nhận thức tâm lý học. | Không phạt góc Roll; giải thích rõ cho người dùng rằng cử chỉ nghiêng đầu suy nghĩ là hoàn toàn tự nhiên và được chấp nhận. |
| **TC-06** | **Che khuất một phần mặt (Tay chống cằm, che miệng khi ho/suy nghĩ)** | Người dùng đưa tay lên chống cằm hoặc che vùng miệng khi đang tập trung lắng nghe câu hỏi. | Yaw nhảy lệch từ $+5^\circ$ lên $+27^\circ$ do mốc cằm (#152) bị ngón tay che khuất. | Mốc cằm bị đẩy lệch vị trí giải phẫu. Landmark confidence giảm xuống 0.62. | Bộ lọc tin cậy (Landmark Confidence Threshold = 0.75) phát hiện độ tin cậy thấp, kích hoạt trạng thái Unreliable, chặn khung hình. | **Ca không chắc chắn cao (Occlusion Uncertainty)**: Khi cằm bị che, PnP tính toán tâm khuôn mặt bị sai trục thẳng đứng, sinh ra góc Yaw/Pitch giả. | Nhờ cơ chế Gating + Sliding Window 5s/6s, việc chống cằm trong vài giây không đủ gây ra cảnh báo sai. |
| **TC-07** | **Cử động gật đầu / Lắc đầu nhanh thể hiện đồng tình (Dynamic Gestures)** | Người dùng gật đầu liên tục 3 nhịp thể hiện hiểu ý người phỏng vấn trong 2 giây (Pitch dao động $+18^\circ \to -12^\circ \to +15^\circ$). | Pitch biến thiên liên tục với tần số cao (Dynamic oscillation). | `landmarks_reliable`: True. | Nhờ **Cửa sổ trượt (Sliding Window 6s)** và **Ngưỡng thời gian duy trì (5.0s)**, cử động gật đầu thoáng qua trong 2 giây bị phân rã, không bao giờ đủ 5s tích lũy $\to$ **Không kích hoạt cảnh báo**. | **Sai số tức thời cao nhưng được lọc sạch bởi bộ lọc thời gian (Temporal Smoothing)**. | Đây là minh chứng mẫu mực cho giá trị của Debounce & Sliding Window trong thiết kế tương tác HCI. |
| **TC-08** | **Khoảng cách xa hoặc quá sát camera (Depth Extremes)** | 1) Ngồi sát 30cm: Khuôn mặt chiếm 85% khung hình. 2) Ngồi xa 1.8m: Khuôn mặt chiếm dưới 12% khung hình. | Khi quá xa: Yaw nhảy $\pm 8^\circ$. Khi quá gần: Mốc trán bị tràn biên (Out of Frame). | Khi quá xa: Độ phân giải khuôn mặt thấp, mốc mắt mờ nhạt. Khi quá gần: Mất điểm mốc trán (#10). | Khi tràn biên hoặc khuôn mặt quá nhỏ (<15% chiều cao khung hình), hệ thống gắn nhãn `landmarks_reliable = False`, vô hiệu hóa tính toán. | **Sai số tỉ lệ nghịch với kích thước bounding box**. Độ chính xác PnP tối ưu nhất khi khuôn mặt chiếm từ 30% đến 65% chiều cao khung hình. | Hướng dẫn ứng viên điều chỉnh khoảng cách ngồi cách camera từ 50cm – 80cm trước khi bắt đầu phiên phỏng vấn. |

---

## 4. BẢN CHẤT KHÁC BIỆT GIỮA HEAD POSE VÀ EYE GAZE TRACKING (THEO DẪN CHỨNG GIÁO TRÌNH HCI)

Để tránh bất kỳ sự ngộ nhận hoặc lạm dụng nào trong việc đánh giá ứng viên, mục này phân tích cơ sở khoa học giữa hai phương pháp:

```mermaid
classDiagram
    class HeadPoseEstimation {
        +Phương thức: 3D Face Mesh PnP
        +Phần cứng: Webcam 2D thông thường (RGB 720p/1080p)
        +Đại lượng đo: 3 DoF (Yaw, Pitch, Roll) của hộp sọ
        +Độ chính xác: Sai số +/- 3-5 độ góc quay đầu
        +Ý nghĩa tương tác: Mức độ quay mặt về phía người đối thoại
        +Giới hạn: Không biết mắt nhìn vào điểm ảnh nào
    }
    class EyeGazeTracking {
        +Phương thức: Corneal Reflection & Pupil Center
        +Phần cứng: Cảm biến hồng ngoại chuyên dụng (IR Illumination)
        +Đại lượng đo: Điểm cố định nhìn (Gaze Fixation Point x, y trên màn hình)
        +Độ chính xác: Dưới 0.5-1 độ thị giác
        +Ý nghĩa tương tác: Điểm chú ý thị giác chính xác (Foveal Focus)
        +Giới hạn: Đắt tiền, yêu cầu hiệu chuẩn mắt phức tạp
    }
```

1. **Về mặt công nghệ & phần cứng (Chương 2, Mục 2.2.2.6, trang 77–79)**:
   * Sách giáo trình *Tương tác người - máy* nêu rõ: Thiết bị theo dõi chuyển động mắt chuyên nghiệp sử dụng một nguồn phát sáng hồng ngoại (IR) chiếu vào nhãn cầu để tạo ra điểm phản xạ trên giác mạc (Glint), kết hợp với camera bám sát đồng tử để tính toán góc lệch giữa tâm đồng tử và điểm phản xạ giác mạc.
   * Webcam laptop thông thường chỉ thu nhận ảnh RGB không gian phẳng. Độ phân giải của vùng nhãn cầu trên webcam 720p/1080p thường chỉ đạt khoảng $20 \times 10$ pixels, lại bị nhiễu bởi bóng lông mi, tròng kính và ánh sáng môi trường. Do đó, việc dùng webcam thông thường để khẳng định "mắt người dùng đang nhìn tài liệu hay nhìn vào màn hình" là **thiếu căn cứ khoa học**.

2. **Về mặt bậc tự do chuyển động (Chương 2, Mục 2.4.1.1, trang 84–85)**:
   * Tư thế đầu phản ánh 6 bậc tự do (6 DoF) chuyển động không gian của khối xương sọ (3 tịnh tiến X, Y, Z và 3 quay Yaw, Pitch, Roll).
   * Trong giao tiếp xã hội của con người, cử chỉ hướng đầu (Head Orientation) phản ánh sự hướng diện (Social Presence & Facing). Người ta có thể quay đầu về phía bạn để thể hiện sự tôn trọng lắng nghe, trong khi mắt có thể nhìn lướt để suy nghĩ.
   * Do đó, hệ thống Smart Interview Coach định vị tính năng này là: **"Nhắc nhở hướng mặt về phía đối thoại"**, hoàn toàn không đánh đồng với việc giám sát ánh mắt gian lận.

---

## 5. KẾT LUẬN & KIẾN NGHỊ THIẾT KẾ

1. **Hiệu quả của Bộ đôi Gating & Sliding Window**:
   Qua 8 ca thử nghiệm, cơ chế Gating (loại bỏ khung hình không tin cậy) kết hợp với Sliding Window (6.0s, tích lũy $\ge 5.0$s) đã loại bỏ hoàn toàn các cảnh báo giả do rung lắc, gật đầu nhanh, chớp mắt hoặc tay che miệng thoáng qua.
2. **Xử lý tình huống không chắc chắn**:
   Khi điều kiện ánh sáng hoặc góc quay không đạt chuẩn, hệ thống tự động rơi vào trạng thái im lặng an toàn (Graceful Silence), ưu tiên trải nghiệm tâm lý của ứng viên trên hết.
3. **Độ minh bạch với người dùng (Transparency)**:
   Mọi dữ liệu ước lượng đầu và trạng thái bị chặn (suppression) đều được ghi nhận vào báo cáo cuối phiên để người dùng tự xem xét và phản hồi, đúng theo nguyên tắc Trao quyền kiểm soát cho người dùng trong HCI.
