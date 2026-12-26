# Release process

1. Make and test the change on a development branch.
2. Update `manifest.json` and `package.json` to the same semantic version.
3. Add the version and user-visible changes to `CHANGELOG.md`.
4. Add the Obsidian minimum version to `versions.json`.
5. Run `npm ci`, `npm run check`, and `npm run build` using Node.js 24.
6. Test the generated files in Obsidian and record the results in `TESTING.md` or the release notes.
7. Merge the tested change to `main`.
8. Create a Git tag matching the plugin version (for example, `0.3.18`) and publish a GitHub Release using that tag.
9. Attach the generated `main.js`, `manifest.json`, and `styles.css` to the GitHub Release.

The GitHub Actions workflow validates and builds the project. It does not create tags or publish releases automatically.

For this repository's initial source baseline, use version `0.3.17`. The initial tag and GitHub Release should therefore be `0.3.17` once the repository has been created and the build has been tested in Obsidian.
