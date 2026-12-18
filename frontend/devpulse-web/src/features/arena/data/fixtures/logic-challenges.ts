import type { ArenaChallengeDefinition } from '../../types/arena';

export const LOGIC_XP_BY_DIFFICULTY = {
  Easy: 35,
  Medium: 35,
  Hard: 35,
} as const;

export type LogicDifficulty = keyof typeof LOGIC_XP_BY_DIFFICULTY;

export const LOGIC_DURATION_BY_DIFFICULTY: Record<LogicDifficulty, string> = {
  Easy: '2 mins',
  Medium: '3 mins',
  Hard: '4 mins',
};

export const LOGIC_TECHNOLOGIES = [
  'Python',
  'JavaScript',
  'Java',
  'Go',
  'C#',
  'HTML',
  'CSS',
  'React',
  'Redux',
  'Dart',
] as const;

export type LogicTechnology = (typeof LOGIC_TECHNOLOGIES)[number];

export type LogicChallengeMetadata = {
  technology: LogicTechnology;
  correctOptionId: string;
  answerExplanation: string;
  contextTerms: string[];
  optionStyle: 'code' | 'text';
  codeLanguage?: string;
  [key: string]: unknown;
};

export interface LogicChallengeDefinition
  extends Omit<ArenaChallengeDefinition, 'category' | 'metadata' | 'options'> {
  category: 'logic';
  metadata: LogicChallengeMetadata;
  options: Array<{ id: string; label: string }>;
}

interface LogicQuestionSeed {
  id: string;
  title: string;
  technology: LogicTechnology;
  difficulty: LogicDifficulty;
  description: string;
  promptDetails: string;
  starterCode: string;
  hint: string;
  contextTerms: string[];
  options: [string, string, string, string];
  correctOptionId: 'a' | 'b' | 'c' | 'd';
  answerExplanation: string;
  optionStyle: 'code' | 'text';
  codeLanguage?: string;
}

const OPTION_IDS = ['a', 'b', 'c', 'd'] as const;

function defineLogicChallenge(seed: LogicQuestionSeed): LogicChallengeDefinition {
  return {
    id: seed.id,
    title: seed.title,
    category: 'logic',
    difficulty: seed.difficulty,
    xp: LOGIC_XP_BY_DIFFICULTY[seed.difficulty],
    actionType: 'reasoning_solved',
    duration: LOGIC_DURATION_BY_DIFFICULTY[seed.difficulty],
    language: 'text',
    description: seed.description,
    promptDetails: seed.promptDetails,
    starterCode: seed.starterCode,
    hint: seed.hint,
    testCases: [],
    expectedKeywords: seed.contextTerms,
    metadata: {
      technology: seed.technology,
      correctOptionId: seed.correctOptionId,
      answerExplanation: seed.answerExplanation,
      contextTerms: seed.contextTerms,
      optionStyle: seed.optionStyle,
      codeLanguage: seed.codeLanguage ?? seed.technology,
      hint: seed.hint,
    },
    options: OPTION_IDS.map((id, index) => ({
      id,
      label: seed.options[index],
    })),
    dataSource: 'static-fallback',
    curatedId: seed.id,
  };
}

