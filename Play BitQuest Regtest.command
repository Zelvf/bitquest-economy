#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if curl --noproxy '*' --max-time 2 -fsS http://127.0.0.1:18762/ 2>/dev/null | grep -q 'BitQuest · Test Economy'; then
 open http://127.0.0.1:18762/
else
 exec node server.cjs --open
fi
