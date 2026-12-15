# TÀI LIỆU THIẾT KẾ TƯƠNG TÁC (HCI DESIGN RATIONALE)
## HỆ THỐNG CẢNH BÁO NGOẠI BIÊN DỊU (PERIPHERAL CALM ALERTS) TRONG SMART INTERVIEW COACH

---

## 1. ĐẶT VẤN ĐỀ & BỐI CẢNH TƯƠNG TÁC NGƯỜI - MÁY

Phỏng vấn tuyển dụng trực tuyến là một **tác vụ nhận thức cường độ cao (High Cognitive Load Task)**. Trong quá trình này, ứng viên phải đồng thời huy động:
1. Nhớ lại kiến thức chuyên môn và cấu trúc câu trả lời mạch lạc;
2. Điều khiển phát âm, ngữ điệu, ngôn ngữ cơ thể;
3. Quan sát và giải mã phản ứng của người phỏng vấn qua màn hình;
4. Xử lý cảm giác hồi hộp, căng thẳng tâm lý (Performance Anxiety).

Trong bối cảnh căng thẳng đó, các hệ thống hỗ trợ truyền thống thường mắc phải lỗi thiết kế tương tác nghiêm trọng: **Cảnh báo xâm lấn (Intrusive Alerts)** với cửa sổ bật lên (Modal Popups) ở giữa màn hình, viền đỏ nhấp nháy gắt, và âm thanh cảnh báo ("bíp/ting"). Cách tiếp cận này phá vỡ trạng thái tập trung sâu (Flow State), gây hoảng loạn tinh thần, và trực tiếp làm hỏng buổi phỏng vấn của ứng viên.

Hệ thống **Smart Interview Coach** tái cấu trúc hoàn toàn cơ chế phản hồi theo triết lý **Công nghệ tĩnh lặng (Calm Technology)** của Mark Weiser kết hợp với các nguyên lý tâm lý học nhận thức và công thái học giao diện được giảng dạy trong Giáo trình *Tương tác người - máy* (Ngô Thị Duyên, NXB Đại học Quốc gia Hà Nội).

---

## 2. CƠ SỞ LÝ THUYẾT HCI VÀ DẪN CHỨNG TỪ GIÁO TRÌNH

Thiết kế cơ chế cảnh báo ngoại biên dịu (Peripheral Calm Alerts) của hệ thống được xây dựng chặt chẽ trên 5 trụ cột lý thuyết tương tác:

```mermaid
graph TD
    subgraph LyThuyetHCI ["Cơ Sở Lý Thuyết HCI (Giáo Trình ĐHQGHN)"]
        A["1. Thị giác & Vùng nhìn ngoại vi<br/>(Mục 1.2.1.2, Tr. 13-18)"]
        B["2. Nhận thức & Chú ý<br/>(Mục 1.2.2.1 & 1.2.2.2, Tr. 29-35)"]
        C["3. Trí nhớ làm việc Baddeley<br/>(Mục 1.2.2.3, Tr. 38-40)"]
        D["4. Vực thẳm Đánh giá & Phản hồi<br/>(Mục 2.8.2 Tr. 114, Mục 3.2.1 Tr. 127)"]
        E["5. 8 Quy tắc Shneiderman & Norman<br/>(Mục 5.4.1 Tr. 262, Mục 5.4.2 Tr. 263)"]
    end

    subgraph CoCheHeThong ["Cơ Chế Kỹ Thuật Hệ Thống"]
        F["Thanh Banner Hổ phách Ngoại biên<br/>(Peripheral Amber Glow)"]
        G["Loại bỏ Âm thanh Mặc định<br/>(Visual-Only Calm Feedback)"]
        H["Cửa sổ trượt 5s/6s & Debounce<br/>(Sliding Window Duration)"]
        I["Thời gian hồi (Cooldown >= 15s)<br/>& Hạn ngạch (Quota <= 3/5p)"]
        K["Ức chế hiển thị & Ghi log<br/>(Suppression Logging for Audit)"]
    end

    A --> F
    C --> G
    B --> H
    E --> I
    D --> K
```