const LOGIC_QUESTION_SEEDS: LogicQuestionSeed[] = [
  // -------------------------------------------------------------------------
  // Python (6): 3 Easy, 2 Medium, 1 Hard
  // -------------------------------------------------------------------------
  {
    id: 'lr-py-01',
    title: 'Range Loop Total',
    technology: 'Python',
    difficulty: 'Easy',
    description: 'A Python loop adds each number from 1 through 4 into a running total.',
    promptDetails: 'What value does the program print?',
    starterCode: `total = 0
for n in range(1, 5):
    total += n
print(total)`,
    hint: 'Remember that range(1, 5) includes the start value but stops before the end value.',
    contextTerms: ['python', 'range', 'loop', 'total', 'print'],
    options: ['10', '6', '9', '15'],
    correctOptionId: 'a',
    answerExplanation:
      'In Python, range(1, 5) produces 1, 2, 3, and 4, and the loop adds each value to total. The sum is 10, so the print call outputs 10.',
    optionStyle: 'code',
  },
  {
    id: 'lr-py-02',
    title: 'Negative Step Slice',
    technology: 'Python',
    difficulty: 'Easy',
    description: 'A Python list is sliced with a negative start index and a negative step.',
    promptDetails: 'What list does the print call display?',
    starterCode: `nums = [1, 2, 3, 4, 5]
print(nums[-3::-2])`,
    hint: 'Index -3 refers to the third item from the end, and a step of -2 moves left by two positions.',
    contextTerms: ['python', 'list', 'slice', 'step', 'index'],
    options: ['[3, 1]', '[3, 5]', '[5, 3]', '[1, 3]'],
    correctOptionId: 'a',
    answerExplanation:
      'The index -3 points to value 3, and the step -2 walks left through the Python list to value 1. The resulting slice is [3, 1], which is printed as shown.',
    optionStyle: 'code',
  },
  {
    id: 'lr-py-03',
    title: 'Letter Frequency Map',
    technology: 'Python',
    difficulty: 'Easy',
    description: 'A Python loop counts how many times each letter appears in the word banana.',
    promptDetails: 'What two numbers are printed for the letter a and the letter n?',
    starterCode: `counts = {}
for ch in "banana":
    counts[ch] = counts.get(ch, 0) + 1
print(counts["a"], counts["n"])`,
    hint: 'The dictionary starts empty, and get(ch, 0) supplies the current count before adding one.',
    contextTerms: ['python', 'dictionary', 'loop', 'count', 'string'],
    options: ['3 2', '2 3', '3 1', '1 3'],
    correctOptionId: 'a',
    answerExplanation:
      'The dictionary starts empty, and each character increments its stored count in the Python loop. The word banana contains three a characters and two n characters, so print outputs 3 2.',
    optionStyle: 'code',
  },
  {
    id: 'lr-py-04',
    title: 'Shared Default List',
    technology: 'Python',
    difficulty: 'Medium',
    description: 'A Python function uses a list as a default argument and is called twice with different strings.',
    promptDetails: 'What does the program print on its first and second calls?',
    starterCode: `def add_item(item, bag=[]):
    bag.append(item)
    return bag

print(add_item("a"))
print(add_item("b"))`,
    hint: 'Default argument values are evaluated once when the function is defined, not on every call.',
    contextTerms: ['python', 'default', 'mutable', 'function', 'list', 'append'],
    options: [
      `['a']
['a', 'b']`,
      `['a']
['b']`,
      `['a']
[]`,
      `['a', 'b']
['a', 'b']`,
    ],
    correctOptionId: 'a',
    answerExplanation:
      "Python evaluates the default list bag once when the function is defined, so both calls share the same list. The first call returns ['a'], and the second appends to that same list to produce ['a', 'b'].",
    optionStyle: 'code',
  },
  {
    id: 'lr-py-05',
    title: 'Late Binding Lambdas',
    technology: 'Python',
    difficulty: 'Medium',
    description: 'A Python loop stores three lambdas that each return the loop variable.',
    promptDetails: 'What list is printed after the lambdas are called?',
    starterCode: `funcs = []
for i in range(3):
    funcs.append(lambda: i)

print([f() for f in funcs])`,
    hint: 'Closures capture the variable itself, so check the value of i after the loop finishes.',
    contextTerms: ['python', 'lambda', 'closure', 'loop', 'late binding'],
    options: ['[2, 2, 2]', '[0, 1, 2]', '[0, 0, 0]', '[2, 1, 0]'],
    correctOptionId: 'a',
    answerExplanation:
      'The lambdas look up the variable i when they are called, not when they are created. After the Python loop finishes i equals 2, so every function returns 2 and the printed list is [2, 2, 2].',
    optionStyle: 'code',
  },
  {
    id: 'lr-py-06',
    title: 'Generator Finally On Close',
    technology: 'Python',
    difficulty: 'Hard',
    description: 'A Python generator prints a message before yielding and another inside a finally block.',
    promptDetails: 'What lines appear in order when the generator is advanced twice and then closed?',
    starterCode: `def stream():
    try:
        print("start")
        yield 1
        yield 2
    finally:
        print("done")

gen = stream()
print(next(gen))
print(next(gen))
gen.close()`,
    hint: 'Calling close() throws GeneratorExit at the paused yield, which still runs the finally block.',
    contextTerms: ['python', 'generator', 'yield', 'finally', 'close', 'exception'],
    options: [
      `start
1
2
done`,
      `start
1
2`,
      `start
done
1
2`,
      `1
2
done`,
    ],
    correctOptionId: 'a',
    answerExplanation:
      'The first next call runs the print before the yield and returns 1, then the second next returns 2. Calling close on the Python generator raises GeneratorExit at the paused yield, so the finally block prints done after 1 and 2.',
    optionStyle: 'code',
  },

  // -------------------------------------------------------------------------
  // JavaScript (6): 3 Easy, 2 Medium, 1 Hard
  // -------------------------------------------------------------------------
  {
    id: 'lr-js-01',
    title: 'String Minus Number',
    technology: 'JavaScript',
    difficulty: 'Easy',
    description: 'A JavaScript expression mixes a numeric string with subtraction and addition.',
    promptDetails: 'What value is printed by console.log?',
    starterCode: `const value = "5" - 2 + 1;
console.log(value);`,
    hint: 'The subtraction operator converts both operands to numbers, while addition can concatenate strings.',
    contextTerms: ['javascript', 'coercion', 'number', 'subtraction', 'addition', 'console'],
    options: ['4', '6', '"521"', '"32"'],
    correctOptionId: 'a',
    answerExplanation:
      'JavaScript converts the string 5 to a number for the subtraction, giving 3. The following addition combines that number with 1 to produce 4, so console.log prints 4.',
    optionStyle: 'code',
  },
  {
    id: 'lr-js-02',
    title: 'Filter And Map Chain',
    technology: 'JavaScript',
    difficulty: 'Easy',
    description: 'A JavaScript array is filtered for even numbers and then mapped by multiplying each value by ten.',
    promptDetails: 'What string does console.log print?',
    starterCode: `const nums = [1, 2, 3, 4];
const result = nums.filter((n) => n % 2 === 0).map((n) => n * 10);
console.log(result.join("-"));`,
    hint: 'filter keeps the even values first, and then map transforms each remaining value.',
    contextTerms: ['javascript', 'array', 'filter', 'map', 'callback', 'console'],
    options: ['20-40', '10-30', '2-4', '20-40-60'],
    correctOptionId: 'a',
    answerExplanation:
      'The filter callback keeps the even values 2 and 4, and the map callback multiplies each of them by 10. Joining [20, 40] with a hyphen makes the JavaScript code print 20-40.',
    optionStyle: 'code',
  },
  {
    id: 'lr-js-03',
    title: 'Destructuring Defaults',
    technology: 'JavaScript',
    difficulty: 'Easy',
    description: 'A JavaScript object is destructured with default values, including a property explicitly set to undefined.',
    promptDetails: 'What value is printed?',
    starterCode: `const { a = 1, b = 2 } = { a: 5, b: undefined };
console.log(a + b);`,
    hint: 'Destructuring defaults apply when the property value is undefined, not only when the property is missing.',
    contextTerms: ['javascript', 'destructuring', 'default', 'object', 'undefined'],
    options: ['7', 'NaN', '5', '6'],
    correctOptionId: 'a',
    answerExplanation:
      'Destructuring keeps a as 5 because it is defined, while b is undefined so the default value 2 is used instead. Adding the numbers gives 7, which is printed by the JavaScript console call.',
    optionStyle: 'code',
  },
  {
    id: 'lr-js-04',
    title: 'Event Loop Order',
    technology: 'JavaScript',
    difficulty: 'Medium',
    description: 'A JavaScript script logs synchronous messages, schedules a timeout, and queues a resolved promise callback.',
    promptDetails: 'In what order are the letters printed?',
    starterCode: `console.log("A");
setTimeout(() => console.log("B"), 0);
Promise.resolve().then(() => console.log("C"));
console.log("D");`,
    hint: 'Synchronous lines run first, promise callbacks are microtasks, and timers are macrotasks.',
    contextTerms: ['javascript', 'promise', 'microtask', 'timeout', 'event loop', 'console'],
    options: ['A, D, C, B', 'A, B, C, D', 'A, C, B, D', 'A, D, B, C'],
    correctOptionId: 'a',
    answerExplanation:
      'The synchronous console calls print A and D first. The resolved promise callback runs as a microtask before the timer callback, so the JavaScript event loop then prints C and finally B.',
    optionStyle: 'code',
  },
  {
    id: 'lr-js-05',
    title: 'Var Closure In Loop',
    technology: 'JavaScript',
    difficulty: 'Medium',
    description: 'A JavaScript loop with a var counter pushes three arrow functions that return the counter.',
    promptDetails: 'What comma-separated string is printed?',
    starterCode: `const fns = [];
for (var i = 0; i < 3; i++) {
  fns.push(() => i);
}
console.log(fns.map((fn) => fn()).join(","));`,
    hint: 'A var declaration is scoped to the whole function, so all arrow functions close over the same binding.',
    contextTerms: ['javascript', 'var', 'closure', 'loop', 'scope', 'function'],
    options: ['2,2,2', '0,1,2', '0,0,0', '3,3,3'],
    correctOptionId: 'a',
    answerExplanation:
      'The var declaration creates one shared binding for i across the entire loop. After the JavaScript loop ends i is 2, so each arrow function returns 2 and the joined string is 2,2,2.',
    optionStyle: 'code',
  },
  {
    id: 'lr-js-06',
    title: 'Async Function Pause',
    technology: 'JavaScript',
    difficulty: 'Hard',
    description: 'A JavaScript async function awaits a resolved promise while surrounding code logs and schedules a timer.',
    promptDetails: 'In what order are the numbers printed?',
    starterCode: `async function run() {
  console.log("1");
  await Promise.resolve();
  console.log("2");
}

console.log("3");
run();
console.log("4");
setTimeout(() => console.log("5"), 0);`,
    hint: 'Code before the await inside an async function runs synchronously, while code after the await resumes in a microtask.',
    contextTerms: ['javascript', 'async', 'await', 'promise', 'microtask', 'timeout'],
    options: ['3, 1, 4, 2, 5', '1, 3, 4, 2, 5', '3, 1, 4, 5, 2', '3, 4, 1, 2, 5'],
    correctOptionId: 'a',
    answerExplanation:
      'Calling run starts its body synchronously and prints 1, while outer logs print 3 then 4. The awaited promise resumes the async function as a microtask to print 2, and the timer prints 5 last in JavaScript.',
    optionStyle: 'code',
  },

  // -------------------------------------------------------------------------
  // Java (4): 2 Easy, 1 Medium, 1 Hard
  // -------------------------------------------------------------------------
  {
    id: 'lr-java-01',
    title: 'Post And Pre Increment',
    technology: 'Java',
    difficulty: 'Easy',
    description: 'A Java program adds a post-increment expression and a pre-increment expression.',
    promptDetails: 'What integer is printed?',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int x = 5;
        System.out.println(x++ + ++x);
    }
}`,
    hint: 'x++ yields the old value before incrementing, then ++x increments again before yielding.',
    contextTerms: ['java', 'increment', 'expression', 'operator', 'print'],
    options: ['12', '11', '13', '10'],
    correctOptionId: 'a',
    answerExplanation:
      'The post-increment x++ contributes the old value 5 and changes x to 6. Then ++x increments x to 7 and contributes 7, so the Java expression prints 12.',
    optionStyle: 'code',
  },
  {
    id: 'lr-java-02',
    title: 'Substring Range',
    technology: 'Java',
    difficulty: 'Easy',
    description: 'A Java program takes a substring using a start index and an exclusive end index.',
    promptDetails: 'What string is printed?',
    starterCode: `public class Main {
    public static void main(String[] args) {
        String word = "Java";
        System.out.println(word.substring(1, 3));
    }
}`,
    hint: 'substring(start, end) includes the start index but excludes the end index.',
    contextTerms: ['java', 'string', 'substring', 'index', 'print'],
    options: ['av', 'ava', 'Ja', 'va'],
    correctOptionId: 'a',
    answerExplanation:
      'The substring method starts at index 1, which is the letter a, and stops before index 3. That gives the two characters av, so the Java program prints av.',
    optionStyle: 'code',
  },
  {
    id: 'lr-java-03',
    title: 'ArrayList Remove Overload',
    technology: 'Java',
    difficulty: 'Medium',
    description: 'A Java ArrayList of integers has the remove method called with the literal 1.',
    promptDetails: 'What list is printed?',
    starterCode: `import java.util.ArrayList;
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
}`,
    hint: 'With a List<Integer>, remove(int index) is chosen over remove(Object value) when the argument is an int literal.',
    contextTerms: ['java', 'arraylist', 'remove', 'index', 'list', 'overload'],
    options: ['[10, 30]', '[10, 20]', '[10, 20, 30]', '[30]'],
    correctOptionId: 'a',
    answerExplanation:
      'The call remove(1) matches remove(int index) because the argument is an int literal. Java removes the element at index 1, which is 20, so ArrayList.toString prints [10, 30].',
    optionStyle: 'code',
  },
  {
    id: 'lr-java-04',
    title: 'Return Before Finally',
    technology: 'Java',
    difficulty: 'Hard',
    description: 'A Java method returns a value from inside a try block and then changes the local variable in a finally block.',
    promptDetails: 'What value does main print?',
    starterCode: `public class Main {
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
}`,
    hint: 'The return expression is evaluated before the finally block runs, and its saved result is returned afterward.',
    contextTerms: ['java', 'return', 'finally', 'try', 'method', 'variable'],
    options: ['1', '2', '3', 'Compilation error'],
    correctOptionId: 'a',
    answerExplanation:
      'Java evaluates the return expression x while x is 1 and saves that value before executing the finally block. Changing x to 2 inside finally does not replace the saved result, so the method returns 1.',
    optionStyle: 'code',
  },

  // -------------------------------------------------------------------------
  // Go (3): 2 Easy, 1 Medium
  // -------------------------------------------------------------------------
  {
    id: 'lr-go-01',
    title: 'Slice Index Bounds',
    technology: 'Go',
    difficulty: 'Easy',
    description: 'A Go program slices an integer slice from index 1 up to but not including index 4.',
    promptDetails: 'What value is printed by fmt.Println?',
    starterCode: `package main

