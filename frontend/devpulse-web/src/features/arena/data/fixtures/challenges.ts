import type {
  ArenaChallengeCatalogEntry,
  CodingChallengeDefinition,
  SqlChallengeDefinition,
} from '../../types/arena';

const codingChallenges: CodingChallengeDefinition[] = [
  {
    id: 'lru-cache',
    title: 'LRU Cache with O(1) Operations',
    category: 'coding',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '25 mins',
    language: 'javascript',
    description:
      'Implement a Least Recently Used cache where get and put both stay O(1) on average.',
    promptDetails:
      'Complete the LRUCache class. get(key) returns -1 when the key is missing. put(key, value) evicts the least recently used entry when capacity is exceeded. Move a key to the most-recently-used position whenever it is read or written.',
    starterCode: `class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.map = new Map();
  }

  get(key) {
    // TODO
  }

  put(key, value) {
    // TODO
  }
}`,
    hint: 'JavaScript Map preserves insertion order. Delete and re-insert on access to mark a key as recently used.',
    testCases: [
      {
        label: 'Capacity eviction',
        input: 'capacity=2, put(1,1), put(2,2), get(1), put(3,3)',
        expected: 'get(2) === -1',
      },
      {
        label: 'Update existing key',
        input: 'put(1,10), put(1,20), get(1)',
        expected: '20',
      },
    ],
    aliases: ['ch-lru'],
  },
  {
    id: 'debounce-hook',
    title: 'Debounce Hook',
    category: 'coding',
    difficulty: 'Easy',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    language: 'typescript',
    description:
      'Build a reusable React hook that delays a rapidly changing value until typing settles.',
    promptDetails:
      'Implement useDebounce<T>(value, delay) so the returned value only updates after `delay` milliseconds without a change. Cancel the pending timer when the value changes and when the component unmounts.',
    starterCode: `import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delay = 300): T {
  // TODO: hold a debounced copy of value.
  return value;
}`,
    hint: 'Keep the latest value in state, start a timer inside useEffect, and clear it in the cleanup function.',
    testCases: [
      {
        label: 'Delayed update',
        input: 'useDebounce(value, 300) with rapid changes',
        expected: 'Only the final value is returned after 300ms',
      },
      {
        label: 'Cleanup',
        input: 'Component unmounts before the delay elapses',
        expected: 'Pending timer is cleared',
      },
    ],
  },
  {
    id: 'balanced-brackets',
    title: 'Balanced Bracket Checker',
    category: 'coding',
    difficulty: 'Easy',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '15 mins',
    language: 'typescript',
    description:
      'Check whether every bracket in a string closes in the correct order.',
    promptDetails:
      "Implement isBalanced(input: string): boolean. Consider only the bracket characters (), [], and {}. Return true when every opener has a matching closer in the right order, and false when a closer is unmatched or brackets are crossed. Ignore all other characters. Examples: isBalanced('([{}])') is true, isBalanced('([)]') is false, and isBalanced('a(b[c]{d})e') is true. Empty strings and text without brackets return true. Constraints: input length is up to 100,000 characters; aim for O(n) time using a stack. Edge cases: empty input, unmatched opener, unmatched closer, and mismatched bracket types.",
    starterCode: `export function isBalanced(input: string): boolean {
  // TODO: use a stack to match each closing bracket with its opener.
  return false;
}`,
    hint: 'Push opening brackets onto an array stack. When you see a closing bracket, pop the top and confirm it is the matching opener. At the end the stack must be empty.',
    testCases: [
      {
        label: 'Nested balanced brackets',
        input: "isBalanced('([{}])')",
        expected: 'true',
      },
      {
        label: 'Crossed brackets',
        input: "isBalanced('([)]')",
        expected: 'false',
      },
      {
        label: 'Balanced brackets inside text',
        input: "isBalanced('a(b[c]{d})e')",
        expected: 'true',
      },
      {
        label: 'Empty and unmatched input',
        input: "isBalanced('') and isBalanced('(')",
        expected: 'true and false',
      },
    ],
  },
  {
    id: 'merge-intervals',
    title: 'Merge Overlapping Intervals',
    category: 'coding',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '20 mins',
    language: 'javascript',
    description:
      'Merge overlapping or touching intervals into one sorted list.',
    promptDetails:
      'Implement mergeIntervals(intervals) where each interval is [start, end] with start <= end. Merge any intervals that overlap or touch: [1, 3] and [3, 5] become [1, 5]. Return the merged intervals sorted by start ascending without modifying the input array. Examples: mergeIntervals([[1,3],[2,6],[8,10],[15,18]]) returns [[1,6],[8,10],[15,18]]; mergeIntervals([[1,4],[4,5]]) returns [[1,5]]; mergeIntervals([]) returns []. Constraints: 0 to 10,000 intervals; handle unsorted input, nested intervals, duplicate intervals, and intervals that only touch. Do not mutate the original intervals array or its inner interval arrays.',
    starterCode: `function mergeIntervals(intervals) {
  // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
  return intervals;
}`,
    hint: 'Sort a copy of the intervals by start. Walk through it while tracking the last merged interval; extend its end when the next start is less than or equal to that end.',
    testCases: [
      {
        label: 'Classic overlapping intervals',
        input: 'mergeIntervals([[1,3],[2,6],[8,10],[15,18]])',
        expected: '[[1,6],[8,10],[15,18]]',
      },
      {
        label: 'Touching intervals',
        input: 'mergeIntervals([[1,4],[4,5]])',
        expected: '[[1,5]]',
      },
      {
        label: 'Unsorted with contained interval',
        input: 'mergeIntervals([[5,8],[1,10],[2,3]])',
        expected: '[[1,10]]',
      },
      {
        label: 'Empty input',
        input: 'mergeIntervals([])',
        expected: '[]',
      },
      {
        label: 'Input is not mutated',
        input: 'const input = [[2,3],[1,2]]; mergeIntervals(input); input',
        expected: '[[2,3],[1,2]]',
      },
    ],
  },
];

