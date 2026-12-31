.DEFAULT_GOAL := status
READY_SCRIPT := ready.ts
include release.mk

.PHONY: access-lab
access-lab: dev

.PHONY: check typecheck examples signers members sessions e2e pages
typecheck:
	bun run typecheck

examples: signers members sessions
signers members sessions:
	bun $@.ts

check: typecheck test examples build

# Test the exact static files that the Pages workflow uploads.
e2e: build
	ACCESS_DIST=dist bun run e2e
verify: check e2e
pages: ready install verify
