import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Bot, Camera, Check, LoaderCircle, Mic, RefreshCw, ShieldCheck, Sparkles, UserCheck, Video, Wifi } from 'lucide-react';
import { Question, ScenarioSummary, SessionMode } from '../types';
import type { ConnectionStatus } from '../hooks/useInterviewSession';
import { AudioVisualizer } from './AudioVisualizer';

type LoadState = 'loading' | 'ready' | 'empty' | 'error';
interface SetupLobbyProps {
  questions: Question[];
  selectedMode: SessionMode;
  onModeChange: (mode: SessionMode) => void;
  scenarios: ScenarioSummary[];
  selectedScenario: string;
  onScenarioChange: (scenarioId: string) => void;
  onStart: () => void;
  isMediaPipeReady: boolean;
  visionError: string | null;
  calibrateNeutral: () => void;
  neutralCalibrated: boolean;
  audioLevel: number;
  faceDetected: boolean;
  startVideoTracking: (videoEl: HTMLVideoElement) => void;
  stopVideoTracking: () => void;
  scenarioState: LoadState;
  questionState: LoadState;
  scenarioError: string | null;
  questionError: string | null;
  onRetryScenarios: () => void;
  onRetryQuestions: () => void;
  startError: string | null;
  canStart: boolean;
  connectionStatus: ConnectionStatus;
  onReconnect: () => Promise<boolean>;
  activeSittingPosition?: 'center' | 'angled' | 'low_camera' | 'custom';
  applySittingPosition?: (pos: 'center' | 'angled' | 'low_camera') => void;
  activePreset?: 'standard' | 'strict' | 'relaxed' | 'custom';
  setThresholdPreset?: (preset: 'standard' | 'strict' | 'relaxed') => void;
  thresholds?: { yawThreshold: number; pitchThreshold: number; windowSeconds: number; deviationTriggerSeconds: number };
  resetNeutral?: () => void;
}

