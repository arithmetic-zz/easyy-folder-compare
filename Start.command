#!/bin/zsh
cd "${0:A:h}" || exit 1

# Finder and interactive shells may see different PATHs. Prefer the newest
# installed stable Python, including uv and Homebrew, without installing anything.
typeset -i best=0
interpreter=""
for candidate in python3.15 "$HOME/.local/bin/python3.15" /opt/homebrew/bin/python3.15 \
                 /usr/local/bin/python3.15 python3.14 python3.13 python3.12 python3.11 python3; do
  command -v "$candidate" >/dev/null || continue
  version=$("$candidate" -E -B -S -c '
import sys
v = sys.version_info
if v.major == 3 and v.minor >= 11 and v.releaselevel == "final":
    print(sys.hexversion)
' 2>/dev/null) || continue
  if [[ "$version" == <-> ]] && (( version > best )); then
    best=$version
    interpreter="$candidate"
  fi
done
if [[ -z "$interpreter" ]]; then
  print -u2 "Easyy Folder Compare benötigt Python 3.11 oder neuer. https://www.python.org/downloads/"
  exit 1
fi
if [[ "$1" == "--version" ]]; then
  exec "$interpreter" --version
fi
exec "$interpreter" -E -B -S server.py
