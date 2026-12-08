"""Interview Question Bank: Structured by Scenarios and Core Topics."""

from __future__ import annotations
from pydantic import BaseModel
from typing import Optional


class Question(BaseModel):
    id: str
    category: str
    text: str
    hint: str
    topic: Optional[str] = None
    keywords: list[str] = []


class Scenario(BaseModel):
    id: str
    title: str
    description: str
    target_role: str
    category: str = "Khác"
    icon: str
    interviewer_persona: Optional[str] = None
    questions: list[Question]


# ---------------------------------------------------------------------------
# KỊCH BẢN 1: THỰC TẬP SINH TRÍ TUỆ NHÂN TẠO (AI / ML INTERN)
# ---------------------------------------------------------------------------
AI_INTERN_QUESTIONS: list[Question] = [
    Question(
        id="ai_q1",
        category="General / Introduction",
        topic="Giới thiệu bản thân & Định hướng AI",
        text="Bạn hãy giới thiệu ngắn gọn về bản thân, các dự án AI/ML tiêu biểu bạn từng thực hiện và lý do bạn muốn ứng tuyển vị trí AI Intern?",
        hint="Nêu ngắn gọn nền tảng toán/lập trình (Python, PyTorch), 1-2 dự án nổi bật và hướng nghiên cứu bạn quan tâm (CV, NLP, LLM, RecSys).",
        keywords=["Nền tảng Toán / Python / PyTorch", "1–2 dự án AI/ML nổi bật", "Hướng quan tâm (CV, NLP, LLM)", "Lý do chọn AI Intern"],
    ),
    Question(
        id="ai_q2",
        category="Core ML / Model Training",
        topic="Overfitting & Underfitting",
        text="Trong Machine Learning, bạn hiểu thế nào là hiện tượng Overfitting và Underfitting? Khi mô hình của bạn bị Overfitting trên tập Train nhưng kết quả kém trên tập Validation, bạn sẽ áp dụng những kỹ thuật nào để khắc phục?",
        hint="Bản chất: Overfitting (High Variance) học vẹt nhiễu; Underfitting (High Bias) chưa học đủ đặc trưng. Nêu các giải pháp: Regularization (L1/L2), Dropout, Data Augmentation, Early Stopping, Cross-Validation, giảm bớt độ phức tạp mô hình.",
        keywords=["Overfitting (High Variance)", "Underfitting (High Bias)", "Regularization (L1/L2) & Dropout", "Data Augmentation", "Early Stopping / Cross-Validation"],
    ),
    Question(
        id="ai_q3",
        category="Core ML / Model Diagnostics",
        topic="Bias-Variance Tradeoff",
        text="Bạn hãy giải thích khái niệm Đánh đổi Giữa Độ lệch và Phương sai (Bias-Variance Tradeoff). Mối quan hệ giữa chúng ảnh hưởng như thế nào đến khả năng tổng quát hóa (generalization) của một mô hình học máy?",
        hint="Bias: sai số do giả định mô hình quá đơn giản (underfitting). Variance: độ nhạy cảm quá mức với biến động của tập dữ liệu huấn luyện (overfitting). Mục tiêu tối ưu là tìm điểm cân bằng sao cho Total Error (Bias^2 + Variance + Irreducible Error) đạt mức nhỏ nhất.",
        keywords=["Bias (quá đơn giản)", "Variance (nhạy nhiễu)", "Total Error = Bias² + Variance", "Điểm cân bằng tổng quát hóa"],
    ),
    Question(
        id="ai_q4",
        category="Evaluation Metrics",
        topic="Imbalanced Classification",
        text="Khi đánh giá bài toán phân loại dữ liệu mất cân bằng nghiêm trọng (imbalanced data, ví dụ phát hiện gian lận thẻ tín dụng với 99% âm tính, 1% dương tính), bạn sẽ dùng những metric nào thay vì Accuracy và vì sao?",
        hint="Giải thích nghịch lý Accuracy (Accuracy Paradox). Trình bày về Precision, Recall, F1-score, PR-AUC, ROC-AUC, Confusion Matrix và các kỹ thuật xử lý dữ liệu như Resampling (SMOTE, Under-sampling) hoặc Class Weights.",
        keywords=["Accuracy Paradox", "Precision / Recall / F1-score", "PR-AUC & ROC-AUC", "SMOTE / Under-sampling", "Class Weights"],
    ),
    Question(
        id="ai_q5",
        category="Project Experience",
        topic="Xử lý dữ liệu & Debug Model",
        text="Hãy chia sẻ về một bài toán AI hoặc dự án Data Science bạn từng gặp phải vấn đề chất lượng dữ liệu kém hoặc mô hình không đạt kết quả kỳ vọng. Bạn đã xử lý như thế nào để vượt qua?",
        hint="Trình bày rõ 4 ý: Bối cảnh (bài toán/dữ liệu lỗi), Mục tiêu cần đạt, Cách xử lý (làm sạch dữ liệu, feature engineering, tinh chỉnh hyperparameter), và Kết quả cải thiện kèm bài học kinh nghiệm.",
        keywords=["Bối cảnh (dữ liệu lỗi)", "Mục tiêu cần đạt", "Cách xử lý (làm sạch & tuning)", "Kết quả & bài học"],
    ),
    Question(
        id="ai_q6",
        category="Closing",
        topic="Q&A với Doanh nghiệp",
        text="Bạn có câu hỏi nào dành cho Tech Lead hoặc định hướng phát triển của đội ngũ AI/ML tại công ty chúng tôi không?",
        hint="Thể hiện sự quan tâm thực tế về quy trình MLOps, hạ tầng tính toán (GPU/Cloud), cách đội ngũ đưa mô hình từ nghiên cứu ra thực tế (production).",
        keywords=["Quy trình MLOps", "Hạ tầng GPU / Cloud", "Đưa model ra Production"],
    ),
]


