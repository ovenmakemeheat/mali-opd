# LLM Evaluation & Testing System

Design doc for a dev tool to test, simulate, and evaluate the Mali OPD clinical AI pipeline.

## Goals

1. **Pipeline visualizer** -- see each node (Transcript -> KB Builder -> LLM -> Parser -> KB Merge -> Output) with live status
2. **Dry-run simulation** -- feed transcript text manually, step through the pipeline, inspect KB state at each step
3. **Test cases** -- predefined clinical scenarios replayed automatically
4. **LLM-as-judge** -- a separate LLM call evaluates output quality against expected results
5. **Scoring** -- deterministic metrics (recall, precision, ranking) plus qualitative LLM grading

## Architecture

```
Frontend (/eval page)          Backend (/v1/eval/* routes)
+-----------------------+      +-----------------------------+
| Pipeline Graph (SVG)  | ---> | POST /eval/run-step         |
| Dry-run Panel         |      |   calls processTranscription|
| Test Case List        | ---> | POST /eval/run/:testCaseId  |
| Results Dashboard     |      |   runs all steps, scores    |
| LLM Judge Card        | ---> | POST /eval/judge/:resultId  |
+-----------------------+      +-----------------------------+
                                        |
                                        v
                               Existing services (reused):
                               - processTranscriptionWithLLM
                               - initKnowledgeBase
                               - ingestIntoKnowledgeBase
                               - buildKnowledgeBaseContext
```

Key principle: eval runner calls existing LLM/KB functions directly -- no new LLM logic. Eval sessions are ephemeral (in-memory only, no DB writes).

## Stack

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Node visualization | Custom SVG + Tailwind animations | Pipeline is a fixed 6-node linear graph. React Flow (220KB+) is overkill. |
| Scoring | Plain TypeScript (set recall/precision) | No ML library needed for simple set operations |
| LLM-as-judge | Existing OpenRouter client | Same model, new prompt |
| Test fixtures | JSON files in `eval/fixtures/` | Dev tool, no DB schema needed |
| Result storage | In-memory Map | Ephemeral, dev-only |
| Frontend state | Zustand store | Consistent with rest of app |

## Data Model

### Test Case

```typescript
interface EvalTestCase {
  id: string;                    // "chest-pain-acs"
  name: string;                  // "Chest Pain - Acute Coronary Syndrome"
  description: string;
  language: "th" | "en";
  patient: {
    name: string;
    age: number;
    gender: "male" | "female" | "other";
    history: string[];
  };
  steps: EvalStep[];
  expectedOutcome: EvalExpectedOutcome;
}

interface EvalStep {
  id: string;
  transcript: string;
  label: string;
  expectedAfterStep?: Partial<EvalExpectedOutcome>;
}

interface EvalExpectedOutcome {
  symptoms: Array<{
    name: string;
    severity?: "mild" | "moderate" | "severe";
    minConfidence?: number;
  }>;
  differentials: Array<{
    diagnosis: string;
    minConfidence?: number;
    maxRank?: number;
  }>;
  clinicalFacts: Array<{
    key: string;
    valueContains?: string;
  }>;
  checklistAnswered: string[];
  shouldNotContain?: {
    symptoms?: string[];
    differentials?: string[];
  };
}
```

### Evaluation Result

```typescript
interface EvalResult {
  id: string;
  testCaseId: string;
  runAt: string;
  model: string;
  durationMs: number;
  steps: EvalStepResult[];
  finalState: {
    symptoms: Symptom[];
    differentials: DifferentialDiagnosis[];
    clinicalFacts: ClinicalFact[];
    checklist: ChecklistItem[];
  };
  scores: EvalScores;
  llmJudge?: LlmJudgeResult;
}

interface EvalStepResult {
  stepId: string;
  inputText: string;
  rawLlmResponse: string;
  parsedResponse: AIResponse | null;
  parseSuccess: boolean;
  durationMs: number;
  kbSnapshotAfter: {
    symptomCount: number;
    differentialCount: number;
    factCount: number;
  };
}
```