import "fmt"

func main() {
    nums := []int{1, 2, 3, 4, 5}
    fmt.Println(nums[1:4])
}`,
    hint: 'A Go slice expression a[low:high] includes low and excludes high.',
    contextTerms: ['go', 'slice', 'index', 'range', 'fmt'],
    options: ['[2 3 4]', '[2 3]', '[1 2 3 4]', '[2 3 4 5]'],
    correctOptionId: 'a',
    answerExplanation:
      'The Go slice expression nums[1:4] starts at index 1 and stops before index 4. That keeps the values 2, 3, and 4, which fmt.Println prints as [2 3 4].',
    optionStyle: 'code',
  },
  {
    id: 'lr-go-02',
    title: 'Deferred Loop Prints',
    technology: 'Go',
    difficulty: 'Easy',
    description: 'A Go loop defers three print calls and then prints a word before main returns.',
    promptDetails: 'What single line is printed?',
    starterCode: `package main

import "fmt"

func main() {
    for i := 1; i <= 3; i++ {
        defer fmt.Print(i)
    }
    fmt.Print("done")
}`,
    hint: 'Deferred calls run after the surrounding function returns, in last-in-first-out order.',
    contextTerms: ['go', 'defer', 'loop', 'print', 'function'],
    options: ['done321', 'done123', '321done', '123done'],
    correctOptionId: 'a',
    answerExplanation:
      'The normal print runs first and writes done. Each defer captures its argument immediately, and Go runs deferred calls last-in-first-out, so the loop contributes 3, 2, then 1 to produce done321.',
    optionStyle: 'code',
  },
  {
    id: 'lr-go-03',
    title: 'Shared Slice Capacity',
    technology: 'Go',
    difficulty: 'Medium',
    description: 'A Go program creates a subslice and appends a value while the original slice still has spare capacity.',
    promptDetails: 'What two slices are printed?',
    starterCode: `package main

