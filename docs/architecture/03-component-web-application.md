# Level 3 — Component — MALI OPD Web Application

> **Diagram type**: Component
> **Scope**: The internal components of the Web Application that deliver consultation workflows, browser audio processing, API access, and evaluation tooling.
> **Audience**: Frontend developers, AI/audio engineers, and technical reviewers.

## Overview

The MALI OPD Web Application is a Next.js client-heavy application. Its consultation UI reads and updates a Zustand store, which coordinates patient/session operations and selects one of four recording paths: browser Web Speech, Whisper chunking, hybrid Web Speech plus Whisper, or Silero VAD-assisted Whisper.

The VAD-assisted path runs entirely in the browser until a detected speech segment is ready for transcription. The `@mali-opd/vad` workspace package captures microphone frames through the Web Audio API, resamples them to 16 kHz, runs Silero VAD through ONNX Runtime Web, and emits speech segments. The web adapter converts those samples to mono PCM16 WAV and uploads only the detected segment to the authenticated API transcription route.

The same web container also provides the evaluation dashboard. It sends dry-run, fixture replay, scoring, and LLM-judge requests to the API but does not implement the evaluation logic itself.

## Diagram

```mermaid
C4Component
    title Component diagram for MALI OPD Web Application

    Person(doctor, "Doctor", "Conducts consultations and reviews or edits AI-assisted clinical outputs.")
    Container(api, "API Application", "Bun, Hono, TypeScript", "Provides authenticated clinical APIs, transcription, AI orchestration, and evaluation routes.")
    System_Ext(browser_speech, "Browser Speech Services", "Provides browser-native interim or final speech recognition when configured.")

    Container_Boundary(web, "Web Application") {
        Component(ui, "Consultation UI", "Next.js 16, React 19, shadcn/ui, Lexical", "Renders patient, consultation, evidence, differential, Knowledge Base, note, and recording interfaces.")
        Component(state, "Consultation State", "Zustand 5, TypeScript merge helpers", "Owns the active session, transcript, clinical state, recording status, and merge rules for API responses.")
        Component(recording, "Speech Capture Controller", "MediaRecorder, Web Speech API, Web Audio API", "Selects Web Speech, Whisper, hybrid, or VAD-assisted recording and coordinates transcript callbacks.")
        Component(vad, "Silero VAD Engine", "@mali-opd/vad, Silero ONNX, ONNX Runtime Web, AudioWorklet", "Runs local voice activity inference, frame segmentation, resampling, and speech start/end detection.")
        Component(audio, "Audio Encoding and Upload Adapter", "TypeScript, PCM16 WAV, FormData, Fetch API", "Converts recorded or VAD-emitted audio to 16 kHz mono WAV and uploads it for transcription.")
        Component(api_client, "API and Auth Client", "Fetch API, Better Auth client, TypeScript", "Sends cookie-authenticated clinical and evaluation requests and returns typed responses.")
        Component(eval_ui, "Evaluation Dashboard", "Next.js, React, custom SVG pipeline UI", "Runs dry steps and fixture suites and displays deterministic scores, Knowledge Base snapshots, and LLM-judge results.")
    }

    Rel(doctor, ui, "Records consultations and reviews clinical assistance through")
    Rel(ui, state, "Submits consultation commands and edits to", "React event handlers")
    Rel(state, ui, "Publishes session, clinical, and recording state to", "Zustand subscriptions")
    Rel(state, recording, "Starts and stops the configured speech-capture mode through", "In-process TypeScript calls")
    Rel(browser_speech, recording, "Provides interim or final recognition text to", "Web Speech API")
    Rel(recording, vad, "Streams microphone frames for local speech segmentation to", "Web Audio API / Float32Array")
    Rel(vad, audio, "Emits detected 16 kHz speech segments to", "Float32Array callback")
    Rel(recording, audio, "Provides MediaRecorder chunks for non-VAD Whisper modes to", "WebM/Opus Blob")
    Rel(audio, api, "Uploads WAV speech segments for transcription to", "HTTPS multipart/form-data with cookies")
    Rel(api, audio, "Returns transcript text to", "HTTPS/JSON")
    Rel(audio, state, "Delivers final transcript text for session processing to", "In-process callback")
    Rel(state, api_client, "Requests patient, session, transcript, chat, SOAP, and note operations through", "In-process Promise calls")
    Rel(eval_ui, api_client, "Requests dry runs, fixture replay, scores, and LLM judging through", "In-process Promise calls")
    Rel(api_client, api, "Sends authenticated clinical and evaluation requests to", "HTTPS/JSON with cookies")
    Rel(api, api_client, "Returns typed clinical and evaluation responses to", "HTTPS/JSON")
    Rel(api_client, state, "Supplies restored or updated session state to", "In-process Promise results")
```

## Legend

- **Person**: the doctor using the web application.
- **Component**: a logical grouping of code inside the Web Application container.
- **Container**: the separately deployable API application outside this component boundary.
- **External system**: a browser platform capability outside the repository's implementation boundary.
- **AI** means artificial intelligence; **UI** means user interface; **VAD** means voice activity detection; **ONNX** means Open Neural Network Exchange; **WASM** means WebAssembly; **PCM16** means 16-bit pulse-code modulation; **WAV** means Waveform Audio File Format; **LLM** means large language model; **STT** means speech-to-text; **SOAP** means Subjective, Objective, Assessment, Plan; **OPD** means outpatient department; **API** means application programming interface; **HTTPS** means HTTP Secure; **JSON** means JavaScript Object Notation.
- No custom colors, icons, dashed relationships, or special border semantics are used.

