import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Bell, BellOff, Camera, Check, CircleHelp, Clock3, Eye, LoaderCircle, Mic, RefreshCw, Sparkles, Square, Wifi, WifiOff } from 'lucide-react';
import { Question, RealtimeAlert, SessionMode, SpeechSegment } from '../types';
import { AudioVisualizer } from './AudioVisualizer';
import { CalmAlertToast } from './CalmAlertToast';
import { generateFollowup } from '../services/api';
import { ConnectionStatus } from '../hooks/useInterviewSession';

interface LiveSessionProps {
  questions: Question[];
  mode: SessionMode;
  scenario: string;
  audioLevel: number;
  activeAlert: RealtimeAlert | null;
  alertsEnabled: boolean;
  onAlertsEnabledChange: (enabled: boolean) => void;
  transcripts: SpeechSegment[];
  currentPose: { yaw: number; pitch: number; roll: number };
  faceDetected: boolean;
  landmarksReliable?: boolean;
  trackingStatus?: string;
  trackingStatusMessage?: string | null;
  visionReady: boolean;
  visionError: string | null;
  deviationSeconds: number;
  neutralCalibrated: boolean;
  calibrateNeutral: () => void;
  resetNeutral: () => void;
  startVideoTracking: (videoEl: HTMLVideoElement) => void;
  stopVideoTracking: () => void;
  onFinish: () => void;
  onReturnToSetup: () => void;
  connectionStatus: ConnectionStatus;
  isConnected: boolean;
  connectionError: string | null;
  onReconnect: () => Promise<boolean>;
  activeSittingPosition?: 'center' | 'angled' | 'low_camera' | 'custom';
  applySittingPosition?: (pos: 'center' | 'angled' | 'low_camera') => void;
  activePreset?: 'standard' | 'strict' | 'relaxed' | 'custom';
  setThresholdPreset?: (preset: 'standard' | 'strict' | 'relaxed') => void;
  thresholds?: { yawThreshold: number; pitchThreshold: number; windowSeconds: number; deviationTriggerSeconds: number };
  isWindowDeviated?: boolean;
}

