# Maintainer release checklist

The validation workflow has read-only permissions. There is no publish
workflow. The package version, tags and publication are separate maintainer
decisions.

1. Review [the changelog](../CHANGELOG.md) under [Semantic Versioning](https://semver.org/).
   The new option and declarations support a minor release if the CLI and
   rejection changes are accepted as fixes. Call them out in the release
   notes. Revisit a major release before changing default link handling,
   dropping existing imports or raising the minimum Node version.
2. Check the Windows, macOS and Linux jobs on the reviewed commit. Confirm
   the `github-pages` consumer still filters directories and maps the owner
   execute bit to the correct Git mode. Check that release notes warn about
   following links outside a root.
3. After version approval, update the package and lockfile together without
   creating a tag. Date the changelog. Repeat the [development checks](../README.md#development)
   from a clean checkout. The full npm audit includes the pinned 1.1.0
   test fixture and its historical CLI dependencies. Check the production
   graph separately with `npm audit --omit=dev`.
4. Inspect both `npm pack --dry-run` and the actual tarball from `npm pack`.
   Compare the contents to [the package test](../scripts/test-package.js).
   Confirm both CLI paths have LF shebangs and executable permissions on
   POSIX. Run `publint --strict` and `attw` against that exact tarball.
5. Review npm maintainers and two-factor authentication. Check whether any
   old Travis publishing credentials are still active and revoke obsolete
   ones. The deleted Travis configuration remains in Git history.
6. Only with explicit authorization, publish the reviewed tarball using
   the chosen maintainer process. Verify the registry version, integrity
   and installed CLI before announcing it. Use the changelog for the
   release notes.

## Optional future trusted publishing

Follow the [npm trusted publishing guide](https://docs.npmjs.com/trusted-publishers/)
when a release workflow is approved.

- Use a separate manually dispatched workflow on a GitHub-hosted runner.
  Restrict it to reviewed commits on `master` and protect the release
  environment with a required reviewer.
- In npm’s settings for `ls-all`, select GitHub Actions, owner `cantidio`,
  repository `node-ls-all`, the exact workflow filename and the matching
  environment name if configured.
- Use a supported Node LTS with Node 22.14.0 or newer and npm 11.5.1 or
  newer. Verify these versions at release time. Pin actions to full commit
  hashes. Only the release job needs `id-token: write` alongside
  `contents: read`. Keep long-lived npm tokens out of CI.
- Verify the repository metadata and provenance after the first approved
  release. Review whether to disable token-based publishing in npm.
