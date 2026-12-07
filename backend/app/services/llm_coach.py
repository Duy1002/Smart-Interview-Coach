"""LLM Coach Service: Generates intelligent, contextual follow-up interview questions."""

from __future__ import annotations
import re
import logging
from typing import Any
import httpx
from app.config import settings
from app.core.questions import get_scenario_by_id

logger = logging.getLogger("llm_coach")


class LLMCoachService:
    def __init__(self):
        self.default_model = settings.llm_model
        self.api_base_url = settings.llm_api_base_url.rstrip("/")
        self.timeout_sec = settings.llm_timeout_sec

    def get_api_keys(self, custom_api_key: str = "") -> list[str]:
        keys = []
        if custom_api_key.strip():
            keys.append(custom_api_key.strip())
        
        # Add configured keys (split by comma)
        if settings.llm_api_keys:
            for k in settings.llm_api_keys.split(","):
                k = k.strip()
                if k and k not in keys:
                    keys.append(k)
        return keys

    def get_backup_api_keys(self) -> list[str]:
        keys = []
        if settings.llm_backup_api_keys:
            for k in settings.llm_backup_api_keys.split(","):
                k = k.strip()
                if k and k not in keys:
                    keys.append(k)
        return keys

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
        Falls over between available API keys, then backup provider/model, then smart fallback.
        """
        keys = self.get_api_keys(custom_api_key)
        cleaned_answer = candidate_answer.strip()

        # If candidate hasn't spoken enough yet
        if len(cleaned_answer.split()) < 3:
            return {
                "success": True,
                "followup_question": "Bạn có thể chia sẻ thêm chi tiết cụ thể hơn về phần này được không?",
                "source": "rule_based",
                "reasoning": "Câu trả lời quá ngắn, nhắc người dùng chia sẻ thêm.",
            }

        # 1. Try primary LLM provider with key failover
        if keys:
            result_text, used_model, key_masked = await self._call_openai_compatible_api(
                api_keys=keys,
                current_question=current_question,
                candidate_answer=cleaned_answer,
                scenario=scenario,
            )
            if result_text:
                return {
                    "success": True,
                    "followup_question": result_text,
                    "source": "openai_compatible",
                    "model": used_model,
                    "key_used": key_masked,
                }

        # 2. Try backup LLM provider/model (e.g. Gemini OpenAI-compatible or Groq)
        backup_keys = self.get_backup_api_keys()
        backup_url = settings.llm_backup_api_base_url.strip()
        backup_model = settings.llm_backup_model.strip()
        if backup_keys and backup_url and backup_model:
            logger.info("Primary LLM unavailable; failing over to backup model %s...", backup_model)
            result_text, used_model, key_masked = await self._call_openai_compatible_api(
                api_keys=backup_keys,
                current_question=current_question,
                candidate_answer=cleaned_answer,
                scenario=scenario,
                api_base_url=backup_url,
                model_name=backup_model,
            )
            if result_text:
                return {
                    "success": True,
                    "followup_question": result_text,
                    "source": "openai_compatible_backup",
                    "model": used_model,
                    "key_used": key_masked,
                }

        # 3. Smart Fallback Engine (runs when all providers fail or no API keys are configured)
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

    async def _call_openai_compatible_api(
        self,
        api_keys: list[str],
        current_question: str,
        candidate_answer: str,
        scenario: str,
        api_base_url: str | None = None,
        model_name: str | None = None,
    ) -> tuple[str | None, str | None, str | None]:
        """Call OpenAI-compatible chat completions API with automatic key failover."""
        sc = get_scenario_by_id(scenario)
        if sc and sc.interviewer_persona:
            role_desc = sc.interviewer_persona
        elif sc:
            role_desc = f"Chuyên gia phỏng vấn cho vị trí {sc.target_role} ({sc.title})"
        else:
            role_desc = "Trưởng phòng Tuyển dụng & Phát triển Nhân tài (HR Leader)"

        system_prompt = f"""Bạn là một {role_desc}.
Nhiệm vụ của bạn là lắng nghe câu trả lời của ứng viên cho câu hỏi hiện tại, sau đó đưa ra DUY NHẤT 1 câu hỏi tiếp nối (follow-up question) hoàn chỉnh.