### Scoring

```typescript
interface EvalScores {
  symptomRecall: number;        // expected symptoms found
  symptomPrecision: number;     // found symptoms that were expected
  differentialRecall: number;   // expected differentials found
  differentialRanking: number;  // ranking matches expectations
  clinicalFactRecall: number;   // expected facts found
  checklistCompletion: number;  // expected checklist items answered
  parseSuccessRate: number;     // steps that parsed successfully
  noHallucination: number;      // penalty for shouldNotContain violations
  overallScore: number;         // weighted composite
}

// Weights for overallScore:
// symptomRecall: 0.20, symptomPrecision: 0.10,
// differentialRecall: 0.20, differentialRanking: 0.15,
// clinicalFactRecall: 0.10, checklistCompletion: 0.10,
// parseSuccessRate: 0.05, noHallucination: 0.10
```

### LLM Judge

```typescript
interface LlmJudgeResult {
  model: string;
  overallGrade: "A" | "B" | "C" | "D" | "F";
  clinicalAccuracy: number;   // 1-5
  completeness: number;       // 1-5
  relevance: number;          // 1-5
  reasoning: string;
  concerns: string[];
}
```

## API Routes

All under `/v1/eval/*`. Gated by `NODE_ENV !== "production"`.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/eval/test-cases` | List all test case definitions |
| GET | `/eval/test-cases/:id` | Get a single test case |
| POST | `/eval/run/:testCaseId` | Run full test case (all steps), return scored result |
| POST | `/eval/run-step` | Run single step for dry-run mode |
| POST | `/eval/judge/:resultId` | Run LLM-as-judge on a stored result |
| GET | `/eval/results` | List past results |
| GET | `/eval/results/:id` | Get single result with scores |

### Dry-run step request/response

```typescript
// POST /eval/run-step
// Request
{
  sessionId?: string;       // reuse session, or omit to create new
  transcript: string;
  patient?: PatientInfo;    // required if no sessionId
  language?: "th" | "en";
}
// Response
{
  sessionId: string;
  stepResult: EvalStepResult;
  currentKb: KnowledgeBase;
}
```

## Pipeline Visualization

Fixed horizontal SVG graph with 6 nodes:

```
[Input] --> [KB Context] --> [LLM Call] --> [JSON Parse] --> [KB Merge] --> [Output]
```

Each node has 4 states:
- **idle**: gray border, muted text
- **active**: blue border, `animate-pulse`
- **success**: green border, checkmark
- **error**: red border, X icon

Nodes animate sequentially as the step processes. Edges have a traveling dot animation (CSS keyframe on SVG circle).

State driven by:
```typescript
type NodeStatus = "idle" | "active" | "success" | "error";
interface PipelineNodeState {
  id: string;
  label: string;
  status: NodeStatus;
  detail?: string;       // "3 symptoms extracted"
  durationMs?: number;
}
```

## LLM-as-Judge Prompt

System:
```
You are a senior clinical evaluation expert reviewing AI-extracted clinical
data from a doctor-patient consultation.

Evaluate on:
- Clinical Accuracy (1-5): Are extractions medically correct?
- Completeness (1-5): Were important symptoms/red flags missed?
- Relevance (1-5): Are differentials appropriate? Any hallucinations?

