# Worked example: test first, then code (the compass)

This page shows **test-driven development (TDD)** on a real example from this repository: `sensehat_compass`. The idea is a short loop:

1. **Red.** Write a test for something that does not exist yet. Run it. It fails.
2. **Green.** Write just enough code to make the test pass. Run it. It passes.
3. **Check.** Read the passing list. Each line is one thing the program promises to do.

You do not need a Sense HAT for any of this. The tests run on any computer.

## Step 1: Red (the test fails)

The tests in `sensehat_compass/test_compass.py` were written before `compass_core.py` existed. The first line of the test file asks for the compass code:

```python
from compass_core import cardinal, arrow_pixels, numeric_frames, compass_frame
```

Running the tests at that point gave this result. This is the original red result:

```text
test_compass (unittest.loader._FailedTest.test_compass) ... ERROR

======================================================================
ERROR: test_compass (unittest.loader._FailedTest.test_compass)
----------------------------------------------------------------------
ImportError: Failed to import test module: test_compass
Traceback (most recent call last):
  File "/usr/lib/python3.13/unittest/loader.py", line 137, in loadTestsFromName
    module = __import__(module_name)
  File "/mnt/data/sensehat_compass/test_compass.py", line 2, in <module>
    from compass_core import cardinal, arrow_pixels, numeric_frames, compass_frame
ModuleNotFoundError: No module named 'compass_core'


----------------------------------------------------------------------
Ran 1 test in 0.000s

FAILED (errors=1)
```

**Read it like this**

- `ModuleNotFoundError: No module named 'compass_core'` is the real message. The file the test wants does not exist yet.
- `Ran 1 test` and `FAILED` mean the test could not even start. This is a good red: it fails for the reason we expect.
- The path `/mnt/data/...` is where the author ran it. Yours will look different.

## Step 2: Green (write the code, the tests pass)

Next, `compass_core.py` was written with the functions the tests ask for: `cardinal`, `arrow_pixels`, `numeric_frames` and `compass_frame`. This is the original green result:

```text
test_arrow_points_east_for_ninety (test_compass.CompassTests.test_arrow_points_east_for_ninety) ... ok
test_arrow_points_north_for_zero (test_compass.CompassTests.test_arrow_points_north_for_zero) ... ok
test_cardinal_boundaries (test_compass.CompassTests.test_cardinal_boundaries) ... ok
test_frame_is_valid_rgb (test_compass.CompassTests.test_frame_is_valid_rgb) ... ok
test_invalid_mode (test_compass.CompassTests.test_invalid_mode) ... ok
test_joystick_mode_cycle (test_compass.CompassTests.test_joystick_mode_cycle) ... ok
test_numeric_frames (test_compass.CompassTests.test_numeric_frames) ... ok

----------------------------------------------------------------------
Ran 7 tests in 0.002s

OK
```

**Read it like this**

- Every `... ok` line is one promise the code keeps. The test names say what the compass should do, for example `test_arrow_points_east_for_ninety`.
- `Ran 7 tests` and `OK` mean nothing failed.

## Step 3: Try it yourself

Run these from the repository root.

**See the green run**

```bash
cd sensehat_compass
python3 -m unittest -v test_compass
```

**See a red run** (copy only the test file to an empty folder, so the code is missing)

```bash
mkdir /tmp/red_demo
cp test_compass.py /tmp/red_demo/
cd /tmp/red_demo
python3 -m unittest -v test_compass
```

You should see `ModuleNotFoundError: No module named 'compass_core'`, as in step 1.

**Then do your own red, green**

The idea: add a function `opposite(heading)` that returns the heading you would face if you turned around (`0` becomes `180`, and `270` becomes `90`).

1. **Red.** In `test_compass.py`, add `opposite` to the import on line 2. Then add this test inside the `CompassTests` class:

   ```python
   def test_opposite(self):
       self.assertEqual(opposite(0), 180)
       self.assertEqual(opposite(270), 90)
   ```

   Run the tests. Confirm that they fail, and **read why** before you change anything (you should see an `ImportError` about `opposite`).
2. **Green.** In `compass_core.py`, write the smallest function that makes the test pass.
3. Run all the tests again. Everything should be `ok`.
4. When you have finished, undo your changes with `git checkout sensehat_compass`, so the project stays as it was.

## Questions to talk about

- Why does it help to see a test fail before you write the code?
- In the red result, the test never ran. Is that a good red or a bad red? Why?
- Pick one line from the green list. What does the program promise, in your own words?
- `test_cardinal_boundaries` checks `22.49` and `22.5`. What mistake could that catch?

See also the [activity sheets](activities.md), which use the same "test first" idea in the tips at the end.