const debuggingChallenges: CodingChallengeDefinition[] = [
  {
    id: 'debug-stale-closure',
    title: 'Stale Callback Timer',
    category: 'debugging',
    difficulty: 'Hard',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '10 mins',
    language: 'typescript',
    description:
      'A polling hook keeps calling an old callback after the prop changes.',
    promptDetails:
      'The interval below is created once, so it keeps the first version of onTick forever. Choose the root cause and explain the fix in your own words.',
    starterCode: `function usePolling(onTick: () => void) {
  useEffect(() => {
    const id = setInterval(() => {
      onTick();
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return null;
}`,
    hint: 'The effect has an empty dependency array, so the callback captured inside the interval never changes.',
    testCases: [
      {
        label: 'Latest callback',
        input: 'onTick prop changes while polling',
        expected: 'The newest onTick runs each second',
      },
    ],
    options: [
      { id: 'a', label: 'The interval id is never stored in state.' },
      { id: 'b', label: 'The empty dependency array keeps the first onTick closure alive.' },
      { id: 'c', label: 'setInterval cannot call props inside an effect.' },
      { id: 'd', label: 'clearInterval runs before the first tick.' },
    ],
  },
  {
    id: 'debug-effect-deps',
    title: 'Runaway Fetch Effect',
    category: 'debugging',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '10 mins',
    language: 'typescript',
    description:
      'A component re-fetches in an endless loop after every render.',
    promptDetails:
      'The effect writes to state and also depends on that same state. Choose the root cause and explain how to break the cycle.',
    starterCode: `const [data, setData] = useState(null);

useEffect(() => {
  fetch('/api/items')
    .then((res) => res.json())
    .then((json) => setData(json));
}, [data]);`,
    hint: 'setData changes data, and data is in the dependency array, so the effect restarts forever.',
    testCases: [
      {
        label: 'Effect stability',
        input: 'state update inside the effect',
        expected: 'Fetch runs once on mount',
      },
    ],
    options: [
      { id: 'a', label: 'fetch does not work inside useEffect.' },
      { id: 'b', label: 'The effect writes state that it also depends on, creating a loop.' },
      { id: 'c', label: 'res.json() must be awaited twice.' },
      { id: 'd', label: 'useState cannot hold objects returned from fetch.' },
    ],
  },
  {
    id: 'debug-async-foreach',
    title: 'Async Work Finishes Early',
    category: 'debugging',
    difficulty: 'Easy',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '8 mins',
    language: 'javascript',
    description:
      'A batch helper logs completion before its async saves have finished.',
    promptDetails:
      'The saveAll function below should finish every save before logging "All saved". Instead, the log appears immediately and rejected saves are not awaited. Study the buggy code, choose the root cause, and explain the fix in your own words.',
    starterCode: `async function saveAll(items, save) {
  items.forEach(async (item) => {
    await save(item);
  });
  console.log('All saved');
}`,
    hint: 'forEach does not wait for promises returned by its callback. Use Promise.all(items.map(...)) or a for...of loop with await.',
    testCases: [
      {
        label: 'Await every save',
        input: 'saveAll([1, 2, 3], save)',
        expected: 'All saved is logged only after every save resolves',
      },
    ],
    options: [
      {
        id: 'a',
        label:
          'forEach does not wait for promises returned by its callback, so the function continues before the saves finish.',
      },
      {
        id: 'b',
        label:
          'An async function cannot be passed to forEach because callbacks must be synchronous.',
      },
      {
        id: 'c',
        label: 'The await keyword only pauses execution inside classic for loops.',
      },
      {
        id: 'd',
        label:
          'console.log runs before forEach starts because function declarations are hoisted.',
      },
    ],
  },
  {
    id: 'debug-state-mutation',
    title: 'Checklist Will Not Refresh',
    category: 'debugging',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'debugging_solved',
    duration: '10 mins',
    language: 'typescript',
    description:
      'Adding a task changes the array in memory but the screen never shows the new item.',
    promptDetails:
      'This React component appends a task to a state array inside an event handler. The array changes in memory, but React does not render the new item. Choose the root cause and explain how to update state without mutating it.',
    starterCode: `const [tasks, setTasks] = useState<string[]>([]);

function addTask(title: string) {
  tasks.push(title);
  setTasks(tasks);
}`,
    hint: 'React compares the previous and next state with Object.is. Mutating the same array reference does not look like a change; create a new array with the added task.',
    testCases: [
      {
        label: 'Render the new task',
        input: "addTask('Write tests')",
        expected: 'The list re-renders and shows the new task',
      },
    ],
    options: [
      {
        id: 'a',
        label: 'React state must always be updated with an object instead of an array.',
      },
      {
        id: 'b',
        label: 'push returns a new array, so setTasks receives a different value than React expects.',
      },
      {
        id: 'c',
        label:
          'The array is mutated in place and the same reference is passed to setTasks, so React does not detect a change.',
      },
      {
        id: 'd',
        label: 'useState only triggers renders from useEffect, not from event handlers.',
      },
    ],
  },
];

