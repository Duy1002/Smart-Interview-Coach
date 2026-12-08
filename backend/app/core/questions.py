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
        category="Core ML / Data Splitting",
        topic="Chia tập Train, Validation & Test",
        text="Khi huấn luyện mô hình Machine Learning, vì sao chúng ta thường phải chia dữ liệu thành các tập Train, Validation và Test? Vai trò khác nhau của ba tập này là gì?",
        hint="Train dùng để mô hình học tham số; Validation dùng để chọn mô hình và tinh chỉnh hyperparameter; Test là tập giữ kín hoàn toàn đến bước cuối để đánh giá khả năng tổng quát hóa trên dữ liệu mới.",
        keywords=["Train (học tham số)", "Validation (tinh chỉnh mô hình)", "Test (đánh giá khách quan)", "Tránh rò rỉ dữ liệu"],
    ),
    Question(
        id="ai_q4",
        category="Evaluation Metrics",
        topic="Đánh giá mô hình & Dữ liệu lệch",
        text="Giả sử bạn làm bài toán phát hiện giao dịch gian lận trong đó chỉ có khoảng một phần trăm là gian lận, còn lại là bình thường. Vì sao không nên chỉ nhìn vào độ chính xác Accuracy, và bạn sẽ xem thêm những chỉ số nào?",
        hint="Nếu dữ liệu lệch 99% bình thường, mô hình đoán toàn bộ bình thường vẫn đạt Accuracy 99% nhưng bỏ sót hết gian lận. Cần xem thêm Precision, Recall, F1-score và Confusion Matrix; xử lý thêm bằng trọng số lớp (Class Weights) hoặc lấy mẫu cân bằng.",
        keywords=["Hạn chế của Accuracy", "Precision & Recall", "F1-score & Confusion Matrix", "Cân bằng dữ liệu"],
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
        category="Digital Design Basics",
        topic="Mạch tổ hợp & Mạch tuần tự",
        text="Trong thiết kế mạch số cơ bản, mạch tổ hợp và mạch tuần tự khác nhau ở điểm cốt lõi nào? Bạn có thể nêu một vài ví dụ quen thuộc của từng loại mạch không?",
        hint="Mạch tổ hợp (Combinational): đầu ra chỉ phụ thuộc đầu vào hiện tại (như cổng logic, bộ cộng Adder, bộ chọn kênh MUX). Mạch tuần tự (Sequential): đầu ra phụ thuộc cả đầu vào hiện tại lẫn trạng thái trước đó được nhớ qua Flip-Flop theo xung clock (như bộ đếm Counter, thanh ghi dịch, máy trạng thái FSM).",
        keywords=["Mạch tổ hợp (MUX, Adder)", "Mạch tuần tự (có nhớ & Clock)", "Vai trò Flip-Flop", "Ví dụ Counter / FSM"],
    ),
    Question(
        id="ic_q3",
        category="Timing Basics",
        topic="Flip-Flop, Setup Time & Hold Time",
        text="Trong mạch số đồng bộ, Flip-Flop dùng để làm gì? Bạn hiểu đơn giản Setup Time và Hold Time là gì, và chuyện gì sẽ xảy ra nếu tín hiệu dữ liệu thay đổi đúng lúc cạnh xung nhịp?",
        hint="Flip-Flop lưu 1 bit trạng thái đồng bộ theo cạnh xung clock. Setup Time là thời gian tối thiểu dữ liệu phải ổn định trước cạnh clock; Hold Time là thời gian phải giữ ổn định ngay sau cạnh clock. Nếu vi phạm, Flip-Flop có thể chốt sai hoặc rơi vào trạng thái bất ổn định.",
        keywords=["Flip-Flop lưu 1 bit trạng thái", "Setup Time (trước cạnh clock)", "Hold Time (sau cạnh clock)", "Rủi ro chốt sai dữ liệu"],
    ),
    Question(
        id="ic_q4",
        category="Verilog HDL Basics",
        topic="Verilog: Blocking & Non-blocking",
        text="Khi viết mã Verilog mô tả phần cứng, phép gán blocking và phép gán non-blocking khác nhau như thế nào? Thông thường bạn dùng mỗi loại phép gán đó cho loại mạch nào?",
        hint="Blocking (=) chạy tuần tự từ trên xuống, dùng cho mạch tổ hợp. Non-blocking (<=) cập nhật đồng thời tại cạnh xung nhịp, dùng cho mạch tuần tự (Flip-Flop) để mô phỏng đúng hoạt động đồng bộ và tránh lỗi thứ tự.",
        keywords=["Blocking (=) cho mạch tổ hợp", "Non-blocking (<=) cho tuần tự", "Chạy tuần tự vs đồng thời", "Tránh lỗi thứ tự cạnh clock"],
    ),
    Question(
        id="ic_q5",
        category="Hardware Platforms",
        topic="Phân biệt FPGA & ASIC cơ bản",
        text="Theo bạn, chip FPGA và vi mạch chuyên dụng ASIC khác nhau cơ bản ở những điểm nào? Trong giai đoạn học tập hoặc làm sản phẩm thử nghiệm, khi nào người ta ưu tiên dùng FPGA?",
        hint="FPGA cho phép lập trình cấu hình lại nhiều lần, chi phí đầu tư ban đầu thấp, phù hợp học tập, thử nghiệm (prototype) hoặc sản xuất số lượng ít. ASIC được thiết kế cố định để sản xuất hàng loạt với tốc độ cao, tối ưu diện tích và công suất hơn nhưng chi phí sản xuất ban đầu rất lớn.",
        keywords=["FPGA: cấu hình lại nhiều lần", "ASIC: sản xuất cố định hàng loạt", "Chi phí & thời gian phát triển", "Khi nào chọn FPGA để thử nghiệm"],
    ),
    Question(
        id="ic_q6",
        category="Project Experience",
        topic="Chia sẻ đồ án Mạch số / Vi điều khiển",
        text="Hãy kể lại một bài thực hành hoặc đồ án môn Mạch số, Vi điều khiển hay FPGA mà bạn từng làm gặp lỗi khi chạy thử hoặc mô phỏng. Bối cảnh lúc đó ra sao và bạn đã tìm cách kiểm tra, sửa lỗi như thế nào?",
        hint="Nêu rõ Bối cảnh (đề tài như đếm sản phẩm, giao tiếp UART, đèn giao thông, đồng hồ số), Vấn đề gặp phải (mạch không chạy hoặc sai kết quả), Cách kiểm tra (xem lại sơ đồ nối chân, soi dạng sóng waveform hoặc test từng khối nhỏ), và Kết quả kèm bài học.",
        keywords=["Bối cảnh (Mạch số / MCU / FPGA)", "Lỗi khi chạy / mô phỏng", "Cách kiểm tra từng khối / waveform", "Kết quả & bài học"],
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
        topic="RESTful API & Mã trạng thái HTTP",
        text="Trong thiết kế RESTful API, các phương thức cơ bản như GET, POST, PUT và DELETE thường dùng cho mục đích gì? Ngoài ra, những mã trạng thái HTTP phổ biến như hai trăm, bốn trăm, bốn lẻ bốn và năm trăm thể hiện ý nghĩa gì?",
        hint="GET để đọc dữ liệu, POST để tạo mới, PUT để cập nhật toàn bộ, DELETE để xóa. HTTP 200 là thành công, 400 là dữ liệu đầu vào từ client chưa hợp lệ, 404 là không tìm thấy tài nguyên, 500 là lỗi xử lý phía máy chủ.",
        keywords=["GET / POST / PUT / DELETE", "HTTP 200 (Thành công)", "HTTP 400 / 404 (Lỗi client)", "HTTP 500 (Lỗi server)"],
    ),
    Question(
        id="be_q3",
        category="Database & Indexing",
        topic="Database Index & Tối ưu truy vấn",
        text="Trong cơ sở dữ liệu SQL, việc đánh Index giúp tăng tốc câu lệnh tìm kiếm như thế nào? Và vì sao chúng ta không nên đánh Index lên tất cả mọi cột trong một bảng?",
        hint="Index giống như mục lục sách giúp tìm bản ghi nhanh thay vì quét toàn bộ bảng. Tuy nhiên đánh quá nhiều Index sẽ tốn bộ nhớ lưu trữ và làm chậm các thao tác thêm, sửa, xóa (INSERT, UPDATE, DELETE) vì phải cập nhật lại cấu trúc Index.",
        keywords=["Tăng tốc tìm kiếm (như mục lục)", "Tránh quét toàn bộ bảng", "Đánh đổi tốc độ thêm / sửa / xóa", "Tốn thêm dung lượng lưu trữ"],
    ),
    Question(
        id="be_q4",
        category="Database Transactions",
        topic="Transaction trong Cơ sở dữ liệu",
        text="Bạn hiểu thế nào là một Transaction trong cơ sở dữ liệu? Lấy ví dụ bài toán chuyển tiền giữa hai tài khoản, nếu bước cộng tiền bị lỗi giữa chừng thì hệ thống cần xử lý ra sao để dữ liệu không bị sai lệch?",
        hint="Transaction gom nhiều thao tác thành một khối thực thi trọn vẹn: hoặc thành công hết (Commit), hoặc quay lui về trạng thái ban đầu nếu gặp lỗi giữa chừng (Rollback) để tránh tình trạng đã trừ tiền người gửi nhưng chưa cộng cho người nhận.",
        keywords=["Gom thao tác thành một khối", "Thành công hết -> Commit", "Lỗi giữa chừng -> Rollback", "Giữ dữ liệu nhất quán"],
    ),
    Question(
        id="be_q5",
        category="Caching Basics",
        topic="Caching cơ bản với Redis",
        text="Vì sao nhiều hệ thống Backend dùng bộ nhớ đệm như Redis thay vì lúc nào cũng truy vấn thẳng vào cơ sở dữ liệu chính? Khi dữ liệu gốc trong Database thay đổi, bạn cần lưu ý điều gì với dữ liệu đang lưu trong Cache?",
        hint="Redis lưu dữ liệu trên RAM nên đọc rất nhanh, giúp giảm tải cho Database ở những dữ liệu hay được hỏi lặp lại. Khi dữ liệu gốc thay đổi, cần xóa hoặc cập nhật lại Cache (hoặc đặt thời gian hết hạn TTL hợp lý) để tránh trả về dữ liệu cũ.",
        keywords=["Lưu trên RAM -> đọc nhanh", "Giảm tải cho Database", "Cập nhật / xóa Cache khi dữ liệu đổi", "Đặt thời gian hết hạn (TTL)"],
    ),
    Question(
        id="be_q6",
        category="Project Experience",
        topic="Xử lý lỗi & Debug trong dự án",
        text="Hãy kể lại một sự cố hoặc lỗi khá khó chịu mà bạn từng gặp khi làm dự án Backend, chẳng hạn như API báo lỗi năm trăm, trả dữ liệu sai hoặc chạy chậm. Bạn đã kiểm tra và khắc phục lỗi đó như thế nào?",
        hint="Nêu rõ Bối cảnh (API đang làm gì), Triệu chứng lỗi (trả sai, lỗi 500 hay chậm), Cách kiểm tra (đọc log server, test lại bằng Postman/Swagger, kiểm tra câu SQL hoặc dữ liệu đầu vào), và Kết quả kèm bài học.",
        keywords=["Bối cảnh (API gặp sự cố)", "Triệu chứng (lỗi 500 / chạy chậm)", "Cách kiểm tra (Log, Postman, SQL)", "Kết quả & bài học"],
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
        description="Overfitting, chia tập dữ liệu, đánh giá mô hình và xử lý dữ liệu AI/ML.",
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
        description="Mạch tổ hợp và tuần tự, Flip-Flop, Verilog cơ bản, FPGA và đồ án phần cứng.",
        target_role="RTL / Verification / IC Design Intern",
        category="Điện tử & Vi mạch",
        icon="Cpu",
        interviewer_persona="Tech Lead / Kỹ sư trưởng Thiết kế Vi mạch (IC Design) phỏng vấn vị trí Intern / Fresher",
        questions=IC_DESIGN_QUESTIONS,
    ),
    "backend_intern": Scenario(
        id="backend_intern",
        title="Kỹ sư Backend",
        description="REST API, HTTP, Index SQL, Transaction, Cache cơ bản và xử lý lỗi Backend.",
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

