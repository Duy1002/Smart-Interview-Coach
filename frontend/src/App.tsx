import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, ArrowLeft } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Question, ScenarioSummary, SessionMode, SessionSummary } from './types';
import { SetupLobby } from './components/SetupLobby';
import { V2LobbyView } from './features/setup/components/v2-lobby-view';
import { LiveSession } from './components/LiveSession';
import { V2StudioRoom } from './features/interview/components/v2-studio-room';
import { Dashboard } from './components/Dashboard';
import { V2ExecutiveReport } from './features/report/components/v2-executive-report';
import { WelcomeLanding } from './components/WelcomeLanding';
import { WelcomeLandingV2 } from './components/WelcomeLandingV2';
import { ReportStatus } from './components/ReportStatus';
import { AnimatedParticleBackground } from './components/AnimatedParticleBackground';
import { V2AppLayout } from './components/layouts/v2-app-layout';
import { useInterviewSession } from './hooks/useInterviewSession';
import { useAudioRecorder } from './hooks/useAudioRecorder';
import { useMediaPipePose } from './hooks/useMediaPipePose';
import { fetchQuestions, fetchScenarios } from './services/api';

type LoadState = 'loading' | 'ready' | 'empty' | 'error';
type Screen = 'welcome' | 'setup' | 'session' | 'report-loading' | 'report-error' | 'dashboard';

