/* TechTopia error helper
   Turns a Python error message (from Pyodide, Python in the browser) into plain
   words for beginners: what the message means, the usual cause, and what to try.

   Plain script: load it with <script src="assets/error-helper.js">.
   No modules, no fetch(), no DOM use, so it works from https:// and from file://
   and can be tested in Node with require().

   Usage:

     TechTopiaErrors.parse(message)     // { kind, detail, line } or null
     TechTopiaErrors.explain(message)   // { kind, title, meaning, cause, fix, line } or null
     TechTopiaErrors.format(explanation)// short plain text for the console (no HTML)
     TechTopiaErrors.describe(message)  // explain + format, or '' when it is not an error
     TechTopiaErrors.TABLE_KINDS        // the error kinds that have their own entries

   `message` is the text of a Pyodide error: a full traceback, a SyntaxError block,
   or just the last line ("NameError: name 'x' is not defined").
   `line` is the line number in the student's own code (the last File "<exec>" line).
*/
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------ */

  /* Text that came from the student's code or from Python. No < or >, one line, not too long. */
  function clean(s) {
    s = String(s == null ? '' : s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    return s.length > 60 ? s.slice(0, 57) + '...' : s;
  }
  function quote(s) { return '"' + clean(s) + '"'; }
  function upFirst(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* Python type name -> words a beginner knows (each one reads well after "a" is already in it). */
  var TYPE_WORDS = {
    str: 'some text', int: 'a whole number', float: 'a decimal number',
    NoneType: 'None (which means nothing)', list: 'a list', dict: 'a dictionary',
    tuple: 'a tuple', bool: 'a True/False value', function: 'a function',
    builtin_function_or_method: 'a function'
  };
  function typeNoun(t) {
    if (TYPE_WORDS[t]) return TYPE_WORDS[t];
    t = clean(t);
    return (/^[aeiou]/i.test(t) ? 'an ' : 'a ') + t;
  }

  /* Right spellings that beginners often write with the wrong capital letters. */
  var CASE_NAMES = [
    'print', 'input', 'len', 'range', 'int', 'str', 'float', 'bool', 'list', 'dict', 'set',
    'tuple', 'abs', 'round', 'min', 'max', 'sum', 'type', 'sorted', 'open', 'enumerate', 'zip',
    'True', 'False', 'None', 'SenseHat'
  ];

  /* Names that need an import line first. */
  var IMPORT_LINES = {
    math: 'import math', random: 'import random', time: 'import time', turtle: 'import turtle',
    sleep: 'from time import sleep', randint: 'from random import randint',
    sqrt: 'from math import sqrt', pi: 'from math import pi', SenseHat: 'from sense_hat import SenseHat'
  };

  var CLOSERS = { '(': ')', '[': ']', '{': '}' };

  /* ------------------------------------------------------------------
     parse(message)
     ------------------------------------------------------------------ */

  var KNOWN_NAMES = ['StopIteration', 'StopAsyncIteration', 'KeyboardInterrupt', 'SystemExit', 'GeneratorExit'];

  function looksLikeException(name) {
    return /(Error|Exception|Interrupt|Exit)$/.test(name) || KNOWN_NAMES.indexOf(name) !== -1;
  }

  function parse(message) {
    if (typeof message !== 'string') return null;
    var lines = message.split(/\r?\n/);
    var last = '';
    for (var i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim() !== '') { last = lines[i].trim(); break; }
    }
    var m = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)(?::\s*(.*))?$/.exec(last);
    if (!m) return null;
    var kind = m[1].split('.').pop();
    if (!looksLikeException(kind)) return null;
    if (m[2] === undefined && /^(Error|Exception|Interrupt|Exit)$/.test(kind)) return null;

    var line = null;
    var re = /File "<exec>", line (\d+)/g;
    var f;
    while ((f = re.exec(message)) !== null) line = parseInt(f[1], 10);
    return { kind: kind, detail: m[2] || '', line: line };
  }

  /* ------------------------------------------------------------------
     The explanations. Each kind has a title and a list of [pattern, builder].
     The first pattern that matches the detail wins; `fallback` is used otherwise.
     A builder gets the regex match and the detail, and returns { meaning, cause, fix }.
     ------------------------------------------------------------------ */

  var TABLE = {};

  TABLE.SyntaxError = {
    title: 'SyntaxError: Python cannot read this line',
    rules: [
      [/unterminated (?:triple-quoted )?string|EOL while scanning string/, function () { return {
        meaning: 'A piece of text is missing its closing quote mark.',
        cause: 'Text must start and end with the same kind of quote, like "hello".',
        fix: 'Add the missing quote mark at the end of the text.'
      }; }],
      [/closing parenthesis '(.)' does not match opening parenthesis '(.)'/, function () { return {
        meaning: 'A closing bracket does not match the bracket that was opened.',
        cause: 'Brackets must close in the right order. ( goes with ), [ goes with ] and { goes with }.',
        fix: 'Check the brackets on the line shown, and on the line Python points back to.'
      }; }],
      [/'(.)' was never closed/, function (m) {
        var open = m[1], close = CLOSERS[open];
        return {
          meaning: 'A bracket ' + quote(open) + ' was opened but never closed.',
          cause: 'Every opening bracket needs a matching closing bracket. It is easy to miss one at the end of a line.',
          fix: close ? 'Add ' + quote(close) + ' where the bracket should end. Python points at the line where it was opened.'
                     : 'Add the missing closing bracket. Python points at the line where it was opened.'
        };
      }],
      [/unmatched '(.)'/, function (m) { return {
        meaning: 'There is a closing bracket ' + quote(m[1]) + ' with no opening bracket to match it.',
        cause: 'There may be one closing bracket too many, or the opening bracket is missing.',
        fix: 'Delete the extra bracket, or add the opening bracket that goes with it.'
      }; }],
      [/expected ':'/, function () { return {
        meaning: 'A colon : is missing at the end of a line.',
        cause: 'Lines that start with if, elif, else, while, for or def must end with a colon.',
        fix: 'Add a : at the end of that line.'
      }; }],
      [/invalid decimal literal/, function () { return {
        meaning: 'Python found a number with letters stuck to it.',
        cause: 'A name cannot start with a number, so 3name does not work. You may also have forgotten a * between a number and a name.',
        fix: 'Start names with a letter, like name3 or my_name. To multiply, write 3 * name.'
      }; }],
      [/Missing parentheses in call to 'print'/, function () { return {
        meaning: 'print needs brackets around the thing it shows.',
        cause: 'Very old Python let you write print "hi". Python now needs print("hi").',
        fix: 'Write it like this: print("hi")'
      }; }],
      [/cannot assign to/, function () { return {
        meaning: 'The = sign was used in a way Python does not allow.',
        cause: 'A single = puts a value into a name, like score = 5. The left side must be a name, not a number, text or a calculation.',
        fix: 'Put the name on the left of the =. To ask if two things are equal, use two equals signs: ==.'
      }; }],
      [/Maybe you meant '=='/, function () { return {
        meaning: 'A single = was used where Python wanted to compare two things.',
        cause: 'One = puts a value into a name. Two == ask if two things are equal.',
        fix: 'In an if or while line, change = to ==.'
      }; }],
      [/forgot a comma/, function () { return {
        meaning: 'Python thinks a comma is missing between two things.',
        cause: 'Things inside brackets need a comma between them. A missing + or missing quote can look the same.',
        fix: 'Look at the part Python points at. Add a comma, a +, or the missing quote.'
      }; }],
      [/unexpected EOF|unexpected end of file|EOF while/, function () { return {
        meaning: 'Python reached the end of your code but was still waiting for more.',
        cause: 'A bracket or quote was probably left open, or a line stops too early.',
        fix: 'Check that every ( [ { and every quote has a partner that closes it.'
      }; }],
      [/invalid character|invalid non-printable character/, function () { return {
        meaning: 'There is a character here that Python does not understand.',
        cause: 'This often happens when code is copied from a document or web page. Curly quotes look like quotes, but Python needs straight ones.',
        fix: 'Delete the odd character and type it again. Use the straight quote " from your keyboard.'
      }; }],
      [/invalid syntax/, function () { return GENERIC_SYNTAX; }]
    ],
    fallback: null
  };
  var GENERIC_SYNTAX = {
    meaning: 'Python cannot understand this line.',
    cause: 'The usual causes are a typo, a missing colon, or a missing bracket or quote.',
    fix: 'Look closely at the line shown, and at the line just above it.'
  };
  TABLE.SyntaxError.fallback = GENERIC_SYNTAX;

  TABLE.IndentationError = {
    title: 'IndentationError: the spaces at the start of a line are wrong',
    rules: [
      [/unexpected indent/, function () { return {
        meaning: 'This line starts with spaces it should not have.',
        cause: 'Lines inside an if, for, while or def are moved in by 4 spaces. Other lines start at the left edge.',
        fix: 'Delete the extra spaces at the start of the line.'
      }; }],
      [/expected an indented block(?: after '(\w+)' statement)?/, function (m) { return {
        meaning: 'The line after ' + (m[1] ? quote(m[1]) : 'if, for, while or def') + ' needs to be moved in.',
        cause: 'Python needs 4 spaces at the start of every line that belongs inside.',
        fix: 'Press the space bar 4 times at the start of that line.'
      }; }],
      [/unindent does not match any outer indentation level/, function () { return {
        meaning: 'A line is moved in by a different amount than the lines around it.',
        cause: 'Lines in the same block must start with exactly the same number of spaces.',
        fix: 'Line the spaces up with the lines above. Using 4 spaces every time is a good habit.'
      }; }]
    ],
    fallback: {
      meaning: 'The spaces at the start of a line are not what Python expects.',
      cause: 'Python uses spaces at the start of a line to see which lines belong together.',
      fix: 'Check that lines inside an if, for, while or def are moved in by 4 spaces.'
    }
  };

  TABLE.NameError = {
    title: 'NameError: Python does not know that name',
    rules: [
      [/name '([^']+)' is not defined/, function (m, detail) {
        var name = m[1], fix = '';
        var i, right = null;
        for (i = 0; i < CASE_NAMES.length; i++) {
          if (CASE_NAMES[i] !== name && CASE_NAMES[i].toLowerCase() === name.toLowerCase()) right = CASE_NAMES[i];
        }
        var did = /Did you mean: '([^']+)'/.exec(detail);
        if (right) {
          fix = 'Python is case-sensitive, so capital letters matter. Write ' + quote(right) + ' exactly like that.';
        } else if (IMPORT_LINES[name]) {
          fix = 'If you want to use ' + quote(name) + ', add this line at the top: ' + IMPORT_LINES[name];
        } else if (did) {
          fix = 'Did you mean ' + quote(did[1]) + '? Check the spelling. If it is text, put it in quotes.';
        } else {
          fix = 'Check the spelling against where you made it. If it is text, put it in quotes.';
        }
        return {
          meaning: 'Python does not know the name ' + quote(name) + '.',
          cause: 'A typo, the wrong capital letters, or the name was never created.',
          fix: fix
        };
      }]
    ],
    fallback: {
      meaning: 'Python does not know a name that your code uses.',
      cause: 'A typo, the wrong capital letters, or the name was never created.',
      fix: 'Check the spelling against where you made it.'
    }
  };

  TABLE.TypeError = {
    title: 'TypeError: these things do not fit together',
    rules: [
      [/'NoneType' object is/, function () { return {
        meaning: 'A value is None, which means nothing, but your code used it as if it were something.',
        cause: 'A function may not give anything back. Saving the result of print() or list.sort() in a name gives None.',
        fix: 'Check the line where the name got its value. Make sure it holds what you expect.'
      }; }],
      [/can only concatenate (\w+) \(not "(\w+)"\) to \w+/, function (m) {
        if (m[1] === 'str') return {
          meaning: 'You tried to join some text and ' + typeNoun(m[2]) + ' with +.',
          cause: 'The + sign can join text to text, or add numbers to numbers. It cannot mix them.',
          fix: 'Turn the number into text with str(), like "Score: " + str(score). Or use an f-string: f"Score: {score}"'
        };
        return {
          meaning: 'You tried to join ' + typeNoun(m[1]) + ' and ' + typeNoun(m[2]) + ' with +.',
          cause: 'The + sign can only join two things of the same kind.',
          fix: 'Make both sides the same kind of thing before you join them.'
        };
      }],
      [/must be str, not (\w+)|expected str instance, (\w+) found/, function (m) { return {
        meaning: 'Python wanted some text but was given ' + typeNoun(m[1] || m[2]) + '.',
        cause: 'Some actions, like joining, only work on text.',
        fix: 'Turn the number into text with str(), or use an f-string: f"Score: {score}"'
      }; }],
      [/unsupported operand type\(s\) for [^:]+: '(\w+)' and '(\w+)'/, function (m) { return {
        meaning: 'You used a maths sign between ' + typeNoun(m[1]) + ' and ' + typeNoun(m[2]) + '. Python cannot do that.',
        cause: 'Maths signs only work when both sides are the right kind of thing, such as two numbers.',
        fix: 'Check what is on each side. Text from input() must be changed with int() or float() first.'
      }; }],
      [/'[^']+' not supported between instances of '(\w+)' and '(\w+)'/, function (m) { return {
        meaning: 'You compared ' + typeNoun(m[1]) + ' with ' + typeNoun(m[2]) + '. Python cannot tell which is bigger.',
        cause: 'Only two things of the same kind can be compared. Text from input() is text, even if it looks like a number.',
        fix: 'Change the text into a number first, with int() or float().'
      }; }],
      [/'(\w+)' object is not callable/, function (m) { return {
        meaning: 'You put brackets after ' + typeNoun(m[1]) + ', as if it were a function.',
        cause: 'A variable may have the same name as a function, like naming a variable str or print. A + or * may also be missing before a bracket.',
        fix: 'Rename the variable so it is not a function name. Check for a missing + or * before the bracket.'
      }; }],
      [/([\w.]+)\(\) takes (.+?) positional arguments? but (\d+) (?:was|were) given/, function (m) {
        var n = m[2], given = parseInt(m[3], 10);
        return {
          meaning: 'You gave ' + clean(m[1]) + '() ' + given + (given === 1 ? ' value' : ' values') +
                   ', but it takes ' + (n === '0' ? 'no values' : clean(n) + (n === '1' ? ' value' : ' values')) + '.',
          cause: 'Each function expects a set number of values inside its brackets.',
          fix: 'Give the function exactly the values it needs. Look at where it was made with def.'
        };
      }],
      [/([\w.]+)\(\) missing (\d+) required (?:positional )?arguments?(?:: (.+))?/, function (m) {
        var names = m[3] ? clean(m[3]).replace(/'/g, '"') : '';
        return {
          meaning: clean(m[1]) + '() was used without all the values it needs.',
          cause: 'Each function expects a set number of values inside its brackets.',
          fix: names ? 'Add the missing value: ' + names + '.' : 'Add the missing values inside the brackets.'
        };
      }],
      [/'(\w+)' object is not iterable/, function (m) { return {
        meaning: 'Python tried to go through ' + typeNoun(m[1]) + ' one item at a time, but it cannot.',
        cause: 'A for loop needs something that holds many items, like a list, text or range(). A single number is not one of those.',
        fix: m[1] === 'int' ? 'To repeat something 5 times, write: for i in range(5):'
                            : 'Check that the name holds a list, text or range().'
      }; }],
      [/'(\w+)' object is not subscriptable/, function (m) { return {
        meaning: 'You used square brackets [ ] on ' + typeNoun(m[1]) + ', which cannot be used that way.',
        cause: 'Square brackets pick one item out of a list, text or dictionary. A name may hold a different kind of value than you think.',
        fix: 'Check what the name holds. You can print(type(name)) to find out.'
      }; }],
      [/can't multiply sequence by non-int of type '(\w+)'/, function (m) { return {
        meaning: 'You tried to multiply text or a list by ' + typeNoun(m[1]) + '.',
        cause: 'Text * 3 repeats the text 3 times. That only works with a whole number.',
        fix: 'Use a whole number, or change the value with int(). For maths, make sure both sides are numbers.'
      }; }],
      [/not all arguments converted during string formatting/, function () { return {
        meaning: 'The % sign was used on text, and Python could not make sense of it.',
        cause: 'Text from input() is text, even if it looks like a number. % only does maths on numbers.',
        fix: 'Change the text into a number first, like int(answer) % 2. To put values in text, use an f-string.'
      }; }],
      [/object of type '(\w+)' has no len\(\)/, function (m) { return {
        meaning: 'len() was given ' + typeNoun(m[1]) + '.',
        cause: 'len() counts the items in text, a list or a dictionary. It cannot count a single number.',
        fix: 'Give len() a list or some text.'
      }; }]
    ],
    fallback: {
      meaning: 'You used a value in a way that does not fit its kind.',
      cause: 'Python has different kinds of values, such as text, whole numbers and lists. Some actions only work on some kinds.',
      fix: 'Read the last line of the message. Use print() to check what each name holds.'
    }
  };

  TABLE.ValueError = {
    title: 'ValueError: the value does not make sense here',
    rules: [
      [/invalid literal for int\(\) with base \d+: '(.*)'/, function (m) {
        var shown = m[1] === '' ? 'nothing' : quote(m[1]);
        return {
          meaning: 'int() was given ' + shown + ', which is not a whole number.',
          cause: 'int() turns text into a whole number. It cannot read letters, spaces, empty text or a decimal point like 3.5.',
          fix: 'Make sure the text is only digits, like "42". For a number with a decimal point, use float().'
        };
      }],
      [/could not convert string to float: '(.*)'/, function (m) {
        var shown = m[1] === '' ? 'nothing' : quote(m[1]);
        return {
          meaning: 'float() was given ' + shown + ', which is not a number.',
          cause: 'float() turns text into a number. It cannot read letters or empty text.',
          fix: 'Make sure the text looks like a number, such as "3.5".'
        };
      }]
    ],
    fallback: {
      meaning: 'A value is the right kind, but it does not make sense for what you asked.',
      cause: 'For example, int("abc") fails because abc is not a number.',
      fix: 'Read the last line of the message and check the value it shows.'
    }
  };

  TABLE.ZeroDivisionError = {
    title: 'ZeroDivisionError: you cannot divide by zero',
    rules: [],
    fallback: {
      meaning: 'Your code tried to divide by zero.',
      cause: 'Dividing by zero has no answer. A name you divide by probably holds 0 when the line runs.',
      fix: 'Check the number after the / (or // or %). An if can skip the maths when it is 0.'
    }
  };

  TABLE.IndexError = {
    title: 'IndexError: that position does not exist',
    rules: [
      [/string index out of range/, function () { return {
        meaning: 'You asked for a letter at a position that is not in the text.',
        cause: 'Positions start at 0. Text with 3 letters has positions 0, 1 and 2, so position 3 does not exist.',
        fix: 'Use len(text) to check the size, and keep the position below it.'
      }; }]
    ],
    fallback: {
      meaning: 'You asked for a position in the list that is not there.',
      cause: 'Lists count from 0. A list with 3 items has positions 0, 1 and 2, so position 3 does not exist. An empty list has no positions.',
      fix: 'Use len(your_list) to check the size, and keep the position below it.'
    }
  };

  TABLE.KeyError = {
    title: 'KeyError: that key is not in the dictionary',
    rules: [
      [/^(.+)$/, function (m) { return {
        meaning: 'The dictionary does not have the key ' + clean(m[1]) + '.',
        cause: 'Keys must match exactly, including capital letters and spaces. The key may also never have been added.',
        fix: 'Check the spelling of the key, and that it was added before this line.'
      }; }]
    ],
    fallback: {
      meaning: 'The dictionary does not have that key.',
      cause: 'Keys must match exactly, including capital letters and spaces. The key may also never have been added.',
      fix: 'Check the spelling of the key, and that it was added before this line.'
    }
  };

  TABLE.AttributeError = {
    title: 'AttributeError: that thing does not have that feature',
    rules: [
      [/module '([^']+)' has no attribute '([^']+)'/, function (m) { return {
        meaning: 'The module ' + quote(m[1]) + ' does not have anything called ' + quote(m[2]) + '.',
        cause: 'A typo, the wrong capital letters, or the feature is not available in this page.',
        fix: 'Check the spelling and the capital letters.'
      }; }],
      [/'NoneType' object has no attribute '([^']+)'/, function (m) { return {
        meaning: 'A value is None, which means nothing, but your code asked it for ' + quote('.' + m[1]) + '.',
        cause: 'A function may not give anything back. Saving the result of print() or list.sort() in a name gives None.',
        fix: 'Check the line where the name got its value. Make sure it holds what you expect.'
      }; }],
      [/'(\w+)' object has no attribute '([^']+)'/, function (m) { return {
        meaning: upFirst(typeNoun(m[1])) + ' does not have anything called ' + quote('.' + m[2]) + '.',
        cause: 'A typo in the name after the dot, the wrong capital letters, or the value is a different kind than you think.',
        fix: 'Check the spelling, for example upper() not Upper(). You can print(type(name)) to see what you have.'
      }; }]
    ],
    fallback: {
      meaning: 'Something does not have the feature your code asked for.',
      cause: 'A typo in the name after the dot, the wrong capital letters, or the value is a different kind than you think.',
      fix: 'Check the spelling and the capital letters after the dot.'
    }
  };

  var IMPORT_RULES = [
    [/No module named '([^']+)'/, function (m) { return {
      meaning: 'Python cannot find a module called ' + quote(m[1]) + '.',
      cause: 'A typo in the name, or the module is not available in this page.',
      fix: 'Check the spelling and the capital letters. Only modules that this page provides can be used.'
    }; }],
    [/cannot import name '([^']+)' from '([^']+)'/, function (m) { return {
      meaning: 'The module ' + quote(m[2]) + ' does not have anything called ' + quote(m[1]) + '.',
      cause: 'A typo, the wrong capital letters, or the feature is not available in this page.',
      fix: 'Check the spelling and the capital letters.'
    }; }]
  ];
  var IMPORT_FALLBACK = {
    meaning: 'Python could not load something you asked it to import.',
    cause: 'A typo in the name, or it is not available in this page.',
    fix: 'Check the spelling and the capital letters on the import line.'
  };
  TABLE.ModuleNotFoundError = {
    title: 'ModuleNotFoundError: Python cannot find that module',
    rules: IMPORT_RULES, fallback: IMPORT_FALLBACK
  };
  TABLE.ImportError = {
    title: 'ImportError: Python cannot import that',
    rules: IMPORT_RULES, fallback: IMPORT_FALLBACK
  };

  TABLE.EOFError = {
    title: 'EOFError: Python waited for typing that never came',
    rules: [],
    fallback: {
      meaning: 'Python wanted you to type something, but there was nothing to read.',
      cause: 'input() asked a question and no answer was given.',
      fix: 'Run the program again and type your answer when it asks.'
    }
  };

  TABLE.RecursionError = {
    title: 'RecursionError: a function kept calling itself',
    rules: [],
    fallback: {
      meaning: 'A function kept calling itself again and again and never stopped.',
      cause: 'The function has no point where it stops calling itself.',
      fix: 'Add a stopping rule: an if that returns before the function calls itself again.'
    }
  };

  TABLE.UnboundLocalError = {
    title: 'UnboundLocalError: a name inside a function has no value yet',
    rules: [
      [/local variable '([^']+)'/, function (m) { return {
        meaning: 'Inside a function, the name ' + quote(m[1]) + ' was used before it was given a value.',
        cause: 'The line that gives it a value may come after the line that uses it. Or the value was made outside the function.',
        fix: 'Give the name a value earlier in the function, or pass it in inside the brackets.'
      }; }]
    ],
    fallback: {
      meaning: 'Inside a function, a name was used before it was given a value.',
      cause: 'The line that gives it a value may come after the line that uses it.',
      fix: 'Give the name a value earlier in the function.'
    }
  };

  TABLE.FileNotFoundError = {
    title: 'FileNotFoundError: Python cannot find that file',
    rules: [
      [/No such file or directory: '(.*)'/, function (m) { return {
        meaning: 'Python cannot find a file called ' + quote(m[1]) + '.',
        cause: 'A typo in the file name, or the file is not there. This page runs in your browser, so it cannot open files from your computer.',
        fix: 'Check the spelling of the file name.'
      }; }]
    ],
    fallback: {
      meaning: 'Python cannot find that file.',
      cause: 'A typo in the file name, or the file is not there. This page runs in your browser, so it cannot open files from your computer.',
      fix: 'Check the spelling of the file name.'
    }
  };

  TABLE.OverflowError = {
    title: 'OverflowError: a number got too big',
    rules: [],
    fallback: {
      meaning: 'A number got too big for Python to work with.',
      cause: 'Maths like a very large power can grow past the biggest number Python can store.',
      fix: 'Try smaller numbers, for example a smaller power.'
    }
  };

  var TABLE_KINDS = Object.keys(TABLE);

  var GENERIC = {
    title: 'Python found a problem',
    meaning: 'Python stopped because of an error it did not expect.',
    cause: 'Read the last line of the message. It names the problem and the line number.',
    fix: ''
  };

  /* ------------------------------------------------------------------
     explain / format / describe
     ------------------------------------------------------------------ */

  function explain(message) {
    var p = parse(message);
    if (!p) return null;
    var entry = TABLE[p.kind];
    if (!entry) {
      return { kind: p.kind, title: GENERIC.title, meaning: GENERIC.meaning,
               cause: GENERIC.cause, fix: GENERIC.fix, line: p.line };
    }
    var body = entry.fallback;
    for (var i = 0; i < entry.rules.length; i++) {
      var m = entry.rules[i][0].exec(p.detail);
      if (m) { body = entry.rules[i][1](m, p.detail); break; }
    }
    return { kind: p.kind, title: entry.title, meaning: body.meaning,
             cause: body.cause, fix: body.fix || '', line: p.line };
  }

  function format(e) {
    if (!e) return '';
    var out = [];
    if (e.meaning) out.push('What this means: ' + e.meaning);
    if (e.cause) out.push('Usual cause: ' + e.cause);
    if (e.fix) out.push('Try this: ' + e.fix);
    if (e.line != null) out.push('(Look at line ' + e.line + '.)');
    return out.join('\n').replace(/[<>]/g, '');
  }

  function describe(message) {
    return format(explain(message));
  }

  var api = {
    parse: parse,
    explain: explain,
    format: format,
    describe: describe,
    TABLE_KINDS: TABLE_KINDS
  };

  root.TechTopiaErrors = api;

  /* Lets Node `require()` the file for tests; browsers ignore this line. */
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
