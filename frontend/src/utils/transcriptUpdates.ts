import { SpeechSegment } from '../types';

export function updateTranscript(previous: SpeechSegment[], incoming: SpeechSegment): SpeechSegment[] {
  if (!incoming.segment_id) return [...previous, incoming];
  const index = previous.findIndex(segment => segment.segment_id === incoming.segment_id);
  const existing = previous[index];
  if (existing && (existing.is_final || (existing.revision ?? 0) >= (incoming.revision ?? 0))) return previous;
  if (!incoming.transcript.trim()) return previous.filter(segment => segment.segment_id !== incoming.segment_id);
  if (index < 0) return [...previous, incoming];
  return previous.map((segment, i) => i === index ? incoming : segment);
}
