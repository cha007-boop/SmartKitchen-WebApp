# Deploying to Azure Static Web Apps

This repository is a static HTML, CSS, and JavaScript app. It has no build command or generated output directory, so the workflow deploys the repository root directly.

## One-time setup

1. In the Azure portal, create an **Azure Static Web App** and choose **Other** as the deployment source so Azure does not create a second GitHub Actions workflow.
2. In the Static Web App resource, copy its deployment token.
3. In the GitHub repository, open **Settings > Secrets and variables > Actions** and add a repository secret named `AZURE_STATIC_WEB_APPS_API_TOKEN` with that token as its value. Do not commit the token.
4. In the existing API's CORS settings, allow the Static Web App's origin (the `https://<app-name>.azurestaticapps.net` URL shown in Azure). The frontend can load while API requests still fail if this origin is not allowed.

## Deployments

The workflow in `.github/workflows/azure-static-web-apps.yml` runs for pushes to `main`. It also creates a preview environment for pull requests targeting `main` from the same repository and closes that environment when the pull request is closed. Forked pull requests are skipped because GitHub does not expose repository secrets to them. Merge the changes into `main` to publish the production site.

The workflow uses `/` as the app location and leaves the API and output locations empty because the frontend is served directly from the repository root and its API is hosted separately.
