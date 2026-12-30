"""CI fake for the `pitop` package.

A hardware-free, standard-library-only stand-in for the Pi-Top Python SDK
used to execute and validate code snippets from the TechTopia Team Guides
and Physical Computing Hub in continuous integration.

Documented sensor ranges in TechTopia materials:
- LightSensor.reading: 0 to 1000 (thresholds typically ~400)
- SoundSensor.reading: 0 to 500 (thresholds typically ~450)
- Potentiometer.position / .reading: 0 to 999 (difficulty brackets <333, <666)
"""

from typing import Any, Callable, Optional


class LED:
    """Fake pitop.LED component."""

    def __init__(self, port: str, name: str = "led") -> None:
        if not port:
            raise ValueError("port must be specified (e.g. 'D1')")
        self.port = str(port)
        self.name = name
        self._is_lit = False

    def on(self) -> None:
        self._is_lit = True

    def off(self) -> None:
        self._is_lit = False

    def toggle(self) -> None:
        self._is_lit = not self._is_lit

    @property
    def is_lit(self) -> bool:
        return self._is_lit

    @property
    def value(self) -> bool:
        return self._is_lit


class Button:
    """Fake pitop.Button component."""

    def __init__(self, port: str, name: str = "button") -> None:
        if not port:
            raise ValueError("port must be specified (e.g. 'D5')")
        self.port = str(port)
        self.name = name
        self.when_pressed: Optional[Callable[[], Any]] = None
        self.when_released: Optional[Callable[[], Any]] = None
        self._press_count = 0

    @property
    def is_pressed(self) -> bool:
        self._press_count += 1
        return (self._press_count % 2) == 1

    def wait_for_press(self, timeout: Optional[float] = None) -> None:
        if callable(self.when_pressed):
            self.when_pressed()

    def wait_for_release(self, timeout: Optional[float] = None) -> None:
        if callable(self.when_released):
            self.when_released()

    def press(self) -> None:
        """Helper to trigger when_pressed callback."""
        if callable(self.when_pressed):
            self.when_pressed()

    def release(self) -> None:
        """Helper to trigger when_released callback."""
        if callable(self.when_released):
            self.when_released()


class Buzzer:
    """Fake pitop.Buzzer component."""

    def __init__(self, port: str, name: str = "buzzer") -> None:
        if not port:
            raise ValueError("port must be specified (e.g. 'D0')")
        self.port = str(port)
        self.name = name
        self._is_active = False

    def on(self) -> None:
        self._is_active = True

    def off(self) -> None:
        self._is_active = False

    def toggle(self) -> None:
        self._is_active = not self._is_active

    def beep(self, on_time: float = 1, off_time: float = 1, n: Optional[int] = None, background: bool = True) -> None:
        pass

    @property
    def is_active(self) -> bool:
        return self._is_active

    @property
    def value(self) -> bool:
        return self._is_active


class LightSensor:
    """Fake pitop.LightSensor component."""

    _READINGS = (250, 400, 650, 850, 100)

    def __init__(self, port: str, name: str = "light") -> None:
        if not port:
            raise ValueError("port must be specified (e.g. 'A1')")
        self.port = str(port)
        self.name = name
        self._idx = 0

    @property
    def reading(self) -> int:
        val = self._READINGS[self._idx % len(self._READINGS)]
        self._idx += 1
        return val

    @property
    def value(self) -> float:
        return self.reading / 1000.0


class SoundSensor:
    """Fake pitop.SoundSensor component."""

    _READINGS = (150, 300, 460, 500, 200, 480)

    def __init__(self, port: str, name: str = "sound") -> None:
        if not port:
            raise ValueError("port must be specified (e.g. 'A2')")
        self.port = str(port)
        self.name = name
        self._idx = 0

    @property
    def reading(self) -> int:
        val = self._READINGS[self._idx % len(self._READINGS)]
        self._idx += 1
        return val

    @property
    def value(self) -> float:
        return self.reading / 500.0


class Potentiometer:
    """Fake pitop.Potentiometer component."""

    _POSITIONS = (150, 500, 850, 250, 600)

    def __init__(self, port: str, name: str = "potentiometer") -> None:
        if not port:
            raise ValueError("port must be specified (e.g. 'A3')")
        self.port = str(port)
        self.name = name
        self._idx = 0

    @property
    def position(self) -> int:
        val = self._POSITIONS[self._idx % len(self._POSITIONS)]
        self._idx += 1
        return val

    @property
    def reading(self) -> int:
        return self.position

    @property
    def value(self) -> float:
        return self.position / 999.0


__all__ = [
    "Button",
    "Buzzer",
    "LED",
    "LightSensor",
    "Potentiometer",
    "SoundSensor",
]
