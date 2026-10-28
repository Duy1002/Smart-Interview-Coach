import { useRef, useState, useCallback, useEffect } from 'react';
import { RealtimeAlert, SessionMode, SessionSummary, SpeechSegment } from '../types';

interface UseInterviewSessionProps {
  wsUrl?: string;
  onSummaryReceived?: (summary: SessionSummary) => void;
}

export function useInterviewSession({
  wsUrl,
  onSummaryReceived,
}: UseInterviewSessionProps = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [isInSession, setIsInSession] = useState(false);
  const [activeAlert, setActiveAlert] = useState<RealtimeAlert | null>(null);
  const [transcripts, setTranscripts] = useState<SpeechSegment[]>([]);
  const [sessionSummary, setSessionSummary] = useState<SessionSummary | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const alertTimeoutRef = useRef<number | null>(null);
  const lastVisionSendTimeRef = useRef<number>(0);
  const onSummaryReceivedRef = useRef(onSummaryReceived);
  onSummaryReceivedRef.current = onSummaryReceived;

  const defaultWsUrl =
    wsUrl ||
    `ws://${window.location.hostname || 'localhost'}:8000/ws/session`;

  const connect = useCallback(() => {
    if (socketRef.current &&
        (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const ws = new WebSocket(defaultWsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      console.log('Connected to Interview WebSocket Hub');
      setIsConnected(true);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        const { type, data } = msg;

        if (type === 'session_started') {
          setIsInSession(true);
          setTranscripts([]);
          setSessionSummary(null);
        } else if (type === 'speech_segment') {
          setTranscripts((prev) => [...prev, data]);
        } else if (type === 'realtime_alert') {
          // Display alert with 3.5s auto dismiss
          setActiveAlert(data);
          if (alertTimeoutRef.current) {
            clearTimeout(alertTimeoutRef.current);
          }
          alertTimeoutRef.current = window.setTimeout(() => {
            setActiveAlert(null);
          }, 3500);
        } else if (type === 'session_summary') {
          setIsInSession(false);
          setSessionSummary(data);
          if (onSummaryReceivedRef.current) {
            onSummaryReceivedRef.current(data);
          }
        }
      } catch (err) {
        console.error('Error parsing WebSocket message:', err);
      }
    };

    ws.onclose = () => {
      if (socketRef.current !== ws) return;
      socketRef.current = null;
      console.log('WebSocket disconnected');
      setIsConnected(false);
      setIsInSession(false);
    };

    ws.onerror = (err) => {
      console.error('WebSocket encountered an error:', err);
    };
  }, [defaultWsUrl]);

  const startSession = useCallback(
    (mode: SessionMode = 'B') => {
      if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
        connect();
      }

      const waitForOpen = () => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
          socketRef.current.send(
            JSON.stringify({
              type: 'start_session',
              mode: mode,
            })
          );
        } else {
          setTimeout(waitForOpen, 100);
        }
      };
      waitForOpen();
    },
    [connect]
  );

  const sendAudioChunk = useCallback((pcmChunk: ArrayBuffer) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(pcmChunk);
    }
  }, []);

  const sendVisionMetric = useCallback((metric: {
    is_deviated: boolean;
    yaw: number;
    pitch: number;
    face_detected: boolean;
  }) => {
    const now = performance.now();
    // Throttle vision messages to max 3 times per second (every 300ms) unless deviation state changed
    if (now - lastVisionSendTimeRef.current >= 300 || metric.is_deviated) {
      lastVisionSendTimeRef.current = now;
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'vision_metric',
            ...metric,
          })
        );
      }
    }
  }, []);

  const stopSession = useCallback(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(
        JSON.stringify({
          type: 'stop_session',
        })
      );
    }
  }, []);

  useEffect(() => {
    // Strict Mode cleans up the first effect immediately in development.
    const connectTimer = window.setTimeout(connect, 0);
    return () => {
      window.clearTimeout(connectTimer);
      if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
      if (socketRef.current) socketRef.current.close();
    };
  }, [connect]);

  return {
    isConnected,
    isInSession,
    activeAlert,
    transcripts,
    sessionSummary,
    startSession,
    sendAudioChunk,
    sendVisionMetric,
    stopSession,
  };
}
