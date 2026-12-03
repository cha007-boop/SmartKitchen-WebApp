# Selenium frontend tests

Install the test dependency with `python -m pip install -r requirements-test.txt`.
The tests start a local static server and use Selenium Manager to locate or
download a compatible ChromeDriver. Chrome must be installed.

Run the suite from the repository root with:

```powershell
python -m unittest discover -s tests -p "test_*.py" -v
```

For a visible browser with pauses between interactions, run in PowerShell:

```powershell
$env:SELENIUM_HEADLESS = "0"
$env:SELENIUM_STEP_DELAY = "0.7"
python -m unittest discover -s tests -p "test_*.py" -v
```

`SELENIUM_STEP_DELAY` defaults to 0.35 seconds; set it to `0` for faster runs.
`SELENIUM_HEADLESS` defaults to enabled.

The app's external Vue, Bootstrap, Axios, and jsPDF scripts are loaded as they
are in production. Calls to the SmartKitchen API and translation services are
mocked in the browser so tests use deterministic data and do not modify real
accounts or inventory.
