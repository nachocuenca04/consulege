# Audio fixtures

`transcribe.integration.test.ts` looks for `consulta-ejemplo.webm` in this
directory — a short (a few seconds), real Argentine-Spanish recording of a
plausible case description, e.g. "mi ex empleador no me pagó la
indemnización por despido." Add one here to enable the test; it's skipped
(not failed) when the file is absent, same as the credential-gated
integration tests elsewhere in this repo.

Argentine accent, legal terminology, and institution names are the
realistic STT failure points issue #4 calls out — a generic/synthetic
sample won't exercise that risk the way a real recording does.