# ---------------------------------------------------------------------------
# KỊCH BẢN 2: PHỎNG VẤN NHÂN SỰ & HÀNH VI (GENERAL HR & BEHAVIORAL)
# ---------------------------------------------------------------------------
GENERAL_HR_QUESTIONS: list[Question] = [
    Question(
        id="hr_q1",
        category="Introduction",
        topic="Giới thiệu bản thân & Phù hợp văn hóa",
        text="Bạn hãy giới thiệu đôi nét về bản thân, những điểm mạnh nổi bật nhất và điều gì thôi thúc bạn ứng tuyển vào vị trí này tại công ty chúng tôi?",
        hint="Tóm tắt trong 1-2 phút: Nền tảng học vấn, 2-3 phẩm chất/kỹ năng thế mạnh có dẫn chứng cụ thể và lý do bạn thấy phù hợp với giá trị cốt lõi của công ty.",
        keywords=["Học vấn & nền tảng", "2–3 điểm mạnh có dẫn chứng", "Phù hợp văn hóa công ty"],
    ),
    Question(
        id="hr_q2",
        category="Teamwork & Conflict",
        topic="Giải quyết mâu thuẫn trong nhóm",
        text="Khi bạn và một đồng nghiệp hoặc thành viên khác trong nhóm có bất đồng quan điểm gay gắt trong công việc, bạn đã xử lý tình huống đó như thế nào?",
        hint="Kể rõ bối cảnh, cách bạn lắng nghe tích cực, tôn trọng góc nhìn khác biệt, đặt mục tiêu chung lên hàng đầu và kết quả tìm ra giải pháp đồng thuận đôi bên cùng có lợi (win-win).",
        keywords=["Bối cảnh bất đồng", "Lắng nghe tích cực", "Đặt mục tiêu chung", "Giải pháp Win-Win"],
    ),
    Question(
        id="hr_q3",
        category="Pressure & Time Management",
        topic="Quản lý áp lực & Deadline",
        text="Hãy chia sẻ về một lần bạn phải đối mặt với áp lực lớn về thời hạn hoàn thành (deadline) hoặc khối lượng công việc bị quá tải. Bạn đã sắp xếp và giải quyết ra sao?",
        hint="Chia sẻ cách phân loại ưu tiên (Ma trận Eisenhower, chia nhỏ nhiệm vụ), chủ động giao tiếp sớm với quản lý để xin hỗ trợ và kết quả hoàn thành đúng hạn.",
        keywords=["Phân loại ưu tiên (Eisenhower)", "Chia nhỏ nhiệm vụ", "Giao tiếp sớm với quản lý", "Hoàn thành đúng hạn"],
    ),
    Question(
        id="hr_q4",
        category="Adaptability & Continuous Learning",
        topic="Khả năng thích ứng & Tự học",
        text="Công nghệ và yêu cầu công việc luôn thay đổi rất nhanh chóng. Bạn làm thế nào để duy trì thói quen tự học và thích ứng nhanh với các kỹ năng hoặc công cụ mới?",
        hint="Nêu các kênh tự học thường dùng (tài liệu chuyên ngành, khóa học trực tuyến, dự án thực hành), kèm một ví dụ cụ thể về một kỹ năng bạn vừa tự học gần đây.",
        keywords=["Kênh tự học (tài liệu, khóa học)", "Dự án thực hành", "Ví dụ kỹ năng mới học"],
    ),
    Question(
        id="hr_q5",
        category="Self-Reflection",
        topic="Điểm yếu & Kế hoạch hoàn thiện",
        text="Theo bạn, điểm yếu hoặc điểm cần cải thiện lớn nhất của bản thân hiện tại là gì và bạn đang có kế hoạch hành động cụ thể nào để khắc phục nó?",
        hint="Chọn điểm yếu chân thực nhưng không gây tổn hại cốt lõi cho công việc. Tập trung nhấn mạnh vào ý thức tự nhìn nhận và các bước rèn luyện tích cực đang thực hiện.",
        keywords=["Điểm yếu chân thực", "Không ảnh hưởng cốt lõi", "Kế hoạch khắc phục cụ thể"],
    ),
    Question(
        id="hr_q6",
        category="Closing",
        topic="Q&A với Nhà tuyển dụng",
        text="Bạn có câu hỏi nào muốn tìm hiểu thêm về môi trường làm việc, văn hóa đội ngũ hoặc kỳ vọng của công ty dành cho nhân viên mới không?",
        hint="Đặt câu hỏi thể hiện tinh thần cầu tiến, mong muốn hòa nhập nhanh và đóng góp giá trị lâu dài cho tổ chức.",
        keywords=["Môi trường & văn hóa", "Kỳ vọng nhân viên mới", "Lộ trình đóng góp lâu dài"],
    ),
]


