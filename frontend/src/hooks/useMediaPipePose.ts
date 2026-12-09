import { useRef, useState, useCallback, useEffect } from 'react';
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';

export interface VisionMetric {
  yaw: number;
  pitch: number;
  roll: number;
  is_deviated: boolean;
  is_window_deviated?: boolean;
  face_detected: boolean;
  landmarks_reliable: boolean;
  tracking_status: 'ok' | 'no_face' | 'poor_lighting' | 'unreliable';
  status_message?: string | null;
  deviation_seconds: number;
  preset: ThresholdPreset;
  thresholds: { yaw: number; pitch: number };
}

export interface PoseThresholds {
  yawThreshold: number; // default 25.0
  pitchThreshold: number; // default 20.0
  windowSeconds: number; // default 6.0
  deviationTriggerSeconds: number; // default 5.0
}

export type ThresholdPreset = 'standard' | 'strict' | 'relaxed' | 'custom';
export type SittingPosition = 'center' | 'angled' | 'low_camera' | 'custom';

export const THRESHOLD_PRESETS: Record<'standard' | 'strict' | 'relaxed', { name: string; description: string; yaw: number; pitch: number; window: number; trigger: number }> = {
  standard: { name: 'Tiêu chuẩn', description: 'Yaw 25°, Pitch 20° (Window 6s/5s)', yaw: 25.0, pitch: 20.0, window: 6.0, trigger: 5.0 },
  strict: { name: 'Nghiêm ngặt', description: 'Yaw 18°, Pitch 15° (Window 6s/5s)', yaw: 18.0, pitch: 15.0, window: 6.0, trigger: 5.0 },
  relaxed: { name: 'Linh hoạt', description: 'Yaw 30°, Pitch 25° (Window 6s/5s)', yaw: 30.0, pitch: 25.0, window: 6.0, trigger: 5.0 },
};

export const SITTING_POSITION_PRESETS: Record<'center' | 'angled' | 'low_camera', { name: string; description: string; offset: { yaw: number; pitch: number; roll: number } }> = {
  center: {
    name: '1. Chính diện chuẩn',
    description: 'Ngồi thẳng đối diện webcam ở cự ly chuẩn (~50-60cm)',
    offset: { yaw: 0.0, pitch: 0.0, roll: 0.0 },
  },
  angled: {
    name: '2. Màn hình lệch góc',
    description: 'Laptop hoặc webcam đặt chếch một bên (lệch ~18°)',
    offset: { yaw: -18.0, pitch: 0.0, roll: 0.0 },
  },
  low_camera: {
    name: '3. Camera thấp / Tựa lưng',
    description: 'Camera hất lên từ bàn hoặc tựa lưng ngửa nhẹ (~-12° pitch)',
    offset: { yaw: 0.0, pitch: -12.0, roll: 0.0 },
  },
};