const sqlChallenges: SqlChallengeDefinition[] = [
  {
    id: 'sql-top-earners',
    title: 'Top 3 Performers per Cohort',
    category: 'sql',
    difficulty: 'Easy',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '15 mins',
    language: 'sql',
    description:
      'Return the top three ranked students in every batch using a window function.',
    promptDetails:
      'Write one SELECT query returning batch_code, student_name, and xp for students whose DENSE_RANK by xp inside their batch is 3 or less. Order by batch_code ascending, then xp descending, then student_name ascending.',
    starterCode: `WITH ranked AS (
  SELECT batch_code, student_name, xp,
         DENSE_RANK() OVER (PARTITION BY batch_code ORDER BY xp DESC) AS rnk
  FROM student_scores
)
SELECT batch_code, student_name, xp
FROM ranked
ORDER BY batch_code, xp DESC, student_name;`,
    hint: 'Filter with WHERE rnk <= 3 inside or after the CTE, then add the final ORDER BY.',
    testCases: [
      { label: 'Batch B23', input: 'student_scores filtered by batch', expected: '3 rows for Batch B23' },
      { label: 'Batch B24', input: 'student_scores filtered by batch', expected: '4 rows for Batch B24 with a tie at rank 2' },
    ],
    aliases: ['ch-sql'],
    schemaSql: `CREATE TABLE student_scores (
  id integer PRIMARY KEY,
  batch_code text NOT NULL,
  student_name text NOT NULL,
  xp integer NOT NULL
);`,
    seedSql: `INSERT INTO student_scores (id, batch_code, student_name, xp) VALUES
  (1, 'Batch B24', 'Aisha Rahman', 500),
  (2, 'Batch B24', 'Bala Nair', 400),
  (3, 'Batch B24', 'Chen Wei', 400),
  (4, 'Batch B24', 'Divya Menon', 300),
  (5, 'Batch B24', 'Farhan Ali', 150),
  (6, 'Batch B23', 'Gita Pillai', 450),
  (7, 'Batch B23', 'Hari Prasad', 300),
  (8, 'Batch B23', 'Iqbal Khan', 200);`,
    expected: {
      columns: ['batch_code', 'student_name', 'xp'],
      rows: [
        ['Batch B23', 'Gita Pillai', 450],
        ['Batch B23', 'Hari Prasad', 300],
        ['Batch B23', 'Iqbal Khan', 200],
        ['Batch B24', 'Aisha Rahman', 500],
        ['Batch B24', 'Bala Nair', 400],
        ['Batch B24', 'Chen Wei', 400],
        ['Batch B24', 'Divya Menon', 300],
      ],
    },
  },
  {
    id: 'sql-cohort-revenue',
    title: 'Cohort Revenue Rollup',
    category: 'sql',
    difficulty: 'Medium',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '15 mins',
    language: 'sql',
    description:
      'Join two tables and total the payments collected for each cohort.',
    promptDetails:
      'Return cohort_name and total_amount for every cohort, joining cohorts to payments. Order by total_amount descending, then cohort_name ascending.',
    starterCode: `SELECT c.cohort_name,
       SUM(p.amount) AS total_amount
FROM cohorts c
JOIN payments p ON p.cohort_id = c.id
GROUP BY c.cohort_name
ORDER BY total_amount DESC, cohort_name;`,
    hint: 'Group by the cohort name and aggregate the payment amount with SUM.',
    testCases: [
      { label: 'Two cohorts tie', input: 'payments joined to cohorts', expected: 'Ties ordered by cohort_name' },
      { label: 'Empty cohort', input: 'cohort with no payments', expected: 'Only cohorts with payments appear' },
    ],
    schemaSql: `CREATE TABLE cohorts (
  id integer PRIMARY KEY,
  cohort_name text NOT NULL
);
CREATE TABLE payments (
  id integer PRIMARY KEY,
  cohort_id integer NOT NULL REFERENCES cohorts(id),
  amount integer NOT NULL
);`,
    seedSql: `INSERT INTO cohorts (id, cohort_name) VALUES
  (1, 'Batch B24'),
  (2, 'Batch B23'),
  (3, 'Batch B22');

INSERT INTO payments (id, cohort_id, amount) VALUES
  (1, 1, 100),
  (2, 1, 250),
  (3, 1, 150),
  (4, 2, 400),
  (5, 2, 50),
  (6, 2, 50),
  (7, 3, 75);`,
    expected: {
      columns: ['cohort_name', 'total_amount'],
      rows: [
        ['Batch B23', 500],
        ['Batch B24', 500],
        ['Batch B22', 75],
      ],
    },
  },
  {
    id: 'sql-missing-module',
    title: 'Students Missing a Required Module',
    category: 'sql',
    difficulty: 'Easy',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '12 mins',
    language: 'sql',
    description:
      'Find students who have not completed one required module.',
    promptDetails:
      'The students table lists each student and track. The module_completions table records which modules each student has finished. Return full_name for every student on the "Full-Stack React & .NET" track who has not completed the module "SQL Basics". Include students with no completion rows at all, and order the results by full_name ascending.',
    starterCode: `SELECT s.full_name
FROM students s
LEFT JOIN module_completions mc ON mc.student_id = s.id
WHERE s.track = 'Full-Stack React & .NET'
ORDER BY s.full_name;`,
    hint: 'Move the module filter into the ON clause of a LEFT JOIN, then keep only rows where the joined completion id is NULL so students with no completions are included.',
    testCases: [
      {
        label: 'Missing required module',
        input: 'Full-Stack students without SQL Basics',
        expected: '3 rows ordered by full_name',
      },
      {
        label: 'Duplicate and empty histories',
        input: 'A repeated completion row and students with no completions',
        expected: 'No duplicate names and students with no completions are included',
      },
    ],
    schemaSql: `CREATE TABLE students (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  track text NOT NULL
);
CREATE TABLE module_completions (
  id integer PRIMARY KEY,
  student_id integer NOT NULL REFERENCES students(id),
  module_code text NOT NULL
);`,
    seedSql: `INSERT INTO students (id, full_name, track) VALUES
  (1, 'Aisha Rahman', 'Full-Stack React & .NET'),
  (2, 'Bala Nair', 'Full-Stack React & .NET'),
  (3, 'Chen Wei', 'Full-Stack React & .NET'),
  (4, 'Divya Menon', 'Full-Stack React & .NET'),
  (5, 'Farhan Ali', 'Data Engineering'),
  (6, 'Gita Pillai', 'Full-Stack React & .NET'),
  (7, 'Hari Prasad', 'Full-Stack React & .NET');

INSERT INTO module_completions (id, student_id, module_code) VALUES
  (1, 1, 'SQL Basics'),
  (2, 2, 'HTML Foundations'),
  (3, 4, 'SQL Basics'),
  (4, 4, 'React State'),
  (5, 4, 'SQL Basics'),
  (6, 6, 'React State'),
  (7, 7, 'SQL Basics');`,
    expected: {
      columns: ['full_name'],
      rows: [['Bala Nair'], ['Chen Wei'], ['Gita Pillai']],
    },
  },
  {
    id: 'sql-above-track-average',
    title: 'Above-Average Learners per Track',
    category: 'sql',
    difficulty: 'Medium',
    xp: 40,
    actionType: 'sql_blitz_solved',
    duration: '15 mins',
    language: 'sql',
    description:
      'List learners whose score is strictly above the average for their own track.',
    promptDetails:
      'Using learner_scores, return track, student_name, and score for every learner whose score is strictly greater than the average score of all learners in the same track. Compute each track average with a window function, keep tied learners when both are above the average, and exclude a learner whose score equals the track average. Order by track ascending, then score descending, then student_name ascending.',
    starterCode: `WITH scored AS (
  SELECT track, student_name, score,
         AVG(score) OVER (PARTITION BY track) AS track_avg
  FROM learner_scores
)
SELECT track, student_name, score
FROM scored
ORDER BY track, score DESC, student_name;`,
    hint: 'The CTE already computes the per-track average. Add WHERE score > track_avg before the final ORDER BY.',
    testCases: [
      {
        label: 'Above average learners',
        input: 'learner_scores grouped by track',
        expected: 'Only scores strictly greater than their track average',
      },
      {
        label: 'Ties and a one-learner track',
        input: 'Two learners tied above the average and one learner alone',
        expected: 'Both tied learners appear and the lone learner is excluded',
      },
    ],
    schemaSql: `CREATE TABLE learner_scores (
  id integer PRIMARY KEY,
  track text NOT NULL,
  student_name text NOT NULL,
  score integer NOT NULL
);`,
    seedSql: `INSERT INTO learner_scores (id, track, student_name, score) VALUES
  (1, 'Frontend', 'Aisha Rahman', 90),
  (2, 'Frontend', 'Bala Nair', 80),
  (3, 'Frontend', 'Chen Wei', 80),
  (4, 'Frontend', 'Divya Menon', 70),
  (5, 'Backend', 'Esha Kapoor', 95),
  (6, 'Backend', 'Farhan Ali', 95),
  (7, 'Backend', 'Gita Pillai', 60),
  (8, 'Mobile', 'Hari Prasad', 88),
  (9, 'Data', 'Iqbal Khan', 75),
  (10, 'Data', 'Jaya Suresh', 85),
  (11, 'Data', 'Kabir Das', 55),
  (12, 'Data', 'Lina Thomas', 65);`,
    expected: {
      columns: ['track', 'student_name', 'score'],
      rows: [
        ['Backend', 'Esha Kapoor', 95],
        ['Backend', 'Farhan Ali', 95],
        ['Data', 'Jaya Suresh', 85],
        ['Data', 'Iqbal Khan', 75],
        ['Frontend', 'Aisha Rahman', 90],
      ],
    },
  },
];