# ---------------------------------------------------------------------------
# KỊCH BẢN 3: THIẾT KẾ VI MẠCH - ĐIỆN TỬ VIỄN THÔNG (IC DESIGN INTERN / FRESHER)
# ---------------------------------------------------------------------------
IC_DESIGN_QUESTIONS: list[Question] = [
    Question(
        id="ic_q1",
        category="General / Introduction",
        topic="Giới thiệu bản thân & Định hướng Vi mạch",
        text="Bạn hãy giới thiệu ngắn gọn về nền tảng Điện tử Viễn thông của mình, các đồ án thiết kế mạch hoặc lập trình phần cứng bạn từng thực hiện, và lý do bạn chọn hướng Thiết kế Vi mạch?",
        hint="Nêu ngắn gọn kiến thức nền tảng (Mạch số, Điện tử tương tự, Vi xử lý/Kiến trúc máy tính), công cụ đã dùng (Verilog/SystemVerilog, Vivado/Quartus, SPICE) và định hướng cụ thể: RTL Design, Verification hay Physical Design.",
        keywords=["Nền tảng Mạch số / Vi xử lý", "Verilog / SystemVerilog / FPGA", "1–2 đồ án phần cứng", "Định hướng RTL / DV / PD"],
    ),
    Question(
        id="ic_q2",
        category="Digital Design / HDL",
        topic="Blocking vs Non-blocking & Inferred Latch",
        text="Trong ngôn ngữ Verilog, phép gán blocking và non-blocking khác nhau như thế nào khi tổng hợp mạch, và vì sao không nên dùng blocking trong khối mạch tuần tự? Ngoài ra, lỗi sinh latch ngoài ý muốn hình thành do đâu và cách phòng tránh?",
        hint="Blocking (=) thực thi tuần tự trong block, dùng cho mạch tổ hợp; Non-blocking (<=) cập nhật đồng thời tại cạnh clock, tránh race condition cho Flip-Flop. Inferred Latch sinh ra khi nhánh if-else hoặc case thiếu else/default hoặc không gán giá trị mặc định.",
        keywords=["Blocking (=) cho tổ hợp", "Non-blocking (<=) cho tuần tự", "Tránh Race Condition", "Inferred Latch (thiếu else/default)"],
    ),
    Question(
        id="ic_q3",
        category="Timing Analysis (STA)",
        topic="Setup Time, Hold Time & Khắc phục vi phạm",
        text="Bạn hãy giải thích khái niệm Setup Time và Hold Time của một Flip-Flop. Nếu mạch bị vi phạm Setup Time hoặc Hold Time, cách khắc phục giữa hai lỗi này khác nhau như thế nào và vì sao lỗi Hold Time lại đặc biệt nguy hiểm?",
        hint="Setup Time: dữ liệu phải ổn định trước cạnh clock (khắc phục bằng giảm tần số clock, pipeline, tối ưu logic tổ hợp). Hold Time: dữ liệu giữ ổn định sau cạnh clock; phương trình Hold không phụ thuộc chu kỳ clock T_clk nên KHÔNG thể sửa bằng cách giảm xung nhịp, phải chèn buffer/delay trên data path hoặc chỉnh clock skew.",
        keywords=["Setup Time (trước cạnh clock)", "Hold Time (sau cạnh clock)", "Setup: giảm freq / pipeline", "Hold: không sửa bằng clock, chèn delay"],
    ),
    Question(
        id="ic_q4",
        category="Multi-Clock & Reliability",
        topic="Clock Domain Crossing (CDC) & Metastability",
        text="Hiện tượng giao thoa miền xung nhịp hay Clock Domain Crossing là gì? Vì sao nó dễ gây ra trạng thái bất ổn định Metastability và bạn sẽ thiết kế mạch đồng bộ như thế nào cho tín hiệu đơn bit so với bus dữ liệu nhiều bit?",
        hint="CDC xảy ra khi truyền tín hiệu giữa hai miền clock bất đồng bộ, dễ vi phạm setup/hold gây Metastability. Tín hiệu điều khiển 1-bit dùng bộ đồng bộ 2 tầng Flip-Flop (2-FF Synchronizer); bus đa bit không dùng 2-FF độc lập vì lệch bit (skew), phải dùng Asynchronous FIFO với con trỏ mã Gray hoặc giao thức Handshake.",
        keywords=["CDC & Metastability", "Tín hiệu 1-bit: 2-FF Synchronizer", "Đa bit: Async FIFO + mã Gray", "Hoặc giao thức Handshake"],
    ),
    Question(
        id="ic_q5",
        category="VLSI / IC Flow & CMOS",
        topic="Quy trình RTL-to-GDSII & Công suất CMOS",
        text="Bạn hãy mô tả tóm tắt các bước chính trong quy trình thiết kế vi mạch số từ mã RTL đến bản vẽ mặt nạ GDSII? Đồng thời, công suất tiêu thụ của mạch CMOS gồm những thành phần nào?",
        hint="Luồng ASIC: RTL Design -> Simulation/Verification -> Logic Synthesis (sang Gate-level Netlist) -> Floorplanning -> Placement -> Clock Tree Synthesis (CTS) -> Routing -> Static Timing Analysis & Physical Verification (DRC/LVS) -> GDSII. Công suất CMOS gồm Dynamic Power (chuyển mạch tụ tải C*V^2*f và ngắn mạch) và Static Power (dòng rò leakage).",
        keywords=["RTL -> Synthesis -> Netlist", "Floorplan -> Placement -> CTS -> Route", "STA & DRC / LVS -> GDSII", "Dynamic Power vs Static (Leakage)"],
    ),
    Question(
        id="ic_q6",
        category="Project Experience",
        topic="Debug đồ án FPGA / Verilog",
        text="Hãy kể lại một đồ án thiết kế mạch số, vi điều khiển hoặc FPGA mà bạn từng gặp lỗi khó chịu khi mô phỏng hoặc chạy thực tế trên bo mạch. Bối cảnh lúc đó ra sao, bạn đã khoanh vùng và xử lý lỗi đó như thế nào?",
        hint="Nêu rõ Bối cảnh (mô tả hệ thống, ví dụ UART/SPI/RISC-V/FSM), Vấn đề gặp phải (triệu chứng lỗi khi chạy hoặc mô phỏng), Cách xử lý (viết testbench kiểm chứng, soi waveform, dùng ILA hoặc kiểm tra constraint timing/pin), và Kết quả sửa lỗi kèm bài học thiết kế.",
        keywords=["Bối cảnh (UART/SPI/RISC-V)", "Lỗi mô phỏng / kit FPGA", "Cách xử lý (Testbench, Waveform)", "Kết quả & bài học"],
    ),
]