## Elements

| Element | Type | Technology | Responsibility |
|---|---|---|---|
| Doctor | Person | Browser user | Captures consultation input and reviews or edits the resulting clinical assistance. |
| Consultation UI | Component | Next.js 16, React 19, shadcn/ui, Lexical | Renders patient, consultation, transcript, evidence, Knowledge Base, notes, and recording surfaces. |
| Consultation State | Component | Zustand 5, TypeScript merge helpers | Coordinates active-session state, recording lifecycle, transcript processing, and merged clinical outputs. |
| Speech Capture Controller | Component | MediaRecorder, Web Speech API, Web Audio API | Selects and controls Web Speech, Whisper, hybrid, and VAD-assisted recording modes. |
| Silero VAD Engine | Component | `@mali-opd/vad`, Silero legacy/V5 ONNX models, ONNX Runtime Web, AudioWorklet/ScriptProcessor | Performs browser-local inference and emits speech-bounded 16 kHz audio segments. |
| Audio Encoding and Upload Adapter | Component | TypeScript, PCM16 WAV, FormData, Fetch API | Converts browser audio to backend-compatible WAV and uploads it for speech-to-text. |
| API and Auth Client | Component | Fetch API, Better Auth client, typed TypeScript services | Sends cookie-authenticated application calls and returns typed responses. |
| Evaluation Dashboard | Component | Next.js, React, custom SVG, TypeScript | Visualizes the extraction pipeline and controls dry runs, fixtures, scoring, and LLM judging. |
| API Application | Container | Bun, Hono, TypeScript | Processes application, transcription, AI, and evaluation requests. |
| Browser Speech Services | External system | Browser Web Speech API | Supplies interim or final recognition text for Web Speech and hybrid modes. |

## Key relationships

| From | To | Intent | Protocol / Technology |
|---|---|---|---|
| Doctor | Consultation UI | Records consultations and reviews clinical assistance through | Browser interaction |
| Consultation UI | Consultation State | Submits commands and edits to | React event handlers |
| Consultation State | Speech Capture Controller | Starts and stops the selected recording mode through | In-process TypeScript calls |
| Browser Speech Services | Speech Capture Controller | Provides interim or final recognition text to | Web Speech API |
| Speech Capture Controller | Silero VAD Engine | Streams microphone frames for speech segmentation to | Web Audio API; Float32Array |
| Silero VAD Engine | Audio Encoding and Upload Adapter | Emits detected speech segments to | 16 kHz Float32Array callback |
| Speech Capture Controller | Audio Encoding and Upload Adapter | Provides non-VAD MediaRecorder chunks to | WebM/Opus Blob |
| Audio Encoding and Upload Adapter | API Application | Uploads WAV speech segments for transcription to | HTTPS multipart/form-data; cookies |
| API Application | Audio Encoding and Upload Adapter | Returns transcript text to | HTTPS/JSON |
| Consultation State | API and Auth Client | Requests clinical operations through | In-process Promise calls |
| Evaluation Dashboard | API and Auth Client | Requests evaluation runs and results through | In-process Promise calls |
| API and Auth Client | API Application | Sends authenticated clinical and evaluation requests to | HTTPS/JSON; cookies |

## Notable architectural decisions

- VAD inference runs locally in the browser, so silence and non-speech frames do not need to be uploaded. Speech-to-text remains a backend-mediated OpenRouter call.
- `MicVAD.new()` is currently invoked without a model override, so `@mali-opd/vad` selects the Silero legacy model by default. Both legacy and V5 ONNX assets are included for selectable future use.
- ONNX Runtime Web executes with one WASM thread in the application adapter. Its WASM files are copied into `public/onnx/` during post-install, while Silero model files are served from `public/`.
- AudioWorklet is preferred for frame processing; ScriptProcessor is the compatibility fallback. Both paths resample microphone audio to the 16 kHz frame rate expected by Silero.
- VAD-emitted `Float32Array` samples are encoded directly as mono PCM16 WAV in the browser, avoiding server-side FFmpeg or media conversion.
- The Zustand store remains the client-side source of truth. Backend responses are merged by evidence ID, symptom name, clinical-fact key, and checklist ID/question according to dedicated merge helpers.

## Assumptions

- The Silero legacy model is the active production choice because no `model` option is passed by the current web adapter; V5 is available but not selected by that path.
- VAD-assisted recording is used only when the user enables VAD in settings and starts the Whisper recording path. Other providers continue to use their own Web Speech or MediaRecorder behavior.
- Browser support for AudioWorklet, MediaRecorder, Web Speech, and microphone permissions varies. The implementation includes fallbacks but the deployment does not mandate a specific browser vendor.
- The Evaluation Dashboard is treated as a developer-facing component even though its route is present in the same deployed web application.

## Links to other levels

- ↑ [Container diagram](./02-container.md) — Web Application, API Application, database, and external systems.
- ↔ [API Application components](./03-component-api-application.md) — backend processing for the requests emitted by this container.
- See also: [Existing architecture flow notes](../ARCHITECTURE_FLOW.md).
