using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using OpenQA.Selenium;
using OpenQA.Selenium.Chrome;
using OpenQA.Selenium.Support.UI;

namespace SmartKitchenWebAppTests;

[TestClass]
public sealed class SeleniumTests
{
    private const string SlowModeEnvironmentVariable = "SMARTKITCHEN_SELENIUM_DEBUG";
    private const int SlowModePauseMilliseconds = 700;
    private static readonly SemaphoreSlim SlowModeSemaphore = new(1, 1);

    private ChromeDriver? _driver;
    private MockWebServer? _webServer;
    private string? _downloadDirectory;
    private bool _slowMode;
    private bool _holdsSlowModeSemaphore;

    private ChromeDriver Driver => _driver ?? throw new InvalidOperationException("The browser is not initialized.");

    [TestInitialize]
    public void TestInitialize()
    {
        _slowMode = IsSlowModeEnabled();
        if (_slowMode)
        {
            SlowModeSemaphore.Wait();
            _holdsSlowModeSemaphore = true;
        }

        var initialized = false;
        try
        {
            _webServer = new MockWebServer(FindWebRoot());
            _downloadDirectory = Path.Combine(Path.GetTempPath(), "SmartKitchenWebAppTests", Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(_downloadDirectory);

            var options = new ChromeOptions();
            if (!_slowMode)
            {
                options.AddArgument("--headless=new");
            }
            options.AddArgument("--window-size=1280,1000");
            options.AddArgument("--host-resolver-rules=MAP api.mymemory.translated.net ~NOTFOUND,MAP translate.googleapis.com ~NOTFOUND");
            options.AddUserProfilePreference("download.default_directory", _downloadDirectory);
            options.AddUserProfilePreference("download.prompt_for_download", false);

            _driver = new ChromeDriver(options);
            Driver.Manage().Timeouts().ImplicitWait = TimeSpan.Zero;
            Driver.ExecuteCdpCommand("Page.addScriptToEvaluateOnNewDocument", new Dictionary<string, object?>
            {
                ["source"] = $"window.SMARTKITCHEN_API_BASE_URL = '{_webServer.ApiBaseUrl}';",
            });
            Driver.Navigate().GoToUrl(_webServer.BaseUrl);
            WaitForElement(By.Id("loginDropdown"));
            initialized = true;
        }
        finally
        {
            if (!initialized)
            {
                try
                {
                    _driver?.Quit();
                }
                finally
                {
                    try
                    {
                        _driver?.Dispose();
                        _webServer?.Dispose();
                        DeleteDownloadDirectory();
                    }
                    finally
                    {
                        ReleaseSlowModeSemaphore();
                    }
                }
            }
        }
    }

    [TestCleanup]
    public void TestCleanup()
    {
        try
        {
            _driver?.Quit();
            _driver?.Dispose();
        }
        finally
        {
            try
            {
                _webServer?.Dispose();
                DeleteDownloadDirectory();
            }
            finally
            {
                ReleaseSlowModeSemaphore();
            }
        }
    }

    [TestMethod]
    public void LoginRegistrationAndLogout_WorkThroughDropdown()
    {
        OpenLoginDropdown();
        Driver.FindElement(By.Id("loginUsername")).SendKeys("kitchen-user");
        Driver.FindElement(By.Id("loginPassword")).SendKeys("wrong");
        Driver.FindElement(By.Id("loginButton")).Click();
        WaitForText(By.Id("dropdownAuthMessage"), "Invalid credentials");

        var password = Driver.FindElement(By.Id("loginPassword"));
        password.Clear();
        password.SendKeys("correct-password");
        Driver.FindElement(By.Id("loginButton")).Click();
        WaitForText(By.Id("loginStatusSpan"), "kitchen-user");
        WaitForGroceryRow("Milk");

        ClickButton("Log ud");
        WaitForElement(By.Id("loginDropdown"));
        OpenLoginDropdown();
        ClickButton("Opret");
        WaitForElement(By.Id("confirmPassword"));

        Driver.FindElement(By.Id("loginUsername")).SendKeys("new-kitchen-user");
        Driver.FindElement(By.Id("loginPassword")).SendKeys("same-password");
        Driver.FindElement(By.Id("confirmPassword")).SendKeys("different-password");
        ClickButton("Opret bruger");
        WaitForText(By.Id("dropdownAuthMessage"), "Kodeord er ikke ens.");

        var confirmation = Driver.FindElement(By.Id("confirmPassword"));
        confirmation.Clear();
        confirmation.SendKeys("same-password");
        ClickButton("Opret bruger");
        WaitForText(By.Id("loginStatusSpan"), "new-kitchen-user");
        WaitForGroceryRow("Milk");

        ClickButton("Log ud");
        WaitForElement(By.Id("loginDropdown"));
        Assert.IsFalse(Driver.FindElements(By.Id("loginStatusSpan")).Any());
    }

    [TestMethod]
    public void GroceryItems_CanBeAddedEditedAndRemoved()
    {
        SignIn("grocery-user");
        ClickViewButton("Tilføj vare");

        Driver.FindElement(By.Id("item-name")).SendKeys("Apples");
        Driver.FindElement(By.Id("item-ingredient")).SendKeys("æbler");
        var quantity = Driver.FindElement(By.Id("item-quantity"));
        quantity.Clear();
        quantity.SendKeys("2");
        Driver.FindElement(By.CssSelector(".add-item-form button[type='submit']")).Click();

        WaitForText(By.CssSelector(".add-item-form .alert-success"), "Item added as");
        ClickViewButton("Varer");
        WaitForGroceryRow("Apples");

        var row = WaitForGroceryRow("Apples");
        row.FindElement(By.XPath(".//button[normalize-space(.)='Rediger']")).Click();
        WaitForElement(By.Id("editItemModal"));
        ReplaceInputValue("editItemName", "Green apples");
        ReplaceInputValue("editItemIngredient", "apple");
        ReplaceInputValue("editItemQuantity", "3");
        ClickButtonIn(By.Id("editItemModal"), "Gem ændringer");

        WaitForGroceryQuantity("Green apples", 3);
        WaitForElementHidden(By.Id("editItemModal"));

        WaitForGroceryRow("Green apples")
            .FindElement(By.XPath(".//button[normalize-space(.)='Fjern']")).Click();
        WaitForElement(By.Id("removeAmountModal"));
        ReplaceInputValue("removeAmount", "2");
        ClickButtonIn(By.Id("removeAmountModal"), "Fortsæt");
        WaitForModalReady(By.Id("removeConfirmModal"));
        ClickButtonIn(By.Id("removeConfirmModal"), "Ja, fjern");
        WaitForGroceryQuantity("Green apples", 1);
        WaitForElementHidden(By.Id("removeConfirmModal"));

        WaitForGroceryRow("Green apples")
            .FindElement(By.XPath(".//button[normalize-space(.)='Fjern']")).Click();
        WaitForModalReady(By.Id("removeConfirmModal"));
        ClickButtonIn(By.Id("removeConfirmModal"), "Ja, fjern");
        WaitForGroceryRowRemoved("Green apples");
    }

    [TestMethod]
    public void Recipes_CanBeFilteredMarkedMadeAndManagedOnShoppingList()
    {
        SignIn("recipe-user");
        ClickViewButton("Opskrifter");
        WaitForCondition(driver => driver.FindElements(By.CssSelector(".recipe-browser article")).Count == 2);

        var nameSearch = Driver.FindElement(By.Id("recipe-name-search"));
        nameSearch.SendKeys("Pancakes");
        WaitForCondition(driver => driver.FindElements(By.CssSelector(".recipe-browser article")).Count == 1);
        Assert.Contains("Pancakes", Driver.FindElement(By.CssSelector(".recipe-browser article")).Text);
        nameSearch.Clear();

        Driver.FindElement(By.Id("recipe-ingredient-filter")).SendKeys("flour");
        ClickButton("Tilføj filter");
        WaitForCondition(driver => driver.FindElements(By.CssSelector(".recipe-browser article")).Count == 1);
        Assert.Contains("Pancakes", Driver.FindElement(By.CssSelector(".recipe-browser article")).Text);
        ClickButton("Ryd søgning og filtre");

        new SelectElement(Driver.FindElement(By.Id("recipe-type-filter"))).SelectByText("Lunch");
        Driver.FindElement(By.XPath("//select[@id='recipe-type-filter']/following-sibling::button")).Click();
        WaitForCondition(driver => driver.FindElements(By.CssSelector(".recipe-browser article")).Count == 1);
        Assert.Contains("Salad", Driver.FindElement(By.CssSelector(".recipe-browser article")).Text);
        ClickButton("Ryd søgning og filtre");

        Driver.FindElement(By.Id("recipe-user-filter")).Click();
        WaitForCondition(driver => driver.FindElements(By.CssSelector(".recipe-browser article")).Count == 1);
        Assert.Contains("Salad", Driver.FindElement(By.CssSelector(".recipe-browser article")).Text);
        Driver.FindElement(By.Id("recipe-user-filter")).Click();

        Driver.FindElement(By.CssSelector("[aria-label='Se opskrift: Pancakes']")).Click();
        WaitForText(By.Id("recipe-details-title"), "Pancakes");
        ClickButtonIn(By.CssSelector("[aria-labelledby='recipe-details-title']"), "Markér som lavet");
        WaitForText(By.CssSelector("[aria-labelledby='recipe-details-title'] .modal-footer"), "Markeret som lavet");
        ClickButtonIn(By.CssSelector("[aria-labelledby='recipe-details-title']"), "Tilføj til indkøbsliste");
        WaitForText(By.CssSelector("[aria-labelledby='recipe-details-title'] .modal-footer"), "På indkøbslisten");
        Driver.FindElement(By.CssSelector("[aria-labelledby='recipe-details-title'] button[aria-label='Luk']")).Click();
        WaitForElementHidden(By.CssSelector("[aria-labelledby='recipe-details-title']"));

        ClickViewButton("Seneste lavede opskrifter");
        WaitForElement(By.CssSelector("[aria-label='Se opskrift: Pancakes']"));
        Driver.FindElement(By.CssSelector("[aria-label='Se opskrift: Pancakes']")).Click();
        WaitForText(By.Id("previous-recipe-details-title"), "Pancakes");
        Driver.FindElement(By.CssSelector("[aria-labelledby='previous-recipe-details-title'] button[aria-label='Luk']")).Click();
        WaitForElementHidden(By.CssSelector("[aria-labelledby='previous-recipe-details-title']"));

        ClickViewButton("Indkøbsliste");
        WaitForText(By.CssSelector(".shopping-list"), "Pancakes");
        WaitForText(By.CssSelector(".shopping-list"), "Mangler 1 af 3");
        ClickButton("Download som PDF");
        WaitForCondition(_ => _downloadDirectory is not null
            && Directory.GetFiles(_downloadDirectory, "*.pdf").Length == 1);

        Driver.FindElement(By.CssSelector("[aria-label='Fjern Pancakes fra indkøbslisten']")).Click();
        WaitForText(By.CssSelector(".shopping-list [role='status']"), "Indkøbslisten er tom");

        ClickViewButton("Opskrifter");
        Driver.FindElement(By.CssSelector("[aria-label='Se opskrift: Pancakes']")).Click();
        WaitForText(By.Id("recipe-details-title"), "Pancakes");
        ClickButtonIn(By.CssSelector("[aria-labelledby='recipe-details-title']"), "Tilføj til indkøbsliste");
        Driver.FindElement(By.CssSelector("[aria-labelledby='recipe-details-title'] button[aria-label='Luk']")).Click();
        ClickViewButton("Indkøbsliste");
        ClickButton("Ryd indkøbsliste");
        WaitForText(By.CssSelector(".shopping-list [role='status']"), "Indkøbslisten er tom");
    }

    [TestMethod]
    public void AddRecipe_ValidatesIngredientsAndSavesRecipe()
    {
        SignIn("recipe-creator");
        ClickViewButton("Tilføj opskrift");

        Driver.FindElement(By.Id("recipe-name")).SendKeys("Carrot soup");
        Driver.FindElement(By.Id("recipe-description")).SendKeys("Simmer until tender.");
        Driver.FindElement(By.Id("recipe-type")).SendKeys("Dinner");
        Driver.FindElement(By.CssSelector(".add-recipe-form button[type='submit']")).Click();
        WaitForText(By.CssSelector(".add-recipe-form [role='alert']"), "Tilføj mindst én ingrediens.");

        var ingredientInput = Driver.FindElement(By.Id("recipe-ingredient"));
        ingredientInput.SendKeys("Carrots");
        ClickButton("Tilføj ingrediens");
        ingredientInput.SendKeys("carrots");
        ClickButton("Tilføj ingrediens");
        WaitForCondition(driver => driver.FindElements(By.CssSelector(".add-recipe-form li")).Count == 1);

        ingredientInput.SendKeys("Potatoes");
        ClickButton("Tilføj ingrediens");
        Driver.FindElement(By.XPath("//li[contains(., 'Potatoes')]//button")).Click();
        Assert.HasCount(1, Driver.FindElements(By.CssSelector(".add-recipe-form li")));

        Driver.FindElement(By.CssSelector(".add-recipe-form button[type='submit']")).Click();
        WaitForText(By.CssSelector(".add-recipe-form .alert-success"), "Opskriften blev gemt.");
        WaitForCondition(_ => Driver.FindElement(By.Id("recipe-name")).GetAttribute("value") == "");

        ClickButton("Opskrifter");
        WaitForElement(By.CssSelector("[aria-label='Se opskrift: Carrot soup']"));
    }

    private void SignIn(string username)
    {
        OpenLoginDropdown();
        Driver.FindElement(By.Id("loginUsername")).SendKeys(username);
        Driver.FindElement(By.Id("loginPassword")).SendKeys("correct-password");
        Driver.FindElement(By.Id("loginButton")).Click();
        WaitForText(By.Id("loginStatusSpan"), username);
        WaitForGroceryRow("Milk");
    }

    private void OpenLoginDropdown()
    {
        Driver.FindElement(By.Id("loginDropdown")).Click();
        WaitForElement(By.CssSelector(".login-dropdown.show"));
    }

    private void ClickButton(string text)
    {
        var selector = By.XPath($"//button[normalize-space(.)='{text}']");
        WaitForCondition(driver => driver.FindElements(selector).Any(element => element.Displayed && element.Enabled));
        Driver.FindElements(selector).First(element => element.Displayed && element.Enabled).Click();
    }

    private void ClickViewButton(string text)
    {
        var selector = By.CssSelector(".view-switch button");
        WaitForCondition(driver => driver.FindElements(selector)
            .Any(element => element.Displayed && element.Text.Trim().StartsWith(text, StringComparison.Ordinal)));
        Driver.FindElements(selector)
            .First(element => element.Displayed && element.Text.Trim().StartsWith(text, StringComparison.Ordinal))
            .Click();
    }

    private void ClickButtonIn(By container, string text)
    {
        var selector = By.XPath($".//button[normalize-space(.)='{text}']");
        WaitForCondition(driver =>
        {
            var element = driver.FindElement(container);
            return element.Displayed && element.FindElements(selector).Any(button => button.Displayed && button.Enabled);
        });
        Driver.FindElement(container).FindElements(selector)
            .First(button => button.Displayed && button.Enabled).Click();
    }

    private IWebElement WaitForElement(By selector)
    {
        var element = new WebDriverWait(Driver, TimeSpan.FromSeconds(20)).Until(driver =>
            driver.FindElements(selector).FirstOrDefault(candidate => candidate.Displayed))!;
        PauseForVisualInspection();
        return element;
    }

    private void WaitForElementHidden(By selector)
    {
        WaitForCondition(driver => driver.FindElements(selector)
            .All(element => !element.GetAttribute("class")!.Split(' ').Contains("show")));
    }

    private void WaitForModalReady(By selector)
    {
        var modal = WaitForElement(selector);
        WaitForCondition(driver => Convert.ToBoolean(((IJavaScriptExecutor)driver).ExecuteScript(
            "const instance = bootstrap.Modal.getInstance(arguments[0]); return Boolean(instance) && !instance._isTransitioning;",
            modal)));
    }

    private void WaitForText(By selector, string text)
    {
        WaitForCondition(driver => driver.FindElements(selector)
            .Any(element => element.Displayed && element.Text.Contains(text, StringComparison.Ordinal)));
    }

    private void WaitForCondition(Func<IWebDriver, bool> condition)
    {
        new WebDriverWait(Driver, TimeSpan.FromSeconds(20)).Until(condition);
        PauseForVisualInspection();
    }

    private static bool IsSlowModeEnabled()
    {
        var value = Environment.GetEnvironmentVariable(SlowModeEnvironmentVariable);
        return value == "1" || string.Equals(value, "true", StringComparison.OrdinalIgnoreCase);
    }

    private void PauseForVisualInspection()
    {
        if (_slowMode)
        {
            Thread.Sleep(SlowModePauseMilliseconds);
        }
    }

    private void DeleteDownloadDirectory()
    {
        if (_downloadDirectory is not null && Directory.Exists(_downloadDirectory))
        {
            Directory.Delete(_downloadDirectory, recursive: true);
        }
    }

    private void ReleaseSlowModeSemaphore()
    {
        if (_holdsSlowModeSemaphore)
        {
            _holdsSlowModeSemaphore = false;
            SlowModeSemaphore.Release();
        }
    }

    private void ReplaceInputValue(string id, string value)
    {
        var input = Driver.FindElement(By.Id(id));
        input.Clear();
        input.SendKeys(value);
    }

    private IWebElement WaitForGroceryRow(string name)
    {
        var selector = By.XPath($"//tbody/tr[td[normalize-space(.)='{name}']]");
        return WaitForElement(selector);
    }

    private void WaitForGroceryQuantity(string name, int expectedQuantity)
    {
        WaitForCondition(_ =>
        {
            var row = Driver.FindElements(By.XPath($"//tbody/tr[td[normalize-space(.)='{name}']]"))
                .FirstOrDefault(element => element.Displayed);
            return row is not null
                && int.TryParse(row.FindElements(By.TagName("td"))[3].Text, out var quantity)
                && quantity == expectedQuantity;
        });
    }

    private void WaitForGroceryRowRemoved(string name)
    {
        WaitForCondition(driver =>
        {
            return !driver.FindElements(By.XPath($"//tbody/tr[td[normalize-space(.)='{name}']]"))
                .Any(element => element.Displayed);
        });
    }

    private static string FindWebRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            if (File.Exists(Path.Combine(directory.FullName, "index.html"))
                && Directory.Exists(Path.Combine(directory.FullName, "components")))
            {
                return directory.FullName;
            }
        }