const reasoningChallenges: CodingChallengeDefinition[] = [
  {
    id: 'logic-scheduling',
    title: 'Release Window Ordering',
    category: 'logic',
    difficulty: 'Easy',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Pick the deployment order that satisfies every dependency.',
    promptDetails:
      'Four services must ship. A must ship before B. C must ship after B. D must ship before A. Which order is valid?',
    starterCode: 'Choose one option and explain the constraint that rules out the others.',
    hint: 'Write the chain D → A → B → C.',
    testCases: [],
    options: [
      { id: 'a', label: 'A, B, C, D' },
      { id: 'b', label: 'D, A, B, C' },
      { id: 'c', label: 'B, A, D, C' },
      { id: 'd', label: 'D, B, A, C' },
    ],
    aliases: ['ch-logic'],
  },
  {
    id: 'logic-race-condition',
    title: 'Late Response Wins',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Identify the most likely cause of an out-of-order search result.',
    promptDetails:
      'A search box fires a request on every keystroke. Sometimes the result for "java" appears after the result for "javascript". What is the root cause?',
    starterCode: 'Choose one option and justify it.',
    hint: 'Earlier requests can resolve later than newer ones.',
    testCases: [],
    options: [
      { id: 'a', label: 'The browser cache always returns results out of order.' },
      { id: 'b', label: 'Concurrent requests can resolve in a different order than they were sent.' },
      { id: 'c', label: 'The database returns rows in random order.' },
      { id: 'd', label: 'JSON parsing is asynchronous and unpredictable.' },
    ],
  },
  {
    id: 'logic-complexity',
    title: 'Hidden Binary Search',
    category: 'logic',
    difficulty: 'Easy',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Reason about the complexity of a loop that halves its input.',
    promptDetails:
      'A function halves n on every iteration and stops when n reaches 1. What is its time complexity?',
    starterCode: 'Choose one option and explain the number of iterations.',
    hint: 'Halving repeatedly is logarithmic.',
    testCases: [],
    options: [
      { id: 'a', label: 'O(n)' },
      { id: 'b', label: 'O(n log n)' },
      { id: 'c', label: 'O(log n)' },
      { id: 'd', label: 'O(1)' },
    ],
  },
  {
    id: 'logic-sql-null',
    title: 'Missing Comparison',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Explain why a WHERE filter silently drops rows.',
    promptDetails:
      'A table has rows where score is NULL. The query `WHERE score <> 10` returns fewer rows than expected. Why?',
    starterCode: 'Choose one option and explain NULL comparison semantics.',
    hint: 'SQL comparisons with NULL evaluate to unknown, not true.',
    testCases: [],
    options: [
      { id: 'a', label: 'NULL is treated as 10.' },
      { id: 'b', label: 'NULL <> 10 evaluates to unknown, so those rows are filtered out.' },
      { id: 'c', label: 'The database skips NULL columns during query planning.' },
      { id: 'd', label: 'score <> 10 only works on indexed columns.' },
    ],
  },
  {
    id: 'logic-idempotency',
    title: 'Safe Retry',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Choose the endpoint that is safe to retry blindly.',
    promptDetails:
      'A client times out and retries automatically. Which HTTP method is idempotent by design for updating a resource?',
    starterCode: 'Choose one option and explain why the retry is safe.',
    hint: 'PUT replaces a resource at a known URL.',
    testCases: [],
    options: [
      { id: 'a', label: 'POST' },
      { id: 'b', label: 'PATCH with a relative delta' },
      { id: 'c', label: 'PUT with the full resource body' },
      { id: 'd', label: 'CONNECT' },
    ],
  },
  {
    id: 'logic-number-sequence',
    title: 'Growing Gaps Sequence',
    category: 'logic',
    difficulty: 'Easy',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Find the next number in a sequence whose gaps grow predictably.',
    promptDetails:
      'Study the sequence 2, 6, 12, 20, 30, ?. The pattern continues consistently. Which number comes next?',
    starterCode: 'Choose one option and explain how the gaps between terms change.',
    hint: 'Look at the differences between consecutive terms: 4, 6, 8, 10, ...',
    testCases: [],
    options: [
      { id: 'a', label: '36' },
      { id: 'b', label: '40' },
      { id: 'c', label: '42' },
      { id: 'd', label: '44' },
    ],
  },
  {
    id: 'logic-race-order',
    title: 'Four-Place Finish Order',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Deduce the only ranking that satisfies every clue.',
    promptDetails:
      'Four teammates—Maya, Noah, Priya, and Sam—each finished in a different place from first to fourth. Noah finished ahead of Priya. Maya finished exactly one place behind Sam. Sam did not finish first. Priya finished last. Which finishing order from first to fourth is correct?',
    starterCode: 'Choose one option and explain how the clues fix each position.',
    hint: 'Start with Priya in fourth, then test the only remaining placement for Sam and Maya.',
    testCases: [],
    options: [
      { id: 'a', label: 'Sam, Noah, Maya, Priya' },
      { id: 'b', label: 'Noah, Sam, Maya, Priya' },
      { id: 'c', label: 'Noah, Maya, Sam, Priya' },
      { id: 'd', label: 'Noah, Sam, Priya, Maya' },
    ],
  },
  {
    id: 'logic-survey-overlap',
    title: 'Two-Sport Survey Overlap',
    category: 'logic',
    difficulty: 'Medium',
    xp: 35,
    actionType: 'reasoning_solved',
    duration: '5 mins',
    language: 'reasoning',
    description: 'Use set overlap reasoning to find how many students play both sports.',
    promptDetails:
      'In a class of 40 students, 25 play football, 18 play basketball, and 7 play neither sport. Every student not in the neither group plays at least one of the two sports. How many students play both football and basketball?',
    starterCode: 'Choose one option and explain the set calculation.',
    hint: 'Students who play at least one sport total 40 - 7 = 33. Compare that with 25 + 18.',
    testCases: [],
    options: [
      { id: 'a', label: '7' },
      { id: 'b', label: '8' },
      { id: 'c', label: '10' },
      { id: 'd', label: '15' },
    ],
  },
];

export const CHALLENGE_CATALOG: ArenaChallengeCatalogEntry[] = [
  ...codingChallenges,
  ...debuggingChallenges,
  ...sqlChallenges,
  ...reasoningChallenges,
];

export const SQL_CHALLENGES = sqlChallenges;

export function findChallenge(id: string): ArenaChallengeCatalogEntry | undefined {
  return CHALLENGE_CATALOG.find(
    (challenge) => challenge.id === id || challenge.aliases?.includes(id),
  );
}

export function resolveChallengeId(id: string): string {
  return findChallenge(id)?.id ?? id;
}

export function challengesByCategory(category: ArenaChallengeCatalogEntry['category']) {
  return CHALLENGE_CATALOG.filter((challenge) => challenge.category === category);
}

export function isSqlChallenge(
  challenge: ArenaChallengeCatalogEntry,
): challenge is SqlChallengeDefinition {
  return challenge.category === 'sql';
}

export const LEGACY_CHALLENGE_ALIASES: Record<string, string> = {
  'ch-lru': 'lru-cache',
  'ch-sql': 'sql-top-earners',
  'ch-logic': 'logic-scheduling',
};

