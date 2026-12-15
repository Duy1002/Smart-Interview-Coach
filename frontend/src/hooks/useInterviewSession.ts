import { useRef, useState, useCallback, useEffect } from 'react';
import { LiveWpm, RealtimeAlert, SessionMode, SessionSummary, SpeechSegment } from '../types';
import { updateTranscript } from '../utils/transcriptUpdates';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error';

interface UseInterviewSessionProps {
  wsUrl?: string;
  onSummaryReceived?: (summary: SessionSummary) => void;
}

export function useInterviewSession({ wsUrl, onSummaryReceived }: UseInterviewSessionProps = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [isInSession, setIsInSession] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [sttErrorCount, setSttErrorCount] = useState(0);
  const [lastSttError, setLastSttError] = useState<string | null>(null);
  const [activeAlert, setActiveAlert] = useState<RealtimeAlert | null>(null);
  const [alertsEnabled, setAlertsEnabledState] = useState(true);
  const [transcripts, setTranscripts] = useState<SpeechSegment[]>([]);
  const [sessionSummary, setSessionSummary] = useState<SessionSummary | null>(null);

  const [liveWpm, setLiveWpm] = useState<LiveWpm | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const connectPromiseRef = useRef<Promise<boolean> | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const alertTimeoutRef = useRef<number | null>(null);
  const startAckRef = useRef<((ok: boolean) => void) | null>(null);
  const startAckTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(false);
  const shouldReconnectRef = useRef(true);
  const reconnectAttemptsRef = useRef(0);
  const inSessionRef = useRef(false);
  const sessionIdRef = useRef<string | null>(null);
  const alertsEnabledRef = useRef(true);
  const onSummaryReceivedRef = useRef(onSummaryReceived);
  const lastVisionSendTimeRef = useRef(0);
  const lastDeviationRef = useRef<boolean | null>(null);
  onSummaryReceivedRef.current = onSummaryReceived;

  const defaultWsUrl = wsUrl || import.meta.env.VITE_WS_URL || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.hostname || 'localhost'}:8008/ws/session`;

  const connect = useCallback((): Promise<boolean> => {
    const current = socketRef.current;
    if (current?.readyState === WebSocket.OPEN) return Promise.resolve(true);
    if (connectPromiseRef.current) return connectPromiseRef.current;

    shouldReconnectRef.current = true;
    setConnectionError(null);
    setConnectionStatus(reconnectAttemptsRef.current ? 'reconnecting' : 'connecting');

    const promise = new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        connectPromiseRef.current = null;
        resolve(ok);
      };
      try {
        const ws = new WebSocket(defaultWsUrl);
        socketRef.current = ws;
        const openTimeout = window.setTimeout(() => {
          setConnectionStatus('error');
          setConnectionError('Kết nối WebSocket quá thời gian chờ.');
          finish(false);
          ws.close();
        }, 10000);

        ws.onopen = () => {
          if (socketRef.current !== ws) { ws.close(); return; }
          window.clearTimeout(openTimeout);
          reconnectAttemptsRef.current = 0;
          setReconnectAttempt(0);
          setIsConnected(true);
          setConnectionStatus('connected');
          setConnectionError(null);
          finish(true);
        };

        ws.onmessage = (event) => {
          if (socketRef.current !== ws) return;
          try {
            const msg = JSON.parse(event.data);
            const { type, data } = msg;
            if (type === 'session_started') {
              setLiveWpm(null);
              setSttErrorCount(0);
              setLastSttError(null);
              sessionIdRef.current = msg.session_id ?? data?.session_id ?? null;
              inSessionRef.current = true;
              setIsInSession(true);
              setTranscripts([]);
              setSessionSummary(null);
              startAckRef.current?.(true);
              startAckRef.current = null;
              if (startAckTimerRef.current) window.clearTimeout(startAckTimerRef.current);
            } else if (type === 'wpm_update') {
              setLiveWpm(data as LiveWpm);
            } else if (type === 'speech_segment') {
              setTranscripts((prev) => updateTranscript(prev, data as SpeechSegment));
            } else if (type === 'realtime_alert') {
              if (alertsEnabledRef.current) {
                setActiveAlert(data as RealtimeAlert);
                if (alertTimeoutRef.current) window.clearTimeout(alertTimeoutRef.current);
                alertTimeoutRef.current = window.setTimeout(() => setActiveAlert(null), 2000);
              }
            } else if (type === 'session_summary') {
              setTranscripts((data as SessionSummary).transcripts);
              inSessionRef.current = false;
              setIsInSession(false);
              setSessionSummary(data as SessionSummary);
              shouldReconnectRef.current = false;
              onSummaryReceivedRef.current?.(data as SessionSummary);
            } else if (type === 'error') {
              if (data?.code === 'STT_FAILED') {
                setSttErrorCount((c) => c + 1);
                setLastSttError(typeof data?.message === 'string' ? data.message : 'Đoạn vừa rồi chưa nhận dạng được.');
              } else {
                setConnectionError(typeof data?.message === 'string' ? data.message : 'Máy chủ xử lý vừa phản hồi lỗi.');
              }
            }
          } catch (error) {
            console.error('Error parsing session message:', error);
          }
        };

        ws.onerror = () => {
          if (socketRef.current !== ws) return;
          setConnectionStatus('error');
          setConnectionError('Không kết nối được tới máy chủ xử lý.');
          finish(false);
        };

        ws.onclose = () => {
          if (socketRef.current !== ws) return;
          window.clearTimeout(openTimeout);
          setIsConnected(false);
          setConnectionStatus('disconnected');
          if (inSessionRef.current) {
            inSessionRef.current = false;
            setIsInSession(false);
            setConnectionError('Mất kết nối tới máy chủ. Phiên đang ghi dở không thể tiếp tục ghi nhận thêm dữ liệu mới.');
          }
          if (startAckRef.current) {
            startAckRef.current(false);
            startAckRef.current = null;
            if (startAckTimerRef.current) window.clearTimeout(startAckTimerRef.current);
          }
          finish(false);
          if (mountedRef.current && shouldReconnectRef.current && reconnectAttemptsRef.current < 3) {
            reconnectAttemptsRef.current += 1;
            setReconnectAttempt(reconnectAttemptsRef.current);
            const delay = Math.min(1000 * 2 ** Math.min(reconnectAttemptsRef.current - 1, 4), 10000);
            setConnectionStatus('reconnecting');
            reconnectTimerRef.current = window.setTimeout(() => {
              connect().catch(() => undefined);
            }, delay);
          }
        };
      } catch {
        setConnectionStatus('error');
        setConnectionError('Không thể khởi tạo kết nối tới máy chủ.');
        finish(false);
      }
    });
    connectPromiseRef.current = promise;
    return promise;
  }, [defaultWsUrl]);

  const reconnect = useCallback(() => {
    shouldReconnectRef.current = true;
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    reconnectAttemptsRef.current = 0;
    const previous = socketRef.current;
    socketRef.current = null;
    previous?.close();
    connectPromiseRef.current = null;
    return connect();
  }, [connect]);

  const startSession = useCallback(async (mode: SessionMode = 'B'): Promise<boolean> => {
    shouldReconnectRef.current = true;
    const ready = await connect();
    const socket = socketRef.current;
    if (!ready || !socket || socket.readyState !== WebSocket.OPEN) return false;
    setConnectionError(null);
    setSessionSummary(null);
    setTranscripts([]);
    return new Promise<boolean>((resolve) => {
      startAckRef.current = resolve;
      startAckTimerRef.current = window.setTimeout(() => {
        startAckRef.current = null;
        setConnectionError('Backend chưa xác nhận bắt đầu phiên.');
        if (socketRef.current?.readyState === WebSocket.OPEN && sessionIdRef.current) {
          socketRef.current.send(
            JSON.stringify({
              type: 'stop_session',
              session_id: sessionIdRef.current,
              timestamp_ms: Date.now(),
              data: {},
            }),
          );
        }
        resolve(false);
      }, 10000);
      const sessionId = crypto.randomUUID();
      sessionIdRef.current = sessionId;
      socket.send(JSON.stringify({ type: 'start_session', session_id: sessionId, timestamp_ms: Date.now(), data: { mode, alerts_enabled: alertsEnabledRef.current } }));
    });
  }, [connect]);

  const sendAudioChunk = useCallback((pcmChunk: ArrayBuffer) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN && inSessionRef.current && sessionIdRef.current) {
      socket.send(JSON.stringify({ type: 'audio_chunk', session_id: sessionIdRef.current, timestamp_ms: Date.now(), data: { encoding: 'pcm_s16le', sample_rate_hz: 16000, channels: 1, byte_length: pcmChunk.byteLength } }));
      socket.send(pcmChunk);
    }
  }, []);

  const sendVisionMetric = useCallback((metric: {
    is_deviated: boolean;
    is_window_deviated?: boolean;
    yaw: number;
    pitch: number;
    face_detected: boolean;
    landmarks_reliable?: boolean;
    tracking_status?: string;
    deviation_seconds?: number;
    preset?: string;
    thresholds?: Record<string, number>;
  }) => {
    const now = performance.now();
    const stateChanged = lastDeviationRef.current !== metric.is_deviated;
    if (now - lastVisionSendTimeRef.current >= 300 || stateChanged) {
      lastVisionSendTimeRef.current = now;
      lastDeviationRef.current = metric.is_deviated;
      if (socketRef.current?.readyState === WebSocket.OPEN && inSessionRef.current) {
        socketRef.current.send(JSON.stringify({ type: 'vision_metric', session_id: sessionIdRef.current, timestamp_ms: Date.now(), data: metric }));
      }
    }
  }, []);

  const sendAiTurn = useCallback((active: boolean) => {
    if (socketRef.current?.readyState === WebSocket.OPEN && inSessionRef.current && sessionIdRef.current) {
      socketRef.current.send(JSON.stringify({ type: 'ai_turn', session_id: sessionIdRef.current, timestamp_ms: Date.now(), data: { active } }));
    }
  }, []);

  const sendQuestionIndex = useCallback((questionIndex: number) => {
    if (socketRef.current?.readyState === WebSocket.OPEN && inSessionRef.current && sessionIdRef.current) {
      socketRef.current.send(
        JSON.stringify({
          type: 'set_question',
          session_id: sessionIdRef.current,
          timestamp_ms: Date.now(),
          data: { question_index: questionIndex },
        }),
      );
    }
  }, []);

  const stopSession = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN && inSessionRef.current) {
      socketRef.current.send(JSON.stringify({ type: 'stop_session', session_id: sessionIdRef.current, timestamp_ms: Date.now(), data: {} }));
    }
  }, []);

  const setAlertsEnabled = useCallback((enabled: boolean) => {
    alertsEnabledRef.current = enabled;
    setAlertsEnabledState(enabled);
    if (socketRef.current?.readyState === WebSocket.OPEN && inSessionRef.current) {
      socketRef.current.send(JSON.stringify({ type: 'set_alerts_enabled', session_id: sessionIdRef.current, timestamp_ms: Date.now(), data: { enabled } }));
    }
    if (!enabled) setActiveAlert(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    connect().catch(() => undefined);
    return () => {
      mountedRef.current = false;
      shouldReconnectRef.current = false;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (alertTimeoutRef.current) window.clearTimeout(alertTimeoutRef.current);
      if (startAckTimerRef.current) window.clearTimeout(startAckTimerRef.current);
      socketRef.current?.close();
    };
  }, [connect]);

  return {
    liveWpm,
    isConnected,
    isInSession,
    connectionStatus,
    connectionError,
    reconnectAttempt,
    sttErrorCount,
    lastSttError,
    activeAlert,
    alertsEnabled,
    setAlertsEnabled,
    transcripts,
    sessionSummary,
    startSession,
    sendAudioChunk,
    sendVisionMetric,
    sendAiTurn,
    sendQuestionIndex,
    stopSession,
    reconnect,
  };
}
