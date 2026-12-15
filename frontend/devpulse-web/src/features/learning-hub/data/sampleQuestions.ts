import {
  LOCAL_DEMO_DIYA_ID,
  LOCAL_DEMO_MEERA_ID,
  LOCAL_DEMO_USER_ID,
} from '../config/demoIdentity';
import type { StoredLearningHubState } from '../types';

const HOUR_MS = 60 * 60 * 1000;

function isoAgo(nowMs: number, milliseconds: number): string {
  return new Date(nowMs - milliseconds).toISOString();
}

/**
 * Initial local sample content. This is used only when the Learning Hub
 * storage key does not exist yet; existing local data is never overwritten.
 */
export function createSeedLearningHubState(
  now: Date = new Date(),
): StoredLearningHubState {
  const nowMs = now.getTime();

  const reactQuestionId = 'sample-question-react-strict-mode';
  const dotnetQuestionId = 'sample-question-ef-migrations';
  const fastapiQuestionId = 'sample-question-fastapi-blocking-io';

  const reactAnswerId = 'sample-answer-react-abort-controller';
  const dotnetAnswerId = 'sample-answer-ef-migrations-bundle';
  const fastapiAnswerId = 'sample-answer-fastapi-threadpool';

  const reactAnswerCode = `useEffect(() => {
  const controller = new AbortController();

  fetch('/api/dashboard/summary', { signal: controller.signal })
    .then((response) => response.json())
    .then(setSummary)
    .catch((error) => {
      if (error.name !== 'AbortError') console.error(error);
    });

  return () => controller.abort();
}, []);`;

  const dotnetAnswerCode = `dotnet ef migrations bundle \\
  --self-contained -r linux-x64 \\
  -o migrate

./migrate --connection "$CONNECTION_STRING"`;

  const fastapiQuestionCode = `@app.get("/reports")
def get_reports():
    time.sleep(2)  # synchronous database/report call
    return {"status": "done"}`;

  const fastapiAnswerCode = `@app.get("/reports")
def get_reports():
    # FastAPI runs a normal \`def\` endpoint in a threadpool.
    # Keep blocking I/O in \`def\` endpoints, or use async libraries
    # with \`async def\` and await them instead of calling blocking functions.
    return fetch_reports_sync()`;

  return {
    version: 1,
    questions: [
      {
        id: reactQuestionId,
        authorId: LOCAL_DEMO_USER_ID,
        title:
          'Why does my React 19 effect run twice when fetching dashboard data?',
        body: 'In our dashboard, a mount-only `useEffect` calls the summary API twice in development. The dependency array is empty. Is this React Strict Mode double-invoking the effect, and should I add a ref guard or use AbortController cleanup?',
        codeSnippet: `useEffect(() => {
  fetch('/api/dashboard/summary')
    .then((response) => response.json())
    .then((data) => setSummary(data));
}, []);`,
        difficulty: 'Intermediate',
        techStack: 'React',
        topic: 'debugging',
        createdAt: isoAgo(nowMs, 2 * HOUR_MS),
        acceptedAnswerId: reactAnswerId,
      },
      {
        id: dotnetQuestionId,
        authorId: LOCAL_DEMO_DIYA_ID,
        title:
          'How should EF Core migrations be organized for local, staging, and production?',
        body: 'We use a single `AppDbContext` and want predictable migrations across local Docker, staging, and production. Should we keep one migrations history per database, generate idempotent SQL scripts, or use migration bundles? We deploy with GitHub Actions and cannot run `dotnet ef database update` interactively.',
        codeSnippet: `builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("Default")));`,
        difficulty: 'Advanced',
        techStack: '.NET',
        topic: 'database',
        createdAt: isoAgo(nowMs, 6 * HOUR_MS),
        acceptedAnswerId: null,
      },
      {
        id: fastapiQuestionId,
        authorId: LOCAL_DEMO_MEERA_ID,
        title:
          'Does a synchronous FastAPI endpoint block other requests while it runs?',
        body: 'Our reports endpoint occasionally takes two seconds because it calls a synchronous database helper. Does declaring the route with `def` instead of `async def` prevent other requests from being blocked? I want to avoid freezing the whole API while a report is generated.',
        codeSnippet: fastapiQuestionCode,
        difficulty: 'Beginner',
        techStack: 'Python',
        topic: 'performance',
        createdAt: isoAgo(nowMs, 24 * HOUR_MS),
        acceptedAnswerId: null,
      },
    ],
    answers: [
      {
        id: reactAnswerId,
        questionId: reactQuestionId,
        authorId: LOCAL_DEMO_DIYA_ID,
        body: 'This is expected in React Strict Mode development: effects are mounted, cleaned up, and mounted again to surface unsafe side effects. Do not add a ref guard just to silence it. Make the effect cleanup-safe with AbortController so the first request is cancelled and the second one owns the result.',
        codeSnippet: reactAnswerCode,
        createdAt: isoAgo(nowMs, 1 * HOUR_MS),
      },
      {
        id: dotnetAnswerId,
        questionId: dotnetQuestionId,
        authorId: LOCAL_DEMO_MEERA_ID,
        body: 'Keep one migration history per database. Do not maintain separate migrations folders per environment. Generate an idempotent script or a self-contained migration bundle in CI, then apply it as a deployment step with the environment-specific connection string.',
        codeSnippet: dotnetAnswerCode,
        createdAt: isoAgo(nowMs, 3 * HOUR_MS),
      },
      {
        id: fastapiAnswerId,
        questionId: fastapiQuestionId,
        authorId: LOCAL_DEMO_USER_ID,
        body: 'FastAPI runs a regular `def` endpoint in an external threadpool, so a synchronous `time.sleep` or blocking database helper will not block the event loop for other requests. Only use `async def` when every operation inside is truly non-blocking and awaited. If you switch to `async def`, use an async client/driver instead of blocking calls.',
        codeSnippet: fastapiAnswerCode,
        createdAt: isoAgo(nowMs, 20 * HOUR_MS),
      },
    ],
    votes: [
      {
        questionId: reactQuestionId,
        userId: LOCAL_DEMO_DIYA_ID,
        createdAt: isoAgo(nowMs, 90 * 60 * 1000),
      },
      {
        questionId: reactQuestionId,
        userId: LOCAL_DEMO_MEERA_ID,
        createdAt: isoAgo(nowMs, 80 * 60 * 1000),
      },
      {
        questionId: dotnetQuestionId,
        userId: LOCAL_DEMO_USER_ID,
        createdAt: isoAgo(nowMs, 5 * HOUR_MS),
      },
      {
        questionId: dotnetQuestionId,
        userId: LOCAL_DEMO_MEERA_ID,
        createdAt: isoAgo(nowMs, 4 * HOUR_MS),
      },
      {
        questionId: fastapiQuestionId,
        userId: LOCAL_DEMO_DIYA_ID,
        createdAt: isoAgo(nowMs, 18 * HOUR_MS),
      },
    ],
    savedQuestionIds: [],
  };
}
