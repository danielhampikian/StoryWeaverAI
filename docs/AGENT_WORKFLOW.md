# Agent workflow

How agent sessions contribute to this repository.

- **Small changes go straight to `main`.** Docs fixes, typos, and small, low-risk edits can be committed and pushed directly.
- **Larger changes go through a pull request.** Work on a feature branch, open a PR with a clear description, and the agent merges it itself once checks pass.
- **Never force-push.** Do not rewrite shared history on `main` or on branches others may be using.
- **Commit frequently.** Prefer small, focused commits with clear messages so changes are easy to review and revert.

## PR checklist

Before merging a pull request, confirm:

- [ ] Tests pass locally and in CI (if checks are configured).
- [ ] The description explains **what** changed and **why**.
- [ ] No secrets, tokens, or credentials are included in the diff.
- [ ] Merge with **squash-merge** and **delete the branch** afterward.
