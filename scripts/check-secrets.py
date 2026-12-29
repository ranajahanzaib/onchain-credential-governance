"""Check release files for common credential formats without printing values."""
import re
import subprocess
from pathlib import Path

patterns = {
    "private key block": re.compile(r"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----"),
    "service token": re.compile(
        r"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{30,}|"
        r"sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|"
        r"xox[baprs]-[A-Za-z0-9-]{15,})\b"
    ),
    "credential URL": re.compile(r"https?://[^/\s:@]+:[^/\s@]+@"),
    "assigned private key": re.compile(
        r"""(?i)\b(?:private[_-]?key|deployer[_-]?key|signing[_-]?key)\s*[:=]\s*["']?(?:0x)?[0-9a-f]{64}\b"""
    ),
}
files = subprocess.check_output(
    ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"]
).decode().split("\0")
findings = []
for name in filter(None, files):
    path = Path(name)
    if not path.is_file() or path.is_symlink():
        continue
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeError, OSError):
        continue
    for label, pattern in patterns.items():
        for match in pattern.finditer(text):
            findings.append(f"{name}:{text.count(chr(10), 0, match.start()) + 1}: {label}")

if findings:
    print("\n".join(findings))
    raise SystemExit(1)
print("No matching credentials found in release files.")
