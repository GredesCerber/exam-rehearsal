#!/usr/bin/env bash
# The full check. GitHub Actions runs the same script.
set -euo pipefail
npm run validate
npm test
npm run test:e2e
