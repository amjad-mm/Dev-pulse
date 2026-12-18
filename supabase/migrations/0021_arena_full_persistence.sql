-- ============================================================================
-- 0021_arena_full_persistence.sql
-- Arena full persistence: stable challenge slugs, curated Coding Studio and
-- Logical Reasoning seeds, lr:<slug>:<uid> reasoning XP references, and real
-- solved_count on leaderboard_view.
-- ============================================================================

-- 1. Stable challenge slugs
ALTER TABLE public.challenges
  ADD COLUMN IF NOT EXISTS slug text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_challenges_slug
  ON public.challenges (slug);

-- Reconcile the legacy 0007 LRU Cache row (which predates slugs) before the
-- curated upsert so existing submissions/XP references keep pointing at the
-- same challenge row. Only runs when no slugged lru-cache row exists yet.
UPDATE public.challenges c
SET slug = 'lru-cache'
WHERE c.id = (
  SELECT legacy.id
  FROM public.challenges legacy
  WHERE legacy.slug IS NULL
    AND legacy.title = 'LRU Cache with O(1) Operations'
    AND legacy.category = 'Coding Challenges'
    AND legacy.xp_reward = 50
    AND legacy.expected_keywords = ARRAY['Map', 'delete', 'set']::text[]
  ORDER BY legacy.created_at ASC
  LIMIT 1
)
AND NOT EXISTS (
  SELECT 1 FROM public.challenges existing WHERE existing.slug = 'lru-cache'
);

-- 2. Seed/upsert the 8 curated Coding Studio challenges (50 XP each)
INSERT INTO public.challenges (
  slug,
  title,
  category,
  difficulty,
  duration_mins,
  xp_reward,
  prompt,
  starter_code,
  expected_keywords,
  is_active,
  is_daily,
  options,
  metadata
)
VALUES
  ('two-sum', 'Two Sum', 'Coding Challenges', 'Easy', 15, 50, 'Given an array of integers nums and an integer target, return the indices of the two numbers that add up to target. Each input has exactly one solution, and you may not use the same element twice. Return the pair as [i, j] with i < j. Examples: twoSum([2,7,11,15], 9) returns [0,1]; twoSum([3,2,4], 6) returns [1,2]. Constraints: 2 <= nums.length <= 10^4; -10^9 <= nums[i], target <= 10^9; exactly one valid answer exists and the same index cannot be reused. Aim for O(n) time with a hash map.', 'var twoSum = function(nums, target) {
  // TODO: scan once while storing each value''s index in a Map.
  return [];
};', ARRAY['seen', 'complement']::text[], true, false, '[]'::jsonb, '{"hint":"Store each number and its index as you scan. For each value, check whether target - value is already in the Map before inserting the current value.","topic":"Arrays & Hashing","number":1,"executionMode":"run","entryFunctionName":"twoSum"}'::jsonb),
  ('balanced-brackets', 'Balanced Bracket Checker', 'Coding Challenges', 'Easy', 15, 50, 'Implement isBalanced(input: string): boolean. Consider only the bracket characters (), [], and {}. Return true when every opener has a matching closer in the right order, and false when a closer is unmatched or brackets are crossed. Ignore all other characters. Examples: isBalanced(''([{}])'') is true, isBalanced(''([)]'') is false, and isBalanced(''a(b[c]{d})e'') is true. Empty strings and text without brackets return true. Constraints: input length is up to 100,000 characters; aim for O(n) time using a stack. Edge cases: empty input, unmatched opener, unmatched closer, and mismatched bracket types.', 'var isBalanced = function(input) {
  // TODO: use a stack to match each closing bracket with its opener.
  return false;
};', ARRAY['stack', 'matching']::text[], true, false, '[]'::jsonb, '{"hint":"Push opening brackets onto an array stack. When you see a closing bracket, pop the top and confirm it is the matching opener. At the end the stack must be empty.","topic":"Stacks","number":2,"executionMode":"run","entryFunctionName":"isBalanced"}'::jsonb),
  ('valid-anagram', 'Valid Anagram', 'Coding Challenges', 'Easy', 15, 50, 'Given two strings s and t, return true when t is an anagram of s, meaning it uses every character the same number of times. Otherwise return false. Examples: isAnagram("anagram", "nagaram") returns true; isAnagram("rat", "car") returns false. Constraints: 1 <= s.length, t.length <= 5 * 10^4; inputs contain lowercase English letters; different lengths can immediately return false. Aim for O(n) time using a frequency map.', 'var isAnagram = function(s, t) {
  // TODO: compare character counts for both strings.
  return false;
};', ARRAY['counts', 'Map']::text[], true, false, '[]'::jsonb, '{"hint":"Return false immediately when the lengths differ. Tally character counts for one string and decrement them while reading the second; every count must end at zero.","topic":"Strings & Arrays","number":3,"executionMode":"run","entryFunctionName":"isAnagram"}'::jsonb),
  ('lru-cache', 'LRU Cache with O(1) Operations', 'Coding Challenges', 'Medium', 25, 50, 'Complete the LRUCache class. get(key) returns -1 when the key is missing. put(key, value) evicts the least recently used entry when capacity is exceeded. Move a key to the most-recently-used position whenever it is read or written.', 'var LRUCache = function(capacity) {
  this.capacity = capacity;
  this.map = new Map();
};

LRUCache.prototype.get = function(key) {
  // TODO
  return -1;
};

