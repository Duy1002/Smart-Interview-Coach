import React, { useState, useEffect, useCallback } from 'react';
import { Question, ScenarioSummary, SessionMode, SessionSummary } from './types';
import { SetupLobby } from './components/SetupLobby';
import { LiveSession } from './components/LiveSession';
import { Dashboard } from './components/Dashboard';
import { useInterviewSession } from './hooks/useInterviewSession';
import { useAudioRecorder } from './hooks/useAudioRecorder';
import { useMediaPipePose } from './hooks/useMediaPipePose';

const FALLBACK_QUESTIONS: Question[] = [
  {
    id: 'ai_q1',
    category: 'General / Introduction',
    topic: 'Giới thiệu bản thân & Định hướng AI',
    text: 'Bạn hãy giới thiệu ngắn gọn về bản thân, các dự án AI/ML tiêu biểu bạn từng thực hiện và lý do bạn muốn ứng tuyển vị trí AI Intern?',
    hint: 'Nêu ngắn gọn nền tảng toán/lập trình (Python, PyTorch), 1-2 dự án nổi bật và hướng nghiên cứu quan tâm (CV, NLP, LLM, RecSys).',
  },
  {
    id: 'ai_q2',
    category: 'Core ML / Model Training',
    topic: 'Overfitting & Underfitting',
    text: 'Trong Machine Learning, bạn hiểu thế nào là hiện tượng Overfitting và Underfitting? Khi mô hình của bạn bị Overfitting trên tập Train nhưng kết quả kém trên tập Validation, bạn sẽ áp dụng những kỹ thuật nào để khắc phục?',
    hint: 'Nêu bản chất Overfitting (High Variance), Underfitting (High Bias). Giải pháp: Regularization, Dropout, Data Augmentation, Early Stopping...',
  },
  {
    id: 'ai_q3',
    category: 'Core ML / Model Diagnostics',
    topic: 'Bias-Variance Tradeoff',
    text: 'Bạn hãy giải thích khái niệm Đánh đổi Giữa Độ lệch và Phương sai (Bias-Variance Tradeoff). Mối quan hệ giữa chúng ảnh hưởng như thế nào đến khả năng tổng quát hóa (generalization) của một mô hình học máy?',
    hint: 'Bias: sai số mô hình đơn giản. Variance: nhạy cảm với dữ liệu huấn luyện. Điểm cân bằng tối ưu hóa Total Expected Error.',
  },
];

export function App() {
  const [currentStep, setCurrentStep] = useState<'lobby' | 'session' | 'dashboard'>('lobby');
  const [selectedMode, setSelectedMode] = useState<SessionMode>('B');
  const [selectedScenario, setSelectedScenario] = useState<string>('ai_intern');
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [questions, setQuestions] = useState<Question[]>(FALLBACK_QUESTIONS);
  const [completedSummary, setCompletedSummary] = useState<SessionSummary | null>(null);

  // Fetch available scenarios from Backend REST API
  useEffect(() => {
    fetch('http://localhost:8000/api/scenarios')
      .then((res) => res.json())
      .then((data) => {
        if (data.scenarios && data.scenarios.length > 0) {
          setScenarios(data.scenarios);
        }
      })
      .catch(() => {
        console.log('Using default scenarios');
      });
  }, []);

  // Fetch questions whenever scenario changes
  useEffect(() => {
    fetch(`http://localhost:8000/api/questions?scenario=${selectedScenario}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.questions && data.questions.length > 0) {
          setQuestions(data.questions);
        }
      })
      .catch(() => {
        console.log('Using fallback local question bank');
      });
  }, [selectedScenario]);

  // 1. WebSocket Interview Session
  const {
    isInSession,
    activeAlert,
    transcripts,
    sessionSummary,
    startSession,
    sendAudioChunk,
    sendVisionMetric,
    stopSession,
  } = useInterviewSession({
    onSummaryReceived: (summary) => {
      setCompletedSummary(summary);
      setCurrentStep('dashboard');
    },
  });

  // 2. Audio Recorder
  const handlePcmChunk = useCallback(
    (pcm: ArrayBuffer) => {
      if (currentStep === 'session') {
        sendAudioChunk(pcm);
      }
    },
    [currentStep, sendAudioChunk]
  );

  const { isRecording, audioLevel, startRecording, stopRecording } = useAudioRecorder(handlePcmChunk);

  // 3. Vision MediaPipe Tracking
  const handleVisionMetric = useCallback(
    (metric: { yaw: number; pitch: number; is_deviated: boolean; face_detected: boolean }) => {
      if (currentStep === 'session') {
        sendVisionMetric(metric);
      }
    },
    [currentStep, sendVisionMetric]
  );

  const {
    isReady: isMediaPipeReady,
    faceDetected,
    currentPose,
    neutralPose,
    deviationSeconds,
    calibrateNeutral,
    resetNeutral,
    startTracking,
    stopTracking,
  } = useMediaPipePose(handleVisionMetric);

  // Start interview session handler
  const handleStartInterview = async () => {
    try {
      await startRecording();
      startSession(selectedMode);
      setCurrentStep('session');
    } catch (err) {
      alert('Vui lòng cấp quyền truy cập Micro và Webcam để bắt đầu!');
    }
  };

  // Stop interview session handler
  const handleFinishInterview = () => {
    stopRecording();
    stopTracking();
    stopSession();
  };

  // Reset to practice a new session
  const handleResetSession = () => {
    setCompletedSummary(null);
    setCurrentStep('lobby');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      <main className="flex-1 py-4">
        {currentStep === 'lobby' && (
          <SetupLobby
            questions={questions}
            selectedMode={selectedMode}
            onModeChange={setSelectedMode}
            scenarios={scenarios}
            selectedScenario={selectedScenario}
            onScenarioChange={setSelectedScenario}
            onStart={handleStartInterview}
            isMediaPipeReady={isMediaPipeReady}
            calibrateNeutral={calibrateNeutral}
            neutralCalibrated={neutralPose !== null}
            audioLevel={audioLevel}
          />
        )}

        {currentStep === 'session' && (
          <LiveSession
            questions={questions}
            mode={selectedMode}
            scenario={selectedScenario}
            audioLevel={audioLevel}
            activeAlert={activeAlert}
            transcripts={transcripts}
            currentPose={currentPose}
            faceDetected={faceDetected}
            deviationSeconds={deviationSeconds}
            neutralCalibrated={neutralPose !== null}
            calibrateNeutral={calibrateNeutral}
            resetNeutral={resetNeutral}
            startVideoTracking={startTracking}
            stopVideoTracking={stopTracking}
            onFinish={handleFinishInterview}
          />
        )}

        {currentStep === 'dashboard' && completedSummary && (
          <Dashboard summary={completedSummary} onReset={handleResetSession} />
        )}
      </main>

      {/* Footer */}
      <footer className="py-4 border-t border-slate-900 text-center text-xs text-slate-500">
        Smart Interview Coach • BTL Tương tác người - máy • Nhóm 11
      </footer>
    </div>
  );
}

export default App;