Respond with JSON: { overallGrade, clinicalAccuracy, completeness,
relevance, reasoning, concerns }
```

User prompt sends: transcripts, actual AI output, and expected reference output.

## Frontend Page

Route: `/eval` (dev tool, no auth)

Four tabs:
1. **Pipeline** -- SVG graph + transcript textarea + "Process Step" button + output viewer + KB state
2. **Test Cases** -- list of fixtures, "Run" button, progress indicator
3. **Results** -- table of runs, expandable score breakdown, "Run Judge" button
4. **Comparison** -- side-by-side two results, score bars, diff view

## File Structure

```
apps/backend/src/
  eval/
    types.ts                     -- All eval type definitions
    fixtures/
      chest-pain-acs.json
      chest-pain-gerd.json
      headache-migraine.json
      abdominal-pain-appendicitis.json
      multi-step-evolving.json
  services/
    eval-runner.ts               -- runTestCase(), runSingleStep()
    eval-scoring.ts              -- computeScores(), fuzzy match helpers
    llm-judge.ts                 -- LLM-as-judge prompt & call
  routes/
    eval.ts                      -- /eval/* route definitions

apps/web/src/
  app/eval/
    page.tsx                     -- Main eval page with tabs
  components/eval/
    pipeline-graph.tsx           -- SVG pipeline visualization
    pipeline-node.tsx            -- Single node component
    pipeline-edge.tsx            -- Animated edge
    dry-run-panel.tsx            -- Transcript input + step controls
    test-case-list.tsx           -- List of test cases
    test-case-card.tsx           -- Expandable test case card
    eval-result-table.tsx        -- Results table
    eval-result-detail.tsx       -- Expanded result with scores
    score-bar.tsx                -- Horizontal score bar
    kb-snapshot-viewer.tsx       -- Read-only KB state viewer
    llm-judge-card.tsx           -- LLM judge result display
  services/
    eval.ts                      -- API client for /eval/* endpoints
  store/
    eval.ts                      -- Zustand store for eval state
```

## Implementation Order

### Phase 1: Backend (eval engine)
1. `eval/types.ts` -- type definitions
2. `services/eval-scoring.ts` -- deterministic scoring
3. `services/eval-runner.ts` -- orchestration (reuses existing LLM/KB)
4. `services/llm-judge.ts` -- judge prompt & call
5. `routes/eval.ts` -- API routes
6. Mount in `index.ts`
7. Create 3-4 fixture JSON files

### Phase 2: Frontend (eval UI)
8. `store/eval.ts` -- Zustand store
9. Pipeline SVG components
10. Eval UI components (dry-run panel, test cards, result detail, score bars)
11. `/eval` page with tabs
12. `services/eval.ts` -- API client

### Phase 3: Polish
13. Create 4-6 diverse clinical test cases
14. Manual integration testing

## Design Decisions

| Decision | Alternative | Why |
|----------|------------|-----|
| Custom SVG nodes | React Flow | Fixed topology, no drag-and-drop needed, 0 deps vs 220KB |
| In-memory results | Supabase table | Dev tool, no schema migration overhead |
| Direct LLM call | Via `/sessions/:id/transcribe` | Avoids polluting DB with eval sessions |
| JSON fixture files | DB seed | Easy to edit, version-controlled, no migration |
| Deterministic + LLM scoring | LLM only | Deterministic scores are repeatable; LLM adds qualitative depth |
| Dev-only route guard | Auth middleware | Simpler, just check `NODE_ENV` |

## Test Case Examples

### Chest Pain ACS (3 steps)
- Step 1: "I've had chest pain for 3 days, left side, goes down my arm"
- Step 2: "Squeezing feeling, worse with stairs, goes away at rest, short of breath"
- Step 3: "Sweating a lot when the pain comes, taking metformin and lisinopril"
- Expected: chest pain (mod, >0.7), SOB, diaphoresis; unstable angina top-2; medications extracted

### Headache Migraine (2 steps)
- Step 1: "Terrible headache for 2 days, right side of head, throbbing"
- Step 2: "Seeing zigzag lights before it starts, nausea, light bothers me"
- Expected: headache (severe), visual aura, photophobia; migraine with aura top-1

### Multi-step Evolving (5 steps)
- Initial presentation suggests gastritis, but as more info comes in, diagnosis shifts to acute appendicitis
- Tests that differentials evolve correctly across steps