LRUCache.prototype.put = function(key, value) {
  // TODO
};', ARRAY['delete', 'set']::text[], true, false, '[]'::jsonb, '{"hint":"JavaScript Map preserves insertion order. Delete and re-insert on access to mark a key as recently used.","topic":"Hash Map & Design","number":4,"executionMode":"run","entryFunctionName":"LRUCache"}'::jsonb),
  ('debounce-hook', 'Debounce Hook', 'Coding Challenges', 'Easy', 20, 50, 'Implement useDebounce<T>(value, delay) so the returned value only updates after `delay` milliseconds without a change. Cancel the pending timer when the value changes and when the component unmounts.', 'var useDebounce = function(value, delay = 300) {
  // TODO: hold a debounced copy of value.
  return value;
};', ARRAY['setDebounced', 'clearTimeout']::text[], true, false, '[]'::jsonb, '{"hint":"Keep the latest value in state, start a timer inside useEffect, and clear it in the cleanup function.","topic":"React Hooks","number":5,"executionMode":"static"}'::jsonb),
  ('longest-substring-without-repeating-characters', 'Longest Substring Without Repeating Characters', 'Coding Challenges', 'Medium', 25, 50, 'Given a string s, return the length of the longest substring without repeating characters. A substring is a contiguous slice of s. Examples: lengthOfLongestSubstring("abcabcbb") returns 3 ("abc"); lengthOfLongestSubstring("bbbbb") returns 1 ("b"); lengthOfLongestSubstring("pwwkew") returns 3 ("wke"). Constraints: 0 <= s.length <= 5 * 10^4; s may contain English letters, digits, symbols, and spaces. Aim for O(n) time with a sliding window and a map of last-seen indices.', 'var lengthOfLongestSubstring = function(s) {
  // TODO: expand the right edge and move the left edge past duplicates.
  return 0;
};', ARRAY['lastSeen', 'left']::text[], true, false, '[]'::jsonb, '{"hint":"Keep a left pointer and a Map from character to its most recent index. When you see a repeated character inside the current window, jump left to one past its previous index.","topic":"Sliding Window","number":6,"executionMode":"run","entryFunctionName":"lengthOfLongestSubstring"}'::jsonb),
  ('merge-intervals', 'Merge Overlapping Intervals', 'Coding Challenges', 'Medium', 20, 50, 'Implement mergeIntervals(intervals) where each interval is [start, end] with start <= end. Merge any intervals that overlap or touch: [1, 3] and [3, 5] become [1, 5]. Return the merged intervals sorted by start ascending without modifying the input array. Examples: mergeIntervals([[1,3],[2,6],[8,10],[15,18]]) returns [[1,6],[8,10],[15,18]]; mergeIntervals([[1,4],[4,5]]) returns [[1,5]]; mergeIntervals([]) returns []. Constraints: 0 to 10,000 intervals; handle unsorted input, nested intervals, duplicate intervals, and intervals that only touch. Do not mutate the original intervals array or its inner interval arrays.', 'var mergeIntervals = function(intervals) {
  // TODO: sort a copy of the intervals by start, then merge overlapping ranges.
  return intervals;
};', ARRAY['sorted', 'merged']::text[], true, false, '[]'::jsonb, '{"hint":"Sort a copy of the intervals by start. Walk through it while tracking the last merged interval; extend its end when the next start is less than or equal to that end.","topic":"Sorting & Intervals","number":7,"executionMode":"run","entryFunctionName":"mergeIntervals"}'::jsonb),
  ('minimum-window-substring', 'Minimum Window Substring', 'Coding Challenges', 'Hard', 35, 50, 'Given strings s and t, return the shortest substring of s that contains every character of t, including duplicates. If no such substring exists, return an empty string "". Examples: minWindow("ADOBECODEBANC", "ABC") returns "BANC"; minWindow("a", "a") returns "a"; minWindow("a", "aa") returns "". Constraints: 1 <= s.length, t.length <= 10^5; s and t consist of uppercase and lowercase English letters. Aim for O(n + m) time with a sliding window and a character-count map.', 'var minWindow = function(s, t) {
  // TODO: grow the window until it covers t, then shrink from the left.
  return '''';
};', ARRAY['need', 'missing']::text[], true, false, '[]'::jsonb, '{"hint":"Count the characters of t first, then expand right until every required character is covered. Once valid, shrink from the left while recording the shortest window.","topic":"Sliding Window / Map","number":8,"executionMode":"run","entryFunctionName":"minWindow"}'::jsonb)
ON CONFLICT (slug) DO UPDATE
SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  difficulty = EXCLUDED.difficulty,
  duration_mins = EXCLUDED.duration_mins,
  xp_reward = EXCLUDED.xp_reward,
  prompt = EXCLUDED.prompt,
  starter_code = EXCLUDED.starter_code,
  expected_keywords = EXCLUDED.expected_keywords,
  is_active = EXCLUDED.is_active,
  is_daily = EXCLUDED.is_daily,
  options = EXCLUDED.options,
  metadata = EXCLUDED.metadata;

-- 3. Seed/upsert all 40 lr-* Logical Reasoning puzzles (35 XP each)
INSERT INTO public.challenges (
  slug,
  title,
  category,
  difficulty,
  duration_mins,
  xp_reward,
  prompt,
  starter_code,
  expected_keywords,
  is_active,
  is_daily,
  options,
  metadata
)
VALUES
  ('lr-py-01', 'Range Loop Total', 'Logical Reasoning', 'Easy', 2, 35, 'A Python loop adds each number from 1 through 4 into a running total.

What value does the program print?', 'total = 0
for n in range(1, 5):
    total += n
print(total)', ARRAY['python', 'range', 'loop', 'total', 'print']::text[], true, false, '[{"id":"a","label":"10"},{"id":"b","label":"6"},{"id":"c","label":"9"},{"id":"d","label":"15"}]'::jsonb, '{"hint":"Remember that range(1, 5) includes the start value but stops before the end value.","technology":"Python","correctOptionId":"a","answerExplanation":"In Python, range(1, 5) produces 1, 2, 3, and 4, and the loop adds each value to total. The sum is 10, so the print call outputs 10.","contextTerms":["python","range","loop","total","print"],"optionStyle":"code","codeLanguage":"Python"}'::jsonb),
  ('lr-py-02', 'Negative Step Slice', 'Logical Reasoning', 'Easy', 2, 35, 'A Python list is sliced with a negative start index and a negative step.

What list does the print call display?', 'nums = [1, 2, 3, 4, 5]
print(nums[-3::-2])', ARRAY['python', 'list', 'slice', 'step', 'index']::text[], true, false, '[{"id":"a","label":"[3, 1]"},{"id":"b","label":"[3, 5]"},{"id":"c","label":"[5, 3]"},{"id":"d","label":"[1, 3]"}]'::jsonb, '{"hint":"Index -3 refers to the third item from the end, and a step of -2 moves left by two positions.","technology":"Python","correctOptionId":"a","answerExplanation":"The index -3 points to value 3, and the step -2 walks left through the Python list to value 1. The resulting slice is [3, 1], which is printed as shown.","contextTerms":["python","list","slice","step","index"],"optionStyle":"code","codeLanguage":"Python"}'::jsonb),
  ('lr-py-03', 'Letter Frequency Map', 'Logical Reasoning', 'Easy', 2, 35, 'A Python loop counts how many times each letter appears in the word banana.

What two numbers are printed for the letter a and the letter n?', 'counts = {}
for ch in "banana":
    counts[ch] = counts.get(ch, 0) + 1
print(counts["a"], counts["n"])', ARRAY['python', 'dictionary', 'loop', 'count', 'string']::text[], true, false, '[{"id":"a","label":"3 2"},{"id":"b","label":"2 3"},{"id":"c","label":"3 1"},{"id":"d","label":"1 3"}]'::jsonb, '{"hint":"The dictionary starts empty, and get(ch, 0) supplies the current count before adding one.","technology":"Python","correctOptionId":"a","answerExplanation":"The dictionary starts empty, and each character increments its stored count in the Python loop. The word banana contains three a characters and two n characters, so print outputs 3 2.","contextTerms":["python","dictionary","loop","count","string"],"optionStyle":"code","codeLanguage":"Python"}'::jsonb),
  ('lr-py-04', 'Shared Default List', 'Logical Reasoning', 'Medium', 3, 35, 'A Python function uses a list as a default argument and is called twice with different strings.

What does the program print on its first and second calls?', 'def add_item(item, bag=[]):
    bag.append(item)
    return bag

print(add_item("a"))
print(add_item("b"))', ARRAY['python', 'default', 'mutable', 'function', 'list', 'append']::text[], true, false, '[{"id":"a","label":"[''a'']\n[''a'', ''b'']"},{"id":"b","label":"[''a'']\n[''b'']"},{"id":"c","label":"[''a'']\n[]"},{"id":"d","label":"[''a'', ''b'']\n[''a'', ''b'']"}]'::jsonb, '{"hint":"Default argument values are evaluated once when the function is defined, not on every call.","technology":"Python","correctOptionId":"a","answerExplanation":"Python evaluates the default list bag once when the function is defined, so both calls share the same list. The first call returns [''a''], and the second appends to that same list to produce [''a'', ''b''].","contextTerms":["python","default","mutable","function","list","append"],"optionStyle":"code","codeLanguage":"Python"}'::jsonb),
  ('lr-py-05', 'Late Binding Lambdas', 'Logical Reasoning', 'Medium', 3, 35, 'A Python loop stores three lambdas that each return the loop variable.

What list is printed after the lambdas are called?', 'funcs = []
for i in range(3):
    funcs.append(lambda: i)

print([f() for f in funcs])', ARRAY['python', 'lambda', 'closure', 'loop', 'late binding']::text[], true, false, '[{"id":"a","label":"[2, 2, 2]"},{"id":"b","label":"[0, 1, 2]"},{"id":"c","label":"[0, 0, 0]"},{"id":"d","label":"[2, 1, 0]"}]'::jsonb, '{"hint":"Closures capture the variable itself, so check the value of i after the loop finishes.","technology":"Python","correctOptionId":"a","answerExplanation":"The lambdas look up the variable i when they are called, not when they are created. After the Python loop finishes i equals 2, so every function returns 2 and the printed list is [2, 2, 2].","contextTerms":["python","lambda","closure","loop","late binding"],"optionStyle":"code","codeLanguage":"Python"}'::jsonb),
  ('lr-py-06', 'Generator Finally On Close', 'Logical Reasoning', 'Hard', 4, 35, 'A Python generator prints a message before yielding and another inside a finally block.

What lines appear in order when the generator is advanced twice and then closed?', 'def stream():
    try:
        print("start")
        yield 1
        yield 2
    finally:
        print("done")

gen = stream()
print(next(gen))
print(next(gen))
gen.close()', ARRAY['python', 'generator', 'yield', 'finally', 'close', 'exception']::text[], true, false, '[{"id":"a","label":"start\n1\n2\ndone"},{"id":"b","label":"start\n1\n2"},{"id":"c","label":"start\ndone\n1\n2"},{"id":"d","label":"1\n2\ndone"}]'::jsonb, '{"hint":"Calling close() throws GeneratorExit at the paused yield, which still runs the finally block.","technology":"Python","correctOptionId":"a","answerExplanation":"The first next call runs the print before the yield and returns 1, then the second next returns 2. Calling close on the Python generator raises GeneratorExit at the paused yield, so the finally block prints done after 1 and 2.","contextTerms":["python","generator","yield","finally","close","exception"],"optionStyle":"code","codeLanguage":"Python"}'::jsonb),
  ('lr-js-01', 'String Minus Number', 'Logical Reasoning', 'Easy', 2, 35, 'A JavaScript expression mixes a numeric string with subtraction and addition.

What value is printed by console.log?', 'const value = "5" - 2 + 1;
console.log(value);', ARRAY['javascript', 'coercion', 'number', 'subtraction', 'addition', 'console']::text[], true, false, '[{"id":"a","label":"4"},{"id":"b","label":"6"},{"id":"c","label":"\"521\""},{"id":"d","label":"\"32\""}]'::jsonb, '{"hint":"The subtraction operator converts both operands to numbers, while addition can concatenate strings.","technology":"JavaScript","correctOptionId":"a","answerExplanation":"JavaScript converts the string 5 to a number for the subtraction, giving 3. The following addition combines that number with 1 to produce 4, so console.log prints 4.","contextTerms":["javascript","coercion","number","subtraction","addition","console"],"optionStyle":"code","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-js-02', 'Filter And Map Chain', 'Logical Reasoning', 'Easy', 2, 35, 'A JavaScript array is filtered for even numbers and then mapped by multiplying each value by ten.

What string does console.log print?', 'const nums = [1, 2, 3, 4];
const result = nums.filter((n) => n % 2 === 0).map((n) => n * 10);
console.log(result.join("-"));', ARRAY['javascript', 'array', 'filter', 'map', 'callback', 'console']::text[], true, false, '[{"id":"a","label":"20-40"},{"id":"b","label":"10-30"},{"id":"c","label":"2-4"},{"id":"d","label":"20-40-60"}]'::jsonb, '{"hint":"filter keeps the even values first, and then map transforms each remaining value.","technology":"JavaScript","correctOptionId":"a","answerExplanation":"The filter callback keeps the even values 2 and 4, and the map callback multiplies each of them by 10. Joining [20, 40] with a hyphen makes the JavaScript code print 20-40.","contextTerms":["javascript","array","filter","map","callback","console"],"optionStyle":"code","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-js-03', 'Destructuring Defaults', 'Logical Reasoning', 'Easy', 2, 35, 'A JavaScript object is destructured with default values, including a property explicitly set to undefined.

What value is printed?', 'const { a = 1, b = 2 } = { a: 5, b: undefined };
console.log(a + b);', ARRAY['javascript', 'destructuring', 'default', 'object', 'undefined']::text[], true, false, '[{"id":"a","label":"7"},{"id":"b","label":"NaN"},{"id":"c","label":"5"},{"id":"d","label":"6"}]'::jsonb, '{"hint":"Destructuring defaults apply when the property value is undefined, not only when the property is missing.","technology":"JavaScript","correctOptionId":"a","answerExplanation":"Destructuring keeps a as 5 because it is defined, while b is undefined so the default value 2 is used instead. Adding the numbers gives 7, which is printed by the JavaScript console call.","contextTerms":["javascript","destructuring","default","object","undefined"],"optionStyle":"code","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-js-04', 'Event Loop Order', 'Logical Reasoning', 'Medium', 3, 35, 'A JavaScript script logs synchronous messages, schedules a timeout, and queues a resolved promise callback.

In what order are the letters printed?', 'console.log("A");
setTimeout(() => console.log("B"), 0);
Promise.resolve().then(() => console.log("C"));
console.log("D");', ARRAY['javascript', 'promise', 'microtask', 'timeout', 'event loop', 'console']::text[], true, false, '[{"id":"a","label":"A, D, C, B"},{"id":"b","label":"A, B, C, D"},{"id":"c","label":"A, C, B, D"},{"id":"d","label":"A, D, B, C"}]'::jsonb, '{"hint":"Synchronous lines run first, promise callbacks are microtasks, and timers are macrotasks.","technology":"JavaScript","correctOptionId":"a","answerExplanation":"The synchronous console calls print A and D first. The resolved promise callback runs as a microtask before the timer callback, so the JavaScript event loop then prints C and finally B.","contextTerms":["javascript","promise","microtask","timeout","event loop","console"],"optionStyle":"code","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-js-05', 'Var Closure In Loop', 'Logical Reasoning', 'Medium', 3, 35, 'A JavaScript loop with a var counter pushes three arrow functions that return the counter.

What comma-separated string is printed?', 'const fns = [];
for (var i = 0; i < 3; i++) {
  fns.push(() => i);
}
console.log(fns.map((fn) => fn()).join(","));', ARRAY['javascript', 'var', 'closure', 'loop', 'scope', 'function']::text[], true, false, '[{"id":"a","label":"2,2,2"},{"id":"b","label":"0,1,2"},{"id":"c","label":"0,0,0"},{"id":"d","label":"3,3,3"}]'::jsonb, '{"hint":"A var declaration is scoped to the whole function, so all arrow functions close over the same binding.","technology":"JavaScript","correctOptionId":"a","answerExplanation":"The var declaration creates one shared binding for i across the entire loop. After the JavaScript loop ends i is 2, so each arrow function returns 2 and the joined string is 2,2,2.","contextTerms":["javascript","var","closure","loop","scope","function"],"optionStyle":"code","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-js-06', 'Async Function Pause', 'Logical Reasoning', 'Hard', 4, 35, 'A JavaScript async function awaits a resolved promise while surrounding code logs and schedules a timer.

In what order are the numbers printed?', 'async function run() {
  console.log("1");
  await Promise.resolve();
  console.log("2");
}

console.log("3");
run();
console.log("4");
setTimeout(() => console.log("5"), 0);', ARRAY['javascript', 'async', 'await', 'promise', 'microtask', 'timeout']::text[], true, false, '[{"id":"a","label":"3, 1, 4, 2, 5"},{"id":"b","label":"1, 3, 4, 2, 5"},{"id":"c","label":"3, 1, 4, 5, 2"},{"id":"d","label":"3, 4, 1, 2, 5"}]'::jsonb, '{"hint":"Code before the await inside an async function runs synchronously, while code after the await resumes in a microtask.","technology":"JavaScript","correctOptionId":"a","answerExplanation":"Calling run starts its body synchronously and prints 1, while outer logs print 3 then 4. The awaited promise resumes the async function as a microtask to print 2, and the timer prints 5 last in JavaScript.","contextTerms":["javascript","async","await","promise","microtask","timeout"],"optionStyle":"code","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-java-01', 'Post And Pre Increment', 'Logical Reasoning', 'Easy', 2, 35, 'A Java program adds a post-increment expression and a pre-increment expression.

What integer is printed?', 'public class Main {
    public static void main(String[] args) {
        int x = 5;
        System.out.println(x++ + ++x);
    }
}', ARRAY['java', 'increment', 'expression', 'operator', 'print']::text[], true, false, '[{"id":"a","label":"12"},{"id":"b","label":"11"},{"id":"c","label":"13"},{"id":"d","label":"10"}]'::jsonb, '{"hint":"x++ yields the old value before incrementing, then ++x increments again before yielding.","technology":"Java","correctOptionId":"a","answerExplanation":"The post-increment x++ contributes the old value 5 and changes x to 6. Then ++x increments x to 7 and contributes 7, so the Java expression prints 12.","contextTerms":["java","increment","expression","operator","print"],"optionStyle":"code","codeLanguage":"Java"}'::jsonb),
  ('lr-java-02', 'Substring Range', 'Logical Reasoning', 'Easy', 2, 35, 'A Java program takes a substring using a start index and an exclusive end index.

What string is printed?', 'public class Main {
    public static void main(String[] args) {
        String word = "Java";
        System.out.println(word.substring(1, 3));
    }
}', ARRAY['java', 'string', 'substring', 'index', 'print']::text[], true, false, '[{"id":"a","label":"av"},{"id":"b","label":"ava"},{"id":"c","label":"Ja"},{"id":"d","label":"va"}]'::jsonb, '{"hint":"substring(start, end) includes the start index but excludes the end index.","technology":"Java","correctOptionId":"a","answerExplanation":"The substring method starts at index 1, which is the letter a, and stops before index 3. That gives the two characters av, so the Java program prints av.","contextTerms":["java","string","substring","index","print"],"optionStyle":"code","codeLanguage":"Java"}'::jsonb),
  ('lr-java-03', 'ArrayList Remove Overload', 'Logical Reasoning', 'Medium', 3, 35, 'A Java ArrayList of integers has the remove method called with the literal 1.

What list is printed?', 'import java.util.ArrayList;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<Integer> nums = new ArrayList<>();
        nums.add(10);
        nums.add(20);
        nums.add(30);
        nums.remove(1);
        System.out.println(nums);
    }
}', ARRAY['java', 'arraylist', 'remove', 'index', 'list', 'overload']::text[], true, false, '[{"id":"a","label":"[10, 30]"},{"id":"b","label":"[10, 20]"},{"id":"c","label":"[10, 20, 30]"},{"id":"d","label":"[30]"}]'::jsonb, '{"hint":"With a List<Integer>, remove(int index) is chosen over remove(Object value) when the argument is an int literal.","technology":"Java","correctOptionId":"a","answerExplanation":"The call remove(1) matches remove(int index) because the argument is an int literal. Java removes the element at index 1, which is 20, so ArrayList.toString prints [10, 30].","contextTerms":["java","arraylist","remove","index","list","overload"],"optionStyle":"code","codeLanguage":"Java"}'::jsonb),
  ('lr-java-04', 'Return Before Finally', 'Logical Reasoning', 'Hard', 4, 35, 'A Java method returns a value from inside a try block and then changes the local variable in a finally block.

What value does main print?', 'public class Main {
    static int value() {
        int x = 1;
        try {
            return x;
        } finally {
            x = 2;
        }
    }

    public static void main(String[] args) {
        System.out.println(value());
    }
}', ARRAY['java', 'return', 'finally', 'try', 'method', 'variable']::text[], true, false, '[{"id":"a","label":"1"},{"id":"b","label":"2"},{"id":"c","label":"3"},{"id":"d","label":"Compilation error"}]'::jsonb, '{"hint":"The return expression is evaluated before the finally block runs, and its saved result is returned afterward.","technology":"Java","correctOptionId":"a","answerExplanation":"Java evaluates the return expression x while x is 1 and saves that value before executing the finally block. Changing x to 2 inside finally does not replace the saved result, so the method returns 1.","contextTerms":["java","return","finally","try","method","variable"],"optionStyle":"code","codeLanguage":"Java"}'::jsonb),
  ('lr-go-01', 'Slice Index Bounds', 'Logical Reasoning', 'Easy', 2, 35, 'A Go program slices an integer slice from index 1 up to but not including index 4.

What value is printed by fmt.Println?', 'package main

import "fmt"

func main() {
    nums := []int{1, 2, 3, 4, 5}
    fmt.Println(nums[1:4])
}', ARRAY['go', 'slice', 'index', 'range', 'fmt']::text[], true, false, '[{"id":"a","label":"[2 3 4]"},{"id":"b","label":"[2 3]"},{"id":"c","label":"[1 2 3 4]"},{"id":"d","label":"[2 3 4 5]"}]'::jsonb, '{"hint":"A Go slice expression a[low:high] includes low and excludes high.","technology":"Go","correctOptionId":"a","answerExplanation":"The Go slice expression nums[1:4] starts at index 1 and stops before index 4. That keeps the values 2, 3, and 4, which fmt.Println prints as [2 3 4].","contextTerms":["go","slice","index","range","fmt"],"optionStyle":"code","codeLanguage":"Go"}'::jsonb),
  ('lr-go-02', 'Deferred Loop Prints', 'Logical Reasoning', 'Easy', 2, 35, 'A Go loop defers three print calls and then prints a word before main returns.

What single line is printed?', 'package main

import "fmt"

func main() {
    for i := 1; i <= 3; i++ {
        defer fmt.Print(i)
    }
    fmt.Print("done")
}', ARRAY['go', 'defer', 'loop', 'print', 'function']::text[], true, false, '[{"id":"a","label":"done321"},{"id":"b","label":"done123"},{"id":"c","label":"321done"},{"id":"d","label":"123done"}]'::jsonb, '{"hint":"Deferred calls run after the surrounding function returns, in last-in-first-out order.","technology":"Go","correctOptionId":"a","answerExplanation":"The normal print runs first and writes done. Each defer captures its argument immediately, and Go runs deferred calls last-in-first-out, so the loop contributes 3, 2, then 1 to produce done321.","contextTerms":["go","defer","loop","print","function"],"optionStyle":"code","codeLanguage":"Go"}'::jsonb),
  ('lr-go-03', 'Shared Slice Capacity', 'Logical Reasoning', 'Medium', 3, 35, 'A Go program creates a subslice and appends a value while the original slice still has spare capacity.

What two slices are printed?', 'package main

import "fmt"

func main() {
    a := []int{1, 2, 3}
    b := a[:2]
    b = append(b, 9)
    fmt.Println(a, b)
}', ARRAY['go', 'slice', 'append', 'capacity', 'array', 'backing']::text[], true, false, '[{"id":"a","label":"[1 2 9] [1 2 9]"},{"id":"b","label":"[1 2 3] [1 2 9]"},{"id":"c","label":"[1 2 9] [1 2]"},{"id":"d","label":"[1 2 3] [1 2]"}]'::jsonb, '{"hint":"A subslice shares the original backing array, and append reuses that array when capacity allows.","technology":"Go","correctOptionId":"a","answerExplanation":"The subslice b shares the backing array of a and has spare capacity, so appending 9 writes into index 2 of that same array. Both a and b now contain 1, 2, and 9, and fmt.Println prints [1 2 9] [1 2 9].","contextTerms":["go","slice","append","capacity","array","backing"],"optionStyle":"code","codeLanguage":"Go"}'::jsonb),
  ('lr-cs-01', 'Division And Remainder', 'Logical Reasoning', 'Easy', 2, 35, 'A C# program combines integer division and the remainder operator.

What number is printed?', 'using System;

class Program {
    static void Main() {
        int a = 7;
        int b = 2;
        Console.WriteLine(a / b + a % b);
    }
}', ARRAY['c#', 'integer', 'division', 'remainder', 'operator']::text[], true, false, '[{"id":"a","label":"4"},{"id":"b","label":"4.5"},{"id":"c","label":"3"},{"id":"d","label":"5"}]'::jsonb, '{"hint":"Integer division truncates toward zero, and the percent operator returns the remainder.","technology":"C#","correctOptionId":"a","answerExplanation":"In C#, 7 divided by 2 using integers gives 3, and 7 modulo 2 gives 1. Adding those results yields 4, which Console.WriteLine prints.","contextTerms":["c#","integer","division","remainder","operator"],"optionStyle":"code","codeLanguage":"C#"}'::jsonb),
  ('lr-cs-02', 'LINQ Odd Sum', 'Logical Reasoning', 'Easy', 2, 35, 'A C# program uses LINQ to keep odd numbers from an array and sum them.

What number is printed?', 'using System;
using System.Linq;

class Program {
    static void Main() {
        int[] nums = { 1, 2, 3, 4, 5 };
        var result = nums.Where(n => n % 2 == 1).Sum();
        Console.WriteLine(result);
    }
}', ARRAY['c#', 'linq', 'where', 'sum', 'array', 'lambda']::text[], true, false, '[{"id":"a","label":"9"},{"id":"b","label":"6"},{"id":"c","label":"15"},{"id":"d","label":"12"}]'::jsonb, '{"hint":"Where keeps only the values that satisfy the lambda before Sum adds them together.","technology":"C#","correctOptionId":"a","answerExplanation":"The LINQ Where clause keeps the odd values 1, 3, and 5 from the array. Sum then adds those three numbers together, giving 9, which is printed by the C# program.","contextTerms":["c#","linq","where","sum","array","lambda"],"optionStyle":"code","codeLanguage":"C#"}'::jsonb),
  ('lr-cs-03', 'Value And Reference Arguments', 'Logical Reasoning', 'Medium', 3, 35, 'A C# method changes an int parameter and a field on an object parameter.

What two values are printed?', 'using System;

class Box {
    public int Value;
}

class Program {
    static void Change(int number, Box box) {
        number += 10;
        box.Value += 10;
    }

    static void Main() {
        int number = 5;
        var box = new Box { Value = 5 };
        Change(number, box);
        Console.WriteLine($"{number} {box.Value}");
    }
}', ARRAY['c#', 'value type', 'reference type', 'method', 'parameter', 'object']::text[], true, false, '[{"id":"a","label":"5 15"},{"id":"b","label":"15 15"},{"id":"c","label":"15 5"},{"id":"d","label":"5 5"}]'::jsonb, '{"hint":"An int is passed by value, while a class variable holds a reference copied into the method parameter.","technology":"C#","correctOptionId":"a","answerExplanation":"The int argument is passed by value, so changing number inside Change does not affect the caller''s 5. The Box reference is copied, but it points to the same object, so changing box.Value updates it to 15; the C# program prints 5 15.","contextTerms":["c#","value type","reference type","method","parameter","object"],"optionStyle":"code","codeLanguage":"C#"}'::jsonb),
  ('lr-html-01', 'Ordered List Start', 'Logical Reasoning', 'Easy', 2, 35, 'An HTML ordered list starts with the start attribute set to 3.

What numbers are displayed before Alpha and Beta?', '<ol start="3">
  <li>Alpha</li>
  <li>Beta</li>
</ol>', ARRAY['html', 'ordered list', 'ol', 'start', 'list item']::text[], true, false, '[{"id":"a","label":"3 and 4"},{"id":"b","label":"1 and 2"},{"id":"c","label":"3 and 5"},{"id":"d","label":"2 and 3"}]'::jsonb, '{"hint":"The start attribute changes the first number of an ordered list, and following items increment by one.","technology":"HTML","correctOptionId":"a","answerExplanation":"The start attribute on an HTML ordered list sets the first list item to 3. The next li element increments to 4, so Alpha is labeled 3 and Beta is labeled 4.","contextTerms":["html","ordered list","ol","start","list item"],"optionStyle":"text","codeLanguage":"HTML"}'::jsonb),
  ('lr-html-02', 'Inline Emphasis Tags', 'Logical Reasoning', 'Easy', 2, 35, 'An HTML paragraph uses emphasis and strong tags around two words.

Which word is rendered in italics?', '<p>
  Read <em>carefully</em> and <strong>focus</strong>.
</p>', ARRAY['html', 'em', 'strong', 'italic', 'inline', 'document']::text[], true, false, '[{"id":"a","label":"carefully"},{"id":"b","label":"focus"},{"id":"c","label":"carefully and focus"},{"id":"d","label":"none of the words"}]'::jsonb, '{"hint":"em marks emphasized text that browsers usually render in italics, while strong marks importance.","technology":"HTML","correctOptionId":"a","answerExplanation":"The em element represents emphasized text, which browsers display in italics, so carefully is italicized. The strong element marks importance with bold text, so focus is not the italicized HTML word.","contextTerms":["html","em","strong","italic","inline","document"],"optionStyle":"text","codeLanguage":"HTML"}'::jsonb),
  ('lr-html-03', 'Label For Input', 'Logical Reasoning', 'Easy', 2, 35, 'An HTML form associates a label with an email input using matching for and id attributes.

What happens when a user clicks the label text Email?', '<label for="email">Email</label>
<input id="email" type="email" required>', ARRAY['html', 'label', 'input', 'focus', 'form', 'attribute']::text[], true, false, '[{"id":"a","label":"The email input receives focus"},{"id":"b","label":"The form submits immediately"},{"id":"c","label":"The label text becomes editable"},{"id":"d","label":"Nothing happens because labels are not interactive"}]'::jsonb, '{"hint":"A label whose for attribute matches an input id becomes the accessible label for that control.","technology":"HTML","correctOptionId":"a","answerExplanation":"The label for attribute matches the input id email, so the HTML element is associated with that field. Clicking the label focuses the email input so the user can start typing.","contextTerms":["html","label","input","focus","form","attribute"],"optionStyle":"text","codeLanguage":"HTML"}'::jsonb),
  ('lr-html-04', 'Table Header Colspan', 'Logical Reasoning', 'Medium', 3, 35, 'An HTML table gives its header cell a colspan of two above a row with two data cells.

Which description matches the rendered table?', '<table border="1">
  <tr>
    <th colspan="2">Scores</th>
  </tr>
  <tr>
    <td>10</td>
    <td>20</td>
  </tr>
</table>', ARRAY['html', 'table', 'colspan', 'header', 'cell', 'column']::text[], true, false, '[{"id":"a","label":"Scores spans both data columns above 10 and 20"},{"id":"b","label":"Scores spans one column and 20 wraps below it"},{"id":"c","label":"The table has three columns in every row"},{"id":"d","label":"colspan merges the 10 and 20 cells into one cell"}]'::jsonb, '{"hint":"colspan tells a table cell how many columns it should stretch across in its row.","technology":"HTML","correctOptionId":"a","answerExplanation":"The colspan attribute set to 2 makes the Scores header stretch across both columns of the HTML table. The second row then places 10 in the first column and 20 in the second, so the header sits above both data cells.","contextTerms":["html","table","colspan","header","cell","column"],"optionStyle":"text","codeLanguage":"HTML"}'::jsonb),
  ('lr-css-01', 'Selector Specificity Order', 'Logical Reasoning', 'Easy', 2, 35, 'A CSS stylesheet sets paragraph colors with an element selector, a class selector, and an ID selector.

What color is the paragraph rendered in?', '<style>
  p { color: blue; }
  .note { color: green; }
  #intro { color: red; }
</style>
<p id="intro" class="note">Hello</p>', ARRAY['css', 'specificity', 'selector', 'id', 'class', 'color']::text[], true, false, '[{"id":"a","label":"red"},{"id":"b","label":"green"},{"id":"c","label":"blue"},{"id":"d","label":"black"}]'::jsonb, '{"hint":"ID selectors have higher specificity than class selectors, which beat element selectors.","technology":"CSS","correctOptionId":"a","answerExplanation":"The ID selector #intro has higher CSS specificity than the class selector .note and the element selector p. All three rules target the same paragraph, so the red declaration wins and the text renders red.","contextTerms":["css","specificity","selector","id","class","color"],"optionStyle":"text","codeLanguage":"CSS"}'::jsonb),
  ('lr-css-02', 'Content Box Width', 'Logical Reasoning', 'Easy', 2, 35, 'A CSS box uses the default content-box sizing with a width, padding, and border.

What is the total rendered width of the box?', '.box {
  width: 100px;
  padding: 10px;
  border: 5px solid black;
  box-sizing: content-box;
}', ARRAY['css', 'box-sizing', 'content-box', 'width', 'padding', 'border']::text[], true, false, '[{"id":"a","label":"130px"},{"id":"b","label":"100px"},{"id":"c","label":"120px"},{"id":"d","label":"110px"}]'::jsonb, '{"hint":"With content-box, the declared width covers only the content; padding and border are added on both sides.","technology":"CSS","correctOptionId":"a","answerExplanation":"With content-box sizing, the 100px width applies only to the content area. Left and right padding add 20px and left and right border add 10px, so the CSS box renders at 130px total width.","contextTerms":["css","box-sizing","content-box","width","padding","border"],"optionStyle":"code","codeLanguage":"CSS"}'::jsonb),
  ('lr-css-03', 'Flex Grow Equal Items', 'Logical Reasoning', 'Medium', 3, 35, 'A CSS flex container is 300px wide and contains three flex items with flex: 1.

How wide is each item in the rendered layout?', '.container {
  display: flex;
  width: 300px;
}
.item {
  flex: 1;
}', ARRAY['css', 'flex', 'flex-basis', 'container', 'item', 'width']::text[], true, false, '[{"id":"a","label":"Each item is 100px wide"},{"id":"b","label":"Each item is 300px wide"},{"id":"c","label":"The first item is 300px wide and the others are 0px"},{"id":"d","label":"Each item is 90px wide"}]'::jsonb, '{"hint":"flex: 1 expands to flex-grow 1, flex-shrink 1, and flex-basis 0%, so free space is divided equally.","technology":"CSS","correctOptionId":"a","answerExplanation":"Applying flex: 1 sets each CSS item''s flex-basis to 0% and lets all three grow equally. The 300px container space is split into three equal shares, so each flex item becomes 100px wide.","contextTerms":["css","flex","flex-basis","container","item","width"],"optionStyle":"text","codeLanguage":"CSS"}'::jsonb),
  ('lr-react-01', 'Zero Renders In JSX', 'Logical Reasoning', 'Easy', 2, 35, 'A React component renders a numeric prop with a logical AND expression inside JSX.

What text appears inside the div when unread is 0?', 'function Notice({ unread }) {
  return <div>{unread && <p>You have mail</p>}</div>;
}

// Rendered as:
// <Notice unread={0} />', ARRAY['react', 'render', 'conditional', 'falsy', 'jsx', 'component']::text[], true, false, '[{"id":"a","label":"0"},{"id":"b","label":"You have mail"},{"id":"c","label":"Nothing (an empty div)"},{"id":"d","label":"false"}]'::jsonb, '{"hint":"The && operator returns its left operand when that operand is falsy, and React renders the number 0.","technology":"React","correctOptionId":"a","answerExplanation":"Because unread is the number 0, the logical AND expression evaluates to 0 instead of the paragraph element. React renders that number directly, so the component outputs a div containing the text 0.","contextTerms":["react","render","conditional","falsy","jsx","component"],"optionStyle":"text","codeLanguage":"JSX"}'::jsonb),
  ('lr-react-02', 'State Update On Click', 'Logical Reasoning', 'Easy', 2, 35, 'A React component stores a theme string in state and updates it inside a button click handler.

What text does the button show after the user clicks it once?', 'function ThemeButton() {
  const [theme, setTheme] = useState("light");
  return (
    <button onClick={() => setTheme("dark")}>
      {theme}
    </button>
  );
}', ARRAY['react', 'state', 'usestate', 'render', 'click', 'component']::text[], true, false, '[{"id":"a","label":"dark"},{"id":"b","label":"light"},{"id":"c","label":"undefined"},{"id":"d","label":"\"\""}]'::jsonb, '{"hint":"Calling a state setter triggers a new render, and the button reads the updated state value.","technology":"React","correctOptionId":"a","answerExplanation":"The click handler calls setTheme with the value dark, which schedules a new React render. During that render the state variable theme is dark, so the button displays dark.","contextTerms":["react","state","usestate","render","click","component"],"optionStyle":"code","codeLanguage":"JSX"}'::jsonb),
  ('lr-react-03', 'Stale Interval Closure', 'Logical Reasoning', 'Medium', 3, 35, 'A React component starts a setInterval inside useEffect with an empty dependency array and updates count from the captured variable.

Ignoring StrictMode, what count is displayed after several interval ticks?', 'function Ticker() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setCount(count + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return <p>{count}</p>;
}', ARRAY['react', 'useeffect', 'closure', 'stale', 'interval', 'state']::text[], true, false, '[{"id":"a","label":"1"},{"id":"b","label":"2"},{"id":"c","label":"3"},{"id":"d","label":"It increases on every tick"}]'::jsonb, '{"hint":"The interval callback closes over the count value from the first render because the effect never re-runs.","technology":"React","correctOptionId":"a","answerExplanation":"The effect runs once after the first React render, so its interval callback permanently captures count as 0. Every tick calls setCount with 0 + 1, which keeps the state at 1 instead of accumulating.","contextTerms":["react","useeffect","closure","stale","interval","state"],"optionStyle":"text","codeLanguage":"JSX"}'::jsonb),
  ('lr-react-04', 'Functional Updater Batch', 'Logical Reasoning', 'Medium', 3, 35, 'A React click handler calls a state setter three times using functional updater functions.

What number does the button display after one click?', 'function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    setCount((c) => c + 1);
    setCount((c) => c + 1);
    setCount((c) => c + 1);
  }

  return <button onClick={handleClick}>{count}</button>;
}', ARRAY['react', 'state', 'setstate', 'functional update', 'batch', 'render']::text[], true, false, '[{"id":"a","label":"3"},{"id":"b","label":"1"},{"id":"c","label":"0"},{"id":"d","label":"2"}]'::jsonb, '{"hint":"Each functional updater receives the latest pending state, so the updates build on one another.","technology":"React","correctOptionId":"a","answerExplanation":"Each functional updater receives the latest queued value instead of the same stale count. React processes the three updates in order from 0 to 3, so the button re-renders with 3.","contextTerms":["react","state","setstate","functional update","batch","render"],"optionStyle":"code","codeLanguage":"JSX"}'::jsonb),
  ('lr-react-05', 'Effect Derived Double', 'Logical Reasoning', 'Hard', 4, 35, 'A React component keeps a doubled value in separate state and updates it inside useEffect whenever count changes.

Ignoring StrictMode, what final text is shown after one button click?', 'function App() {
  const [count, setCount] = useState(0);
  const [doubled, setDoubled] = useState(0);

  useEffect(() => {
    setDoubled(count * 2);
  }, [count]);

  return (
    <button onClick={() => setCount(count + 1)}>
      {count}/{doubled}
    </button>
  );
}', ARRAY['react', 'useeffect', 'state', 'render', 'dependency', 'derived']::text[], true, false, '[{"id":"a","label":"1/2"},{"id":"b","label":"1/0"},{"id":"c","label":"2/4"},{"id":"d","label":"0/0"}]'::jsonb, '{"hint":"The click render uses the old doubled value, then the effect runs and schedules a second render with the new value.","technology":"React","correctOptionId":"a","answerExplanation":"Clicking sets count to 1 and renders 1/0 first, then the effect runs because count changed. The effect calls setDoubled with 1 * 2, triggering another React render that displays the final text 1/2.","contextTerms":["react","useeffect","state","render","dependency","derived"],"optionStyle":"code","codeLanguage":"JSX"}'::jsonb),
  ('lr-redux-01', 'Counter Reducer Sequence', 'Logical Reasoning', 'Easy', 2, 35, 'A Redux counter reducer handles increment and decrement actions starting from a count of zero.

What is state.count after the three dispatched actions?', 'const initialState = { count: 0 };

function counterReducer(state = initialState, action) {
  switch (action.type) {
    case ''increment'':
      return { ...state, count: state.count + 1 };
    case ''decrement'':
      return { ...state, count: state.count - 1 };
    default:
      return state;
  }
}

// Dispatched actions:
// increment, increment, decrement', ARRAY['redux', 'reducer', 'action', 'dispatch', 'state', 'increment']::text[], true, false, '[{"id":"a","label":"1"},{"id":"b","label":"2"},{"id":"c","label":"3"},{"id":"d","label":"0"}]'::jsonb, '{"hint":"Each action returns a new state object, and the initial state is used only when state is undefined.","technology":"Redux","correctOptionId":"a","answerExplanation":"The counter starts at 0, the first two increment actions raise it to 2, and the decrement action lowers it by one. The Redux reducer therefore leaves state.count equal to 1.","contextTerms":["redux","reducer","action","dispatch","state","increment"],"optionStyle":"code","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-redux-02', 'Immutable Spread Update', 'Logical Reasoning', 'Easy', 2, 35, 'A Redux reducer returns a spread copy of the state object with an updated score field.

Which statement correctly describes next and the original state?', 'const state = { user: ''Maya'', score: 10 };

function reducer(state, action) {
  if (action.type === ''addPoints'') {
    return { ...state, score: state.score + action.payload };
  }
  return state;
}

const next = reducer(state, { type: ''addPoints'', payload: 5 });', ARRAY['redux', 'reducer', 'immutability', 'spread', 'payload', 'state']::text[], true, false, '[{"id":"a","label":"next is a new object with user Maya and score 15, while state keeps score 10"},{"id":"b","label":"next and state are the same object with score 15"},{"id":"c","label":"next has score 15 and user undefined"},{"id":"d","label":"next has score 5 while state has score 15"}]'::jsonb, '{"hint":"Object spread copies existing properties into a new object before overriding the score key.","technology":"Redux","correctOptionId":"a","answerExplanation":"Object spread creates a new object that keeps the existing user value and overrides score with 10 plus 5. The original Redux state object is not mutated, so next has score 15 while state still has score 10.","contextTerms":["redux","reducer","immutability","spread","payload","state"],"optionStyle":"text","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-redux-03', 'Cart Reducer Totals', 'Logical Reasoning', 'Medium', 3, 35, 'A Redux cart reducer appends each payload item and recomputes total from the new array.

After three dispatched add actions, how many items are in the cart and what is the total?', 'function cartReducer(state = { items: [], total: 0 }, action) {
  switch (action.type) {
    case ''add'': {
      const nextItems = [...state.items, action.payload];
      return {
        items: nextItems,
        total: nextItems.reduce((sum, item) => sum + item.price, 0),
      };
    }
    default:
      return state;
  }
}

let state = cartReducer(undefined, { type: ''add'', payload: { name: ''Pen'', price: 3 } });
state = cartReducer(state, { type: ''add'', payload: { name: ''Book'', price: 12 } });
state = cartReducer(state, { type: ''add'', payload: { name: ''Pen'', price: 3 } });', ARRAY['redux', 'reducer', 'state', 'action', 'payload', 'total', 'items']::text[], true, false, '[{"id":"a","label":"3 items with total 18"},{"id":"b","label":"2 items with total 15"},{"id":"c","label":"3 items with total 15"},{"id":"d","label":"2 items with total 18"}]'::jsonb, '{"hint":"Each add action keeps the previous items, appends the new payload, and recalculates the sum from scratch.","technology":"Redux","correctOptionId":"a","answerExplanation":"Each dispatched add action appends its payload to a new items array and reduces all prices to compute total. Three payloads priced 3, 12, and 3 remain in the Redux cart, so there are 3 items with total 18.","contextTerms":["redux","reducer","state","action","payload","total","items"],"optionStyle":"text","codeLanguage":"JavaScript"}'::jsonb),
  ('lr-dart-01', 'Dart Loop Sum', 'Logical Reasoning', 'Easy', 2, 35, 'A Dart loop adds the numbers from 1 through 4 into a count variable.

What number does the program print?', 'void main() {
  var count = 0;
  for (var i = 1; i <= 4; i++) {
    count += i;
  }
  print(count);
}', ARRAY['dart', 'loop', 'count', 'print', 'variable']::text[], true, false, '[{"id":"a","label":"10"},{"id":"b","label":"6"},{"id":"c","label":"4"},{"id":"d","label":"15"}]'::jsonb, '{"hint":"The loop runs while i is less than or equal to 4, so all four numbers are included.","technology":"Dart","correctOptionId":"a","answerExplanation":"The Dart loop starts at 1 and keeps adding each value while i is at most 4. Those values sum to 10, so print outputs 10.","contextTerms":["dart","loop","count","print","variable"],"optionStyle":"code","codeLanguage":"Dart"}'::jsonb),
  ('lr-dart-02', 'Dart Where And Map', 'Logical Reasoning', 'Medium', 3, 35, 'A Dart list is filtered with where for even numbers and transformed with map to square each value.

What list does the program print?', 'void main() {
  final numbers = [1, 2, 3, 4, 5];
  final result = numbers.where((n) => n.isEven).map((n) => n * n).toList();
  print(result);
}', ARRAY['dart', 'list', 'where', 'map', 'tolist', 'iterable']::text[], true, false, '[{"id":"a","label":"[4, 16]"},{"id":"b","label":"[2, 4]"},{"id":"c","label":"[1, 9, 25]"},{"id":"d","label":"[4, 9, 16]"}]'::jsonb, '{"hint":"where keeps only values that satisfy the predicate, and map creates a lazy iterable that toList materializes.","technology":"Dart","correctOptionId":"a","answerExplanation":"The where call keeps the even values 2 and 4 from the Dart list, and map squares each of them. Calling toList produces [4, 16], which print displays.","contextTerms":["dart","list","where","map","tolist","iterable"],"optionStyle":"code","codeLanguage":"Dart"}'::jsonb),
  ('lr-dart-03', 'Map Update And PutIfAbsent', 'Logical Reasoning', 'Medium', 3, 35, 'A Dart map updates an existing score, inserts a missing key, and prints its values in insertion order.

What list of values does the program print?', 'void main() {
  final scores = {''Ana'': 90, ''Ben'': 75};
  scores.update(''Ben'', (value) => value + 10, ifAbsent: () => 0);
  scores.putIfAbsent(''Cy'', () => 80);
  print(scores.values.toList());
}', ARRAY['dart', 'map', 'update', 'putifabsent', 'values', 'insertion order']::text[], true, false, '[{"id":"a","label":"[90, 85, 80]"},{"id":"b","label":"[90, 75, 80]"},{"id":"c","label":"[80, 85, 90]"},{"id":"d","label":"[90, 85, 80, 0]"}]'::jsonb, '{"hint":"update changes an existing key, putIfAbsent adds the new key at the end, and Dart maps preserve insertion order.","technology":"Dart","correctOptionId":"a","answerExplanation":"The Dart map update changes Ben from 75 to 85, while putIfAbsent adds Cy with value 80 after the existing keys. Dart map literals preserve insertion order Ana, Ben, then Cy, so values.toList prints [90, 85, 80].","contextTerms":["dart","map","update","putifabsent","values","insertion order"],"optionStyle":"code","codeLanguage":"Dart"}'::jsonb)
ON CONFLICT (slug) DO UPDATE
SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  difficulty = EXCLUDED.difficulty,
  duration_mins = EXCLUDED.duration_mins,
  xp_reward = EXCLUDED.xp_reward,
  prompt = EXCLUDED.prompt,
  starter_code = EXCLUDED.starter_code,
  expected_keywords = EXCLUDED.expected_keywords,
  is_active = EXCLUDED.is_active,
  is_daily = EXCLUDED.is_daily,
  options = EXCLUDED.options,
  metadata = EXCLUDED.metadata;

-- 4. Private server-verified answers for every lr-* Logical Reasoning puzzle
INSERT INTO private.challenge_answers (challenge_id, correct_answer, explanation)
SELECT c.id, answers.correct_answer, answers.explanation
FROM (
  VALUES
  ('lr-py-01', '10', 'In Python, range(1, 5) produces 1, 2, 3, and 4, and the loop adds each value to total. The sum is 10, so the print call outputs 10.'),
  ('lr-py-02', '[3, 1]', 'The index -3 points to value 3, and the step -2 walks left through the Python list to value 1. The resulting slice is [3, 1], which is printed as shown.'),
  ('lr-py-03', '3 2', 'The dictionary starts empty, and each character increments its stored count in the Python loop. The word banana contains three a characters and two n characters, so print outputs 3 2.'),
  ('lr-py-04', '[''a'']
[''a'', ''b'']', 'Python evaluates the default list bag once when the function is defined, so both calls share the same list. The first call returns [''a''], and the second appends to that same list to produce [''a'', ''b''].'),
  ('lr-py-05', '[2, 2, 2]', 'The lambdas look up the variable i when they are called, not when they are created. After the Python loop finishes i equals 2, so every function returns 2 and the printed list is [2, 2, 2].'),
  ('lr-py-06', 'start
1
2
done', 'The first next call runs the print before the yield and returns 1, then the second next returns 2. Calling close on the Python generator raises GeneratorExit at the paused yield, so the finally block prints done after 1 and 2.'),
  ('lr-js-01', '4', 'JavaScript converts the string 5 to a number for the subtraction, giving 3. The following addition combines that number with 1 to produce 4, so console.log prints 4.'),
  ('lr-js-02', '20-40', 'The filter callback keeps the even values 2 and 4, and the map callback multiplies each of them by 10. Joining [20, 40] with a hyphen makes the JavaScript code print 20-40.'),
  ('lr-js-03', '7', 'Destructuring keeps a as 5 because it is defined, while b is undefined so the default value 2 is used instead. Adding the numbers gives 7, which is printed by the JavaScript console call.'),
  ('lr-js-04', 'A, D, C, B', 'The synchronous console calls print A and D first. The resolved promise callback runs as a microtask before the timer callback, so the JavaScript event loop then prints C and finally B.'),
  ('lr-js-05', '2,2,2', 'The var declaration creates one shared binding for i across the entire loop. After the JavaScript loop ends i is 2, so each arrow function returns 2 and the joined string is 2,2,2.'),
  ('lr-js-06', '3, 1, 4, 2, 5', 'Calling run starts its body synchronously and prints 1, while outer logs print 3 then 4. The awaited promise resumes the async function as a microtask to print 2, and the timer prints 5 last in JavaScript.'),
  ('lr-java-01', '12', 'The post-increment x++ contributes the old value 5 and changes x to 6. Then ++x increments x to 7 and contributes 7, so the Java expression prints 12.'),
  ('lr-java-02', 'av', 'The substring method starts at index 1, which is the letter a, and stops before index 3. That gives the two characters av, so the Java program prints av.'),
  ('lr-java-03', '[10, 30]', 'The call remove(1) matches remove(int index) because the argument is an int literal. Java removes the element at index 1, which is 20, so ArrayList.toString prints [10, 30].'),
  ('lr-java-04', '1', 'Java evaluates the return expression x while x is 1 and saves that value before executing the finally block. Changing x to 2 inside finally does not replace the saved result, so the method returns 1.'),
  ('lr-go-01', '[2 3 4]', 'The Go slice expression nums[1:4] starts at index 1 and stops before index 4. That keeps the values 2, 3, and 4, which fmt.Println prints as [2 3 4].'),
  ('lr-go-02', 'done321', 'The normal print runs first and writes done. Each defer captures its argument immediately, and Go runs deferred calls last-in-first-out, so the loop contributes 3, 2, then 1 to produce done321.'),
  ('lr-go-03', '[1 2 9] [1 2 9]', 'The subslice b shares the backing array of a and has spare capacity, so appending 9 writes into index 2 of that same array. Both a and b now contain 1, 2, and 9, and fmt.Println prints [1 2 9] [1 2 9].'),
  ('lr-cs-01', '4', 'In C#, 7 divided by 2 using integers gives 3, and 7 modulo 2 gives 1. Adding those results yields 4, which Console.WriteLine prints.'),
  ('lr-cs-02', '9', 'The LINQ Where clause keeps the odd values 1, 3, and 5 from the array. Sum then adds those three numbers together, giving 9, which is printed by the C# program.'),
  ('lr-cs-03', '5 15', 'The int argument is passed by value, so changing number inside Change does not affect the caller''s 5. The Box reference is copied, but it points to the same object, so changing box.Value updates it to 15; the C# program prints 5 15.'),
  ('lr-html-01', '3 and 4', 'The start attribute on an HTML ordered list sets the first list item to 3. The next li element increments to 4, so Alpha is labeled 3 and Beta is labeled 4.'),
  ('lr-html-02', 'carefully', 'The em element represents emphasized text, which browsers display in italics, so carefully is italicized. The strong element marks importance with bold text, so focus is not the italicized HTML word.'),
  ('lr-html-03', 'The email input receives focus', 'The label for attribute matches the input id email, so the HTML element is associated with that field. Clicking the label focuses the email input so the user can start typing.'),
  ('lr-html-04', 'Scores spans both data columns above 10 and 20', 'The colspan attribute set to 2 makes the Scores header stretch across both columns of the HTML table. The second row then places 10 in the first column and 20 in the second, so the header sits above both data cells.'),
  ('lr-css-01', 'red', 'The ID selector #intro has higher CSS specificity than the class selector .note and the element selector p. All three rules target the same paragraph, so the red declaration wins and the text renders red.'),
  ('lr-css-02', '130px', 'With content-box sizing, the 100px width applies only to the content area. Left and right padding add 20px and left and right border add 10px, so the CSS box renders at 130px total width.'),
  ('lr-css-03', 'Each item is 100px wide', 'Applying flex: 1 sets each CSS item''s flex-basis to 0% and lets all three grow equally. The 300px container space is split into three equal shares, so each flex item becomes 100px wide.'),
  ('lr-react-01', '0', 'Because unread is the number 0, the logical AND expression evaluates to 0 instead of the paragraph element. React renders that number directly, so the component outputs a div containing the text 0.'),
  ('lr-react-02', 'dark', 'The click handler calls setTheme with the value dark, which schedules a new React render. During that render the state variable theme is dark, so the button displays dark.'),
  ('lr-react-03', '1', 'The effect runs once after the first React render, so its interval callback permanently captures count as 0. Every tick calls setCount with 0 + 1, which keeps the state at 1 instead of accumulating.'),
  ('lr-react-04', '3', 'Each functional updater receives the latest queued value instead of the same stale count. React processes the three updates in order from 0 to 3, so the button re-renders with 3.'),
  ('lr-react-05', '1/2', 'Clicking sets count to 1 and renders 1/0 first, then the effect runs because count changed. The effect calls setDoubled with 1 * 2, triggering another React render that displays the final text 1/2.'),
  ('lr-redux-01', '1', 'The counter starts at 0, the first two increment actions raise it to 2, and the decrement action lowers it by one. The Redux reducer therefore leaves state.count equal to 1.'),
  ('lr-redux-02', 'next is a new object with user Maya and score 15, while state keeps score 10', 'Object spread creates a new object that keeps the existing user value and overrides score with 10 plus 5. The original Redux state object is not mutated, so next has score 15 while state still has score 10.'),
  ('lr-redux-03', '3 items with total 18', 'Each dispatched add action appends its payload to a new items array and reduces all prices to compute total. Three payloads priced 3, 12, and 3 remain in the Redux cart, so there are 3 items with total 18.'),
  ('lr-dart-01', '10', 'The Dart loop starts at 1 and keeps adding each value while i is at most 4. Those values sum to 10, so print outputs 10.'),
  ('lr-dart-02', '[4, 16]', 'The where call keeps the even values 2 and 4 from the Dart list, and map squares each of them. Calling toList produces [4, 16], which print displays.'),
  ('lr-dart-03', '[90, 85, 80]', 'The Dart map update changes Ben from 75 to 85, while putIfAbsent adds Cy with value 80 after the existing keys. Dart map literals preserve insertion order Ana, Ben, then Cy, so values.toList prints [90, 85, 80].')
) AS answers(slug, correct_answer, explanation)
JOIN public.challenges c ON c.slug = answers.slug
ON CONFLICT (challenge_id) DO UPDATE
SET
  correct_answer = EXCLUDED.correct_answer,
  explanation = EXCLUDED.explanation;

-- 5. Server-authoritative Logical Reasoning checker with stable idempotent
--    award reference lr:<slug>:<user_id>
CREATE OR REPLACE FUNCTION public.verify_reasoning_answer(p_challenge_id uuid, p_answer text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_slug text;
  v_correct text;
  v_explanation text;
  v_is_match boolean;
  v_xp integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT slug INTO v_slug
  FROM public.challenges
  WHERE id = p_challenge_id;

  SELECT correct_answer, explanation INTO v_correct, v_explanation
  FROM private.challenge_answers
  WHERE challenge_id = p_challenge_id;

  IF v_correct IS NULL THEN
    RETURN jsonb_build_object(
      'correct', false,
      'explanation', 'No server answer configured for this challenge.',
      'xp_awarded', 0
    );
  END IF;

  v_is_match := lower(trim(COALESCE(p_answer, ''))) = lower(trim(v_correct));

  INSERT INTO public.challenge_submissions (
    challenge_id,
    user_id,
    code,
    status,
    xp_awarded,
    attempts,
    updated_at
  )
  VALUES (
    p_challenge_id,
    v_uid,
    COALESCE(p_answer, ''),
    CASE WHEN v_is_match THEN 'passed' ELSE 'failed' END,
    0,
    1,
    now()
  )
  ON CONFLICT (challenge_id, user_id) DO UPDATE
  SET
    code = EXCLUDED.code,
    status = CASE
      WHEN public.challenge_submissions.status = 'passed' THEN 'passed'
      ELSE EXCLUDED.status
    END,
    attempts = public.challenge_submissions.attempts + 1,
    updated_at = now();

  IF v_is_match THEN
    SELECT COALESCE(public.award_activity_xp(
      'reasoning_solved',
      'lr:' || COALESCE(v_slug, p_challenge_id::text) || ':' || v_uid::text
    ), 0)
    INTO v_xp;

    IF v_xp > 0 THEN
      UPDATE public.challenge_submissions
      SET xp_awarded = GREATEST(xp_awarded, v_xp)
      WHERE challenge_id = p_challenge_id
        AND user_id = v_uid;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'correct', v_is_match,
    'explanation', CASE
      WHEN v_is_match THEN v_explanation
      ELSE 'Not quite right — review the logic and try again.'
    END,
    'xp_awarded', v_xp
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_reasoning_answer(uuid, text) TO authenticated;

-- 6. Leaderboard view: keep existing columns/order and add real solved_count
CREATE OR REPLACE VIEW public.leaderboard_view AS
SELECT
  p.id,
  p.full_name,
  p.avatar_url,
  p.batch_code,
  p.domain,
  p.total_xp,
  p.current_streak,
  COALESCE((
    SELECT SUM(a.points)
    FROM public.activity_logs a
    WHERE a.user_id = p.id AND a.created_at >= now() - interval '7 days'
  ), 0)::integer AS weekly_xp,
  RANK() OVER (ORDER BY p.total_xp DESC, p.current_streak DESC, p.created_at ASC)::integer AS rank,
  COALESCE((
    SELECT COUNT(DISTINCT cs.challenge_id)::integer
    FROM public.challenge_submissions cs
    WHERE cs.user_id = p.id AND cs.status = 'passed'
  ), 0)::integer AS solved_count
FROM public.profiles p
WHERE p.is_banned = false;