import "fmt"

func main() {
    a := []int{1, 2, 3}
    b := a[:2]
    b = append(b, 9)
    fmt.Println(a, b)
}`,
    hint: 'A subslice shares the original backing array, and append reuses that array when capacity allows.',
    contextTerms: ['go', 'slice', 'append', 'capacity', 'array', 'backing'],
    options: ['[1 2 9] [1 2 9]', '[1 2 3] [1 2 9]', '[1 2 9] [1 2]', '[1 2 3] [1 2]'],
    correctOptionId: 'a',
    answerExplanation:
      'The subslice b shares the backing array of a and has spare capacity, so appending 9 writes into index 2 of that same array. Both a and b now contain 1, 2, and 9, and fmt.Println prints [1 2 9] [1 2 9].',
    optionStyle: 'code',
  },

  // -------------------------------------------------------------------------
  // C# (3): 2 Easy, 1 Medium
  // -------------------------------------------------------------------------
  {
    id: 'lr-cs-01',
    title: 'Division And Remainder',
    technology: 'C#',
    difficulty: 'Easy',
    description: 'A C# program combines integer division and the remainder operator.',
    promptDetails: 'What number is printed?',
    starterCode: `using System;

class Program {
    static void Main() {
        int a = 7;
        int b = 2;
        Console.WriteLine(a / b + a % b);
    }
}`,
    hint: 'Integer division truncates toward zero, and the percent operator returns the remainder.',
    contextTerms: ['c#', 'integer', 'division', 'remainder', 'operator'],
    options: ['4', '4.5', '3', '5'],
    correctOptionId: 'a',
    answerExplanation:
      'In C#, 7 divided by 2 using integers gives 3, and 7 modulo 2 gives 1. Adding those results yields 4, which Console.WriteLine prints.',
    optionStyle: 'code',
  },
  {
    id: 'lr-cs-02',
    title: 'LINQ Odd Sum',
    technology: 'C#',
    difficulty: 'Easy',
    description: 'A C# program uses LINQ to keep odd numbers from an array and sum them.',
    promptDetails: 'What number is printed?',
    starterCode: `using System;