### 2.1. Thị giác: Hố trung tâm vs Vùng nhìn ngoại vi *(Chương 1, Mục 1.2.1.2, trang 13–18)*
* **Lý thuyết**: Võng mạc mắt người có sự phân hóa chức năng cực kỳ rõ rệt giữa hai vùng:
  * **Hố trung tâm (Fovea centralis)**: Chỉ chiếm $1^\circ - 2^\circ$ góc thị trường trung tâm, tập trung dày đặc tế bào nón (Cones), chịu trách nhiệm nhận diện chi tiết sắc nét, màu sắc tinh tế, và đọc văn bản.
  * **Vùng nhìn ngoại vi (Peripheral vision)**: Chiếm hơn $90\%$ diện tích võng mạc còn lại, chủ yếu gồm tế bào que (Rods). Vùng này có độ phân giải không gian thấp nhưng **cực kỳ nhạy cảm với sự chuyển động nhẹ và độ tương phản sáng tối**.
* **Ứng dụng thiết kế**: Banner cảnh báo không được đặt chắn giữa màn hình (đè lên camera hoặc gương mặt người phỏng vấn trong vùng fovea). Thay vào đó, thanh thông báo được bố trí ở **mép trên ngoại vi (Top Peripheral Edge)** với hiệu ứng chuyển màu vàng hổ phách (Amber Glow) dịu nhẹ. Vùng ngoại vi của mắt người dùng sẽ cảm nhận được ánh sáng này một cách tự nhiên mà không buộc trục nhãn cầu phải đảo mắt đột ngột khỏi màn hình phỏng vấn.

### 2.2. Nhận thức tri giác, Gián đoạn chú ý và Mù biến đổi *(Chương 1, Mục 1.2.2.1 & 1.2.2.2, trang 29–35)*
* **Lý thuyết**:
  * **Đặc trưng tiền chú ý (Preattentive Attributes)**: Các yếu tố như màu sắc ấm (vàng hổ phách), độ cong viền mềm (Rounded Corners), và chuyển động trượt nhẹ (Smooth Slide-in) được vỏ não thị giác xử lý tự động trong vòng $< 200\text{ms}$ ở tầng nhận thức tiềm thức mà không đòi hỏi nỗ lực tư duy có ý thức.
  * **Chi phí chuyển dịch chú ý (Attention Switching Cost)**: Khi một kích thích đột ngột (như âm thanh lớn hoặc popup chớp tắt) cắt ngang luồng chú ý, con người mất trung bình từ $10 - 25$ giây để định thần và lấy lại ngữ cảnh đang tư duy.
* **Ứng dụng thiết kế**: Bằng cách sử dụng sắc thái hổ phách tĩnh lặng và chuyển động trượt êm ái, hệ thống cho phép người dùng nhận biết thông tin ở mức "nhận thức nền" (Ambient Awareness) mà không kích hoạt phản xạ giật mình (Startle Reflex), bảo tồn toàn bộ dòng ý tưởng phỏng vấn.

### 2.3. Mô hình Trí nhớ làm việc của Baddeley & Quy tắc Miller *(Chương 1, Mục 1.2.2.3, trang 38–40)*
* **Lý thuyết**: Mô hình Trí nhớ làm việc (Working Memory Model) của Alan Baddeley gồm 3 thành phần chủ chốt:
  1. **Bộ điều hành trung tâm (Central Executive)**: Điều phối tài nguyên chú ý;
  2. **Vòng ngữ âm (Phonological Loop)**: Xử lý thông tin lời nói, âm thanh và lời thoại nội tâm;
  3. **Bản phác họa thị giác - không gian (Visuospatial Sketchpad)**: Xử lý hình ảnh và không gian.
  * Dung lượng của trí nhớ làm việc rất hạn hẹp: Quy luật Miller chỉ ra con người chỉ có thể duy trì được $7 \pm 2$ (hoặc thậm chí chỉ $4 \pm 1$) đơn vị thông tin đồng thời.
