import { SpeechSegment, LiveWpm } from '../types';

export function useRecentWpm(transcripts: SpeechSegment[], liveWpm?: LiveWpm | null) {
  return {
    wpm: liveWpm?.wpm ?? null,
    windowSec: liveWpm?.window_sec ?? 7,
    emptyLabel: transcripts.length ? 'Chưa có dữ liệu mới' : 'Chưa đủ dữ liệu',
  };
}
