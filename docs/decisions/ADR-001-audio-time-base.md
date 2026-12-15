# ADR-001: Anchor speech time to received PCM samples

- Status: ACCEPTED (implementation scope authorized by user)
- Date: 2026-11-25
- Authority: TASK-04 records user approval on 2026-11-24; current user instruction authorizes completing Phase 2. No separate owner acceptance, merge or deployment is claimed.

## Context and constraints

Subtracting server start time from client epoch time mixes clocks and can collapse
speech spans. Browser useAudioRecorder emits every PCM callback, including silence.
Token revisions, final counting and segment ownership must remain unchanged.

## Decision

Use `offset + cumulative_samples / sample_rate`, with offset set once to
`max(0, first_server_receive_elapsed - first_chunk_duration)`. Count only valid
complete mono PCM16 samples. Client epoch timestamp is diagnostic only.

Vision occurrence, processing and dispatch remain on server session time.
Do not insert delivery gaps into the speech timeline. Record AUDIO_GAP when
additional server/audio drift exceeds audio_gap_threshold_sec (default 1 s),
then remember reported drift to avoid logging the same gap on every chunk.

## Alternatives considered

Client epoch time requires synchronization. Inserting server receipt gaps into
speech spans fabricates durations and distorts token ownership. Neither is used.
First-chunk receipt latency remains an unavoidable offset uncertainty.

## Consequences, migration and rollback

Speech and vision share a session-relative origin but can diverge after gaps.
Consumers must not interpret processing/receipt time as speech occurrence.
Historical N36/N37 measurements require rerun before comparison; no recorded
evidence is replaced here. No persisted migration is needed. Roll back only
these task changes, preserving pre-existing edits. Push/merge/deploy remain out
of scope.

## Evidence and verification

backend/tests/test_phase2_metrics.py covers synthetic in-process WebSockets,
client skew -5/0/+5 s, unchanged spans and WPM, gap reporting without inserted
audio, finals during drain, and timeout partial summaries. Existing incremental
STT, rolling WPM and N16/N18 tests pass locally. No real two-device, microphone,
STT/LLM or browser integration was performed.