* **Ứng dụng thiết kế**:
  * Khi ứng viên đang phát biểu, **Vòng ngữ âm đang chịu tải $100\%$ công suất** để lựa chọn từ ngữ, liên kết ngữ pháp tiếng Việt. Nếu hệ thống phát ra một tiếng "bíp" hoặc chuông báo, âm thanh ngoại lai này lập tức xâm lấn vào Vòng ngữ âm, làm đứt gãy lời nói, khiến ứng viên ngắc ngứ và nói lắp.
  * **Do đó, hệ thống mặc định TẮT HOÀN TOÀN ÂM THANH (`alert_sound_enabled = False`)**. Thông tin cảnh báo chỉ truyền tải thuần túy qua thị giác tĩnh lặng (Visual-only Calm Alert) để phân tách kênh giác quan, tận dụng kênh thị giác ngoại vi còn rảnh rỗi mà không làm quá tải kênh ngữ âm.

### 2.4. Vực thẳm Đánh giá & Phản hồi liên tục *(Chương 2, Mục 2.8.2, trang 114–115 & Chương 3, Mục 3.2.1, trang 127)*
* **Lý thuyết**: Theo Donald Norman, chu trình hành động của người dùng trải qua hai vực thẳm: Vực thẳm Thực thi (Gulf of Execution - khó khăn khi thao tác) và Vực thẳm Đánh giá (Gulf of Evaluation - khó khăn khi diễn giải trạng thái hệ thống). Nguyên tắc Phản hồi (Feedback) yêu cầu hệ thống phải gửi tín hiệu rõ ràng về hiệu ứng của hành động mà không gây nhiễu loạn.
* **Ứng dụng thiết kế**: Nếu không có phản hồi, ứng viên rơi vào Vực thẳm Đánh giá vì không biết mình có đang nói quá nhanh (220 WPM) hay đang quay mặt đi chỗ khác hay không. Cảnh báo ngoại biên đóng vai trò là một "chiếc gương phản hồi dịu" (Gentle Mirror), giúp người dùng tự điều chỉnh hành vi (Self-regulation) ngay trong phiên mà không làm tăng Vực thẳm Thực thi.

### 2.5. Tám Quy tắc vàng Shneiderman & Nguyên tắc Norman *(Chương 5, Mục 5.4.1, trang 262 & Mục 5.4.2, trang 263–264)*
* **Giảm tải trí nhớ ngắn hạn**: Thông điệp cảnh báo ngắn gọn, rõ ràng (ví dụ: *"Bạn đang nói hơi nhanh. Hãy hít thở sâu nhé!"*), không chứa các thuật ngữ máy tính khó hiểu.
* **Phòng ngừa lỗi (Slips vs Mistakes - Mục 3.3.1, trang 131)**:
  * Sự mất tập trung ngắn hạn (quay đầu nhìn đồng hồ $2$ giây, gãi cằm) là sơ suất vận động tự nhiên (Slip). Hệ thống dùng **Cửa sổ trượt 6.0s (ngưỡng tích lũy 5.0s)** để tự động tha thứ cho các cử chỉ này, chỉ cảnh báo khi độ lệch kéo dài có chủ đích.
* **Tránh hiện tượng Mỏi cảnh báo (Alert Fatigue)**:
  * Áp dụng nghiêm ngặt **Thời gian hồi (Cooldown $\ge 15.0$ giây)** và **Hạn ngạch tối đa (Quota $\le 3$ cảnh báo / 5 phút)**. Khi người dùng đang bối rối, việc dồn dập phát cảnh báo chỉ làm tình hình tồi tệ hơn; hệ thống sẽ chủ động im lặng để người dùng tự phục hồi nhịp độ.

---

## 3. SO SÁNH THIẾT KẾ: TRƯỚC (BEFORE) VÀ SAU (AFTER)

