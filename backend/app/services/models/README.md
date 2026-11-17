# Silero VAD

`silero_vad.onnx` copied from VoiceAgent's bundled model, originally obtained from
https://github.com/snakers4/silero-vad/blob/master/src/silero_vad/data/silero_vad.onnx
under the MIT license (Silero Team). See `silero-LICENSE`.

Used locally at 16 kHz; recurrent state is separate per WebSocket connection.
Shared ONNX session uses one intra/inter-op CPU thread. Failure to load is
reported as VAD_UNAVAILABLE, rather than silently using energy-only detection.