# ---------------------------------------------------------------------------
# KỊCH BẢN 4: KỸ SƯ BACKEND (BACKEND SOFTWARE ENGINEER INTERN / FRESHER)
# ---------------------------------------------------------------------------
BACKEND_INTERN_QUESTIONS: list[Question] = [
    Question(
        id="be_q1",
        category="General / Introduction",
        topic="Giới thiệu bản thân & Định hướng Backend",
        text="Bạn hãy giới thiệu ngắn gọn về bản thân, các ngôn ngữ lập trình, framework và hệ quản trị cơ sở dữ liệu bạn thành thạo, cùng một dự án Backend tiêu biểu mà bạn tâm đắc nhất?",
        hint="Nêu ngôn ngữ/framework chính (Java Spring, Go, Node.js, Python FastAPI/Django), cơ sở dữ liệu (PostgreSQL/MySQL, Redis), 1–2 dự án kèm số liệu hoặc bài toán kỹ thuật nổi bật và lý do chọn mảng Backend.",
        keywords=["Ngôn ngữ & Framework", "PostgreSQL / MySQL / Redis", "1–2 dự án tiêu biểu", "Định hướng Backend"],
    ),
    Question(
        id="be_q2",
        category="API Design & HTTP",
        topic="RESTful API, HTTP & Idempotency",
        text="Trong thiết kế RESTful API, nguyên tắc phi trạng thái Stateless có ý nghĩa gì, và phương thức PUT khác với PATCH ra sao? Giả sử API thanh toán bị người dùng bấm hai lần liên tiếp dẫn đến gửi trùng yêu cầu lên máy chủ, bạn xử lý như thế nào để không bị trừ tiền hai lần?",
        hint="Stateless: server không lưu session client giữa các request (mỗi request mang đủ auth/context qua JWT/token). PUT thay thế toàn bộ tài nguyên; PATCH cập nhật một phần. Chống gửi trùng bằng Idempotency Key (client gửi UUID duy nhất ở Header; server kiểm tra Redis/DB nếu đã xử lý thì trả kết quả cũ), kết hợp Unique constraint ở DB.",
        keywords=["Stateless & HTTP 401/403", "PUT (toàn bộ) vs PATCH (một phần)", "Idempotency Key (Header)", "Chống trừ tiền 2 lần"],
    ),
    Question(
        id="be_q3",
        category="Database & Indexing",
        topic="Database Index (B-Tree) & Tối ưu truy vấn",
        text="Cơ chế Database Index dạng B-Tree giúp tăng tốc truy vấn như thế nào và vì sao đánh quá nhiều Index lại làm chậm hệ thống? Ngoài ra, hãy nêu một vài trường hợp dù đã tạo Index nhưng câu lệnh SQL vẫn chạy chậm và cách xử lý bài toán N cộng 1 truy vấn?",
        hint="B-Tree giảm tìm kiếm từ O(N) xuống O(log N) nhưng làm chậm INSERT/UPDATE/DELETE do phải cập nhật cây Index. Lỗi mất tác dụng Index: bọc hàm lên cột WHERE, vi phạm Leftmost Prefix ở Composite Index, dùng LIKE '%abc', hoặc cột độ chọn lọc thấp. N+1 Query khắc phục bằng JOIN, Eager Loading hoặc Batch Fetching (WHERE id IN ...).",
        keywords=["B-Tree Index (O(log N))", "Đánh đổi tốc độ ghi", "Lỗi Leftmost Prefix / Bọc hàm", "Khắc phục N+1 Query (JOIN/Batch)"],
    ),
    Question(
        id="be_q4",
        category="Transactions & Concurrency",
        topic="ACID, Isolation Levels & Locking",
        text="Bạn hãy giải thích bốn tính chất ACID của một Transaction trong cơ sở dữ liệu quan hệ? Khi xây dựng tính năng trừ số lượng hàng tồn kho trong đợt Flash Sale có nhiều người đặt cùng lúc, bạn chọn khóa bi quan Pessimistic Locking hay khóa lạc quan Optimistic Locking và vì sao?",
        hint="ACID: Atomicity (tất cả hoặc không gì cả), Consistency (tuân thủ ràng buộc), Isolation (cô lập giao dịch đồng thời — tránh Dirty/Non-Repeatable/Phantom Read), Durability (bền vững sau Commit). Flash Sale tranh chấp cực cao nên ưu tiên Pessimistic Locking (SELECT ... FOR UPDATE) hoặc atomic update WHERE stock >= qty; Optimistic (cột version) hợp hơn khi ít xung đột.",
        keywords=["ACID (A-C-I-D)", "Isolation Levels", "Pessimistic (FOR UPDATE)", "Optimistic (version) & Trade-off"],
    ),
    Question(
        id="be_q5",
        category="Caching & Scalability",
        topic="Caching (Redis) & Xử lý sự cố Cache",
        text="Mô hình Cache-Aside hoạt động như thế nào khi ứng dụng kết hợp Redis với cơ sở dữ liệu? Nếu hệ thống gặp các sự cố kinh điển như Cache Penetration, Cache Stampede hoặc hết hạn đồng loạt Cache Avalanche, bạn có phương án nào để bảo vệ cơ sở dữ liệu?",
        hint="Cache-Aside: đọc Cache trước -> nếu Miss thì đọc DB rồi ghi lại vào Cache (khi ghi dữ liệu thì cập nhật DB và xóa Cache). Chống Penetration (ID không tồn tại): cache giá trị null TTL ngắn hoặc Bloom Filter. Chống Stampede (hotkey hết hạn): Mutex Lock / Singleflight. Chống Avalanche (hết hạn hàng loạt): thêm Random Jitter vào TTL.",
        keywords=["Cache-Aside (Read/Invalidate)", "Penetration: Bloom Filter / Null TTL", "Stampede: Mutex Lock / Singleflight", "Avalanche: Random TTL (Jitter)"],
    ),
    Question(
        id="be_q6",
        category="Project Experience",
        topic="Debug hiệu năng & Lỗi Backend",
        text="Hãy kể lại một sự cố hiệu năng hoặc lỗi đồng bộ dữ liệu khó chịu mà bạn từng gặp trong dự án Backend, chẳng hạn như API phản hồi chậm, nghẽn truy vấn hoặc deadlock. Bối cảnh lúc đó ra sao, bạn đã khoanh vùng nguyên nhân và khắc phục như thế nào?",
        hint="Nêu rõ Bối cảnh (hệ thống & tải), Vấn đề gặp phải (triệu chứng p95 cao, timeout hay deadlock), Cách xử lý (đọc log, dùng EXPLAIN ANALYZE tìm slow query, thêm index/cache hoặc sắp lại thứ tự khóa), và Kết quả đo lường trước/sau khi sửa.",
        keywords=["Bối cảnh (API chậm / Deadlock)", "Mục tiêu tối ưu latency", "Cách xử lý (Log, EXPLAIN, Cache)", "Kết quả đo lường trước/sau"],
    ),
]