### 3.1. Sơ đồ bố cục giao diện trực quan (ASCII / Visual Layout Comparison)

```
========================================================================================
[TRƯỚC: GIAO DIỆN CẢNH BÁO XÂM LẤN]           [SAU: HỆ THỐNG CẢNH BÁO NGOẠI BIÊN DỊU]
========================================================================================

+-----------------------------------------+   +-----------------------------------------+
| [Camera Người Phỏng Vấn]                |   | [Camera]    [ CALM BANNER: VÀNG HỔ PHÁCH] |
|                                         |   |             "Nói chậm lại một chút nhé" |
|    +-------------------------------+    |   |             (Slide-in êm ái, ko có sound)|
|    |      !!! CẢNH BÁO ĐỎ !!!      |    |   +-----------------------------------------+
|    | Bạn đang quay mặt đi chỗ khác!|    |   |                                         |
|    |    [TẮT CẢNH BÁO NGAY (ESC)]  |    |   | [Khung Camera Ứng Viên]                 |
|    +-------------------------------+    |   | - Viền dịu Ambient                      |
|                                         |   | - Trạng thái: Bình thường               |
| [ÂM THANH: BÍP! BÍP! (Cực kỳ chói tai)] |   | - Không che tầm nhìn                    |
| [KẾT QUẢ: Ứng viên giật mình, quên bài] |   | [KẾT QUẢ: Điều chỉnh tự nhiên, tự tin]  |
+-----------------------------------------+   +-----------------------------------------+
```

### 3.2. Bảng đối chiếu chi tiết các tiêu chí Công thái học & HCI

