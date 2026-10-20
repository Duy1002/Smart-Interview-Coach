"""Interview Question Bank."""

from pydantic import BaseModel


class Question(BaseModel):
    id: str
    category: str
    text: str
    hint: str


SAMPLE_QUESTIONS: list[Question] = [
    Question(
        id="q1",
        category="General",
        text="Bạn hãy giới thiệu ngắn gọn về bản thân và định hướng nghề nghiệp trong ngành Công nghệ Thông tin?",
        hint="Tập trung vào nền tảng học vấn, các dự án tiêu biểu và lý do chọn lĩnh vực này (1-2 phút)."
    ),
    Question(
        id="q2",
        category="Technical",
        text="Hãy mô tả một thử thách kỹ thuật khó khăn nhất mà bạn từng gặp phải và cách bạn giải quyết nó?",
        hint="Áp dụng mô hình STAR (Situation, Task, Action, Result) để trả lời mạch lạc."
    ),
    Question(
        id="q3",
        category="Teamwork",
        text="Khi xảy ra bất đồng quan điểm kỹ thuật với thành viên khác trong nhóm, bạn thường xử lý như thế nào?",
        hint="Nhấn mạnh tinh thần lắng nghe, phân tích dựa trên dữ liệu/yêu cầu thực tế và hướng tới mục tiêu chung."
    ),
    Question(
        id="q4",
        category="Behavioral",
        text="Bạn làm thế nào để duy trì việc học hỏi và cập nhật kiến thức công nghệ mới liên tục?",
        hint="Nêu các nguồn tài liệu, các cộng đồng hoặc các side-project bạn thường tham gia."
    ),
    Question(
        id="q5",
        category="Closing",
        text="Bạn có câu hỏi nào dành cho người phỏng vấn hoặc văn hóa công ty chúng tôi không?",
        hint="Thể hiện sự quan tâm thực sự về môi trường làm việc, cơ hội phát triển hoặc công nghệ dự án."
    ),
]


def get_all_questions() -> list[Question]:
    return SAMPLE_QUESTIONS


def get_question_by_id(question_id: str) -> Question | None:
    for q in SAMPLE_QUESTIONS:
        if q.id == question_id:
            return q
    return None
