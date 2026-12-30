#!/usr/bin/env python3
"""Build dist/TechTopia_Student_Materials.zip for students who cannot reach the website.

The ZIP holds the two standalone HTML folders (Part 1 lessons and Part 2
physical computing materials), exactly as they are in the repository.
Hidden files such as .DS_Store are left out. File order and timestamps are
fixed, so building twice from the same sources gives an identical ZIP.

Usage: python3 build_dist.py
"""
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FOLDERS = (
    'TechTopia_Industry_Challenge_Intro_Lessons_SenseHat',
    'TechTopia_Industry_Challenge_Physical_Computing_Materials',
)
OUTPUT = ROOT / 'dist' / 'TechTopia_Student_Materials.zip'
FIXED_TIME = (2026, 1, 1, 0, 0, 0)


def files_to_pack():
    """Return every non-hidden file in the two folders, in a fixed order."""
    found = []
    for folder in FOLDERS:
        base = ROOT / folder
        if not base.is_dir():
            raise SystemExit(f'Missing folder: {folder}')
        for path in sorted(base.rglob('*')):
            relative = path.relative_to(ROOT)
            if path.is_file() and not any(part.startswith('.') for part in relative.parts):
                found.append(relative)
    return found


def main():
    files = files_to_pack()
    OUTPUT.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUTPUT, 'w', zipfile.ZIP_DEFLATED) as archive:
        for relative in files:
            info = zipfile.ZipInfo(relative.as_posix(), FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, (ROOT / relative).read_bytes())
    size_kb = OUTPUT.stat().st_size / 1024
    print(f'Wrote {OUTPUT.relative_to(ROOT)}: {len(files)} files, {size_kb:.0f} KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
