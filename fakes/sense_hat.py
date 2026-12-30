"""CI fake of the ``sense_hat`` package -- NOT the real library.

Standard library only, no hardware.  It mirrors the real ``SenseHat`` call
signatures/validation and the return shapes of the Lesson 5 page's own browser
simulator (``SENSE_HAT_SRC``) so lesson snippets can be executed in CI.
Nothing sleeps (``show_message`` returns immediately).  Sensor readings are
deterministic but vary from call to call so both branches of the lesson
threshold tests run.  Unknown attributes raise AttributeError on purpose.
"""
import math

_BLACK = (0, 0, 0)
_WHITE = (255, 255, 255)
# (x, y, z) in g, cycled per call: level, four tilts (round() gives +/-1),
# 45 degree tilt, a calm jitter, and two shakes (any |axis| > 1).
_ACCEL = [(0.0, 0.0, 1.0), (1.0, 0.0, 0.0), (0.0, -1.0, 0.0), (-1.0, 0.0, 0.0),
          (0.0, 1.0, 0.0), (0.7, 0.0, 0.7), (0.05, -0.04, 0.98),
          (1.8, -2.2, 0.4), (-1.6, 0.3, 2.1)]


def _colour(c):
    try:
        c = tuple(c)
    except TypeError:
        raise ValueError("Pixel arguments must be given as (r, g, b) or r, g, b")
    if len(c) != 3:
        raise ValueError("Pixel arguments must be given as (r, g, b) or r, g, b")
    if any(v > 255 or v < 0 for v in c):
        raise ValueError("Pixel elements must be between 0 and 255")
    return tuple(int(v) for v in c)


class SenseHat:
    def __init__(self):
        self.pixels = [_BLACK] * 64
        self.rotation = 0
        self.low_light = False
        self.last_message = None
        self.last_letter = None
        self._n = {}  # per-sensor call counters

    def _tick(self, name):
        n = self._n.get(name, 0)
        self._n[name] = n + 1
        return n

    # ---- LED matrix -----------------------------------------------------
    def clear(self, *args):
        c = _colour(args[0]) if len(args) == 1 else _colour(args) if args else _BLACK
        self.pixels = [c] * 64

    def set_pixel(self, x, y, *args):
        c = _colour(args[0]) if len(args) == 1 else _colour(args)
        if not 0 <= x <= 7:
            raise ValueError("X position must be between 0 and 7")
        if not 0 <= y <= 7:
            raise ValueError("Y position must be between 0 and 7")
        self.pixels[int(y) * 8 + int(x)] = c

    def set_pixels(self, pixel_list):
        pixel_list = list(pixel_list)
        if len(pixel_list) != 64:
            raise ValueError("Pixel lists must have 64 elements")
        self.pixels = [_colour(p) for p in pixel_list]

    def set_rotation(self, r=0, redraw=True):
        if r not in (0, 90, 180, 270):
            raise ValueError("Rotation must be 0, 90, 180 or 270 degrees")
        self.rotation = r

    def flip_h(self, redraw=True):
        self.pixels = [self.pixels[row * 8 + 7 - c] for row in range(8) for c in range(8)]
        return list(self.pixels)

    def flip_v(self, redraw=True):
        self.pixels = [self.pixels[(7 - row) * 8 + c] for row in range(8) for c in range(8)]
        return list(self.pixels)

    def show_letter(self, s, text_colour=_WHITE, back_colour=_BLACK):
        if len(str(s)) != 1:
            raise ValueError("Insufficient or too many characters; expected one")
        fg, bg = _colour(text_colour), _colour(back_colour)
        self.pixels = [fg if i in (27, 28, 35, 36) else bg for i in range(64)]
        self.last_letter = str(s)

    def show_message(self, text_string, scroll_speed=0.1, text_colour=_WHITE, back_colour=_BLACK):
        fg, bg = _colour(text_colour), _colour(back_colour)
        self.last_message = str(text_string)
        self.pixels = [bg] * 64  # a finished scroll leaves a blank (back_colour) display

    # ---- sensors (deterministic, varying) ---------------------------------
    def get_temperature(self):
        return 27.5 + 7.5 * math.sin(0.7 * self._tick("t"))        # 20..35 C

    def get_humidity(self):
        return 50.0 + 40.0 * math.sin(0.5 * self._tick("h") + 1)   # 10..90 %

    def get_pressure(self):
        return 1000.0 + 40.0 * math.sin(0.3 * self._tick("p") + 2)  # 960..1040 mbar

    def get_orientation(self):
        n = self._tick("o")
        return {"pitch": float(37 * n % 360), "roll": float(53 * n % 360), "yaw": float(11 * n % 360)}

    def get_orientation_degrees(self):
        return self.get_orientation()

    def get_compass(self):
        return float(11 * self._tick("c") % 360)

    def get_accelerometer_raw(self):
        x, y, z = _ACCEL[self._tick("a") % len(_ACCEL)]
        return {"x": x, "y": y, "z": z}