        throw new DirectoryNotFoundException("Could not locate the SmartKitchen web app files.");
    }

    private sealed class MockWebServer : IDisposable
    {
        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
        {
            PropertyNameCaseInsensitive = true,
        };

        private readonly string _webRoot;
        private readonly string _webRootPrefix;
        private readonly HttpListener _listener = new();
        private readonly Task _serverTask;
        private readonly List<Grocery> _groceries =
        [
            new() { Id = 1, Name = "Milk", Ingredient = "milk", Quantity = 3 },
            new() { Id = 2, Name = "Eggs", Ingredient = "eggs", Quantity = 2 },
        ];
        private readonly List<Recipe> _recipes =
        [
            new()
            {
                Id = 101,
                Name = "Pancakes",
                Category = "Breakfast",
                Instructions = "Mix and cook until golden.",
                IngredientStrings = ["milk", "eggs", "flour"],
                Measures = ["2 cups", "2", "1 cup"],
            },
            new()
            {
                Id = 102,
                Name = "Salad",
                Category = "Lunch",
                Instructions = "Toss the vegetables together.",
                IngredientStrings = ["lettuce", "tomato"],
                Measures = ["1 head", "2"],
                UserId = 7,
            },
        ];
        private readonly List<Recipe> _previouslyMadeRecipes = [];
        private bool _disposed;
        private int _nextGroceryId = 3;
        private int _nextRecipeId = 103;

        public MockWebServer(string webRoot)
        {
            _webRoot = Path.GetFullPath(webRoot);
            _webRootPrefix = _webRoot.EndsWith(Path.DirectorySeparatorChar)
                ? _webRoot
                : _webRoot + Path.DirectorySeparatorChar;
            BaseUrl = $"http://127.0.0.1:{GetAvailablePort()}/";
            ApiBaseUrl = BaseUrl + "api/";
            _listener.Prefixes.Add(BaseUrl);
            _listener.Start();
            _serverTask = Task.Run(ServeRequests);
        }

        public string BaseUrl { get; }
        public string ApiBaseUrl { get; }

        public void Dispose()
        {
            _disposed = true;
            _listener.Close();
            _serverTask.GetAwaiter().GetResult();
        }

        private void ServeRequests()
        {
            while (!_disposed)
            {
                HttpListenerContext context;
                try
                {
                    context = _listener.GetContext();
                }
                catch (HttpListenerException) when (_disposed)
                {
                    return;
                }
                catch (ObjectDisposedException) when (_disposed)
                {
                    return;
                }

                HandleRequest(context);
            }
        }

        private void HandleRequest(HttpListenerContext context)
        {
            var request = context.Request;
            var path = request.Url?.AbsolutePath ?? "/";
            if (path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
            {
                HandleApiRequest(context, path.TrimEnd('/'));
                return;
            }

            ServeStaticFile(context, path);
        }

        private void HandleApiRequest(HttpListenerContext context, string path)
        {
            var request = context.Request;
            if (request.HttpMethod == "POST" && path.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase))
            {
                var credentials = ReadJson<AuthRequest>(request);
                if (credentials.Password == "wrong")
                {
                    WriteJson(context, HttpStatusCode.Unauthorized, new { title = "Invalid credentials" });
                    return;
                }

                WriteJson(context, HttpStatusCode.OK, new { token = "test-token" });
                return;
            }

            if (request.HttpMethod == "POST" && path.Equals("/api/auth/register", StringComparison.OrdinalIgnoreCase))
            {
                WriteJson(context, HttpStatusCode.OK, new { token = "test-token" });
                return;
            }

            if (request.HttpMethod == "GET" && path.Equals("/api/groceries", StringComparison.OrdinalIgnoreCase))
            {
                WriteJson(context, HttpStatusCode.OK, _groceries.Where(grocery => grocery.Quantity > 0).ToArray());
                return;
            }

            if (request.HttpMethod == "POST" && path.Equals("/api/groceries/Manuel", StringComparison.OrdinalIgnoreCase))
            {
                var grocery = ReadJson<Grocery>(request);
                grocery.Id = _nextGroceryId++;
                _groceries.Add(grocery);
                WriteJson(context, HttpStatusCode.Created, grocery);
                return;
            }

            if (request.HttpMethod == "PUT" && path.StartsWith("/api/groceries/", StringComparison.OrdinalIgnoreCase))
            {
                var id = int.Parse(path[(path.LastIndexOf('/') + 1)..]);
                var existing = _groceries.FirstOrDefault(grocery => grocery.Id == id);
                if (existing is null)
                {
                    WriteJson(context, HttpStatusCode.NotFound, new { title = "Grocery not found" });
                    return;
                }

                var updated = ReadJson<Grocery>(request);
                updated.Id = id;
                _groceries[_groceries.IndexOf(existing)] = updated;
                WriteJson(context, HttpStatusCode.OK, updated);
                return;
            }

            if (request.HttpMethod == "GET" && path.Equals("/api/recipes", StringComparison.OrdinalIgnoreCase))
            {
                WriteJson(context, HttpStatusCode.OK, _recipes);
                return;
            }

            if (request.HttpMethod == "POST" && path.Equals("/api/recipes", StringComparison.OrdinalIgnoreCase))
            {
                var recipe = ReadJson<Recipe>(request);
                recipe.Id = _nextRecipeId++;
                recipe.UserId = 7;
                _recipes.Add(recipe);
                WriteJson(context, HttpStatusCode.Created, recipe);
                return;
            }

            if (request.HttpMethod == "GET"
                && path.Equals("/api/PreviouslyMadeRecipe", StringComparison.OrdinalIgnoreCase))
            {
                WriteJson(context, HttpStatusCode.OK, _previouslyMadeRecipes);
                return;
            }

            if (request.HttpMethod == "POST"
                && path.StartsWith("/api/PreviouslyMadeRecipe/", StringComparison.OrdinalIgnoreCase))
            {
                var id = int.Parse(path[(path.LastIndexOf('/') + 1)..]);
                var recipe = _recipes.FirstOrDefault(entry => entry.Id == id);
                if (recipe is not null && _previouslyMadeRecipes.All(entry => entry.Id != id))
                {
                    _previouslyMadeRecipes.Add(recipe);
                }

                WriteJson(context, HttpStatusCode.OK, new { });
                return;
            }

            WriteText(context, HttpStatusCode.NotFound, "Mock API endpoint not found.");
        }

        private void ServeStaticFile(HttpListenerContext context, string path)
        {
            var relativePath = Uri.UnescapeDataString(path.TrimStart('/'));
            if (string.IsNullOrEmpty(relativePath))
            {
                relativePath = "index.html";
            }

            var filePath = Path.GetFullPath(Path.Combine(_webRoot, relativePath.Replace('/', Path.DirectorySeparatorChar)));
            if (!filePath.StartsWith(_webRootPrefix, StringComparison.OrdinalIgnoreCase)
                && !filePath.Equals(_webRoot, StringComparison.OrdinalIgnoreCase))
            {
                WriteText(context, HttpStatusCode.Forbidden, "Forbidden.");
                return;
            }

            if (!File.Exists(filePath))
            {
                WriteText(context, HttpStatusCode.NotFound, "Not found.");
                return;
            }

            context.Response.ContentType = Path.GetExtension(filePath).ToLowerInvariant() switch
            {
                ".css" => "text/css",
                ".html" => "text/html",
                ".js" => "text/javascript",
                _ => "application/octet-stream",
            };
            context.Response.StatusCode = (int)HttpStatusCode.OK;
            var content = File.ReadAllBytes(filePath);
            context.Response.ContentLength64 = content.Length;
            context.Response.OutputStream.Write(content);
            context.Response.Close();
        }

        private static T ReadJson<T>(HttpListenerRequest request)
        {
            using var reader = new StreamReader(request.InputStream, request.ContentEncoding);
            var json = reader.ReadToEnd();
            return JsonSerializer.Deserialize<T>(json, JsonOptions)
                ?? throw new InvalidDataException($"Could not deserialize {typeof(T).Name} from the mock request.");
        }

        private static void WriteJson(HttpListenerContext context, HttpStatusCode statusCode, object value)
        {
            context.Response.ContentType = "application/json; charset=utf-8";
            WriteResponse(context, statusCode, JsonSerializer.SerializeToUtf8Bytes(value, JsonOptions));
        }

        private static void WriteText(HttpListenerContext context, HttpStatusCode statusCode, string value)
        {
            context.Response.ContentType = "text/plain; charset=utf-8";
            WriteResponse(context, statusCode, Encoding.UTF8.GetBytes(value));
        }

        private static void WriteResponse(HttpListenerContext context, HttpStatusCode statusCode, byte[] content)
        {
            context.Response.StatusCode = (int)statusCode;
            context.Response.ContentLength64 = content.Length;
            context.Response.OutputStream.Write(content);
            context.Response.Close();
        }

        private static int GetAvailablePort()
        {
            using var listener = new TcpListener(IPAddress.Loopback, 0);
            listener.Start();
            return ((IPEndPoint)listener.LocalEndpoint).Port;
        }

        private sealed class AuthRequest
        {
            public string Password { get; set; } = "";
        }

        private sealed class Grocery
        {
            public int Id { get; set; }
            public string Name { get; set; } = "";
            public string Barcode { get; set; } = "";
            public string? Ingredient { get; set; }
            public int Quantity { get; set; }
        }

        private sealed class Recipe
        {
            public int Id { get; set; }
            public string Name { get; set; } = "";
            public string Category { get; set; } = "Andet";
            public string Instructions { get; set; } = "";
            public List<string> IngredientStrings { get; set; } = [];
            public List<string> Measures { get; set; } = [];
            public int UserId { get; set; }
        }
    }
}