using System.Linq;

class Program {
    static void Main() {
        int[] nums = { 1, 2, 3, 4, 5 };
        var result = nums.Where(n => n % 2 == 1).Sum();
        Console.WriteLine(result);
    }
}`,
    hint: 'Where keeps only the values that satisfy the lambda before Sum adds them together.',
    contextTerms: ['c#', 'linq', 'where', 'sum', 'array', 'lambda'],
    options: ['9', '6', '15', '12'],
    correctOptionId: 'a',
    answerExplanation:
      'The LINQ Where clause keeps the odd values 1, 3, and 5 from the array. Sum then adds those three numbers together, giving 9, which is printed by the C# program.',
    optionStyle: 'code',
  },
  {
    id: 'lr-cs-03',
    title: 'Value And Reference Arguments',
    technology: 'C#',
    difficulty: 'Medium',
    description: 'A C# method changes an int parameter and a field on an object parameter.',
    promptDetails: 'What two values are printed?',
    starterCode: `using System;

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
}`,
    hint: 'An int is passed by value, while a class variable holds a reference copied into the method parameter.',
    contextTerms: ['c#', 'value type', 'reference type', 'method', 'parameter', 'object'],
    options: ['5 15', '15 15', '15 5', '5 5'],
    correctOptionId: 'a',
    answerExplanation:
      "The int argument is passed by value, so changing number inside Change does not affect the caller's 5. The Box reference is copied, but it points to the same object, so changing box.Value updates it to 15; the C# program prints 5 15.",
    optionStyle: 'code',
  },

  // -------------------------------------------------------------------------
  // HTML (4): 3 Easy, 1 Medium
  // -------------------------------------------------------------------------
  {
    id: 'lr-html-01',
    title: 'Ordered List Start',
    technology: 'HTML',
    difficulty: 'Easy',
    description: 'An HTML ordered list starts with the start attribute set to 3.',
    promptDetails: 'What numbers are displayed before Alpha and Beta?',
    starterCode: `<ol start="3">
  <li>Alpha</li>
  <li>Beta</li>
</ol>`,
    hint: 'The start attribute changes the first number of an ordered list, and following items increment by one.',
    contextTerms: ['html', 'ordered list', 'ol', 'start', 'list item'],
    options: ['3 and 4', '1 and 2', '3 and 5', '2 and 3'],
    correctOptionId: 'a',
    answerExplanation:
      'The start attribute on an HTML ordered list sets the first list item to 3. The next li element increments to 4, so Alpha is labeled 3 and Beta is labeled 4.',
    optionStyle: 'text',
  },
  {
    id: 'lr-html-02',
    title: 'Inline Emphasis Tags',
    technology: 'HTML',
    difficulty: 'Easy',
    description: 'An HTML paragraph uses emphasis and strong tags around two words.',
    promptDetails: 'Which word is rendered in italics?',
    starterCode: `<p>
  Read <em>carefully</em> and <strong>focus</strong>.
</p>`,
    hint: 'em marks emphasized text that browsers usually render in italics, while strong marks importance.',
    contextTerms: ['html', 'em', 'strong', 'italic', 'inline', 'document'],
    options: ['carefully', 'focus', 'carefully and focus', 'none of the words'],
    correctOptionId: 'a',
    answerExplanation:
      'The em element represents emphasized text, which browsers display in italics, so carefully is italicized. The strong element marks importance with bold text, so focus is not the italicized HTML word.',
    optionStyle: 'text',
  },
  {
    id: 'lr-html-03',
    title: 'Label For Input',
    technology: 'HTML',
    difficulty: 'Easy',
    description: 'An HTML form associates a label with an email input using matching for and id attributes.',
    promptDetails: 'What happens when a user clicks the label text Email?',
    starterCode: `<label for="email">Email</label>
<input id="email" type="email" required>`,
    hint: 'A label whose for attribute matches an input id becomes the accessible label for that control.',
    contextTerms: ['html', 'label', 'input', 'focus', 'form', 'attribute'],
    options: [
      'The email input receives focus',
      'The form submits immediately',
      'The label text becomes editable',
      'Nothing happens because labels are not interactive',
    ],
    correctOptionId: 'a',
    answerExplanation:
      'The label for attribute matches the input id email, so the HTML element is associated with that field. Clicking the label focuses the email input so the user can start typing.',
    optionStyle: 'text',
  },
  {
    id: 'lr-html-04',
    title: 'Table Header Colspan',
    technology: 'HTML',
    difficulty: 'Medium',
    description: 'An HTML table gives its header cell a colspan of two above a row with two data cells.',
    promptDetails: 'Which description matches the rendered table?',
    starterCode: `<table border="1">
  <tr>
    <th colspan="2">Scores</th>
  </tr>
  <tr>
    <td>10</td>
    <td>20</td>
  </tr>