[YÊU CẦU BẮT BUỘC]:
1. Đặt DUY NHẤT 1 câu hỏi tiếp nối bằng tiếng Việt, CÂU HỎI PHẢI HOÀN CHỈNH Ý VÀ KẾT THÚC BẰNG DẤU CHẤM HỎI (?). Tuyệt đối không dừng giữa chừng.
2. Nếu câu trả lời quá ngắn, chỉ có tạp âm, từ đệm hoặc không rõ nghĩa/lạc đề: tuyệt đối KHÔNG khen giả tạo hay nói "Không sao...". Hãy lịch sự báo tín hiệu vừa rồi chưa rõ và mời ứng viên nói lại ngắn gọn trọng tâm câu hỏi (ví dụ: "Hình như tín hiệu vừa rồi chưa rõ ý bạn lắm — bạn có thể chia sẻ lại ngắn gọn trọng tâm cho câu hỏi này được không?").
3. Nếu ứng viên trả lời tốt: đào sâu vào chi tiết kỹ thuật hoặc số liệu cụ thể (STAR).
4. Ngắn gọn, súc tích (15 - 35 từ), giọng điệu lịch sự, khích lệ.
5. KHÔNG mào đầu rườm rà (không viết "Chào bạn", "Cảm ơn bạn"). Đi thẳng vào nội dung câu hỏi.
6. Lưu ý quan trọng: Câu trả lời được nhận diện từ giọng nói (STT), có thể xuất hiện từ đồng âm phát âm tiếng Anh (ví dụ: 'vios' là 'bias', 'ô-vơ-fit' là 'overfitting'). Hãy hiểu theo ngữ cảnh để bám sát ý ứng viên và câu hỏi gốc."""

        user_content = f"""[CÂU HỎI VỪA HỎI]:
"{current_question}"

[CÂU TRẢ LỜI CỦA ỨNG VIÊN (TỪ HỆ THỐNG NHẬN DIỆN GIỌNG NÓI)]:
"{candidate_answer}"

