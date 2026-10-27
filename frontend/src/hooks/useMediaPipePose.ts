import { useRef, useState, useCallback, useEffect } from 'react';
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';

interface VisionMetric {
  yaw: number;
  pitch: number;
  roll: number;
  is_deviated: boolean;
  face_detected: boolean;
  deviation_seconds: number;
}

export function useMediaPipePose(onMetric?: (m: VisionMetric) => void) {
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [currentPose, setCurrentPose] = useState({ yaw: 0, pitch: 0, roll: 0 });
  const [neutralPose, setNeutralPose] = useState<{ yaw: number; pitch: number; roll: number } | null>(null);
  const [deviationSeconds, setDeviationSeconds] = useState(0);

  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);

  // Sliding window parameters (matching config.py from vision zip)
  const WINDOW_SECONDS = 6.0;
  const DEVIATION_SECONDS = 5.0;
  const YAW_THRESHOLD = 25.0;
  const PITCH_THRESHOLD = 20.0;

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
    setNeutralPose({ ...currentPose });
  }, [currentPose]);

  const resetNeutral = useCallback(() => {
    setNeutralPose(null);
  }, []);

  const processVideoFrame = useCallback(
    (video: HTMLVideoElement) => {
      if (!landmarkerRef.current || video.readyState < 2) return;

      const now_s = performance.now() / 1000.0;
      const results = landmarkerRef.current.detectForVideo(video, performance.now());

      let detected = false;
      let rawYaw = 0;
      let rawPitch = 0;
      let rawRoll = 0;

      if (results.facialTransformationMatrixes && results.facialTransformationMatrixes.length > 0) {
        detected = true;
        const mat = results.facialTransformationMatrixes[0].data;
        // Extract Euler angles (in degrees) from rotation matrix
        // [r00, r01, r02, t0]
        // [r10, r11, r12, t1]
        // [r20, r21, r22, t2]
        const r00 = mat[0], r02 = mat[2];
        const r10 = mat[4], r11 = mat[5], r12 = mat[6];
        const r20 = mat[8], r21 = mat[9], r22 = mat[10];

        // Pitch: rotation around X
        const pitch = Math.atan2(r21, r22) * (180 / Math.PI);
        // Yaw: rotation around Y
        const yaw = Math.atan2(-r20, Math.sqrt(r21 * r21 + r22 * r22)) * (180 / Math.PI);
        // Roll: rotation around Z
        const roll = Math.atan2(r10, r00) * (180 / Math.PI);

        rawPitch = pitch;
        rawYaw = yaw;
        rawRoll = roll;
      } else if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        detected = true;
        // Fallback approximation using key landmarks: 1 (nose), 152 (chin), 33 (left eye), 263 (right eye)
        const lm = results.faceLandmarks[0];
        const nose = lm[1];
        const leftEye = lm[33];
        const rightEye = lm[263];
        const eyeCenter = { x: (leftEye.x + rightEye.x) / 2, y: (leftEye.y + rightEye.y) / 2 };
        const eyeDist = Math.abs(rightEye.x - leftEye.x);

        // Approximate Yaw from nose offset relative to eye center
        rawYaw = ((nose.x - eyeCenter.x) / (eyeDist || 0.1)) * 60;
        // Approximate Pitch from nose Y relative to eye Y
        rawPitch = ((nose.y - eyeCenter.y) - 0.08) * 120;
        rawRoll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);
      }

      setFaceDetected(detected);

      let adjustedYaw = rawYaw;
      let adjustedPitch = rawPitch;
      let adjustedRoll = rawRoll;

      if (neutralPose) {
        adjustedYaw -= neutralPose.yaw;
        adjustedPitch -= neutralPose.pitch;
        adjustedRoll -= neutralPose.roll;
      }

      setCurrentPose({ yaw: adjustedYaw, pitch: adjustedPitch, roll: adjustedRoll });

      // Check current deviation
      const isInstantDeviated =
        detected &&
        (Math.abs(adjustedYaw) >= YAW_THRESHOLD || Math.abs(adjustedPitch) >= PITCH_THRESHOLD);

      // Sliding window logic (Duy's exact algorithm)
      let currentDevSec = 0.0;
      if (detected) {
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

        const windowStart = now_s - WINDOW_SECONDS;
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
        windowHistoryRef.current = [];
        previousSampleTimeRef.current = null;
        previousDeviatedRef.current = false;
      }

      setDeviationSeconds(currentDevSec);
      const isDeviatedTriggered = currentDevSec >= DEVIATION_SECONDS;

      if (onMetric) {
        onMetric({
          yaw: adjustedYaw,
          pitch: adjustedPitch,
          roll: adjustedRoll,
          is_deviated: isDeviatedTriggered,
          face_detected: detected,
          deviation_seconds: currentDevSec,
        });
      }
    },
    [neutralPose, onMetric]
  );

  const startTracking = useCallback(
    (videoEl: HTMLVideoElement) => {
      videoElementRef.current = videoEl;

      const loop = () => {
        if (videoElementRef.current) {
          processVideoFrame(videoElementRef.current);
        }
        animFrameIdRef.current = requestAnimationFrame(loop);
      };

      animFrameIdRef.current = requestAnimationFrame(loop);
    },
    [processVideoFrame]
  );

  const stopTracking = useCallback(() => {
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
  }, []);

  return {
    isReady,
    loadError,
    faceDetected,
    currentPose,
    neutralPose,
    deviationSeconds,
    calibrateNeutral,
    resetNeutral,
    startTracking,
    stopTracking,
  };
}