export function useMediaPipePose(onMetric?: (m: VisionMetric) => void) {
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [landmarksReliable, setLandmarksReliable] = useState(false);
  const [trackingStatus, setTrackingStatus] = useState<'ok' | 'no_face' | 'poor_lighting' | 'unreliable'>('no_face');
  const [trackingStatusMessage, setTrackingStatusMessage] = useState<string | null>('Tạm thời không đo được (Chưa thấy khuôn mặt)');
  const [brightness, setBrightness] = useState<number>(128);
  const [currentPose, setCurrentPose] = useState({ yaw: 0, pitch: 0, roll: 0 });
  const [neutralPose, setNeutralPose] = useState<{ yaw: number; pitch: number; roll: number } | null>(null);
  const [deviationSeconds, setDeviationSeconds] = useState(0);
  const [isWindowDeviated, setIsWindowDeviated] = useState(false);

  // Configurable reference thresholds & presets
  const [thresholds, setThresholdsState] = useState<PoseThresholds>({
    yawThreshold: 25.0,
    pitchThreshold: 20.0,
    windowSeconds: 6.0,
    deviationTriggerSeconds: 5.0,
  });
  const [activePreset, setActivePreset] = useState<ThresholdPreset>('standard');
  const [activeSittingPosition, setActiveSittingPosition] = useState<SittingPosition>('center');

  const rawPoseRef = useRef({ yaw: 0, pitch: 0, roll: 0 });
  const neutralPoseRef = useRef<{ yaw: number; pitch: number; roll: number } | null>(neutralPose);
  const thresholdsRef = useRef<PoseThresholds>(thresholds);
  const activePresetRef = useRef<ThresholdPreset>(activePreset);
  const onMetricRef = useRef(onMetric);
  neutralPoseRef.current = neutralPose;
  thresholdsRef.current = thresholds;
  activePresetRef.current = activePreset;
  onMetricRef.current = onMetric;
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastDetectTimeRef = useRef<number>(0);
  const lastVideoTimestampMsRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastBrightnessRef = useRef<number>(128);
  const lastDevSecRef = useRef<number>(-1);

  // Window history: array of [startTime, endTime, wasDeviated]
  const windowHistoryRef = useRef<Array<[number, number, boolean]>>([]);
  const previousSampleTimeRef = useRef<number | null>(null);
  const previousDeviatedRef = useRef(false);

  // Initialize MediaPipe FaceLandmarker
  useEffect(() => {
    let active = true;

    async function initMediaPipe() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );
        if (!active) return;

        const landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU',
          },
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: true,
          runningMode: 'VIDEO',
          numFaces: 1,
        });

        if (!active) return;
        landmarkerRef.current = landmarker;
        setIsReady(true);
        setLoadError(null);
      } catch (err) {
        console.warn('Failed to load FaceLandmarker GPU delegate, retrying with CPU...', err);
        try {
          const vision = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
          );
          const landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
              delegate: 'CPU',
            },
            outputFaceBlendshapes: false,
            outputFacialTransformationMatrixes: true,
            runningMode: 'VIDEO',
            numFaces: 1,
          });
          if (!active) return;
          landmarkerRef.current = landmarker;
          setIsReady(true);
          setLoadError(null);
        } catch (e) {
          console.error('Failed to initialize FaceLandmarker completely:', e);
          setLoadError('Không tải được mô hình phân tích khuôn mặt. Phiên vẫn có thể chạy, nhưng chỉ số hướng mặt sẽ không khả dụng.');
        }
      }
    }

    initMediaPipe();

    return () => {
      active = false;
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
      }
    };
  }, []);

  const calibrateNeutral = useCallback(() => {
    const nextNeutral = { ...rawPoseRef.current };
    setActiveSittingPosition('custom');
    neutralPoseRef.current = nextNeutral;
    setNeutralPose(nextNeutral);
    setCurrentPose({ yaw: 0, pitch: 0, roll: 0 });
  }, []);

  const resetNeutral = useCallback(() => {
    setActiveSittingPosition('center');
    neutralPoseRef.current = null;
    setNeutralPose(null);
    setCurrentPose({ ...rawPoseRef.current });
  }, []);

  const applySittingPosition = useCallback((pos: 'center' | 'angled' | 'low_camera') => {
    setActiveSittingPosition(pos);
    const preset = SITTING_POSITION_PRESETS[pos];
    if (preset) {
      const nextNeutral = { ...preset.offset };
      neutralPoseRef.current = nextNeutral;
      setNeutralPose(nextNeutral);
      setCurrentPose({
        yaw: rawPoseRef.current.yaw - nextNeutral.yaw,
        pitch: rawPoseRef.current.pitch - nextNeutral.pitch,
        roll: rawPoseRef.current.roll - nextNeutral.roll,
      });
    }
  }, []);

  const setThresholdPreset = useCallback((preset: 'standard' | 'strict' | 'relaxed') => {
    setActivePreset(preset);
    activePresetRef.current = preset;
    const conf = THRESHOLD_PRESETS[preset];
    if (conf) {
      const nextThresholds = {
        yawThreshold: conf.yaw,
        pitchThreshold: conf.pitch,
        windowSeconds: conf.window,
        deviationTriggerSeconds: conf.trigger,
      };
      thresholdsRef.current = nextThresholds;
      setThresholdsState(nextThresholds);
    }
  }, []);

  const setThresholds = useCallback((custom: Partial<PoseThresholds>) => {
    setActivePreset('custom');
    activePresetRef.current = 'custom';
    setThresholdsState((prev) => {
      const next = { ...prev, ...custom };
      thresholdsRef.current = next;
      return next;
    });
  }, []);

  const processVideoFrame = useCallback(
    (video: HTMLVideoElement) => {
      if (!landmarkerRef.current || video.readyState < 2) return;

      const nowMs = performance.now();
      if (nowMs - lastDetectTimeRef.current < 66) return;
      if (video.currentTime === lastVideoTimeRef.current) return;
      lastDetectTimeRef.current = nowMs;
      lastVideoTimeRef.current = video.currentTime;

      const now_s = nowMs / 1000.0;

      // 1. Lighting quality gate (sampling frame luminance)
      let avgLuminance = 128;
      let isLightingAdequate = true;
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        try {
          if (!canvasRef.current) {
            canvasRef.current = document.createElement('canvas');
            canvasRef.current.width = 48;
            canvasRef.current.height = 36;
          }
          const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, 48, 36);
            const imgData = ctx.getImageData(0, 0, 48, 36).data;
            let totalLum = 0;
            const count = imgData.length / 4;
            for (let i = 0; i < imgData.length; i += 4) {
              totalLum += 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
            }
            avgLuminance = totalLum / count;
            const roundedLum = Math.round(avgLuminance);
            if (Math.abs(roundedLum - lastBrightnessRef.current) >= 3) {
              lastBrightnessRef.current = roundedLum;
              setBrightness(roundedLum);
            }
            // Poor lighting threshold: < 30 (underexposed/dark) or > 245 (overexposed/glare)
            if (avgLuminance < 30 || avgLuminance > 245) {
              isLightingAdequate = false;
            }
          }
        } catch {
          // If canvas read is restricted, proceed with default
        }
      }

      // 2. Face & landmark detection (strictly monotonic timestamp + fault guard)
      const detectTsMs = Math.max(Math.round(nowMs), lastVideoTimestampMsRef.current + 1);
      lastVideoTimestampMsRef.current = detectTsMs;
      let results;
      try {
        results = landmarkerRef.current.detectForVideo(video, detectTsMs);
      } catch {
        return;
      }

      let detected = false;
      let isReliable = false;
      let status: 'ok' | 'no_face' | 'poor_lighting' | 'unreliable' = 'no_face';
      let message: string | null = 'Tạm thời không đo được (Chưa phát hiện khuôn mặt)';
      let rawYaw = 0;
      let rawPitch = 0;
      let rawRoll = 0;

      const hasMatrix = Boolean(results.facialTransformationMatrixes && results.facialTransformationMatrixes.length > 0);
      const hasLandmarks = Boolean(results.faceLandmarks && results.faceLandmarks.length > 0);

      if (!hasLandmarks) {
        detected = false;
        isReliable = false;
        status = 'no_face';
        message = 'Tạm thời không đo được: Chưa phát hiện khuôn mặt';
      } else {
        detected = true;
        const lm = results.faceLandmarks[0];
        const nose = lm[1];
        const chin = lm[152];
        const leftEye = lm[33];
        const rightEye = lm[263];

        const hasValidCoords = Boolean(
          nose && chin && leftEye && rightEye &&
          !isNaN(nose.x) && !isNaN(nose.y) &&
          !isNaN(chin.x) && !isNaN(chin.y)
        );

        if (!hasValidCoords) {
          isReliable = false;
          status = 'unreliable';
          message = 'Tạm thời không đo được: Dữ liệu khuôn mặt chưa đủ tin cậy';
        } else if (!isLightingAdequate) {
          isReliable = false;
          status = 'poor_lighting';
          message = avgLuminance < 30
            ? 'Tạm thời không đo được: Ánh sáng quá tối'
            : 'Tạm thời không đo được: Ánh sáng quá chói';
        } else {
          // Check face size / scale and boundary clipping
          const eyeDist = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y);
          const faceHeight = Math.hypot(chin.x - nose.x, chin.y - nose.y);
          const isTooFar = eyeDist < 0.08 || faceHeight < 0.08;
          const isTooClose = eyeDist > 0.45;
          const isEdgeClipped = nose.x < 0.03 || nose.x > 0.97 || nose.y < 0.03 || nose.y > 0.97;

          if (isTooFar || isTooClose || isEdgeClipped) {
            isReliable = false;
            status = 'unreliable';
            message = isTooFar
              ? 'Tạm thời không đo được: Khuôn mặt ở hơi xa camera (vui lòng ngồi lại gần hơn)'
              : isTooClose
              ? 'Tạm thời không đo được: Khuôn mặt quá gần camera'
              : 'Tạm thời không đo được: Khuôn mặt bị khuất mép hình';
          } else {
            // Landmarks are reliable and lighting is adequate
            isReliable = true;
            status = 'ok';
            message = null;

            if (hasMatrix) {
              const mat = results.facialTransformationMatrixes[0].data;
              const r00 = mat[0], r02 = mat[2];
              const r10 = mat[4], r11 = mat[5], r12 = mat[6];
              const r20 = mat[8], r21 = mat[9], r22 = mat[10];

              rawPitch = Math.atan2(r21, r22) * (180 / Math.PI);
              rawYaw = Math.atan2(-r20, Math.sqrt(r21 * r21 + r22 * r22)) * (180 / Math.PI);
              rawRoll = Math.atan2(r10, r00) * (180 / Math.PI);
            } else {
              const eyeCenter = { x: (leftEye.x + rightEye.x) / 2, y: (leftEye.y + rightEye.y) / 2 };
              rawYaw = ((nose.x - eyeCenter.x) / (eyeDist || 0.1)) * 60;
              rawPitch = ((nose.y - eyeCenter.y) - 0.08) * 120;
              rawRoll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);
            }
          }
        }
      }

      setFaceDetected(isReliable);
      setLandmarksReliable(isReliable);
      setTrackingStatus(status);
      setTrackingStatusMessage(message);

      // 3. Pose Inference & Deviation Gating
      let adjustedYaw = 0;
      let adjustedPitch = 0;
      let adjustedRoll = 0;
      let isInstantDeviated = false;
      let currentDevSec = 0.0;

      // GATE: Only infer pose angles & calculate deviation when landmarks are RELIABLE
      const activeNeutral = neutralPoseRef.current;
      const activeThresholds = thresholdsRef.current;
      const currentPreset = activePresetRef.current;
      if (isReliable) {
        rawPoseRef.current = { yaw: rawYaw, pitch: rawPitch, roll: rawRoll };
        adjustedYaw = rawYaw;
        adjustedPitch = rawPitch;
        adjustedRoll = rawRoll;

        if (activeNeutral) {
          adjustedYaw -= activeNeutral.yaw;
          adjustedPitch -= activeNeutral.pitch;
          adjustedRoll -= activeNeutral.roll;
        }

        setCurrentPose({ yaw: adjustedYaw, pitch: adjustedPitch, roll: adjustedRoll });

        const windowDuration = activeThresholds.windowSeconds;
        isInstantDeviated =
          Math.abs(adjustedYaw) >= activeThresholds.yawThreshold || Math.abs(adjustedPitch) >= activeThresholds.pitchThreshold;

        if (previousSampleTimeRef.current !== null) {
          const dt = now_s - previousSampleTimeRef.current;
          if (dt > 0 && dt <= 0.25) {
            windowHistoryRef.current.push([previousSampleTimeRef.current, now_s, previousDeviatedRef.current]);
          } else {
            windowHistoryRef.current = [];
          }
        }
        previousSampleTimeRef.current = now_s;
        previousDeviatedRef.current = isInstantDeviated;

        const windowStart = now_s - windowDuration;
        while (windowHistoryRef.current.length > 0 && windowHistoryRef.current[0][1] <= windowStart) {
          windowHistoryRef.current.shift();
        }

        for (const [start, end, wasDev] of windowHistoryRef.current) {
          if (wasDev) {
            const overlapStart = Math.max(start, windowStart);
            const overlapEnd = Math.min(end, now_s);
            currentDevSec += Math.max(0, overlapEnd - overlapStart);
          }
        }
      } else {
        // When gated (unreliable / poor lighting / no face), reset deviation tracking and hold neutral pose
        windowHistoryRef.current = [];
        previousSampleTimeRef.current = null;
        previousDeviatedRef.current = false;
        currentDevSec = 0.0;
        setCurrentPose({ yaw: 0, pitch: 0, roll: 0 });
      }

      const roundedDevSec = Math.round(currentDevSec * 10) / 10;
      if (roundedDevSec !== lastDevSecRef.current) {
        lastDevSecRef.current = roundedDevSec;
        setDeviationSeconds(currentDevSec);
      }
      const isDeviatedTriggered = isReliable && currentDevSec >= activeThresholds.deviationTriggerSeconds;
      setIsWindowDeviated(isDeviatedTriggered);

      if (onMetricRef.current) {
        onMetricRef.current({
          yaw: adjustedYaw,
          pitch: adjustedPitch,
          roll: adjustedRoll,
          is_deviated: isInstantDeviated,
          is_window_deviated: isDeviatedTriggered,
          face_detected: isReliable,
          landmarks_reliable: isReliable,
          tracking_status: status,
          status_message: message,
          deviation_seconds: currentDevSec,
          preset: currentPreset,
          thresholds: { yaw: activeThresholds.yawThreshold, pitch: activeThresholds.pitchThreshold },
        });
      }
    },
    []
  );

  const startTracking = useCallback(
    (videoEl: HTMLVideoElement) => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
      lastVideoTimeRef.current = -1;
      videoElementRef.current = videoEl;

      const loop = () => {
        const currentVideo = videoElementRef.current;
        if (!currentVideo) return;
        animFrameIdRef.current = requestAnimationFrame(loop);
        processVideoFrame(currentVideo);
      };

      animFrameIdRef.current = requestAnimationFrame(loop);
    },
    [processVideoFrame]
  );

  const stopTracking = useCallback(() => {
    videoElementRef.current = null;
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
  }, []);

  return {
    isReady,
    loadError,
    faceDetected: landmarksReliable,
    landmarksReliable,
    trackingStatus,
    trackingStatusMessage,
    brightness,
    currentPose,
    neutralPose,
    deviationSeconds,
    isWindowDeviated,
    thresholds,
    activePreset,
    activeSittingPosition,
    calibrateNeutral,
    resetNeutral,
    applySittingPosition,
    setThresholds,
    setThresholdPreset,
    startTracking,
    stopTracking,
  };
}
