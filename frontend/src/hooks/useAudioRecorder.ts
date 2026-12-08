import { useRef, useState, useCallback, useEffect } from 'react';

export function useAudioRecorder(onPcmChunk?: (pcm: ArrayBuffer) => void) {
  const [isRecording, setIsRecording] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const onPcmChunkRef = useRef(onPcmChunk);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  onPcmChunkRef.current = onPcmChunk;

  const stopRecording = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
    setAudioLevel(0);
  }, []);

  const startRecording = useCallback(async () => {
    stopRecording();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000,
      });
      audioContextRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const actualSampleRate = audioCtx.sampleRate || 16000;
      const targetSampleRate = 16000;
      const source = audioCtx.createMediaStreamSource(stream);
      sourceRef.current = source;
      // 2048 buffer size gives ~128ms chunks at 16kHz
      const processor = audioCtx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);

        // Calculate volume / level for visualizer
        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]));
          sum += s * s;
        }
        const rms = Math.sqrt(sum / inputData.length);
        const level = Math.min(100, Math.round(rms * 400));
        setAudioLevel(level);

        let samplesForPcm: Float32Array = inputData;
        if (actualSampleRate !== targetSampleRate && inputData.length > 0) {
          const ratio = actualSampleRate / targetSampleRate;
          const outLen = Math.max(1, Math.floor(inputData.length / ratio));
          const resampled = new Float32Array(outLen);
          const lastIdx = inputData.length - 1;
          for (let i = 0; i < outLen; i++) {
            const pos = i * ratio;
            const left = Math.floor(pos);
            const right = left < lastIdx ? left + 1 : lastIdx;
            const frac = pos - left;
            resampled[i] = inputData[left] * (1 - frac) + inputData[right] * frac;
          }
          samplesForPcm = resampled;
        }

        const pcm16 = new Int16Array(samplesForPcm.length);
        for (let i = 0; i < samplesForPcm.length; i++) {
          const s = Math.max(-1, Math.min(1, samplesForPcm[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }

        if (onPcmChunkRef.current && pcm16.buffer) {
          onPcmChunkRef.current(pcm16.buffer);
        }
      };

      source.connect(processor);
      processor.connect(audioCtx.destination);
      setIsRecording(true);
    } catch (err) {
      console.error('Error starting audio recording:', err);
      throw err;
    }
  }, [stopRecording]);

  useEffect(() => {
    return () => {
      stopRecording();
    };
  }, [stopRecording]);

  return {
    isRecording,
    audioLevel,
    startRecording,
    stopRecording,
  };
}
