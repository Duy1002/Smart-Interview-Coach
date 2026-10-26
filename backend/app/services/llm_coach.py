"""LLM Coach Service: Generates intelligent, contextual follow-up interview questions."""

from __future__ import annotations
import os
import re
import logging
from typing import Any
import httpx
from app.config import settings

logger = logging.getLogger("llm_coach")


class LLMCoachService:
    def __init__(self):
        self.default_model = os.getenv("LLM_MODEL", "gemini-1.5-flash")
        self.timeout_sec = 6.0

    async def generate_followup(
        self,
        current_question: str,
        candidate_answer: str,
        scenario: str = "ai_intern",
        custom_api_key: str = "",
    ) -> dict[str, Any]:
        """
        Analyze current question & candidate's spoken transcript,
        and generate a single sharp follow-up question.
        """
        api_key = custom_api_key.strip() or settings.gemini_api_key.strip()
        cleaned_answer = candidate_answer.strip()

        # If candidate hasn't spoken enough yet
        if len(cleaned_answer.split()) < 3:
            return {
                "success": True,
                "followup_question": "Bạn có thể chia sẻ thêm chi tiết cụ thể hơn về phần này được không?",
                "source": "rule_based",
                "reasoning": "Câu trả lời quá ngắn, nhắc người dùng chia sẻ thêm.",
            }

        # Try calling Gemini if API key is present
        if api_key:
            try:
                result_text, used_model = await self._call_gemini_api(
                    api_key=api_key,
                    current_question=current_question,
                    candidate_answer=cleaned_answer,
                    scenario=scenario,
                )
                if result_text:
                    return {
                        "success": True,
                        "followup_question": result_text,
                        "source": "gemini",
                        "model": used_model,
                    }
            except Exception as e:
                logger.warning(f"Gemini API call failed, falling back to smart engine: {e}")

        # Smart Fallback Engine (runs when no API key or API call errors out)
        fallback_q = self._smart_fallback(
            current_question=current_question,
            candidate_answer=cleaned_answer,
            scenario=scenario,
        )
        return {
            "success": True,
            "followup_question": fallback_q,
            "source": "smart_fallback",
            "model": "rule_engine",
        }

    async def _call_gemini_api(
        self,
        api_key: str,
        current_question: str,
        candidate_answer: str,
        scenario: str,
    ) -> str | None:
        """Call Google Gemini generateContent REST API."""
        role_desc = (
            "Tech Lead / Chuyên gia Trí tuệ Nhân tạo phỏng vấn vị trí AI Intern"
            if scenario == "ai_intern"
            else "Trưởng phòng Tuyển dụng & Phát triển Nhân tài (HR Leader)"
        )

        prompt = f"""Bạn là một {role_desc}.
Nhiệm vụ của bạn là lắng nghe câu trả lời của ứng viên cho câu hỏi hiện tại, sau đó đưa ra DUY NHẤT 1 câu hỏi tiếp nối (follow-up question) hoàn chỉnh.

[CÂU HỎI VỪA HỎI]:
"{current_question}"

[CÂU TRẢ LỜI CỦA ỨNG VIÊN (TỪ HỆ THỐNG NHẬN DIỆN GIỌNG NÓI)]:
"{candidate_answer}"

[YÊU CẦU BẮT BUỘC]:
1. Đặt DUY NHẤT 1 câu hỏi tiếp nối bằng tiếng Việt, CÂU HỎI PHẢI HOÀN CHỈNH Ý VÀ KẾT THÚC BẰNG DẤU CHẤM HỎI (?). Tuyệt đối không dừng giữa chừng.
2. Nếu ứng viên nói chưa rõ hoặc xin đổi câu hỏi khác: hãy thông cảm và chuyển sang một câu hỏi nền tảng cơ bản hơn.
3. Nếu ứng viên trả lời tốt: đào sâu vào chi tiết kỹ thuật hoặc số liệu cụ thể (STAR).
4. Ngắn gọn, súc tích (15 - 35 từ), giọng điệu lịch sự, khích lệ.
5. KHÔNG mào đầu rườm rà (không viết "Chào bạn", "Cảm ơn bạn"). Đi thẳng vào nội dung câu hỏi.
6. Lưu ý quan trọng: Câu trả lời được nhận diện từ giọng nói (STT), có thể xuất hiện từ đồng âm phát âm tiếng Anh (ví dụ: 'vios' là 'bias', 'ô-vơ-fit' là 'overfitting'). Hãy hiểu theo ngữ cảnh để bám sát ý ứng viên và câu hỏi gốc.
"""

        # Priority rotation list: prioritize fast, generous free-quota models first
        priority_models = [
            "gemini-3.1-flash-lite",
            "gemini-3.5-flash",
            "gemini-3.7-flash",
            "gemini-3.8-flash",
            "gemini-flash-latest",
        ]
        
        # If user explicitly specified a model in config, try it first
        user_model = settings.llm_model.strip()
        models_to_try = [user_model] if (user_model and user_model not in priority_models) else []
        for m in priority_models:
            if m not in models_to_try:
                models_to_try.append(m)

        async with httpx.AsyncClient(timeout=15.0) as client:
            for model_name in models_to_try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
                payload = {
                    "contents": [
                        {
                            "parts": [{"text": prompt}]
                        }
                    ],
                    "generationConfig": {
                        "temperature": 0.7,
                        "maxOutputTokens": 1024,
                    },
                }

                try:
                    response = await client.post(url, json=payload)
                    if response.status_code == 200:
                        data = response.json()
                        candidates = data.get("candidates", [])
                        if candidates:
                            # Filter out thought parts if model uses thinking
                            parts = candidates[0].get("content", {}).get("parts", [])
                            text_parts = [
                                p.get("text", "")
                                for p in parts
                                if not p.get("thought", False)
                            ]
                            raw_text = "".join(text_parts).strip()
                            clean_text = re.sub(r'^["\']|["\']$', '', raw_text).strip()
                            
                            # Validation: Ensure it's a complete sentence (not cut off at 3-4 words)
                            if len(clean_text) >= 20 and (clean_text.endswith("?") or clean_text.endswith(".")):
                                logger.info(f"Successfully generated complete follow-up question with {model_name}")
                                return clean_text, model_name
                            else:
                                logger.warning(f"Model {model_name} returned incomplete text: '{clean_text}', rotating...")
                                continue
                    elif response.status_code in (429, 404, 503):
                        logger.warning(
                            f"Model {model_name} returned {response.status_code} (Quota/Availability), rotating to next model..."
                        )
                        import asyncio
                        await asyncio.sleep(0.3)
                        continue
                    else:
                        logger.error(f"Gemini API ({model_name}) returned status {response.status_code}: {response.text}")
                except Exception as err:
                    logger.warning(f"Request to {model_name} failed: {err}, rotating...")
                    continue

        return None, None

    def _smart_fallback(
        self,
        current_question: str,
        candidate_answer: str,
        scenario: str,
    ) -> str:
        """Context-aware fallback question generation based on NLP heuristics."""
        ans_lower = candidate_answer.lower()
        q_lower = current_question.lower()

        if scenario == "ai_intern":
            # 1. Bias - Variance Tradeoff (MUST match before general overfitting/variance)
            if "tradeoff" in q_lower or "đánh đổi" in q_lower or ("bias" in q_lower and ("variance" in q_lower or "phương sai" in q_lower)):
                # Detect candidate's answer mentioning bias/variance, error minimization, balance, or STT 'vios'
                if any(w in ans_lower for w in ["cân bằng", "đơn giản", "tổng sai số", "nhỏ nhất", "vios", "bias", "phương sai", "variance", "underfitting", "overfitting"]):
                    return "Bạn đã giải thích đúng trọng tâm về điểm cân bằng giữa Bias và Variance. Vậy khi một mô hình gặp hiện tượng High Variance (phương sai cao), việc thu thập thêm dữ liệu (collect more data) có giúp cải thiện được không và tại sao?"
                return "Bạn có thể nêu một ví dụ trực quan: giữa mô hình Linear Regression và Deep Decision Tree, mô hình nào có xu hướng thiên về High Bias và mô hình nào thiên về High Variance?"

            # 2. Overfitting & Underfitting
            if "overfitting" in q_lower or "underfitting" in q_lower:
                if any(w in ans_lower for w in ["regularization", "dropout", "l1", "l2", "lasso", "ridge"]):
                    return "Khi áp dụng Regularization, bạn thường chọn hệ số lambda hay dropout rate theo phương pháp nào (Grid Search, Bayesian Optimization hay kinh nghiệm)?"
                return "Ngoài Regularization, bạn có thể chia sẻ cụ thể hơn về cách bạn lựa chọn giữa L1 (Lasso) và L2 (Ridge) Regularization trong một bài toán thực tế không?"

            # 3. Imbalanced Data & Evaluation Metrics
            if any(w in q_lower for w in ["imbalanced", "mất cân bằng", "gian lận", "accuracy"]):
                if any(m in ans_lower for m in ["f1", "precision", "recall", "auc", "roc", "confusion"]):
                    return "Trong bài toán phát hiện gian lận thẻ tín dụng, bạn sẽ ưu tiên tối ưu Precision hay Recall hơn và hậu quả của việc dự đoán sai (False Positive vs False Negative) là gì?"
                return "Nếu dùng kỹ thuật over-sampling như SMOTE thì có rủi ro gì tiềm ẩn đối với tập dữ liệu kiểm thử không?"

            # 4. Project Experience / Debugging (STAR)
            if any(w in q_lower for w in ["dự án", "thử thách", "dữ liệu kém", "pipeline", "làm sạch"]):
                return "Trong dự án đó, bạn đã đo lường sự cải thiện bằng chỉ số cụ thể nào trước và sau khi tối ưu mô hình?"

            # 5. Question to Tech Lead / Closing
            if any(w in q_lower for w in ["tech lead", "hỏi lại", "câu hỏi nào", "phỏng vấn"]):
                return "Nếu được gia nhập team, bạn mong muốn được trực tiếp tham gia vào giai đoạn nào trong vòng đời phát triển mô hình (Data Pipeline, Modeling hay MLOps)?"

            # 6. Introduction & Direction
            if any(w in q_lower for w in ["giới thiệu", "bản thân", "tiêu biểu", "lý do"]):
                return "Trong các dự án AI bạn vừa nêu, bài toán nào khiến bạn gặp nhiều thách thức nhất về mặt kỹ thuật và bạn đã giải quyết ra sao?"

            return "Bạn có thể giải thích rõ hơn về kiến trúc mô hình hoặc giải pháp kỹ thuật cốt lõi mà bạn đã lựa chọn không?"

        else:  # general_hr
            if "bất đồng" in q_lower or "xung đột" in q_lower or "nhóm" in q_lower:
                return "Sau khi giải quyết bất đồng đó, mối quan hệ công việc giữa bạn và đồng nghiệp có thay đổi tích cực hơn không và bạn rút ra bài học gì?"

            if "áp lực" in q_lower or "deadline" in q_lower:
                return "Nếu nhận thấy khả năng không thể kịp deadline dù đã cố gắng hết sức, bạn sẽ thông báo và phối hợp với cấp trên vào thời điểm nào?"

            if "tự học" in q_lower or "công nghệ mới" in q_lower:
                return "Khi tiếp cận một công nghệ mới hoàn toàn, bạn thường dành bao nhiêu thời gian để đọc lý thuyết trước khi bắt tay vào làm sản phẩm thực hành?"

            if "điểm yếu" in q_lower:
                return "Bạn có thể chia sẻ một ví dụ gần đây nhất mà bạn đã áp dụng biện pháp khắc phục điểm yếu này thành công không?"

            return "Bạn có thể chia sẻ thêm về kết quả định lượng cụ thể mà bạn đạt được trong trải nghiệm vừa rồi không?"


llm_coach = LLMCoachService()