# ---------------------------------------------------------------------------
# KỊCH BẢN 5: THỰC TẬP GIÁO VIÊN TOÁN (MATH TEACHER INTERN)
# ---------------------------------------------------------------------------
MATH_TEACHER_INTERN_QUESTIONS: list[Question] = [
    Question(
        id="math_q1",
        category="General / Introduction",
        topic="Giới thiệu bản thân & Động lực sư phạm",
        text="Bạn hãy giới thiệu ngắn gọn về bản thân, quá trình học tập hoặc kinh nghiệm gia sư, trợ giảng Toán trước đây và lý do bạn chọn theo nghề giáo viên Toán?",
        hint="Nêu nền tảng học tập (Sư phạm Toán / Toán ứng dụng), kinh nghiệm gia sư hoặc tập giảng thực tế và điều khiến bạn yêu thích việc truyền đạt môn Toán.",
        keywords=["Nền tảng Sư phạm Toán", "Kinh nghiệm gia sư / trợ giảng", "Động lực theo nghề giáo", "Điểm mạnh khi đứng lớp"],
    ),
    Question(
        id="math_q2",
        category="Core Pedagogy / Basic Math",
        topic="Giải thích khái niệm Toán dễ hiểu",
        text="Nhiều học sinh thường học thuộc lòng công thức mà không hiểu bản chất, ví dụ khi học về hàm số bậc nhất hay định lý Pytago. Bạn sẽ giải thích một khái niệm Toán cơ bản như thế nào để học sinh dễ hiểu và nhớ lâu?",
        hint="Bắt đầu từ ví dụ trực quan gần gũi đời sống, minh họa bằng hình vẽ hoặc bảng giá trị (như đồ thị y = ax + b, tam giác vuông), dẫn dắt học sinh tự rút ra quy luật trước khi chốt công thức tổng quát.",
        keywords=["Ví dụ gần gũi thực tế", "Minh họa trực quan / hình vẽ", "Gợi mở học sinh tự rút ra", "Chốt công thức sau bản chất"],
    ),
    Question(
        id="math_q3",
        category="Lesson Planning / GDPT 2018",
        topic="Xây dựng kế hoạch bài dạy",
        text="Khi chuẩn bị một giáo án hoặc kế hoạch bài dạy cho một tiết Toán 45 phút, bạn thường chia tiết học thành những phần chính nào và chú trọng nhất phần nào?",
        hint="Trình bày bố cục mạch lạc của một tiết dạy Toán: Khởi động (gợi vấn đề/ôn bài cũ) -> Giảng kiến thức mới -> Luyện tập củng cố -> Vận dụng thực tế và dặn dò; nhấn mạnh việc giúp học sinh chủ động tham gia.",
        keywords=["Khởi động gợi vấn đề", "Hình thành kiến thức mới", "Luyện tập củng cố", "Vận dụng thực tiễn"],
    ),
    Question(
        id="math_q4",
        category="Differentiated Instruction",
        topic="Dạy học phân hóa theo năng lực",
        text="Trong cùng một lớp học Toán thường có cả học sinh tiếp thu nhanh lẫn học sinh mất gốc hoặc sợ môn Toán. Với vai trò thực tập sinh đứng lớp, bạn sẽ điều chỉnh bài giảng và bài tập ra sao để cả hai nhóm đều theo kịp?",
        hint="Phân bậc câu hỏi theo mức Nhận biết -> Thông hiểu -> Vận dụng; dùng phiếu học tập có gợi ý từng bước cho học sinh yếu để tạo tự tin, giao thêm bài tập mở rộng cho học sinh khá giỏi, kết hợp hỗ trợ theo cặp hoặc nhóm nhỏ.",
        keywords=["Phân bậc bài tập dễ đến khó", "Phiếu gợi ý cho học sinh yếu", "Bài mở rộng cho học sinh khá", "Học nhóm / kèm cặp"],
    ),
    Question(
        id="math_q5",
        category="Classroom Management & Tech",
        topic="Ứng dụng công cụ & Xử lý bấm máy tính",
        text="Giả sử trong giờ giảng, một học sinh thắc mắc rằng bài này ở lớp học thêm chỉ cần bấm máy tính vài giây là ra đáp án, tại sao phải giải tay và lập luận từng bước. Bạn sẽ phản hồi thế nào ngay trên lớp?",
        hint="Giữ thái độ tôn trọng và ghi nhận sự nhanh nhạy của học sinh; giải thích máy tính rất hữu ích để kiểm tra nhanh đáp án, nhưng giải tay giúp rèn tư duy logic và xử lý các bài toán biến đổi mà máy tính không làm thay được; kết hợp công cụ trực quan như GeoGebra.",
        keywords=["Ghi nhận sự nhanh nhạy", "Máy tính để kiểm tra nhanh", "Giải tay rèn tư duy logic", "Kết hợp công cụ trực quan"],
    ),
    Question(
        id="math_q6",
        category="Teaching Experience",
        topic="Xử lý tình huống sư phạm",
        text="Hãy kể lại một lần bạn dạy kèm, trợ giảng hoặc tập giảng mà học sinh gặp khó khăn, mất tập trung hoặc hiểu sai một dạng bài Toán cơ bản. Bối cảnh lúc đó ra sao, bạn đã xử lý như thế nào và rút ra bài học gì?",
        hint="Trình bày theo mạch: Bối cảnh (lớp/học sinh vướng mắc điều gì), Mục tiêu (giúp em hiểu bài hoặc lấy lại tập trung), Cách xử lý (kiên nhẫn tìm lỗ hổng kiến thức, đổi cách diễn đạt trực quan), và Kết quả (tiến bộ của học sinh kèm bài học nghề nghiệp).",
        keywords=["Bối cảnh lớp học", "Mục tiêu hỗ trợ", "Cách xử lý (đổi cách giảng)", "Kết quả & bài học"],
    ),
]