export const SetupLobby: React.FC<SetupLobbyProps> = (props) => {
  const {
    questions, selectedMode, onModeChange, scenarios, selectedScenario, onScenarioChange,
    onStart, isMediaPipeReady, visionError, calibrateNeutral, neutralCalibrated, audioLevel,
    scenarioState, questionState, scenarioError, questionError, onRetryScenarios,
    onRetryQuestions, startError, canStart, faceDetected, startVideoTracking, stopVideoTracking,
    connectionStatus, onReconnect,
    activeSittingPosition = 'center', applySittingPosition, activePreset = 'standard',
    setThresholdPreset, thresholds, resetNeutral,
  } = props;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [streamReady, setStreamReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraRetry, setCameraRetry] = useState(0);
  const [microphonePermission, setMicrophonePermission] = useState<'checking' | 'granted' | 'prompt' | 'denied' | 'unknown'>('checking');

  useEffect(() => {
    let active = true;
    let permission: PermissionStatus | null = null;
    const updatePermission = () => {
      if (!active || !permission) return;
      setMicrophonePermission(permission.state === 'granted' ? 'granted' : permission.state === 'denied' ? 'denied' : 'prompt');
    };
    if (!navigator.permissions?.query) {
      setMicrophonePermission('unknown');
      return () => { active = false; };
    }
    navigator.permissions.query({ name: 'microphone' as PermissionName })
      .then((result) => {
        if (!active) return;
        permission = result;
        updatePermission();
        permission.addEventListener('change', updatePermission);
      })
      .catch(() => { if (active) setMicrophonePermission('unknown'); });
    return () => {
      active = false;
      permission?.removeEventListener('change', updatePermission);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let localStream: MediaStream | null = null;
    setStreamReady(false);
    setCameraError(null);
    navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
      .then((stream) => {
        localStream = stream;
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
        setStreamReady(true);
      })
      .catch(() => {
        if (active) setCameraError('Không truy cập được webcam. Hãy cấp quyền camera rồi thử lại.');
      });
    return () => {
      active = false;
      localStream?.getTracks().forEach((track) => track.stop());
    };
  }, [cameraRetry]);

  useEffect(() => {
    if (streamReady && isMediaPipeReady && videoRef.current) startVideoTracking(videoRef.current);
    return () => stopVideoTracking();
  }, [streamReady, isMediaPipeReady, startVideoTracking, stopVideoTracking]);

  const selected = scenarios.find((scenario) => scenario.id === selectedScenario);
  const resourceError = scenarioError || questionError;

  return (
    <section className="lobby-page">
      <header className="setup-heading reveal" aria-labelledby="setup-title">
        <h1 id="setup-title">Chuẩn bị buổi luyện tập</h1>
        <p>Chọn kịch bản, kiểm tra thiết bị và bắt đầu khi bạn sẵn sàng.</p>
      </header>

      <div className="readiness-strip reveal reveal-delay-1" aria-live="polite">
        <div className={`readiness-item ${streamReady ? 'is-ready' : cameraError ? 'is-error' : ''}`}>
          <span className="readiness-icon"><Camera size={15} /></span>
          <span><strong>Webcam</strong><small>{streamReady ? 'Đã sẵn sàng' : cameraError ? 'Cần cấp quyền' : 'Đang kiểm tra'}</small></span>
          {streamReady && <Check size={15} />}
        </div>
        <div className={`readiness-item ${isMediaPipeReady ? 'is-ready' : ''}`}>
          <span className="readiness-icon"><Video size={15} /></span>
          <span><strong>Phân tích khuôn mặt</strong><small>{visionError ? 'Không khả dụng' : !isMediaPipeReady ? 'Đang tải mô hình' : faceDetected ? 'Đang theo dõi khuôn mặt' : 'Chưa thấy khuôn mặt'}</small></span>
          {isMediaPipeReady ? <Check size={15} /> : visionError ? <AlertCircle size={15} /> : <LoaderCircle className="spin" size={15} />}
        </div>
        <div className="readiness-item">
          <span className="readiness-icon"><Mic size={15} /></span>
          <span><strong>Microphone</strong><small>{microphonePermission === 'checking' ? 'Đang kiểm tra quyền' : microphonePermission === 'granted' ? 'Đã cấp quyền' : microphonePermission === 'denied' ? 'Đang bị chặn quyền' : microphonePermission === 'prompt' ? 'Sẽ hỏi quyền khi bắt đầu' : 'Chưa thể kiểm tra quyền'}</small></span>
          {microphonePermission === 'granted' && <Check size={15} />}
          {microphonePermission === 'denied' && <AlertCircle size={15} />}
        </div>
        <div className={`readiness-item ${connectionStatus === 'connected' && scenarioState === 'ready' ? 'is-ready' : connectionStatus === 'error' || connectionStatus === 'disconnected' || scenarioState === 'error' ? 'is-error' : ''}`}>
          <span className="readiness-icon"><Wifi size={15} /></span>
          <span><strong>Kết nối hệ thống</strong><small>{scenarioState === 'ready' ? 'API sẵn sàng' : scenarioState === 'empty' ? 'API chưa có kịch bản' : scenarioState === 'loading' ? 'Đang kiểm tra API' : 'API chưa kết nối'} · {connectionStatus === 'connected' ? 'WebSocket sẵn sàng' : connectionStatus === 'connecting' ? 'Đang kết nối WebSocket' : connectionStatus === 'reconnecting' ? 'Đang thử kết nối lại' : 'WebSocket chưa kết nối'}</small></span>
          {connectionStatus === 'connected' && scenarioState === 'ready' ? <Check size={15} /> : <button type="button" className="icon-button readiness-retry" onClick={() => void onReconnect()} disabled={connectionStatus === 'connecting' || connectionStatus === 'reconnecting'} aria-label="Thử kết nối WebSocket"><RefreshCw size={14} /></button>}
        </div>
      </div>

      <div className="setup-grid">
        <div className="setup-left-column">
        <section className="surface-card scenario-panel reveal reveal-delay-2">
          <div className="section-heading">
            <div><span className="section-kicker">01 / KỊCH BẢN</span><h2>Chọn kịch bản</h2></div>
            <span className="quiet-label">{scenarioState === 'ready' ? `${scenarios.length} lựa chọn` : 'REST · /api/scenarios'}</span>
          </div>

          {scenarioState === 'loading' && <div className="state-box"><LoaderCircle className="spin" size={18} /> Đang tải kịch bản…</div>}
          {scenarioState === 'error' && (
            <div className="state-box state-error"><AlertCircle size={18} /><span>{scenarioError || 'Không tải được kịch bản.'}</span><button className="icon-button" onClick={onRetryScenarios} aria-label="Thử tải lại kịch bản"><RefreshCw size={15} /></button></div>
          )}
          {scenarioState === 'empty' && <div className="state-box">Backend chưa có kịch bản nào.</div>}
          {scenarioState === 'ready' && scenarios.length > 0 && (
            <div className="scenario-list">
              {scenarios.map((scenario, index) => {
                const active = scenario.id === selectedScenario;
                return (
                  <button type="button" key={scenario.id} onClick={() => onScenarioChange(scenario.id)} aria-pressed={active} className={`scenario-option ${active ? 'selected' : ''}`} style={{ animationDelay: `${index * 70}ms` }}>
                    <span className="scenario-symbol">{scenario.icon === 'Bot' || scenario.id.includes('ai') ? <Bot size={19} /> : <Sparkles size={19} />}</span>
                    <span className="scenario-copy"><strong>{scenario.title}</strong><small>{scenario.description}</small><span className="scenario-meta">{scenario.target_role} <i /> {scenario.question_count} câu hỏi</span></span>
                    <span className="radio-mark" aria-hidden="true">{active && <span />}</span>
                  </button>
                );
              })}
            </div>
          )}

          <details className="question-preview" open={questionState === 'loading' || questionState === 'error' || questionState === 'empty'}>
            <summary className="question-preview-summary"><span><span className="section-kicker">XEM TRƯỚC CÂU HỎI</span><strong>{selected?.title || 'Câu hỏi của kịch bản'}</strong></span><span className="quiet-label">{questionState === 'ready' ? `${questions.length} câu · Mở danh sách` : 'Mở danh sách'}</span></summary>
            {questionState === 'loading' && <div className="state-box"><LoaderCircle className="spin" size={17} /> Đang tải câu hỏi…</div>}
            {questionState === 'error' && <div className="state-box state-error"><AlertCircle size={17} /><span>{questionError || 'Không tải được câu hỏi.'}</span><button className="icon-button" onClick={onRetryQuestions} aria-label="Thử tải lại câu hỏi"><RefreshCw size={15} /></button></div>}
            {questionState === 'empty' && <div className="state-box">Kịch bản này chưa có câu hỏi.</div>}
            {questionState === 'ready' && questions.length > 0 && <ol className="question-list">{questions.slice(0, 3).map((question, index) => <li key={question.id}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{question.topic || question.category}</strong><p>{question.text}</p></div></li>)}</ol>}
            {questionState === 'ready' && questions.length > 3 && <p className="more-questions">+ {questions.length - 3} câu hỏi khác sẽ có trong phiên</p>}
          </details>
        </section>

        <section className="surface-card mode-panel reveal reveal-delay-3">
          <div className="section-heading"><div><span className="section-kicker">02 / CẢNH BÁO</span><h2>Chế độ phản hồi</h2></div></div>
          <div className="mode-options">
            <button type="button" aria-pressed={selectedMode === 'B'} onClick={() => onModeChange('B')} className={`mode-option ${selectedMode === 'B' ? 'selected' : ''}`}>
              <span className="mode-radio">{selectedMode === 'B' && <span />}</span><span><strong>Huấn luyện thời gian thực</strong><small>Nhận cảnh báo nhẹ khi hệ thống phát hiện tín hiệu cần điều chỉnh.</small></span>
            </button>
            <button type="button" aria-pressed={selectedMode === 'A'} onClick={() => onModeChange('A')} className={`mode-option ${selectedMode === 'A' ? 'selected' : ''}`}>
              <span className="mode-radio">{selectedMode === 'A' && <span />}</span><span><strong>Luyện tập yên tĩnh</strong><small>Không hiện cảnh báo trong buổi; xem tổng kết sau khi kết thúc.</small></span>
            </button>
          </div>
          <div className="privacy-note"><ShieldCheck size={17} /><span>Webcam được phân tích trên trình duyệt. Âm thanh được gửi đến dịch vụ nhận dạng; báo cáo phiên có transcript.</span></div>
        </section>
        </div>

        <aside className="setup-right-column reveal reveal-delay-3">
          <div className="surface-card camera-card">
            <div className="section-heading compact"><div><span className="section-kicker">03 / THIẾT BỊ</span><h3>Kiểm tra webcam</h3></div><span className={`live-status ${streamReady ? 'is-ready' : cameraError ? 'is-error' : ''}`}><i />{streamReady ? 'SẴN SÀNG' : cameraError ? 'CẦN CẤP QUYỀN' : 'ĐANG KIỂM TRA'}</span></div>
            <div className="lobby-video"><video ref={videoRef} muted playsInline aria-label="Xem trước webcam" />{!streamReady && <div className="video-placeholder"><Camera size={24} /><span>{cameraError || 'Đang mở webcam…'}</span></div>}</div>
            {cameraError && <button className="text-action" onClick={() => setCameraRetry((value) => value + 1)}><RefreshCw size={14} /> Thử lại webcam</button>}
            <p className="camera-guidance">Đặt khuôn mặt ở giữa khung hình và đảm bảo đủ ánh sáng.</p>
            {/* Hiệu chuẩn tư thế (3 vị trí ngồi) */}
            <div style={{ marginTop: '8px', padding: '8px', background: 'var(--surface-muted, rgba(255,255,255,0.03))', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600 }}>Vị trí ngồi của bạn:</span>
                <span style={{ fontSize: '10px', color: 'var(--muted)' }}>
                  {activeSittingPosition === 'center' ? 'Chính diện' : activeSittingPosition === 'angled' ? 'Lệch góc' : activeSittingPosition === 'low_camera' ? 'Camera thấp' : 'Tùy chỉnh'}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px', marginBottom: '6px' }}>
                <button
                  type="button"
                  className={`text-action ${activeSittingPosition === 'center' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => applySittingPosition?.('center')}
                  title="Ngồi thẳng trực diện webcam (0°, 0°)"
                >
                  1. Chính diện
                </button>
                <button
                  type="button"
                  className={`text-action ${activeSittingPosition === 'angled' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => applySittingPosition?.('angled')}
                  title="Camera/laptop lệch góc bên bàn (~18°)"
                >
                  2. Lệch góc
                </button>
                <button
                  type="button"
                  className={`text-action ${activeSittingPosition === 'low_camera' ? 'active' : ''}`}
                  style={{ fontSize: '11px', padding: '4px', textAlign: 'center', borderRadius: '4px', border: '1px solid var(--border)' }}
                  onClick={() => applySittingPosition?.('low_camera')}
                  title="Laptop để thấp hoặc tựa lưng ngửa nhẹ (~-12°)"
                >
                  3. Cam thấp
                </button>
              </div>
              <div className="calibration-row" style={{ marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed var(--border)' }}>
                <span>{neutralCalibrated ? 'Đã ghim mốc tư thế' : 'Tư thế mặc định'}</span>
                <div>
                  <button className="quiet-button" type="button" onClick={calibrateNeutral} disabled={!streamReady || !isMediaPipeReady || !faceDetected}>
                    <UserCheck size={14} /> Đo góc hiện tại
                  </button>
                  {neutralCalibrated && (
                    <button className="text-action" type="button" onClick={resetNeutral} style={{ marginLeft: '4px' }}>
                      Đặt lại
                    </button>
                  )}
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
                  title="Khắt khe: Yaw 18°, Pitch 15°, Window 6s, Kích hoạt ≥5s"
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
              <p className="muted-note" style={{ fontSize: '10px', marginTop: '4px', marginBottom: 0 }}>
                💡 Ước lượng hướng đầu (Head Pose) làm ngưỡng tham khảo, không coi là gaze tracking chính xác.
              </p>
            </div>
            {visionError ? <p className="muted-note">{visionError}</p> : !isMediaPipeReady && <p className="muted-note">Phân tích hướng mặt sẽ khả dụng khi mô hình tải xong.</p>}
          </div>

          <button type="button" onClick={onStart} disabled={!canStart || !streamReady || microphonePermission === 'denied'} className="primary-cta">
            <span>Bắt đầu buổi luyện tập</span><ArrowRight size={18} />
          </button>
          <p className="cta-caption">{microphonePermission === 'denied' ? 'Microphone đang bị chặn. Hãy cho phép quyền microphone trong cài đặt trình duyệt.' : !canStart ? 'Cần kịch bản, câu hỏi và kết nối WebSocket sẵn sàng trước khi bắt đầu.' : !streamReady ? 'Đang chờ webcam sẵn sàng.' : 'Trình duyệt sẽ yêu cầu quyền microphone khi bạn bắt đầu.'}</p>
          {startError && <div className="inline-error" role="alert"><AlertCircle size={17} />{startError}</div>}
        </aside>
      </div>
    </section>
  );
};





