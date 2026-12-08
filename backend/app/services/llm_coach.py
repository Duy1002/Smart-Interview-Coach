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

    def _is_unclear_or_filler_only(self, text: str) -> bool:
        """Detect noise, mic checks, or repeated filler-only speech before calling external LLMs."""
        noise_tokens = {
            "ừm", "ừ", "à", "ờ", "ờm", "hừm", "hm", "hmm", "ồ", "á", "thì", "là",
            "alo", "alô", "test", "tét", "ơi", "ơ", "ê", "a",
        }
        tokens = re.findall(
            r"[\wàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệđìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]+",
            text.lower(),
        )
        meaningful = [t for t in tokens if t not in noise_tokens]
        return len(meaningful) < 3 or len(set(meaningful)) < 2

    async def generate_followup(
        self,
        current_question: str,
        candidate_answer: str,
        scenario: str = "ai_intern",
        previous_followups: list[str] | None = None,
        custom_api_key: str = "",
    ) -> dict[str, Any]:
        """
        Analyze current question & candidate's spoken transcript,
        and generate a single sharp follow-up question.
        Falls over between available API keys, then backup provider/model, then smart fallback.
        """
        keys = self.get_api_keys(custom_api_key)
        cleaned_answer = candidate_answer.strip()
        history = [q.strip() for q in (previous_followups or []) if q and q.strip()]

        # If candidate hasn't spoken enough yet
        if len(cleaned_answer.split()) < 3:
            return {
                "success": True,
                "followup_question": "Bạn có thể chia sẻ thêm chi tiết cụ thể hơn về phần này được không?",
                "source": "rule_based",
                "reasoning": "Câu trả lời quá ngắn, nhắc người dùng chia sẻ thêm.",
            }

        # Instant local fast-path for gibberish, mic test, or filler-only transcripts (0ms latency)
        if self._is_unclear_or_filler_only(cleaned_answer):
            return {
                "success": True,
                "followup_question": "Hình như tín hiệu vừa rồi chưa rõ ý bạn lắm — bạn có thể chia sẻ lại ngắn gọn trọng tâm cho câu hỏi này được không?",
                "source": "rule_based_unclear",
                "reasoning": "Phát hiện tín hiệu mơ hồ hoặc chỉ có từ đệm/thử mic.",
            }

        # 1. Try primary LLM provider with key failover
        if keys:
            result_text, used_model, key_masked = await self._call_openai_compatible_api(
                api_keys=keys,
                current_question=current_question,
                candidate_answer=cleaned_answer,
                scenario=scenario,
                previous_followups=history,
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
                previous_followups=history,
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
            previous_followups=history,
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
        previous_followups: list[str] | None = None,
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
3. Khi ứng viên thừa nhận chưa rõ / chưa biết / chưa có kinh nghiệm / chưa làm nhiều về một mảng: tuyệt đối KHÔNG xoáy sâu hay hỏi lặp lại về kinh nghiệm trong mảng đó. Hãy chuyển nhẹ nhàng sang 1 câu hỏi CƠ BẢN, DỄ TRẢ LỜI HƠN (như khái niệm nền tảng ứng viên hiểu, cách ứng viên dự định tìm hiểu thêm, hoặc một phần liên quan mà ứng viên đã từng làm ở đồ án/học tập).
4. Nếu ứng viên trả lời tốt: đào sâu vào chi tiết kỹ thuật hoặc số liệu cụ thể (STAR).
5. Không hỏi lặp: tuyệt đối không lặp lại câu hỏi hoặc lặp ý với danh sách [CÁC CÂU HỎI ĐÃ HỎI TRƯỚC ĐÓ]; hãy khai thác góc nhìn mới.
6. Ngắn gọn, súc tích (15 - 35 từ), giọng điệu lịch sự, khích lệ.
7. KHÔNG mào đầu rườm rà (không viết "Chào bạn", "Cảm ơn bạn"). Đi thẳng vào nội dung câu hỏi.
8. Lưu ý quan trọng: Câu trả lời được nhận diện từ giọng nói (STT), có thể xuất hiện từ đồng âm phát âm tiếng Anh (ví dụ: 'vios' là 'bias', 'ô-vơ-fit' là 'overfitting', 'ml of' là 'MLOps'). Hãy hiểu theo ngữ cảnh để bám sát ý ứng viên và câu hỏi gốc."""

        cleaned_history = [q.strip() for q in (previous_followups or []) if q and q.strip()]
        history_block = ""
        if cleaned_history:
            history_lines = "\n".join(f"- {q}" for q in cleaned_history)
            history_block = f"\n\n[CÁC CÂU HỎI ĐÃ HỎI TRƯỚC ĐÓ]:\n{history_lines}"

        user_content = f"""[CÂU HỎI VỪA HỎI]:
"{current_question}"{history_block}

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
                    elif response.status_code == 503:
                        logger.warning(
                            f"Model {target_model} unavailable (503) on key #{idx+1} ({masked_key}); failing over immediately to backup provider."
                        )
                        break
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

    def _pick_non_repeating(self, candidates: list[str], seen_norm: set[str]) -> str:
        """Return the first candidate question not present in seen_norm."""
        for candidate in candidates:
            if candidate.strip().lower() not in seen_norm:
                return candidate
        return candidates[-1]

    def _smart_fallback(
        self,
        current_question: str,
        candidate_answer: str,
        scenario: str,
        previous_followups: list[str] | None = None,
    ) -> str:
        """Context-aware fallback question generation based on NLP heuristics."""
        ans_lower = candidate_answer.lower()
        q_lower = current_question.lower()
        prev_norm = {q.strip().lower() for q in (previous_followups or []) if q and q.strip()}
        if current_question and current_question.strip():
            prev_norm.add(current_question.strip().lower())

        step_down_by_scenario: dict[str, list[str]] = {
            "ai_intern": [
                "Không sao cả — ở góc độ nền tảng, theo bạn phần nào trong quy trình làm mô hình AI (chuẩn bị dữ liệu, huấn luyện hay đánh giá kết quả) là bạn tự tin hoặc đã từng thực hành rõ nhất?",
                "Nếu sắp tới bạn bắt đầu tự tìm hiểu thêm về phần bạn vừa nhắc tới, bạn sẽ ưu tiên học kiến thức nền tảng nào hoặc thử làm một ví dụ nhỏ ra sao?",
                "Bạn có thể chia sẻ ngắn gọn về một bài tập hoặc đồ án AI cơ bản nhất mà bạn đã từng tự chạy mô hình từ đầu đến cuối không?",
            ],
            "ic_design": [
                "Không sao cả — vậy trong các kiến thức nền tảng về mạch số (mạch tổ hợp, Flip-Flop hay viết Verilog cơ bản), phần nào bạn nắm vững và tự tin nhất?",
                "Nếu cần tự bổ sung kiến thức cho phần vừa rồi trước khi làm dự án thực tế, bạn thường bắt đầu từ tài liệu hay bài mô phỏng nhỏ nào?",
                "Bạn có thể mô tả ngắn gọn một bài thực hành thiết kế mạch hoặc testbench đơn giản mà bạn từng trực tiếp thực hiện ở trường không?",
            ],
            "backend_intern": [
                "Không sao cả — vậy ở mức cơ bản khi xây dựng một API CRUD hoặc làm việc với cơ sở dữ liệu, phần nào bạn đã từng tự tay code quen thuộc nhất?",
                "Nếu sắp tới được giao tìm hiểu phần bạn vừa nêu từ đầu, bạn dự định sẽ học khái niệm nào trước và thử nghiệm với một ví dụ nhỏ ra sao?",
                "Bạn có thể mô tả luồng đi đơn giản của một request từ lúc client gọi API đến khi trả dữ liệu về trong dự án bạn quen thuộc nhất không?",
            ],
            "general_hr": [
                "Không sao cả — vậy trong quá trình học tập hoặc làm việc nhóm gần đây, tình huống đơn giản nào giúp bạn rèn luyện kỹ năng phối hợp rõ nhất?",
                "Khi gặp một chủ đề hoặc kỹ năng mới mà bạn chưa từng làm qua, cách bạn thường làm để bắt đầu làm quen là gì?",
                "Bạn có thể chia sẻ một thói quen học tập hoặc làm việc đơn giản giúp bạn giữ nhịp tốt khi tiếp cận công việc mới không?",
            ],
            "math_teacher_intern": [
                "Không sao cả — vậy ở mức đơn giản nhất khi hướng dẫn một em học sinh làm bài tập Toán cơ bản, bạn thường bắt đầu kiểm tra từ bước nào trước?",
                "Nếu chưa từng đứng lớp chính thức trước đó, bạn hình dung bước chuẩn bị đầu tiên cho một tiết dạy Toán 45 phút sẽ gồm những việc gì?",
                "Theo bạn, phẩm chất hoặc kỹ năng giao tiếp nào quan trọng nhất để học sinh cảm thấy thoải mái khi học Toán với giáo viên trẻ?",
            ],
        }
        generic_alternatives = [
            "Nếu tóm gọn lại bằng một ví dụ thực tế gần gũi nhất mà bạn từng trực tiếp làm, bạn sẽ chọn trải nghiệm nào và vì sao?",
            "Trong những phần bạn đã tự tin nhất hiện tại, điều gì giúp bạn giải thích rõ ràng nhất cho người khác?",
            "Nếu có thêm một tuần để chuẩn bị kỹ hơn cho chủ đề này, bạn sẽ chọn củng cố phần kiến thức nào trước tiên?",
        ]

        uncertainty_markers = (
            "chưa làm",
            "chưa biết",
            "chưa rõ",
            "chưa có kinh nghiệm",
            "chưa từng",
            "không rõ",
            "không biết",
            "chưa hiểu",
            "chưa tiếp xúc",
            "chưa thực sự",
        )
        if any(marker in ans_lower for marker in uncertainty_markers):
            candidates = step_down_by_scenario.get(scenario, step_down_by_scenario["general_hr"]) + generic_alternatives
            return self._pick_non_repeating(candidates, prev_norm)

        matched = self._match_scenario_followup(q_lower, ans_lower, scenario)
        if matched.strip().lower() in prev_norm:
            candidates = step_down_by_scenario.get(scenario, step_down_by_scenario["general_hr"]) + generic_alternatives
            return self._pick_non_repeating(candidates, prev_norm)
        return matched

    def _match_scenario_followup(self, q_lower: str, ans_lower: str, scenario: str) -> str:
        """Select a scenario-specific follow-up question."""

        if scenario == "ai_intern":
            # 1. Data Splitting: Train / Validation / Test
            if any(w in q_lower for w in ["validation", "tập train", "chia dữ liệu"]):
                if any(w in ans_lower for w in ["rò rỉ", "leakage", "tổng quát", "tinh chỉnh", "hyperparameter", "khách quan"]):
                    return "Nếu vô tình dùng luôn tập Test trong lúc tinh chỉnh mô hình nhiều lần thì kết quả đánh giá cuối cùng có thể gặp vấn đề gì?"
                return "Với một bộ dữ liệu có kích thước vừa phải, bạn thường chia tỉ lệ giữa Train, Validation và Test khoảng bao nhiêu phần trăm?"

            # 2. Bias - Variance Tradeoff (kept for any legacy follow-up question context)
            if "tradeoff" in q_lower or "đánh đổi" in q_lower or ("bias" in q_lower and ("variance" in q_lower or "phương sai" in q_lower)):
                if any(w in ans_lower for w in ["cân bằng", "đơn giản", "tổng sai số", "nhỏ nhất", "vios", "bias", "phương sai", "variance", "underfitting", "overfitting"]):
                    return "Khi một mô hình bị Overfitting (học quá sát dữ liệu train), việc thu thập thêm dữ liệu có giúp cải thiện được không và vì sao?"
                return "Bạn có thể nêu một ví dụ đơn giản về sự khác nhau giữa mô hình quá đơn giản (chưa học hết mẫu) và mô hình quá phức tạp (học vẹt nhiễu)?"

            # 3. Overfitting & Underfitting
            if "overfitting" in q_lower or "underfitting" in q_lower:
                if any(w in ans_lower for w in ["regularization", "dropout", "l1", "l2", "lasso", "ridge"]):
                    return "Khi dùng Dropout hoặc giảm độ phức tạp mô hình, bạn thường theo dõi chỉ số nào để biết mô hình đã đỡ bị Overfitting chưa?"
                return "Ngoài việc điều chỉnh kiến trúc mô hình, việc bổ sung thêm dữ liệu hoặc làm sạch dữ liệu giúp giảm Overfitting như thế nào?"

            # 4. Imbalanced Data & Evaluation Metrics
            if any(w in q_lower for w in ["imbalanced", "mất cân bằng", "gian lận", "accuracy", "dữ liệu lệch"]):
                if any(m in ans_lower for m in ["f1", "precision", "recall", "auc", "roc", "confusion"]):
                    return "Trong bài toán phát hiện gian lận, nếu bỏ sót giao dịch gian lận gây thiệt hại lớn hơn báo nhầm, bạn sẽ ưu tiên chỉ số Precision hay Recall hơn?"
                return "Nếu tập dữ liệu chỉ có một phần trăm mẫu dương tính, bạn có cách nào đơn giản để giúp mô hình không bị lờ đi nhóm dữ liệu ít này không?"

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
            if any(w in q_lower for w in ["tổ hợp", "tuần tự", "combinational", "sequential"]):
                if any(w in ans_lower for w in ["clock", "xung", "flip-flop", "mux", "adder", "counter", "trạng thái", "nhớ"]):
                    return "Vì sao trong một hệ thống số thực tế như bộ đếm hoặc đèn giao thông người ta thường phải kết hợp cả mạch tổ hợp và Flip-Flop thay vì chỉ dùng riêng mạch tổ hợp?"
                return "Theo bạn, sự có mặt của tín hiệu xung nhịp (Clock) và phần tử nhớ ảnh hưởng như thế nào đến thời điểm đầu ra của mạch thay đổi?"

            if any(w in q_lower for w in ["setup", "hold", "flip-flop"]):
                if any(w in ans_lower for w in ["ổn định", "trước", "sau", "chốt sai", "xung nhịp", "clock"]):
                    return "Nếu một mạch số chạy ở tần số xung nhịp quá cao khiến tín hiệu truyền không kịp trước cạnh clock kế tiếp, bạn thường xử lý đơn giản nhất bằng cách nào?"
                return "Giữa thanh ghi nhiều Flip-Flop và mạch cổng logic cơ bản, vì sao các khối trong hệ thống số đồng bộ thường chốt dữ liệu theo cùng một cạnh xung nhịp?"

            if any(w in q_lower for w in ["blocking", "non-blocking", "verilog"]):
                if any(w in ans_lower for w in ["tổ hợp", "tuần tự", "flip-flop", "đồng thời", "cạnh"]):
                    return "Nếu vô tình dùng nhầm phép gán blocking khi mô tả hai Flip-Flop nối tiếp nhau trên cùng một xung clock, kết quả mô phỏng có thể bị sai lệch như thế nào?"
                return "Khi mô tả mạch trong Verilog, bạn thường sử dụng phần mềm nào để mô phỏng kiểm tra dạng sóng và tìm lỗi logic?"

            if any(w in q_lower for w in ["fpga", "asic"]):
                if any(w in ans_lower for w in ["cấu hình lại", "thử nghiệm", "chi phí", "hàng loạt", "prototype"]):
                    return "Nếu chỉ làm đề tài tốt nghiệp hoặc sản phẩm thử nghiệm số lượng ít ở phòng thí nghiệm, điểm thuận lợi lớn nhất của FPGA so với làm chip ASIC là gì?"
                return "Trong quá trình học tập hoặc làm đồ án, bạn đã từng nạp mạch hoặc viết mã chạy thử trên kit FPGA hay vi điều khiển nào chưa?"

            if any(w in q_lower for w in ["star", "bo mạch", "đồ án", "vi điều khiển", "mạch số"]):
                return "Trong đồ án đó, bạn thường kiểm tra từng khối nhỏ riêng lẻ trước hay ghép toàn bộ hệ thống lại rồi mới kiểm tra lỗi?"

            if any(w in q_lower for w in ["giới thiệu", "bản thân", "điện tử viễn thông", "lý do"]):
                return "Trong các môn học nền tảng như Mạch số, Vi điều khiển hay Verilog, phần kiến thức hoặc bài thực hành nào khiến bạn thấy hứng thú và tự tin nhất?"

            return "Bạn có thể chia sẻ thêm về một bài thực hành mạch số hoặc vi điều khiển đơn giản nhất mà bạn từng tự làm và chạy thành công không?"

        elif scenario == "backend_intern":
            if any(w in q_lower for w in ["rest", "get", "post", "http", "trạng thái"]):
                if any(w in ans_lower for w in ["200", "400", "404", "500", "tạo", "đọc", "xóa", "cập nhật"]):
                    return "Khi viết một API đăng ký tài khoản mà người dùng gửi thiếu trường bắt buộc như email, bạn sẽ trả về mã trạng thái HTTP nào và nội dung phản hồi gồm những gì cho Frontend dễ xử lý?"
                return "Theo bạn, điểm khác biệt cơ bản nhất giữa một request thành công (nhóm 2xx), lỗi do người dùng gửi sai (nhóm 4xx) và lỗi máy chủ (nhóm 5xx) là gì?"

            if any(w in q_lower for w in ["index", "sql", "tìm kiếm", "bảng"]):
                if any(w in ans_lower for w in ["mục lục", "nhanh", "chậm", "ghi", "insert", "update", "dung lượng"]):
                    return "Nếu một bảng có rất nhiều lượt đọc nhưng ít khi cập nhật dữ liệu, việc tạo Index trên cột thường dùng để tìm kiếm sẽ mang lại lợi ích gì rõ rệt nhất?"
                return "Khi một câu truy vấn SQL trên bảng lớn chạy chậm dần theo thời gian, ngoài việc xem lại Index thì bạn thường kiểm tra thêm điều gì ở câu lệnh đó?"

            if any(w in q_lower for w in ["transaction", "chuyển tiền", "rollback", "commit"]):
                if any(w in ans_lower for w in ["commit", "rollback", "quay lui", "nhất quán", "trọn vẹn"]):
                    return "Ngoài bài toán chuyển tiền ngân hàng, bạn có thể nêu thêm một tình huống thực tế khác trong Backend cũng cần bọc trong Transaction không?"
                return "Nếu không dùng Transaction mà tự viết code cộng trừ từng bước rời rạc, rủi ro lớn nhất khi máy chủ bị ngắt giữa chừng là gì?"

            if any(w in q_lower for w in ["cache", "redis", "bộ nhớ đệm"]):
                if any(w in ans_lower for w in ["ram", "nhanh", "giảm tải", "ttl", "xóa", "cũ"]):
                    return "Giả sử bạn dùng Redis để lưu danh sách sản phẩm bán chạy và đặt thời gian hết hạn là 5 phút, vậy nếu quản trị viên vừa sửa giá một sản phẩm thì bạn xử lý ra sao?"
                return "Những loại dữ liệu nào trong một website thông thường phù hợp nhất để đưa vào Cache, và loại nào không nên Cache?"

            if any(w in q_lower for w in ["star", "500", "chậm", "sự cố", "debug"]):
                return "Khi đọc log và xác định được nguyên nhân lỗi API đó, bạn đã kiểm tra lại bằng cách nào để chắc chắn sau khi sửa thì không phát sinh lỗi ở chỗ khác?"

            if any(w in q_lower for w in ["giới thiệu", "bản thân", "framework"]):
                return "Trong dự án Backend bạn vừa nêu, phần xây dựng API hay kết nối cơ sở dữ liệu khiến bạn học được nhiều kinh nghiệm thực tế nhất?"

            return "Nếu API bạn viết phản hồi hơi chậm khi danh sách dữ liệu bắt đầu nhiều lên, bạn sẽ ưu tiên kiểm tra những bước nào đầu tiên?"

        elif scenario == "math_teacher_intern":
            if any(w in q_lower for w in ["khái niệm", "công thức", "hàm số", "pytago", "bản chất"]):
                if any(w in ans_lower for w in ["ví dụ", "trực quan", "hình vẽ", "đồ thị", "thực tế", "gợi mở"]):
                    return "Sau khi học sinh hiểu ví dụ trực quan đó, bạn thường dùng câu hỏi ngắn hoặc bài tập kiểm tra nhanh nào để biết cả lớp đã thực sự hiểu bản chất chưa?"
                return "Nếu một học sinh vẫn nhầm lẫn giữa điều kiện áp dụng công thức và cách thay số, bạn sẽ chọn một ví dụ phản chứng hay hình minh họa đơn giản nào để sửa ngay cho em ấy?"

            if any(w in q_lower for w in ["kế hoạch bài dạy", "giáo án", "tiết toán", "hoạt động"]):
                if any(w in ans_lower for w in ["khởi động", "hình thành", "luyện tập", "vận dụng"]):
                    return "Trong phần Khởi động hoặc Luyện tập của một tiết dạy Toán, nếu lớp học mất nhiều thời gian hơn dự kiến ban đầu, bạn sẽ điều chỉnh nhịp tiết dạy ra sao để vẫn kịp chốt kiến thức?"
                return "Theo bạn, giữa phần Hình thành kiến thức mới và phần Luyện tập trên lớp, giáo viên nên phân bổ tỉ lệ thời gian như thế nào cho một tiết Toán phổ thông?"

            if any(w in q_lower for w in ["phân hóa", "mất gốc", "sợ môn toán", "tiếp thu nhanh"]):
                if any(w in ans_lower for w in ["phiếu học tập", "gợi ý", "nhóm", "phân bậc", "nhận biết", "cơ bản"]):
                    return "Khi giao bài tập phân bậc theo từng nhóm trình độ, bạn làm thế nào để các em học sinh yếu không cảm thấy mình bị tách biệt hay tự ti trước các bạn?"
                return "Nếu có một học sinh mất gốc từ lớp dưới ngại giơ tay phát biểu, bạn sẽ chọn thời điểm và câu hỏi mức độ nào để giúp em lấy lại sự tự tin đầu tiên?"

            if any(w in q_lower for w in ["bấm máy", "máy tính", "học thêm", "lập luận"]):
                if any(w in ans_lower for w in ["kiểm tra", "tư duy", "logic", "geogebra", "tôn trọng", "trực quan"]):
                    return "Ngoài việc phân biệt vai trò của máy tính cầm tay và lập luận tay, bạn có ví dụ dạng bài cơ bản nào mà nếu chỉ bấm máy máy móc thì học sinh rất dễ kết luận sai không?"
                return "Bên cạnh máy tính cầm tay, bạn đã từng thử dùng phần mềm trực quan nào như GeoGebra hoặc Desmos để minh họa đồ thị hay hình học cho học sinh chưa?"

            if any(w in q_lower for w in ["star", "dạy kèm", "trợ giảng", "tập giảng", "mất tập trung"]):
                return "Sau tình huống sư phạm đó, bạn đã thay đổi điều gì trong cách chuẩn bị bài hoặc tương tác với học sinh ở những buổi dạy tiếp theo?"

            if any(w in q_lower for w in ["giới thiệu", "bản thân", "động lực", "gia sư"]):
                return "Trong những buổi gia sư hoặc tập giảng trước đây, mảng kiến thức Toán nào (Đại số hay Hình học) bạn cảm thấy mình giảng dễ hiểu và tự tin nhất?"

            return "Theo bạn, điều gì giúp một giáo viên Toán mới vào nghề vừa giữ được trật tự lớp học vừa tạo không khí thoải mái để học sinh dám đặt câu hỏi khi chưa hiểu bài?"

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
