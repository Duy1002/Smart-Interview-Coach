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
    icon: str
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
        category="Project Experience (STAR)",
        topic="Xử lý dữ liệu & Debug Model",
        text="Hãy chia sẻ về một bài toán AI hoặc dự án Data Science bạn từng gặp phải vấn đề chất lượng dữ liệu kém hoặc mô hình không đạt kết quả kỳ vọng. Bạn đã xử lý như thế nào để vượt qua?",
        hint="Áp dụng cấu trúc STAR: Situation (bài toán/dữ liệu lỗi), Task (mục tiêu cần đạt), Action (làm sạch dữ liệu, feature engineering, tinh chỉnh hyperparameter), Result (kết quả cải thiện ra sao và bài học kinh nghiệm).",
        keywords=["Situation (dữ liệu lỗi)", "Task (mục tiêu)", "Action (làm sạch & tuning)", "Result (cải thiện & bài học)"],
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
        hint="Áp dụng STAR: Nhấn mạnh thái độ lắng nghe tích cực, tôn trọng góc nhìn khác biệt, đặt mục tiêu chung lên hàng đầu và tìm giải pháp đồng thuận đôi bên cùng có lợi (win-win).",
        keywords=["STAR", "Lắng nghe tích cực", "Đặt mục tiêu chung", "Giải pháp Win-Win"],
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
# DANH MỤC CÁC KỊCH BẢN (SCENARIOS REGISTRY)
# ---------------------------------------------------------------------------
SCENARIOS: dict[str, Scenario] = {
    "ai_intern": Scenario(
        id="ai_intern",
        title="Thực tập sinh Trí tuệ Nhân tạo (AI/ML Intern)",
        description="Phỏng vấn kỹ thuật Machine Learning nền tảng (Overfitting, Bias/Variance, Metric phân loại) và kinh nghiệm giải quyết vấn đề mô hình thực tế.",
        target_role="AI / Machine Learning Engineer Intern",
        icon="Bot",
        questions=AI_INTERN_QUESTIONS,
    ),
    "general_hr": Scenario(
        id="general_hr",
        title="Phỏng vấn Nhân sự & Hành vi (General HR)",
        description="Đánh giá kỹ năng mềm, giải quyết xung đột nhóm, quản lý áp lực deadline, khả năng thích ứng và định hướng phát triển bản thân.",
        target_role="Tất cả các vị trí / Sinh viên mới tốt nghiệp",
        icon="Users",
        questions=GENERAL_HR_QUESTIONS,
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

