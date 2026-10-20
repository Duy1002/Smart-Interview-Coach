import React, { useState, useEffect, useCallback } from 'react';
import { Question, SessionMode, SessionSummary } from './types';
import { SetupLobby } from './components/SetupLobby';
import { LiveSession } from './components/LiveSession';
import { Dashboard } from './components/Dashboard';
import { useInterviewSession } from './hooks/useInterviewSession';
import { useAudioRecorder } from './hooks/useAudioRecorder';
import { useMediaPipePose } from './hooks/useMediaPipePose';

const FALLBACK_QUESTIONS: Question[] = [
  {
    id: 'q1',
    category: 'General',
    text: 'Bạn hãy giới thiệu ngắn gọn về bản thân và định hướng nghề nghiệp trong ngành Công nghệ Thông tin?',
    hint: 'Tập trung vào nền tảng học vấn, các dự án tiêu biểu và lý do chọn lĩnh vực này (1-2 phút).',
  },
  {
    id: 'q2',
    category: 'Technical',
    text: 'Hãy mô tả một thử thách kỹ thuật khó khăn nhất mà bạn từng gặp phải và cách bạn giải quyết nó?',
    hint: 'Áp dụng mô hình STAR (Situation, Task, Action, Result) để trả lời mạch lạc.',
  },
  {
    id: 'q3',
    category: 'Teamwork',
    text: 'Khi xảy ra bất đồng quan điểm kỹ thuật với thành viên khác trong nhóm, bạn thường xử lý như thế nào?',
    hint: 'Nhấn mạnh tinh thần lắng nghe, phân tích dựa trên dữ liệu/yêu cầu thực tế và hướng tới mục tiêu chung.',
  },
  {
    id: 'q4',
    category: 'Behavioral',
    text: 'Bạn làm thế nào để duy trì việc học hỏi và cập nhật kiến thức công nghệ mới liên tục?',
    hint: 'Nêu các nguồn tài liệu, các cộng đồng hoặc các side-project bạn thường tham gia.',
  },
  {
    id: 'q5',
    category: 'Closing',
    text: 'Bạn có câu hỏi nào dành cho người phỏng vấn hoặc văn hóa công ty chúng tôi không?',
    hint: 'Thể hiện sự quan tâm thực sự về môi trường làm việc, cơ hội phát triển hoặc công nghệ dự án.',
  },
];

export function App() {
  const [currentStep, setCurrentStep] = useState<'lobby' | 'session' | 'dashboard'>('lobby');
  const [selectedMode, setSelectedMode] = useState<SessionMode>('B');
  const [questions, setQuestions] = useState<Question[]>(FALLBACK_QUESTIONS);
  const [completedSummary, setCompletedSummary] = useState<SessionSummary | null>(null);

  // Fetch questions from Backend REST API
  useEffect(() => {
    fetch('http://localhost:8000/api/questions')
      .then((res) => res.json())
      .then((data) => {
        if (data.questions && data.questions.length > 0) {
          setQuestions(data.questions);
        }
      })
      .catch(() => {
        console.log('Using fallback local question bank');
      });
  }, []);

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
