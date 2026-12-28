# Fast check: decks and unit tests, a few seconds.
npm run validate; if ($LASTEXITCODE) { exit $LASTEXITCODE }
npm test; exit $LASTEXITCODE
