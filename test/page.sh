#!/bin/bash
# bundles test/pages/$1.js into /tmp/t
npx esbuild test/pages/$1.js --bundle --format=esm --outfile=/tmp/t/$1.js --log-level=error && echo "<body style='margin:0'><script type=module src=$1.js></script>" > /tmp/t/$1.html