</table>`,
    hint: 'colspan tells a table cell how many columns it should stretch across in its row.',
    contextTerms: ['html', 'table', 'colspan', 'header', 'cell', 'column'],
    options: [
      'Scores spans both data columns above 10 and 20',
      'Scores spans one column and 20 wraps below it',
      'The table has three columns in every row',
      'colspan merges the 10 and 20 cells into one cell',
    ],
    correctOptionId: 'a',
    answerExplanation:
      'The colspan attribute set to 2 makes the Scores header stretch across both columns of the HTML table. The second row then places 10 in the first column and 20 in the second, so the header sits above both data cells.',
    optionStyle: 'text',
  },

  // -------------------------------------------------------------------------
  // CSS (3): 2 Easy, 1 Medium
  // -------------------------------------------------------------------------
  {
    id: 'lr-css-01',
    title: 'Selector Specificity Order',
    technology: 'CSS',
    difficulty: 'Easy',
    description: 'A CSS stylesheet sets paragraph colors with an element selector, a class selector, and an ID selector.',
    promptDetails: 'What color is the paragraph rendered in?',
    starterCode: `<style>
  p { color: blue; }
  .note { color: green; }
  #intro { color: red; }
</style>
<p id="intro" class="note">Hello</p>`,
    hint: 'ID selectors have higher specificity than class selectors, which beat element selectors.',
    contextTerms: ['css', 'specificity', 'selector', 'id', 'class', 'color'],
    options: ['red', 'green', 'blue', 'black'],
    correctOptionId: 'a',
    answerExplanation:
      'The ID selector #intro has higher CSS specificity than the class selector .note and the element selector p. All three rules target the same paragraph, so the red declaration wins and the text renders red.',
    optionStyle: 'text',
  },
  {
    id: 'lr-css-02',
    title: 'Content Box Width',
    technology: 'CSS',
    difficulty: 'Easy',
    description: 'A CSS box uses the default content-box sizing with a width, padding, and border.',
    promptDetails: 'What is the total rendered width of the box?',
    starterCode: `.box {
  width: 100px;
  padding: 10px;
  border: 5px solid black;
  box-sizing: content-box;
}`,
    hint: 'With content-box, the declared width covers only the content; padding and border are added on both sides.',
    contextTerms: ['css', 'box-sizing', 'content-box', 'width', 'padding', 'border'],
    options: ['130px', '100px', '120px', '110px'],
    correctOptionId: 'a',
    answerExplanation:
      'With content-box sizing, the 100px width applies only to the content area. Left and right padding add 20px and left and right border add 10px, so the CSS box renders at 130px total width.',
    optionStyle: 'code',
  },
  {
    id: 'lr-css-03',
    title: 'Flex Grow Equal Items',
    technology: 'CSS',
    difficulty: 'Medium',
    description: 'A CSS flex container is 300px wide and contains three flex items with flex: 1.',
    promptDetails: 'How wide is each item in the rendered layout?',
    starterCode: `.container {
  display: flex;
  width: 300px;
}
.item {
  flex: 1;
}`,
    hint: 'flex: 1 expands to flex-grow 1, flex-shrink 1, and flex-basis 0%, so free space is divided equally.',
    contextTerms: ['css', 'flex', 'flex-basis', 'container', 'item', 'width'],
    options: [
      'Each item is 100px wide',
      'Each item is 300px wide',
      'The first item is 300px wide and the others are 0px',
      'Each item is 90px wide',
    ],
    correctOptionId: 'a',
    answerExplanation:
      "Applying flex: 1 sets each CSS item's flex-basis to 0% and lets all three grow equally. The 300px container space is split into three equal shares, so each flex item becomes 100px wide.",
    optionStyle: 'text',
  },

  // -------------------------------------------------------------------------
  // React (5): 2 Easy, 2 Medium, 1 Hard
  // -------------------------------------------------------------------------
  {
    id: 'lr-react-01',
    title: 'Zero Renders In JSX',
    technology: 'React',
    difficulty: 'Easy',
    description: 'A React component renders a numeric prop with a logical AND expression inside JSX.',
    promptDetails: 'What text appears inside the div when unread is 0?',
    starterCode: `function Notice({ unread }) {
  return <div>{unread && <p>You have mail</p>}</div>;
}