# ---------------------------------------------------------------------------
# DANH MỤC CÁC KỊCH BẢN (SCENARIOS REGISTRY)
# ---------------------------------------------------------------------------
SCENARIOS: dict[str, Scenario] = {
    "ai_intern": Scenario(
        id="ai_intern",
        title="Thực tập sinh AI / Machine Learning",
        description="Overfitting, Bias–Variance, đánh giá mô hình và xử lý dữ liệu.",
        target_role="AI / ML Intern",
        category="Phần mềm & AI",
        icon="Bot",
        interviewer_persona="Tech Lead / Chuyên gia Trí tuệ Nhân tạo phỏng vấn vị trí AI Intern",
        questions=AI_INTERN_QUESTIONS,
    ),
    "general_hr": Scenario(
        id="general_hr",
        title="Phỏng vấn Nhân sự & Hành vi",
        description="Làm việc nhóm, áp lực deadline, tự học và tự nhìn nhận bản thân.",
        target_role="Mọi vị trí · Sinh viên mới ra trường",
        category="Kỹ năng mềm & HR",
        icon="Users",
        interviewer_persona="Trưởng phòng Tuyển dụng & Phát triển Nhân tài (HR Leader)",
        questions=GENERAL_HR_QUESTIONS,
    ),
    "ic_design": Scenario(
        id="ic_design",
        title="Thiết kế Vi mạch (IC Design)",
        description="Verilog, Setup/Hold Time, CDC, luồng RTL–GDSII và đồ án FPGA.",
        target_role="RTL / Verification / IC Design Intern",
        category="Điện tử & Vi mạch",
        icon="Cpu",
        interviewer_persona="Tech Lead / Kỹ sư trưởng Thiết kế Vi mạch (IC Design) phỏng vấn vị trí Intern / Fresher",
        questions=IC_DESIGN_QUESTIONS,
    ),
    "backend_intern": Scenario(
        id="backend_intern",
        title="Kỹ sư Backend",
        description="REST API, Index SQL, Transaction ACID, Redis Cache và tối ưu hiệu năng.",
        target_role="Backend Engineer Intern / Fresher",
        category="Phần mềm & AI",
        icon="Server",
        interviewer_persona="Tech Lead / Senior Backend Engineer phỏng vấn vị trí Backend Intern / Fresher",
        questions=BACKEND_INTERN_QUESTIONS,
    ),
    "math_teacher_intern": Scenario(
        id="math_teacher_intern",
        title="Thực tập Giáo viên Toán",
        description="Soạn giáo án, giảng khái niệm cơ bản, dạy học phân hóa và xử lý lớp học.",
        target_role="Thực tập sinh Sư phạm Toán / Trợ giảng Toán",
        category="Giáo dục & Sư phạm",
        icon="BookOpen",
        interviewer_persona="Tổ trưởng bộ môn Toán phỏng vấn vị trí Thực tập sinh Giáo viên Toán",
        questions=MATH_TEACHER_INTERN_QUESTIONS,
    ),
}

DEFAULT_SCENARIO_ID = "ai_intern"


def get_all_scenarios() -> list[dict]:
    """Return summary list of available scenarios for lobby selection."""
    return [
        {
            "id": s.id,
            "title": s.title,
            "description": s.description,
            "target_role": s.target_role,
            "category": s.category,
            "icon": s.icon,
            "question_count": len(s.questions),
        }
        for s in SCENARIOS.values()
    ]


def get_scenario_by_id(scenario_id: str) -> Scenario | None:
    return SCENARIOS.get(scenario_id)


def get_questions_by_scenario(scenario_id: str) -> list[Question]:
    scenario = SCENARIOS.get(scenario_id)
    if scenario:
        return scenario.questions
    return SCENARIOS[DEFAULT_SCENARIO_ID].questions


def get_all_questions() -> list[Question]:
    """Default fallback returning default scenario questions."""
    return SCENARIOS[DEFAULT_SCENARIO_ID].questions


def get_question_by_id(question_id: str) -> Question | None:
    for scenario in SCENARIOS.values():
        for q in scenario.questions:
            if q.id == question_id:
                return q
    return None

