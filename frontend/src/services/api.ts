import { Question, ScenarioSummary } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 
  (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname || 'localhost'}:8008` : 'http://localhost:8008')
).replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiError('Không thể kết nối backend. Kiểm tra dịch vụ rồi thử lại.');
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.detail;
    throw new ApiError(typeof detail === 'string' ? detail : `Backend trả về lỗi HTTP ${response.status}.`, response.status);
  }
  if (payload === null) throw new ApiError('Backend trả về dữ liệu không đọc được.', response.status);
  return payload as T;
}

export async function fetchScenarios(signal?: AbortSignal): Promise<ScenarioSummary[]> {
  const result = await requestJson<{ scenarios: ScenarioSummary[] }>('/api/scenarios', { signal });
  if (!Array.isArray(result.scenarios)) throw new ApiError('Phản hồi danh sách kịch bản không đúng định dạng.');
  return result.scenarios;
}

export async function fetchQuestions(scenarioId: string, signal?: AbortSignal): Promise<Question[]> {
  const query = new URLSearchParams({ scenario: scenarioId });
  const result = await requestJson<{ scenario: string; questions: Question[] }>(`/api/questions?${query}`, { signal });
  if (!Array.isArray(result.questions)) throw new ApiError('Phản hồi danh sách câu hỏi không đúng định dạng.');
  if (result.scenario !== scenarioId) throw new ApiError('Backend trả câu hỏi thuộc kịch bản khác với lựa chọn hiện tại.');
  return result.questions;
}

export interface FollowupResult {
  followup_question?: string;
  model?: string;
  source?: string;
}

export function generateFollowup(input: {
  current_question: string;
  candidate_answer: string;
  scenario: string;
  previous_followups?: string[];
}): Promise<FollowupResult> {
  return requestJson<FollowupResult>('/api/generate-followup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

const ttsUrlCache = new Map<string, string>();
const ttsPrefetchInflight = new Map<string, Promise<string | null>>();

export function getCachedSpeechUrl(text: string): string | undefined {
  return ttsUrlCache.get(text.trim());
}

export async function synthesizeSpeech(
  text: string,
  signal?: AbortSignal,
  voice?: string
): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(voice ? { text, voice } : { text }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError('Không thể kết nối dịch vụ đọc giọng nói (TTS).');
  }
  if (!response.ok) {
    throw new ApiError(`Lỗi TTS HTTP ${response.status}.`, response.status);
  }
  return response.blob();
}

export function prefetchSpeech(text: string): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return Promise.resolve(null);
  const existing = ttsUrlCache.get(clean);
  if (existing) return Promise.resolve(existing);
  const inflight = ttsPrefetchInflight.get(clean);
  if (inflight) return inflight;

  const task = synthesizeSpeech(clean)
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      ttsUrlCache.set(clean, url);
      return url;
    })
    .catch(() => null)
    .finally(() => {
      ttsPrefetchInflight.delete(clean);
    });

  ttsPrefetchInflight.set(clean, task);
  return task;
}

export async function ensureSpeechUrl(text: string, signal?: AbortSignal): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  const existing = ttsUrlCache.get(clean);
  if (existing) return existing;
  const inflight = ttsPrefetchInflight.get(clean);
  if (inflight) return inflight;
  const blob = await synthesizeSpeech(clean, signal);
  const url = URL.createObjectURL(blob);
  ttsUrlCache.set(clean, url);
  return url;
}

export async function fetchSpeechStream(
  text: string,
  signal?: AbortSignal,
  voice?: string
): Promise<{ response: Response; sampleRate: number }> {
  const response = await fetch(`${API_BASE_URL}/api/tts/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(voice ? { text, voice } : { text }),
    signal,
  });
  if (!response.ok || !response.body) {
    throw new ApiError(`Lỗi TTS Stream HTTP ${response.status}.`, response.status);
  }
  const srHeader = Number(response.headers.get('X-Sample-Rate'));
  const sampleRate = Number.isFinite(srHeader) && srHeader > 8000 ? srHeader : 48000;
  return { response, sampleRate };
}