Hãy đưa ra 1 câu hỏi tiếp nối duy nhất."""

        base_url = (api_base_url or self.api_base_url).rstrip("/")
        url = f"{base_url}/chat/completions"
        target_model = model_name or settings.llm_model

        timeout = httpx.Timeout(connect=3.0, read=self.timeout_sec, write=3.0, pool=3.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            for idx, key in enumerate(api_keys):
                masked_key = f"{key[:7]}...{key[-4:]}"
                logger.info(f"Attempting LLM generation ({target_model}) with key #{idx+1} ({masked_key})...")
                
                headers = {
                    "Authorization": f"Bearer {key}",
                    "Content-Type": "application/json",
                }
                payload = {
                    "model": target_model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_content},
                    ],
                    "temperature": 0.7,
                    "max_tokens": settings.llm_max_tokens,
                }

                try:
                    response = await client.post(url, headers=headers, json=payload)
                    if response.status_code == 200:
                        data = response.json()
                        choices = data.get("choices", [])
                        if choices:
                            msg = choices[0].get("message", {})
                            raw_text = (msg.get("content") or "").strip()
                            clean_text = re.sub(r'^["\']|["\']$', '', raw_text).strip()
                            
                            # Validation: Ensure it's a valid question
                            if len(clean_text) >= 15 and (clean_text.endswith("?") or clean_text.endswith(".")):
                                logger.info(f"Successfully generated follow-up ({target_model}) with key #{idx+1} ({masked_key})")
                                return clean_text, target_model, masked_key
                            else:
                                logger.warning(f"Key #{idx+1} returned incomplete output: '{clean_text}'")
                    else:
                        logger.warning(
                            f"Key #{idx+1} ({masked_key}) failed with status {response.status_code}: {response.text}. Switching to next key..."
                        )
                except Exception as err:
                    logger.warning(
                        f"Key #{idx+1} ({masked_key}) encountered error: {err}. Switching to next key..."
                    )

        logger.error("All configured LLM API keys failed or were exhausted.")
        return None, None, None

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

        elif scenario == "ic_design":
            if any(w in q_lower for w in ["blocking", "non-blocking", "latch"]):
                if any(w in ans_lower for w in ["race", "tuần tự", "flip-flop", "default", "else"]):
                    return "Khi mô tả một khối mạch tổ hợp phức tạp bằng khối always, ngoài việc bổ sung nhánh default hay else, bạn thường khởi tạo giá trị mặc định đầu khối như thế nào để đảm bảo không sinh latch?"
                return "Nếu lỡ sinh ra một inferred latch trong thiết kế ASIC hoặc FPGA, nó sẽ gây ra rủi ro gì về mặt timing và kiểm chứng mạch?"

            if any(w in q_lower for w in ["setup", "hold"]):
                if any(w in ans_lower for w in ["buffer", "delay", "skew", "giảm xung", "tần số"]):
                    return "Giả sử trên một đường dữ liệu giữa hai Flip-Flop bị vi phạm Hold Time ngay cả sau khi CTS, kỹ sư Back-end hoặc RTL có thể phối hợp điều chỉnh những yếu tố nào?"
                return "Theo công thức kiểm tra Setup Time, độ trễ clock skew dương giữa Flip-Flop nhận và Flip-Flop phát sẽ làm tăng hay giảm biên độ an toàn?"

            if any(w in q_lower for w in ["cdc", "clock domain", "metastability", "xung nhịp"]):
                if any(w in ans_lower for w in ["gray", "fifo", "handshake", "2-ff", "hai tầng"]):
                    return "Vì sao trong Asynchronous FIFO khi truyền con trỏ đọc và ghi giữa hai miền xung nhịp lại bắt buộc phải chuyển từ mã nhị phân sang mã Gray?"
                return "Với bộ đồng bộ hai tầng Flip-Flop cho tín hiệu đơn bit, nếu tần số xung nhịp rất cao thì làm thế nào để giảm xác suất lỗi MTBF do Metastability?"

            if any(w in q_lower for w in ["gdsii", "cmos", "công suất", "synthesis", "rtl đến"]):
                if any(w in ans_lower for w in ["cts", "leakage", "dynamic", "drc", "lvs"]):
                    return "Trong các công nghệ bán dẫn tiên tiến dưới 28nm, kỹ thuật nào như Clock Gating hay Power Gating thường được dùng để giảm công suất động và dòng rò tĩnh?"
                return "Ở bước Synthesis, ngoài tập tin RTL và thư viện cell chuẩn, công cụ tổng hợp cần thêm tập tin ràng buộc nào (ví dụ SDC) để tối ưu đúng yêu cầu?"

            if any(w in q_lower for w in ["star", "fpga", "bo mạch", "đồ án"]):
                return "Trong đồ án đó, bạn đã xây dựng testbench tự kiểm chứng (self-checking) hay xem waveform thủ công để xác nhận mạch hoạt động đúng ở các trường hợp biên?"

            if any(w in q_lower for w in ["giới thiệu", "bản thân", "điện tử viễn thông", "lý do"]):
                return "Trong các mảng của thiết kế vi mạch như RTL Design, Verification hay Physical Design, kỹ năng hoặc môn học nào ở trường khiến bạn tự tin nhất?"

            return "Bạn có thể trình bày rõ hơn về cách bạn kiểm chứng thiết kế và đánh giá các ràng buộc timing trong bài toán vừa rồi không?"

        elif scenario == "backend_intern":
            if any(w in q_lower for w in ["rest", "stateless", "put", "patch", "idempotency", "thanh toán"]):
                if any(w in ans_lower for w in ["idempotency", "uuid", "redis", "header", "key"]):
                    return "Khi lưu Idempotency Key trong Redis hoặc Database, bạn sẽ thiết lập thời gian sống TTL và xử lý trường hợp hai request giống hệt nhau đến song song tại cùng một mili-giây như thế nào?"
                return "Ngoài cặp mã lỗi 401 và 403, bạn thường trả về HTTP status code nào khi API vượt quá giới hạn tần suất request hoặc dữ liệu đầu vào không hợp lệ?"

            if any(w in q_lower for w in ["index", "b-tree", "n cộng 1", "sql"]):
                if any(w in ans_lower for w in ["leftmost", "join", "eager", "batch", "hàm", "like"]):
                    return "Giả sử bạn có Composite Index trên hai cột là trạng thái và ngày tạo, vậy truy vấn chỉ lọc theo ngày tạo có tận dụng được cây Index này không và vì sao?"
                return "Khi dùng lệnh EXPLAIN ANALYZE để kiểm tra một câu truy vấn chạy chậm, bạn thường nhìn vào những thông số nào để biết truy vấn có đang quét toàn bảng hay không?"

            if any(w in q_lower for w in ["acid", "transaction", "locking", "tồn kho", "flash sale"]):
                if any(w in ans_lower for w in ["pessimistic", "optimistic", "for update", "version", "lock"]):
                    return "Nếu lượng truy cập Flash Sale tăng quá cao khiến khóa hàng trên Database bị nghẽn cổ chai, bạn có phương án nào đưa việc giữ chỗ tồn kho lên Redis hoặc hàng đợi bất đồng bộ không?"
                return "Ở mức cô lập mặc định Repeatable Read của MySQL InnoDB so với Read Committed của PostgreSQL, sự khác biệt lớn nhất khi đọc dữ liệu đồng thời là gì?"

            if any(w in q_lower for w in ["cache", "redis", "penetration", "stampede", "avalanche"]):
                if any(w in ans_lower for w in ["bloom", "mutex", "jitter", "ttl", "null", "singleflight"]):
                    return "Khi cập nhật dữ liệu trong Database với mô hình Cache-Aside, bạn chọn cập nhật lại giá trị trong Cache hay xóa Cache đi, và vì sao cách còn lại dễ gây sai lệch dữ liệu hơn?"
                return "Nếu một máy chủ Redis bị mất kết nối đột ngột trong giờ cao điểm, hệ thống Backend của bạn cần cơ chế gì để tránh toàn bộ lưu lượng đổ sập xuống Database?"

            if any(w in q_lower for w in ["star", "deadlock", "hiệu năng", "sự cố"]):
                return "Sau khi xử lý dứt điểm sự cố hiệu năng đó, bạn đã thêm chỉ số giám sát hay bài kiểm thử nào để đảm bảo lỗi tương tự không tái diễn khi triển khai tính năng mới?"

            if any(w in q_lower for w in ["giới thiệu", "bản thân", "framework"]):
                return "Trong các dự án Backend bạn vừa chia sẻ, phần thiết kế nào về cơ sở dữ liệu hoặc xử lý đồng thời khiến bạn tốn nhiều công sức tối ưu nhất?"

            return "Nếu lưu lượng người dùng vào hệ thống của bạn tăng gấp mười lần trong thời gian ngắn, theo bạn thành phần nào ở tầng Backend sẽ nghẽn đầu tiên và bạn xử lý ra sao?"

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