export const LiveSession: React.FC<LiveSessionProps> = (props) => {
  const {
    questions, mode, scenario, audioLevel, activeAlert, alertsEnabled, onAlertsEnabledChange,
    transcripts, currentPose, faceDetected, landmarksReliable = faceDetected, trackingStatus, trackingStatusMessage,
    visionReady, visionError, deviationSeconds, neutralCalibrated,
    calibrateNeutral, resetNeutral, startVideoTracking, stopVideoTracking, onFinish, onReturnToSetup,
    connectionStatus, isConnected, connectionError, onReconnect,
    activeSittingPosition = 'center', applySittingPosition, activePreset = 'standard', setThresholdPreset, thresholds, isWindowDeviated,
  } = props;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [followupQuestion, setFollowupQuestion] = useState<string | null>(null);
  const [followupSource, setFollowupSource] = useState<string | null>(null);
  const [followupError, setFollowupError] = useState<string | null>(null);
  const [isLoadingFollowup, setIsLoadingFollowup] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setElapsedSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
      .then((result) => {
        stream = result;
        if (!active) { result.getTracks().forEach((track) => track.stop()); return; }
        if (videoRef.current) {
          videoRef.current.srcObject = result;
          void videoRef.current.play().catch(() => undefined);
          startVideoTracking(videoRef.current);
        }
        setCameraError(false);
      })
      .catch(() => { if (active) setCameraError(true); });
    return () => {
      active = false;
      stopVideoTracking();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [startVideoTracking, stopVideoTracking]);

  useEffect(() => { transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [transcripts]);
  useEffect(() => { setFollowupQuestion(null); setFollowupError(null); setFollowupSource(null); }, [currentQuestionIdx]);

  const currentQuestion = questions[currentQuestionIdx];
  const totalFillers = transcripts.reduce((total, segment) => total + (segment.fillers?.length || 0), 0);
  const latestWpm = transcripts.length ? transcripts[transcripts.length - 1].wpm : null;
  const formatTime = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const connectionLabel = connectionStatus === 'connected' ? 'Đã kết nối' : connectionStatus === 'connecting' ? 'Đang kết nối' : connectionStatus === 'reconnecting' ? 'Đang thử kết nối lại' : 'Mất kết nối';

  const confirmFinish = () => {
    if (window.confirm('Kết thúc buổi luyện tập và tạo báo cáo ngay bây giờ?')) onFinish();
  };

  const handleFollowup = async () => {
    const fullTranscript = transcripts.map((segment) => segment.transcript).join(' ').trim();
    if (!fullTranscript || fullTranscript.split(/\s+/).length < 3) {
      setFollowupError('Cần ít nhất vài từ được nhận dạng từ micro trước khi yêu cầu câu hỏi đào sâu.');
      return;
    }
    setIsLoadingFollowup(true);
    setFollowupError(null);
    try {
      const data = await generateFollowup({ current_question: currentQuestion?.text || '', candidate_answer: fullTranscript, scenario });
      if (!data.followup_question) throw new Error('Backend chưa trả về câu hỏi đào sâu.');
      setFollowupQuestion(data.followup_question);
      setFollowupSource(data.model?.replace('models/', '') || (data.source === 'gpt-oss-20b' ? 'GPT-OSS-20B' : (data.source === 'gemini' ? 'Gemini' : 'Rule fallback')));
    } catch (error) {
      setFollowupError(error instanceof Error ? error.message : 'Không thể tạo câu hỏi lúc này.');
    } finally {
      setIsLoadingFollowup(false);
    }
  };

  const handleReconnect = async () => {
    setIsRetrying(true);
    await onReconnect();
    setIsRetrying(false);
  };

  return (
    <section className="live-page">
      <CalmAlertToast alert={alertsEnabled ? activeAlert : null} />
      <header className="live-toolbar surface-card">
        <div className="live-title-group"><span className="live-kicker">BUỔI ĐANG DIỄN RA</span><h1>Phòng luyện tập</h1></div>
        <div className="live-toolbar-actions">
          <span className={`connection-pill ${isConnected ? 'is-ready' : 'is-error'}`}><i />{connectionLabel}</span>
          <span className="timer-pill"><Clock3 size={15} />{formatTime(elapsedSeconds)}</span>
          <button className={`quiet-button alert-toggle ${alertsEnabled ? 'enabled' : ''}`} type="button" aria-pressed={alertsEnabled} onClick={() => onAlertsEnabledChange(!alertsEnabled)}>
            {alertsEnabled ? <Bell size={15} /> : <BellOff size={15} />}{alertsEnabled ? 'Cảnh báo bật' : 'Cảnh báo tắt'}
          </button>
          <button className="danger-button" type="button" onClick={confirmFinish}><Square size={14} /> Kết thúc</button>
        </div>
      </header>

      {!isConnected && (
        <div className="connection-banner" role="status">
          <WifiOff size={18} /><div><strong>{connectionError || 'Kết nối tới backend đã gián đoạn.'}</strong><small>Phiên hiện tại không thể khôi phục bởi backend. Kết nối lại chỉ cho phép bắt đầu một phiên mới.</small></div>
          <button type="button" className="quiet-button" onClick={handleReconnect} disabled={isRetrying}>{isRetrying ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />} Thử kết nối</button>
          <button type="button" className="text-action" onClick={onReturnToSetup}><ArrowLeft size={14} /> Về thiết lập</button>
        </div>
      )}

      <div className="live-metrics-strip">
        <div className="metric-chip"><span>WPM gần nhất</span><strong>{latestWpm === null ? '—' : latestWpm}</strong></div>
        <div className="metric-chip"><span>Từ đệm nhận dạng</span><strong>{transcripts.length ? totalFillers : '—'}</strong></div>
        <div className="metric-chip"><span>Hướng mặt</span><strong>{!visionReady ? 'Đang tải' : faceDetected ? 'Đã thấy mặt' : 'Chưa thấy mặt'}</strong></div>
        <div className="metric-chip audio-chip"><span>Microphone</span><AudioVisualizer level={audioLevel} isRecording={isConnected} /></div>
      </div>

      <div className="live-grid">
        <div className="live-main-column">
          <article className="surface-card question-card">
            <div className="section-heading"><div><span className="section-kicker">CÂU HỎI HIỆN TẠI</span><h2>{currentQuestion?.topic || currentQuestion?.category || 'Chưa có câu hỏi'}</h2></div><span className="question-count">{currentQuestionIdx + 1} <i>/</i> {questions.length}</span></div>
            <p className="question-prompt">{currentQuestion?.text || 'Không có câu hỏi cho phiên này.'}</p>
            {currentQuestion?.hint && <div className="question-hint"><CircleHelp size={16} /><span>{currentQuestion.hint}</span></div>}
            {questions.length > 1 && <div className="question-jump" aria-label="Chọn câu hỏi">{questions.map((question, index) => <button type="button" key={question.id} aria-label={`Chọn câu ${index + 1}`} aria-current={index === currentQuestionIdx ? 'step' : undefined} className={index === currentQuestionIdx ? 'active' : ''} onClick={() => setCurrentQuestionIdx(index)}>{String(index + 1).padStart(2, '0')}</button>)}</div>}
            <div className="question-actions">
              <button type="button" className="secondary-button" onClick={handleFollowup} disabled={isLoadingFollowup || !isConnected}><Sparkles size={15} />{isLoadingFollowup ? 'Đang tạo câu hỏi…' : 'Hỏi sâu hơn với AI'}</button>
              <button type="button" className="secondary-button" onClick={() => setCurrentQuestionIdx((index) => Math.max(0, index - 1))} disabled={currentQuestionIdx === 0}><ArrowLeft size={15} /> Trước</button>
              {currentQuestionIdx < questions.length - 1 ? <button type="button" className="secondary-button" onClick={() => setCurrentQuestionIdx((index) => index + 1)}>Tiếp <ArrowRight size={15} /></button> : <button type="button" className="primary-cta compact-cta" onClick={confirmFinish}>Hoàn thành <ArrowRight size={15} /></button>}
            </div>
            {followupError && <p className="inline-error" role="alert"><AlertCircle size={15} />{followupError}</p>}
            {followupQuestion && <div className="followup-card"><span className="section-kicker">FOLLOW-UP · {followupSource}</span><p>{followupQuestion}</p></div>}
          </article>

          <article className="surface-card transcript-card">
            <div className="section-heading"><div><span className="section-kicker">NHẬN DẠNG TRỰC TIẾP</span><h2>Lời nói được nhận dạng</h2></div><span className="quiet-label">{transcripts.length} đoạn</span></div>
            <div className="transcript-list" aria-live="polite" aria-relevant="additions">
              {transcripts.length === 0 ? <div className="empty-transcript"><Mic size={18} /><span>{isConnected ? 'Đang chờ backend nhận dạng câu trả lời…' : 'Transcript tạm dừng khi mất kết nối.'}</span></div> : transcripts.map((segment, index) => <div className="transcript-entry" key={`${segment.timestamp}-${index}`}><div><span>{formatTime(segment.timestamp)}</span><strong>{segment.wpm} WPM</strong></div><p>{segment.transcript}</p>{segment.fillers.length > 0 && <small>Từ đệm: {segment.fillers.join(', ')}</small>}</div>)}
              <div ref={transcriptEndRef} />
            </div>
          </article>
        </div>

        <aside className="live-side-column">
          <article className="surface-card camera-card live-camera-card">
            <div className="section-heading compact"><div><span className="section-kicker">CAMERA / PHÂN TÍCH CỤC BỘ</span><h3>Hướng mặt</h3></div><span className={`live-status ${landmarksReliable ? 'is-ready' : ''}`}><i />{visionError ? 'KHÔNG KHẢ DỤNG' : !visionReady ? 'ĐANG TẢI' : landmarksReliable ? 'ĐANG THEO DÕI' : 'TẠM THỜI KHÔNG ĐO ĐƯỢC'}</span></div>
            <div className="lobby-video live-video"><video ref={videoRef} muted playsInline aria-label="Webcam trong phiên" />{cameraError && <div className="video-placeholder"><Camera size={22} /><span>Không truy cập được webcam.</span></div>}{!cameraError && !landmarksReliable && <div className="video-overlay-label">{visionReady ? (trackingStatusMessage || 'Tạm thời không đo được') : 'Đang tải mô hình phân tích'}</div>}</div>
            {!cameraError && visionReady && (
              <div className="pose-grid">
                <div><span>QUAY NGANG</span><strong>{landmarksReliable ? `${currentPose.yaw.toFixed(1)}°` : '—'}</strong></div>
                <div><span>GẬT / CÚI</span><strong>{landmarksReliable ? `${currentPose.pitch.toFixed(1)}°` : '—'}</strong></div>
                <div><span>LỆCH CỬA SỔ</span><strong className={isWindowDeviated ? 'text-rose-500' : ''}>{landmarksReliable ? `${deviationSeconds.toFixed(1)}s / ${thresholds?.deviationTriggerSeconds || 5}s` : '—'}</strong></div>
              </div>
            )}
            <p className="quiet-label" style={{ fontSize: '11px', margin: '4px 0 8px', color: 'var(--muted)', lineHeight: '1.4' }}>
              💡 Ước lượng hướng đầu (Head Pose) làm ngưỡng tham khảo, không coi là gaze tracking chính xác.
            </p>

            {/* Vị trí ngồi hiệu chuẩn (3 vị trí thử nghiệm) */}
            <div style={{ marginTop: '8px', padding: '8px', background: 'var(--surface-muted, rgba(255,255,255,0.03))', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600 }}>Thử mốc hiệu chuẩn (3 vị trí ngồi):</span>
                <span style={{ fontSize: '10px', color: 'var(--muted)' }}>
                  {activeSittingPosition === 'center' ? 'Chính diện' : activeSittingPosition === 'angled' ? 'Lệch góc' : activeSittingPosition === 'low_camera' ? 'Camera thấp' : 'Tùy chỉnh'}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px', marginBottom: '6px' }}>
                <button
                  type="button"
                  className={`text-action ${activeSittingPosition === 'center' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px 6px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => applySittingPosition?.('center')}
                  title="Vị trí 1: Chính diện tiêu chuẩn (0°, 0°)"
                >
                  1. Chính diện
                </button>
                <button
                  type="button"
                  className={`text-action ${activeSittingPosition === 'angled' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px 6px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => applySittingPosition?.('angled')}
                  title="Vị trí 2: Màn hình/camera lệch góc (~18°)"
                >
                  2. Lệch góc
                </button>
                <button
                  type="button"
                  className={`text-action ${activeSittingPosition === 'low_camera' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px 6px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => applySittingPosition?.('low_camera')}
                  title="Vị trí 3: Laptop thấp / Tựa lưng (~-12° pitch)"
                >
                  3. Cam thấp
                </button>
              </div>
              <div className="calibration-row" style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed var(--border)' }}>
                <span>{neutralCalibrated ? 'Đã ghim mốc tư thế' : 'Tư thế mặc định'}</span>
                <div>
                  <button className="text-action" type="button" onClick={calibrateNeutral} disabled={!landmarksReliable}>
                    <Check size={14} /> Đo góc hiện tại
                  </button>
                  {neutralCalibrated && <button className="text-action" type="button" onClick={resetNeutral}>Đặt lại</button>}
                </div>
              </div>
            </div>

            {/* Ngưỡng tham khảo có thể chỉnh */}
            <div style={{ marginTop: '8px', padding: '8px', background: 'var(--surface-muted, rgba(255,255,255,0.03))', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600 }}>Ngưỡng tham khảo:</span>
                <span style={{ fontSize: '10px', color: 'var(--muted)' }}>
                  Yaw {thresholds?.yawThreshold || 25}° / Pitch {thresholds?.pitchThreshold || 20}°
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                <button
                  type="button"
                  className={`text-action ${activePreset === 'standard' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => setThresholdPreset?.('standard')}
                  title="Chuẩn: Yaw 25°, Pitch 20°, Window 6s, Kích hoạt ≥5s"
                >
                  Chuẩn (25°)
                </button>
                <button
                  type="button"
                  className={`text-action ${activePreset === 'strict' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => setThresholdPreset?.('strict')}
                  title="Nghiêm ngặt: Yaw 18°, Pitch 15°, Window 6s, Kích hoạt ≥5s"
                >
                  Khắt khe (18°)
                </button>
                <button
                  type="button"
                  className={`text-action ${activePreset === 'relaxed' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => setThresholdPreset?.('relaxed')}
                  title="Linh hoạt: Yaw 30°, Pitch 25°, Window 6s, Kích hoạt ≥5s"
                >
                  Linh hoạt (30°)
                </button>
              </div>
            </div>
          </article>
          <div className="session-note"><Wifi size={15} /><span>{mode === 'A' ? 'Chế độ yên tĩnh: cảnh báo thời gian thực đã tắt.' : alertsEnabled ? 'Đang hiển thị cảnh báo thời gian thực.' : 'Cảnh báo thời gian thực đang tắt.'}</span></div>
        </aside>
      </div>
    </section>
  );
};