export function App() {
  const [currentStep, setCurrentStep] = useState<Screen>('welcome');
  const [uiVersion, setUiVersion] = useState<'v1' | 'v2'>(() => {
    return (localStorage.getItem('interview_ui_version') as 'v1' | 'v2') || 'v2';
  });
  const reduceMotion = useReducedMotion();
  const [selectedMode, setSelectedMode] = useState<SessionMode>('B');
  const [selectedScenario, setSelectedScenario] = useState('ai_intern');
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [scenarioState, setScenarioState] = useState<LoadState>('loading');
  const [questionState, setQuestionState] = useState<LoadState>('loading');
  const [scenarioError, setScenarioError] = useState<string | null>(null);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [scenarioRetry, setScenarioRetry] = useState(0);
  const [questionRetry, setQuestionRetry] = useState(0);
  const [startError, setStartError] = useState<string | null>(null);
  const [completedSummary, setCompletedSummary] = useState<SessionSummary | null>(null);
  const [completedHasVisionData, setCompletedHasVisionData] = useState(false);
  const visionMetricCountRef = useRef(0);
  const [reportMessage, setReportMessage] = useState<string | null>(null);
  const reportTimerRef = useRef<number | null>(null);
  const currentStepRef = useRef(currentStep);
  const completedSummaryRef = useRef(completedSummary);
  currentStepRef.current = currentStep;
  completedSummaryRef.current = completedSummary;

  const toggleUiVersion = () => {
    const next = uiVersion === 'v1' ? 'v2' : 'v1';
    setUiVersion(next);
    localStorage.setItem('interview_ui_version', next);
  };

  const navigateToSetup = () => setCurrentStep('setup');
  const navigateHome = () => setCurrentStep('welcome');
  const navigatePracticeAgain = () => {
    setStartError(null);
    navigateToSetup();
  };

  useEffect(() => {
    window.history.replaceState({ screen: 'welcome' }, '', '#welcome');
    const handleHistoryBack = () => {
      const previous = window.history.state?.screen as Screen | undefined;
      if (currentStepRef.current === 'session') {
        window.history.pushState({ screen: 'session' }, '', '#session');
        return;
      }
      if (previous === 'session') {
        window.history.replaceState({ screen: 'setup' }, '', '#setup');
        setCurrentStep('setup');
        return;
      }
      if (previous === 'report-loading' && completedSummaryRef.current) {
        window.history.replaceState({ screen: 'dashboard' }, '', '#dashboard');
        return;
      }
      setCurrentStep(previous && previous !== 'report-loading' ? previous : 'welcome');
    };
    window.addEventListener('popstate', handleHistoryBack);
    return () => window.removeEventListener('popstate', handleHistoryBack);
  }, []);

  useEffect(() => {
    if (window.history.state?.screen !== currentStep) {
      window.history.pushState({ screen: currentStep }, '', `#${currentStep}`);
    }
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [currentStep, reduceMotion]);

  useEffect(() => {
    const handleScreenKeys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest(
        'input, textarea, select, summary, [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"]), button, a, video, audio, [role="button"], [role="radio"], [role="option"], [role="slider"], [role="switch"], [role="tab"], [role="combobox"], [role="listbox"], [role="menuitem"], [data-no-screen-navigation]'
      )) return;

      if (event.key === 'ArrowRight' && currentStep === 'welcome') {
        event.preventDefault();
        navigateToSetup();
      } else if (event.key === 'ArrowLeft' && currentStep === 'setup') {
        event.preventDefault();
        navigateHome();
      }
    };
    window.addEventListener('keydown', handleScreenKeys);
    return () => window.removeEventListener('keydown', handleScreenKeys);
  }, [currentStep]);

  useEffect(() => {
    const controller = new AbortController();
    setScenarioState('loading');
    setScenarioError(null);
    fetchScenarios(controller.signal)
      .then((items) => {
        setScenarios(items);
        setScenarioState(items.length ? 'ready' : 'empty');
        if (items.length) setSelectedScenario((current) => items.some((item) => item.id === current) ? current : items[0].id);
      })
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        setScenarios([]);
        setScenarioState('error');
        setScenarioError(error.message || 'Không tải được danh sách kịch bản.');
      });
    return () => controller.abort();
  }, [scenarioRetry]);

  useEffect(() => {
    if (scenarioState === 'loading') { setQuestions([]); setQuestionState('loading'); return; }
    if (scenarioState === 'empty') { setQuestions([]); setQuestionState('empty'); setQuestionError(null); return; }
    if (scenarioState === 'error') { setQuestions([]); setQuestionState('error'); setQuestionError('Cần kết nối API và tải kịch bản trước khi lấy câu hỏi.'); return; }
    if (!selectedScenario) {
      setQuestions([]);
      setQuestionState('error');
      setQuestionError('Hãy chọn một kịch bản trước.');
      return;
    }
    const controller = new AbortController();
    setQuestionState('loading');
    setQuestionError(null);
    fetchQuestions(selectedScenario, controller.signal)
      .then((items) => {
        setQuestions(items);
        setQuestionState(items.length ? 'ready' : 'empty');
      })
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        setQuestions([]);
        setQuestionState('error');
        setQuestionError(error.message || 'Không tải được câu hỏi.');
      });
    return () => controller.abort();
  }, [selectedScenario, questionRetry, scenarioState]);

  const onSummary = useCallback((summary: SessionSummary) => {
    if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
    setReportMessage(null);
    setCompletedSummary(summary);
    setCompletedHasVisionData(visionMetricCountRef.current > 0);
    setCurrentStep('dashboard');
  }, []);

  const {
    isConnected, isInSession, connectionStatus, connectionError, reconnectAttempt, sttErrorCount, lastSttError,
    activeAlert, alertsEnabled, setAlertsEnabled,
    liveWpm, transcripts, startSession, sendAudioChunk, sendVisionMetric, sendAiTurn, stopSession, reconnect,
  } = useInterviewSession({ onSummaryReceived: onSummary });

  const isAiSpeakingRef = useRef(false);

  const handlePcmChunk = useCallback((pcm: ArrayBuffer) => {
    if (currentStep === 'session' && !isAiSpeakingRef.current) sendAudioChunk(pcm);
  }, [currentStep, sendAudioChunk]);
  const { audioLevel, startRecording, stopRecording } = useAudioRecorder(handlePcmChunk);
  const handleVisionMetric = useCallback((metric: {
    yaw: number;
    pitch: number;
    is_deviated: boolean;
    is_window_deviated?: boolean;
    face_detected: boolean;
    landmarks_reliable: boolean;
    tracking_status: string;
    status_message?: string | null;
    deviation_seconds?: number;
  }) => {
    if (currentStep === 'session' && isConnected && isInSession) {
      if (metric.landmarks_reliable) {
        visionMetricCountRef.current += 1;
      }
      sendVisionMetric(metric);
    }
  }, [currentStep, isConnected, isInSession, sendVisionMetric]);
  const {
    isReady: isMediaPipeReady, loadError: visionError, faceDetected, landmarksReliable,
    trackingStatus, trackingStatusMessage, currentPose, neutralPose, deviationSeconds,
    isWindowDeviated, thresholds, activePreset, activeSittingPosition,
    calibrateNeutral, resetNeutral, applySittingPosition, setThresholds, setThresholdPreset,
    startTracking, stopTracking,
  } = useMediaPipePose(handleVisionMetric);

  useEffect(() => {
    if (currentStep === 'session' && !isConnected) {
      stopRecording();
      stopTracking();
    }
  }, [currentStep, isConnected, stopRecording, stopTracking]);

  useEffect(() => () => {
    if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
  }, []);

  const handleStartInterview = async () => {
    setStartError(null);
    try {
      await startRecording();
      const started = await startSession(selectedMode);
      if (!started) throw new Error('Backend chưa xác nhận bắt đầu phiên. Hãy kiểm tra kết nối rồi thử lại.');
      if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
      visionMetricCountRef.current = 0;
      setCompletedHasVisionData(false);
      setCompletedSummary(null);
      setCurrentStep('session');
    } catch (error) {
      stopRecording();
      setStartError(error instanceof Error ? error.message : 'Không bắt đầu được phiên.');
    }
  };

  const handleFinishInterview = () => {
    stopRecording();
    stopTracking();
    if (!isConnected) {
      setReportMessage('Kết nối tới máy chủ đã mất trước khi hoàn tất tổng hợp báo cáo.');
      setCurrentStep('report-error');
      return;
    }
    setCurrentStep('report-loading');
    stopSession();
    if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
    reportTimerRef.current = window.setTimeout(() => {
      setReportMessage('Quá thời gian chờ tổng hợp báo cáo từ máy chủ. Bạn có thể xem dữ liệu đã ghi nhận được hoặc thử lại.');
      setCurrentStep((step) => step === 'report-loading' ? 'report-error' : step);
    }, 15000);
  };

  const handleViewPartialReport = () => {
    if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
    const finalSegs = transcripts.filter((s) => s.is_final !== false && s.transcript.trim().length > 0);
    const totalWords = finalSegs.reduce((acc, s) => acc + (s.word_count || 0), 0);
    const totalSpeakingSec = finalSegs.reduce((acc, s) => acc + (s.duration_sec || 0), 0);
    const fillerBreakdown: Record<string, number> = {};
    const fillerInstances: Array<{ timestamp: number; word: string; related_segment_id?: string }> = [];
    for (const s of finalSegs) {
      for (const f of s.fillers || []) {
        fillerBreakdown[f] = (fillerBreakdown[f] || 0) + 1;
        fillerInstances.push({ timestamp: s.speech_start_sec ?? s.timestamp, word: f, related_segment_id: s.segment_id });
      }
    }
    const avgWpm = totalSpeakingSec > 0 ? Math.round((totalWords / (totalSpeakingSec / 60)) * 10) / 10 : null;
    const totalFillers = fillerInstances.length;
    const partialSummary: SessionSummary = {
      session_id: 'partial-local',
      mode: selectedMode,
      total_duration_sec: Math.round(totalSpeakingSec * 10) / 10,
      total_speaking_duration_sec: Math.round(totalSpeakingSec * 10) / 10,
      total_words_count: totalWords,
      average_wpm: avgWpm,
      target_wpm_range: [110, 165],
      gaze_contact_percentage: null,
      fillers: {
        total_count: totalFillers,
        rate_per_min: totalSpeakingSec > 0 ? Math.round((totalFillers / (totalSpeakingSec / 60)) * 10) / 10 : 0,
        ratio_pct: totalWords > 0 ? Math.round((totalFillers / totalWords) * 1000) / 10 : null,
        breakdown: fillerBreakdown,
        instances: fillerInstances,
      },
      transcripts: finalSegs,
      timeline_events: [],
      recommendations: [
        'Báo cáo này được tổng hợp từ phần lời nói đã ghi nhận trước khi kết nối gián đoạn.',
      ],
      data_completeness: {
        has_speech: totalWords > 0,
        has_vision: false,
        stt_failed_count: sttErrorCount,
        stt_failed_segments: [],
        valid_vision_frames: 0,
        unmeasurable_vision_frames: 0,
        is_partial: true,
      },
    };
    setCompletedSummary(partialSummary);
    setCompletedHasVisionData(false);
    setCurrentStep('dashboard');
  };

  const handleRetryReport = () => {
    if (!isConnected || !isInSession) return;
    setReportMessage(null);
    setCurrentStep('report-loading');
    stopSession();
    if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
    reportTimerRef.current = window.setTimeout(() => {
      setReportMessage('Backend vẫn chưa gửi session_summary.');
      setCurrentStep((step) => step === 'report-loading' ? 'report-error' : step);
    }, 12000);
  };
  const handleReturnToSetup = () => {
    if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
    setReportMessage(null);
    setStartError(null);
    setCurrentStep('setup');
  };
  const handleClearSessionData = () => {
    if (reportTimerRef.current) window.clearTimeout(reportTimerRef.current);
    setCompletedSummary(null);
    setReportMessage(null);
    setStartError(null);
    navigateHome();
  };

  const routeMotion = {
    initial: { opacity: reduceMotion ? 1 : 0, x: reduceMotion ? 0 : 18 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: reduceMotion ? 1 : 0, x: reduceMotion ? 0 : -14 },
    transition: { duration: reduceMotion ? 0 : currentStep === 'session' ? 0.24 : 0.32, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
  };

  if (uiVersion === 'v2') {
    return (
      <V2AppLayout
        uiVersion={uiVersion}
        onSwitchUiVersion={setUiVersion}
        currentScreen={currentStep}
        onNavigateHome={navigateHome}
        onNavigateBack={currentStep === 'setup' ? navigateHome : currentStep === 'dashboard' ? navigateToSetup : undefined}
      >
        <AnimatePresence mode="wait" initial={false}>
          {currentStep === 'welcome' && (
            <motion.div key="welcome" className="w-full flex-1 flex flex-col" {...routeMotion}>
              <WelcomeLandingV2
                onContinue={navigateToSetup}
                hasReport={completedSummary !== null}
                onViewReport={() => setCurrentStep('dashboard')}
              />
            </motion.div>
          )}

          {currentStep === 'setup' && (
            <motion.div key="setup" className="w-full flex-1 flex flex-col" {...routeMotion}>
              <V2LobbyView
                questions={questions}
                selectedMode={selectedMode}
                onModeChange={setSelectedMode}
                scenarios={scenarios}
                selectedScenario={selectedScenario}
                onScenarioChange={setSelectedScenario}
                onStart={handleStartInterview}
                isMediaPipeReady={isMediaPipeReady}
                visionError={visionError}
                calibrateNeutral={calibrateNeutral}
                neutralCalibrated={neutralPose !== null}
                audioLevel={audioLevel}
                faceDetected={faceDetected}
                startVideoTracking={startTracking}
                stopVideoTracking={stopTracking}
                scenarioState={scenarioState}
                questionState={questionState}
                startError={startError}
                canStart={
                  scenarioState === 'ready' &&
                  questionState === 'ready' &&
                  scenarios.length > 0 &&
                  questions.length > 0 &&
                  connectionStatus === 'connected'
                }
                connectionStatus={connectionStatus}
                onReconnect={reconnect}
                activeSittingPosition={activeSittingPosition}
                applySittingPosition={applySittingPosition}
                activePreset={activePreset}
                setThresholdPreset={setThresholdPreset}
                thresholds={thresholds}
                resetNeutral={resetNeutral}
              />
            </motion.div>
          )}

          {currentStep === 'session' && (
            <motion.div key="session" className="w-full flex-1 flex flex-col" {...routeMotion}>
              <V2StudioRoom
                questions={questions}
                mode={selectedMode}
                scenario={selectedScenario}
                audioLevel={audioLevel}
                activeAlert={activeAlert}
                alertsEnabled={alertsEnabled}
                onAlertsEnabledChange={setAlertsEnabled}
                transcripts={transcripts}
                liveWpm={isConnected && isInSession ? liveWpm : null}
                currentPose={currentPose}
                faceDetected={faceDetected}
                landmarksReliable={landmarksReliable}
                trackingStatus={trackingStatus}
                trackingStatusMessage={trackingStatusMessage}
                visionReady={isMediaPipeReady}
                visionError={visionError}
                deviationSeconds={deviationSeconds}
                isWindowDeviated={isWindowDeviated}
                thresholds={thresholds}
                activePreset={activePreset}
                activeSittingPosition={activeSittingPosition}
                setThresholdPreset={setThresholdPreset}
                applySittingPosition={applySittingPosition}
                neutralCalibrated={neutralPose !== null}
                calibrateNeutral={calibrateNeutral}
                resetNeutral={resetNeutral}
                startVideoTracking={startTracking}
                stopVideoTracking={stopTracking}
                onFinish={handleFinishInterview}
                onReturnToSetup={handleReturnToSetup}
                connectionStatus={connectionStatus}
                isConnected={isConnected}
                connectionError={connectionError}
                reconnectAttempt={reconnectAttempt}
                sttErrorCount={sttErrorCount}
                lastSttError={lastSttError}
                onViewPartial={handleViewPartialReport}
                onReconnect={reconnect}
                onAiSpeakingChange={(speaking) => {
                  isAiSpeakingRef.current = speaking;
                  sendAiTurn(speaking);
                }}
              />
            </motion.div>
          )}

          {currentStep === 'report-loading' && (
            <motion.div key="report-loading" className="w-full flex-1 flex flex-col" {...routeMotion}>
              <ReportStatus
                state="loading"
                hasPartialData={transcripts.length > 0}
                onViewPartial={handleViewPartialReport}
                onReturn={handleReturnToSetup}
              />
            </motion.div>
          )}

          {currentStep === 'report-error' && (
            <motion.div key="report-error" className="w-full flex-1 flex flex-col" {...routeMotion}>
              <ReportStatus
                state="error"
                message={reportMessage}
                canRetry={isConnected && isInSession}
                hasPartialData={transcripts.length > 0}
                onRetry={handleRetryReport}
                onViewPartial={handleViewPartialReport}
                onReturn={handleReturnToSetup}
              />
            </motion.div>
          )}

          {currentStep === 'dashboard' && completedSummary && (
            <motion.div key="dashboard" className="w-full flex-1 flex flex-col" {...routeMotion}>
              <V2ExecutiveReport
                summary={completedSummary}
                hasVisionData={completedHasVisionData}
                onPracticeAgain={navigatePracticeAgain}
                onHome={navigateHome}
                onClearData={handleClearSessionData}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </V2AppLayout>
    );
  }

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <AnimatedParticleBackground variant={currentStep === 'session' ? 'session' : currentStep === 'dashboard' || currentStep.startsWith('report-') ? 'report' : 'lobby'} />
      <header className="app-topbar">
        <a className="brand-mark" href="#welcome" onClick={(event) => { event.preventDefault(); if (currentStep !== 'session') navigateHome(); }} aria-label="Smart Interview Coach, trang chủ"><span className="brand-icon"><Sparkles size={17} /></span><span>SMART<span className="brand-light"> INTERVIEW COACH</span></span></a>
        
        {/* HCI UI Version Switcher Pill */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-800/80 p-0.5 rounded-full border border-slate-700/60 text-xs">
            <button
              type="button"
              onClick={() => { setUiVersion('v1'); localStorage.setItem('interview_ui_version', 'v1'); }}
              className={`px-3 py-1 rounded-full font-medium transition-all ${uiVersion === 'v1' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
              title="Giao diện cũ (AI Classic Template)"
            >
              UI V1 (Gốc)
            </button>
            <button
              type="button"
              onClick={() => { setUiVersion('v2'); localStorage.setItem('interview_ui_version', 'v2'); }}
              className={`px-3 py-1 rounded-full font-medium transition-all ${(uiVersion as string) === 'v2' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
              title="Giao diện mới theo chuẩn HCI & Impeccable"
            >
              UI V2 (HCI Modern)
            </button>
          </div>
          <div className="topbar-meta hidden sm:flex"><span className="status-dot" /> PHÒNG LUYỆN PHỎNG VẤN AI</div>
        </div>
      </header>
      <main id="home" className="app-main flex-1">
        <AnimatePresence mode="wait" initial={false}>
          {currentStep === 'welcome' && <motion.div key="welcome" className="route-screen" {...routeMotion}>
            <WelcomeLanding onContinue={navigateToSetup} hasReport={completedSummary !== null} onViewReport={() => setCurrentStep('dashboard')} />
          </motion.div>}
          {currentStep === 'setup' && <motion.div key="setup" className="route-screen" {...routeMotion}>
            <SetupLobby
              questions={questions} selectedMode={selectedMode} onModeChange={setSelectedMode}
              scenarios={scenarios} selectedScenario={selectedScenario} onScenarioChange={setSelectedScenario}
              onStart={handleStartInterview} isMediaPipeReady={isMediaPipeReady} visionError={visionError} calibrateNeutral={calibrateNeutral}
              neutralCalibrated={neutralPose !== null} audioLevel={audioLevel} faceDetected={faceDetected}
              startVideoTracking={startTracking} stopVideoTracking={stopTracking} scenarioState={scenarioState}
              questionState={questionState} scenarioError={scenarioError} questionError={questionError}
              onRetryScenarios={() => setScenarioRetry((value) => value + 1)}
              onRetryQuestions={() => setQuestionRetry((value) => value + 1)} startError={startError}
              canStart={scenarioState === 'ready' && questionState === 'ready' && scenarios.length > 0 && questions.length > 0 && connectionStatus === 'connected'}
              connectionStatus={connectionStatus} onReconnect={reconnect}
              activeSittingPosition={activeSittingPosition} applySittingPosition={applySittingPosition}
              activePreset={activePreset} setThresholdPreset={setThresholdPreset}
              thresholds={thresholds} resetNeutral={resetNeutral}
            />
          </motion.div>}
          {currentStep === 'session' && <motion.div key="session" className="route-screen" {...routeMotion}>
            <LiveSession
              questions={questions} mode={selectedMode} scenario={selectedScenario} audioLevel={audioLevel}
              activeAlert={activeAlert} alertsEnabled={alertsEnabled} onAlertsEnabledChange={setAlertsEnabled}
              transcripts={transcripts} liveWpm={isConnected && isInSession ? liveWpm : null} currentPose={currentPose} faceDetected={faceDetected}
              landmarksReliable={landmarksReliable} trackingStatus={trackingStatus} trackingStatusMessage={trackingStatusMessage}
              visionReady={isMediaPipeReady} visionError={visionError}
              deviationSeconds={deviationSeconds} isWindowDeviated={isWindowDeviated} thresholds={thresholds}
              activePreset={activePreset} activeSittingPosition={activeSittingPosition}
              setThresholdPreset={setThresholdPreset} applySittingPosition={applySittingPosition}
              neutralCalibrated={neutralPose !== null} calibrateNeutral={calibrateNeutral}
              resetNeutral={resetNeutral} startVideoTracking={startTracking} stopVideoTracking={stopTracking}
              onFinish={handleFinishInterview} onReturnToSetup={handleReturnToSetup}
              connectionStatus={connectionStatus} isConnected={isConnected} connectionError={connectionError} onReconnect={reconnect}
            />
          </motion.div>}
          {currentStep === 'report-loading' && <motion.div key="report-loading" className="route-screen" {...routeMotion}><ReportStatus state="loading" onReturn={handleReturnToSetup} /></motion.div>}
          {currentStep === 'report-error' && <motion.div key="report-error" className="route-screen" {...routeMotion}><ReportStatus state="error" message={reportMessage} canRetry={isConnected && isInSession} onRetry={handleRetryReport} onReturn={handleReturnToSetup} /></motion.div>}
          {currentStep === 'dashboard' && completedSummary && <motion.div key="dashboard" className="route-screen" {...routeMotion}><Dashboard summary={completedSummary} hasVisionData={completedHasVisionData} onPracticeAgain={navigatePracticeAgain} onHome={navigateHome} /></motion.div>}
        </AnimatePresence>
      </main>
      {currentStep === 'setup' && <button
        type="button"
        className="screen-nav-arrow screen-nav-arrow--left"
        onClick={navigateHome}
        aria-label="Quay lại trang giới thiệu"
        title="Quay lại trang giới thiệu (←)"
      ><ArrowLeft size={22} aria-hidden="true" /></button>}
      <footer className="app-footer"><span>SMART INTERVIEW COACH</span><span>Webcam phân tích trên trình duyệt · Âm thanh gửi đến dịch vụ nhận dạng</span></footer>
    </div>
  );
}

export default App;








