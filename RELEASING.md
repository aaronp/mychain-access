# Release Access Lab

This is a private npm package distributed as a Git repository and a static website.
Use Bun 1.3.13, Git, npm and Make. The default target is `make status`.
Set `OFFLINE=1` to skip remote tag discovery.

## Check a candidate

Run `make pages` from the repository root. This checks for registry dependencies, installs from the frozen lockfile, typechecks, runs the tests and examples,
builds the site and exercises that build under `/mychain-access/`. The browser test
uses local Chrome. For Chromium run `make install`, `bunx playwright install chromium`
and `CI=true make pages`.

Use published MyChain versions in package.json. Commit the accompanying
bun.lock. Pages rejects local overrides and vendored SDK archives.
A candidate package test in the platform can pass before the registry has
the same APIs. Confirm the registry-only build passes before releasing.

## Release a version

1. Commit your changes on the branch you want to publish. Check `git remote -v`.
   The remote named `origin` should point to your mychain-access repository.
2. Run `make bump` or `make bump-patch` for a patch. Use `make bump-minor` or
   `make bump-major` for a larger change. This checks the app, requires a clean
   checkout, commits the version change and creates a local `vX.Y.Z` tag.
3. Review `make status` and `git show HEAD`. Run `make publish` to verify the site
   and atomically push the current branch and matching tag to origin. The checkout
   must be clean and the release tag must point at HEAD. No npm upload occurs.

## GitHub Pages

Choose **GitHub Actions** as the Pages source in repository settings.
The [workflow](.github/workflows/pages.yml) checks pull requests and pushes.
Only a successful default-branch build can deploy. A manual run on the default
branch can redeploy the same revision. The deployment uses the exact `dist/`
artifact tested by the build job. A normal push to the default branch also deploys,
even without a version tag.