| Tiêu chí Tương tác | Thiết kế Cũ (Intrusive Alerts) | Thiết kế Mới (Peripheral Calm Alerts) | Rationale & Cơ sở Giáo trình HCI |
|:---|:---|:---|:---|
| **Vị trí hiển thị (Screen Position)** | Hộp thoại Modal ngay giữa màn hình, che khuất camera đối phương. | Thanh Banner mỏng ở mép trên ngoại vi (`top: 16px`, `right: 24px`). | Khai thác vùng nhìn ngoại vi (Mục 1.2.1.2), giữ thông thoáng vùng hố trung tâm (Fovea). |
| **Màu sắc & Thị giác (Visual Salience)** | Màu đỏ tươi rực (#EF4444), viền nhấp nháy tần số cao ($2\text{Hz}$). | Màu vàng hổ phách ấm (#D97706 / Amber), bo góc mềm ($12\text{px}$). | Sắc thái hổ phách kích hoạt nhận thức tiền chú ý nhẹ nhàng, tránh gây ức chế thần kinh. |
| **Kênh thính giác (Audio Channel)** | Phát tiếng chuông báo ("Beep/Alert") mỗi khi vi phạm. | **Tắt âm thanh hoàn toàn (Visual-only, Sound = False)**. | Bảo toàn Vòng ngữ âm (Phonological Loop - Mục 1.2.2.3), ngăn ngừa đứt gãy lời nói. |
| **Bộ lọc thời gian (Temporal Filter)** | Bắt lỗi tức thời từng khung hình (Single-frame trigger). | **Cửa sổ trượt 6.0s (chỉ cảnh báo khi lệch tích lũy $\ge 5.0$s)**. | Dung sai cho cử động sinh lý tự nhiên (gật đầu, chớp mắt), loại bỏ cảnh báo giả. |
| **Tần suất & Tải nhận thức** | Cảnh báo liên tục không giới hạn, gây mỏi cảnh báo (Alert Fatigue). | **Cooldown $\ge 15.0$s giữa 2 lần báo; Hạn ngạch tối đa $3$ lần / $5$ phút**. | Tuân thủ giới hạn năng lực nhận thức con người và 8 quy tắc Shneiderman (Mục 5.4.1). |
| **Tính minh bạch & Hậu kiểm** | Cảnh báo bị chặn thì mất hút, không rõ nguyên nhân. | **Ghi log đầy đủ mọi sự kiện (Dispatched & Suppressed kèm lý do và mốc thời gian)**. | Cung cấp dữ liệu định tính và định lượng cho Post-task Walkthrough (Chương 6, Mục 6.2.2). |

---

## 4. PHÂN TÍCH RỦI RO & BIỆN PHÁP KHẮC PHỤC: HIỆN TƯỢNG CẢNH BÁO BỊ BỎ QUA

### 4.1. Bản chất rủi ro: Mù bất chú ý (Inattentional Blindness)
Khi ứng viên quá tập trung vào việc nhớ lại một thuật toán phức tạp hoặc giải thích một dự án khó, hiện tượng **Mù bất chú ý (Inattentional Blindness)** hoặc **Mù biến đổi (Change Blindness)** *(Giáo trình, Mục 1.2.2.1, trang 33–34)* hoàn toàn có thể xảy ra:
* Mặc dù banner hổ phách xuất hiện ở vùng ngoại vi, nhưng vì toàn bộ tài nguyên chú ý của Bộ điều hành trung tâm (Central Executive) đã bị dồn vào việc tư duy nội tâm, mắt ứng viên có thể nhìn xuyên qua cảnh báo mà không hề ghi nhận nó.
* Hệ quả: Ứng viên có thể tiếp tục nói quá nhanh (WPM > 220) hoặc nghiêng đầu trong suốt 30 giây tiếp theo mà không nhận ra.

### 4.2. Biện pháp kỹ thuật & Thỏa hiệp thiết kế (Design Trade-off)
Tại sao hệ thống chấp nhận rủi ro này thay vì tăng cường độ cảnh báo?
1. **Nguyên tắc "Do No Harm" (Trước hết không làm hại)**:
   * Trong một buổi phỏng vấn thực tế, việc ứng viên nói hơi nhanh một chút vẫn tốt hơn gấp ngàn lần việc ứng viên bị một cảnh báo chói tai làm hoảng loạn, quên sạch kiến thức và thất bại hoàn toàn. Thà chấp nhận một cảnh báo bị bỏ qua còn hơn phá hỏng bài thi của ứng viên.
2. **Cơ chế Bù đắp: Báo cáo hậu kiểm toàn diện (Post-session Audit Timeline)**:
   * Mọi sự kiện phát hiện (kể cả những lần cảnh báo bị bỏ qua hoặc bị ức chế bởi Cooldown/Quota) đều được lưu trữ nguyên vẹn:
     $$\text{Event} = \{\text{type}, \text{timestamp}, \text{start\_time}, \text{end\_time}, \text{duration}, \text{visible}, \text{reason}\}$$
   * Sau khi kết thúc phiên phỏng vấn, màn hình **Báo cáo phân tích (Session Report)** sẽ tái hiện toàn bộ dòng thời gian (Interactive Timeline). Ứng viên có thể bấm vào từng thời điểm để nghe lại đoạn ghi âm của mình, nhìn lại biểu đồ tốc độ nói và góc đầu.
   * Đây là phương pháp **Đánh giá sau tác vụ (Post-task Walkthrough)** được khuyến nghị tại Chương 6 (Mục 6.2.2, trang 283–300), giúp người học biến sai sót thành bài học kinh nghiệm sâu sắc trong môi trường an toàn, không áp lực.

---

## 5. TỔNG KẾT

Thiết kế Cảnh báo Ngoại biên Dịu (Peripheral Calm Alerts) của Smart Interview Coach không đơn thuần là việc thay đổi giao diện CSS, mà là một ứng dụng chuẩn mực của các nguyên lý Tâm lý học Nhận thức, Sinh lý học Thị giác và Công nghệ Tĩnh lặng. Bằng cách tôn trọng giới hạn sinh học của con người (Trí nhớ làm việc, Vùng nhìn ngoại vi, Chi phí chuyển dịch chú ý), hệ thống hoàn thành xuất sắc vai trò của một người trợ lý ảo đồng hành thông minh, tinh tế và đầy tính nhân văn.