// Rendered as:
// <Notice unread={0} />`,
    hint: 'The && operator returns its left operand when that operand is falsy, and React renders the number 0.',
    contextTerms: ['react', 'render', 'conditional', 'falsy', 'jsx', 'component'],
    options: ['0', 'You have mail', 'Nothing (an empty div)', 'false'],
    correctOptionId: 'a',
    answerExplanation:
      'Because unread is the number 0, the logical AND expression evaluates to 0 instead of the paragraph element. React renders that number directly, so the component outputs a div containing the text 0.',
    optionStyle: 'text',
    codeLanguage: 'JSX',
  },
  {
    id: 'lr-react-02',
    title: 'State Update On Click',
    technology: 'React',
    difficulty: 'Easy',
    description: 'A React component stores a theme string in state and updates it inside a button click handler.',
    promptDetails: 'What text does the button show after the user clicks it once?',
    starterCode: `function ThemeButton() {
  const [theme, setTheme] = useState("light");
  return (
    <button onClick={() => setTheme("dark")}>
      {theme}
    </button>
  );
}`,
    hint: 'Calling a state setter triggers a new render, and the button reads the updated state value.',
    contextTerms: ['react', 'state', 'usestate', 'render', 'click', 'component'],
    options: ['dark', 'light', 'undefined', '""'],
    correctOptionId: 'a',
    answerExplanation:
      'The click handler calls setTheme with the value dark, which schedules a new React render. During that render the state variable theme is dark, so the button displays dark.',
    optionStyle: 'code',
    codeLanguage: 'JSX',
  },
  {
    id: 'lr-react-03',
    title: 'Stale Interval Closure',
    technology: 'React',
    difficulty: 'Medium',
    description: 'A React component starts a setInterval inside useEffect with an empty dependency array and updates count from the captured variable.',
    promptDetails: 'Ignoring StrictMode, what count is displayed after several interval ticks?',
    starterCode: `function Ticker() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setCount(count + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return <p>{count}</p>;
}`,
    hint: 'The interval callback closes over the count value from the first render because the effect never re-runs.',
    contextTerms: ['react', 'useeffect', 'closure', 'stale', 'interval', 'state'],
    options: ['1', '2', '3', 'It increases on every tick'],
    correctOptionId: 'a',
    answerExplanation:
      'The effect runs once after the first React render, so its interval callback permanently captures count as 0. Every tick calls setCount with 0 + 1, which keeps the state at 1 instead of accumulating.',
    optionStyle: 'text',
    codeLanguage: 'JSX',
  },
  {
    id: 'lr-react-04',
    title: 'Functional Updater Batch',
    technology: 'React',
    difficulty: 'Medium',
    description: 'A React click handler calls a state setter three times using functional updater functions.',
    promptDetails: 'What number does the button display after one click?',
    starterCode: `function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    setCount((c) => c + 1);
    setCount((c) => c + 1);
    setCount((c) => c + 1);
  }

  return <button onClick={handleClick}>{count}</button>;
}`,
    hint: 'Each functional updater receives the latest pending state, so the updates build on one another.',
    contextTerms: ['react', 'state', 'setstate', 'functional update', 'batch', 'render'],
    options: ['3', '1', '0', '2'],
    correctOptionId: 'a',
    answerExplanation:
      'Each functional updater receives the latest queued value instead of the same stale count. React processes the three updates in order from 0 to 3, so the button re-renders with 3.',
    optionStyle: 'code',
    codeLanguage: 'JSX',
  },
  {
    id: 'lr-react-05',
    title: 'Effect Derived Double',
    technology: 'React',
    difficulty: 'Hard',
    description: 'A React component keeps a doubled value in separate state and updates it inside useEffect whenever count changes.',
    promptDetails: 'Ignoring StrictMode, what final text is shown after one button click?',
    starterCode: `function App() {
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
}`,
    hint: 'The click render uses the old doubled value, then the effect runs and schedules a second render with the new value.',
    contextTerms: ['react', 'useeffect', 'state', 'render', 'dependency', 'derived'],
    options: ['1/2', '1/0', '2/4', '0/0'],
    correctOptionId: 'a',
    answerExplanation:
      'Clicking sets count to 1 and renders 1/0 first, then the effect runs because count changed. The effect calls setDoubled with 1 * 2, triggering another React render that displays the final text 1/2.',
    optionStyle: 'code',
    codeLanguage: 'JSX',
  },

  // -------------------------------------------------------------------------
  // Redux (3): 2 Easy, 1 Medium
  // -------------------------------------------------------------------------
  {
    id: 'lr-redux-01',
    title: 'Counter Reducer Sequence',
    technology: 'Redux',
    difficulty: 'Easy',
    description: 'A Redux counter reducer handles increment and decrement actions starting from a count of zero.',
    promptDetails: 'What is state.count after the three dispatched actions?',
    starterCode: `const initialState = { count: 0 };

function counterReducer(state = initialState, action) {
  switch (action.type) {
    case 'increment':
      return { ...state, count: state.count + 1 };
    case 'decrement':
      return { ...state, count: state.count - 1 };
    default:
      return state;
  }
}

// Dispatched actions:
// increment, increment, decrement`,
    hint: 'Each action returns a new state object, and the initial state is used only when state is undefined.',
    contextTerms: ['redux', 'reducer', 'action', 'dispatch', 'state', 'increment'],
    options: ['1', '2', '3', '0'],
    correctOptionId: 'a',
    answerExplanation:
      'The counter starts at 0, the first two increment actions raise it to 2, and the decrement action lowers it by one. The Redux reducer therefore leaves state.count equal to 1.',
    optionStyle: 'code',
    codeLanguage: 'JavaScript',
  },
  {
    id: 'lr-redux-02',
    title: 'Immutable Spread Update',
    technology: 'Redux',
    difficulty: 'Easy',
    description: 'A Redux reducer returns a spread copy of the state object with an updated score field.',
    promptDetails: 'Which statement correctly describes next and the original state?',
    starterCode: `const state = { user: 'Maya', score: 10 };

function reducer(state, action) {
  if (action.type === 'addPoints') {
    return { ...state, score: state.score + action.payload };
  }
  return state;
}

const next = reducer(state, { type: 'addPoints', payload: 5 });`,
    hint: 'Object spread copies existing properties into a new object before overriding the score key.',
    contextTerms: ['redux', 'reducer', 'immutability', 'spread', 'payload', 'state'],
    options: [
      'next is a new object with user Maya and score 15, while state keeps score 10',
      'next and state are the same object with score 15',
      'next has score 15 and user undefined',
      'next has score 5 while state has score 15',
    ],
    correctOptionId: 'a',
    answerExplanation:
      'Object spread creates a new object that keeps the existing user value and overrides score with 10 plus 5. The original Redux state object is not mutated, so next has score 15 while state still has score 10.',
    optionStyle: 'text',
    codeLanguage: 'JavaScript',
  },
  {
    id: 'lr-redux-03',
    title: 'Cart Reducer Totals',
    technology: 'Redux',
    difficulty: 'Medium',
    description: 'A Redux cart reducer appends each payload item and recomputes total from the new array.',
    promptDetails: 'After three dispatched add actions, how many items are in the cart and what is the total?',
    starterCode: `function cartReducer(state = { items: [], total: 0 }, action) {
  switch (action.type) {
    case 'add': {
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

let state = cartReducer(undefined, { type: 'add', payload: { name: 'Pen', price: 3 } });
state = cartReducer(state, { type: 'add', payload: { name: 'Book', price: 12 } });
state = cartReducer(state, { type: 'add', payload: { name: 'Pen', price: 3 } });`,
    hint: 'Each add action keeps the previous items, appends the new payload, and recalculates the sum from scratch.',
    contextTerms: ['redux', 'reducer', 'state', 'action', 'payload', 'total', 'items'],
    options: [
      '3 items with total 18',
      '2 items with total 15',
      '3 items with total 15',
      '2 items with total 18',
    ],
    correctOptionId: 'a',
    answerExplanation:
      'Each dispatched add action appends its payload to a new items array and reduces all prices to compute total. Three payloads priced 3, 12, and 3 remain in the Redux cart, so there are 3 items with total 18.',
    optionStyle: 'text',
    codeLanguage: 'JavaScript',
  },

  // -------------------------------------------------------------------------
  // Dart (3): 1 Easy, 2 Medium
  // -------------------------------------------------------------------------
  {
    id: 'lr-dart-01',
    title: 'Dart Loop Sum',
    technology: 'Dart',
    difficulty: 'Easy',
    description: 'A Dart loop adds the numbers from 1 through 4 into a count variable.',
    promptDetails: 'What number does the program print?',
    starterCode: `void main() {
  var count = 0;
  for (var i = 1; i <= 4; i++) {
    count += i;
  }
  print(count);
}`,
    hint: 'The loop runs while i is less than or equal to 4, so all four numbers are included.',
    contextTerms: ['dart', 'loop', 'count', 'print', 'variable'],
    options: ['10', '6', '4', '15'],
    correctOptionId: 'a',
    answerExplanation:
      'The Dart loop starts at 1 and keeps adding each value while i is at most 4. Those values sum to 10, so print outputs 10.',
    optionStyle: 'code',
  },
  {
    id: 'lr-dart-02',
    title: 'Dart Where And Map',
    technology: 'Dart',
    difficulty: 'Medium',
    description: 'A Dart list is filtered with where for even numbers and transformed with map to square each value.',
    promptDetails: 'What list does the program print?',
    starterCode: `void main() {
  final numbers = [1, 2, 3, 4, 5];
  final result = numbers.where((n) => n.isEven).map((n) => n * n).toList();
  print(result);
}`,
    hint: 'where keeps only values that satisfy the predicate, and map creates a lazy iterable that toList materializes.',
    contextTerms: ['dart', 'list', 'where', 'map', 'tolist', 'iterable'],
    options: ['[4, 16]', '[2, 4]', '[1, 9, 25]', '[4, 9, 16]'],
    correctOptionId: 'a',
    answerExplanation:
      'The where call keeps the even values 2 and 4 from the Dart list, and map squares each of them. Calling toList produces [4, 16], which print displays.',
    optionStyle: 'code',
  },
  {
    id: 'lr-dart-03',
    title: 'Map Update And PutIfAbsent',
    technology: 'Dart',
    difficulty: 'Medium',
    description: 'A Dart map updates an existing score, inserts a missing key, and prints its values in insertion order.',
    promptDetails: 'What list of values does the program print?',
    starterCode: `void main() {
  final scores = {'Ana': 90, 'Ben': 75};
  scores.update('Ben', (value) => value + 10, ifAbsent: () => 0);
  scores.putIfAbsent('Cy', () => 80);
  print(scores.values.toList());
}`,
    hint: 'update changes an existing key, putIfAbsent adds the new key at the end, and Dart maps preserve insertion order.',
    contextTerms: ['dart', 'map', 'update', 'putifabsent', 'values', 'insertion order'],
    options: ['[90, 85, 80]', '[90, 75, 80]', '[80, 85, 90]', '[90, 85, 80, 0]'],
    correctOptionId: 'a',
    answerExplanation:
      'The Dart map update changes Ben from 75 to 85, while putIfAbsent adds Cy with value 80 after the existing keys. Dart map literals preserve insertion order Ana, Ben, then Cy, so values.toList prints [90, 85, 80].',
    optionStyle: 'code',
  },
];

export const LOCAL_LOGIC_CHALLENGES: LogicChallengeDefinition[] =
  LOGIC_QUESTION_SEEDS.map(defineLogicChallenge);

export function findLocalLogicChallenge(
  challengeId: string | null | undefined,
): LogicChallengeDefinition | null {
  if (!challengeId) return null;
  return LOCAL_LOGIC_CHALLENGES.find((challenge) => challenge.id === challengeId) ?? null;
}
