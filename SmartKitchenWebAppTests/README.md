# Selenium UI tests

These Selenium tests start the web app locally and use a mock API. They do not
send requests to or change production data.

## Prerequisites

- .NET 10 SDK
- Google Chrome installed
- Internet access so the app can load its frontend libraries from their CDNs

Selenium Manager will locate or download a compatible ChromeDriver when needed.

## Normal mode

Run the complete suite from the repository root:

```powershell
dotnet test .\SmartKitchenWebAppTests\SmartKitchenWebAppTests.csproj
```

Tests run in headless Chrome and may run in parallel.

To run one test, add an MSTest filter, for example:

```powershell
dotnet test .\SmartKitchenWebAppTests\SmartKitchenWebAppTests.csproj --filter "FullyQualifiedName~GroceryItems_CanBeAddedEditedAndRemoved"
```

## Visible, slow mode

Set `SMARTKITCHEN_SELENIUM_DEBUG` to `1` or `true` before starting the test
process:

```powershell
$env:SMARTKITCHEN_SELENIUM_DEBUG = "1"
dotnet test .\SmartKitchenWebAppTests\SmartKitchenWebAppTests.csproj
Remove-Item Env:SMARTKITCHEN_SELENIUM_DEBUG
```

This opens regular (non-headless) Chrome, runs the Selenium tests one at a time,
and pauses for 700 ms after each successful wait so you can follow the UI.
Unset the variable to return to normal mode. The environment variable applies
only to the current PowerShell session.
