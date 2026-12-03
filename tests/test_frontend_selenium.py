import os
import threading
import time
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select, WebDriverWait


ROOT = Path(__file__).resolve().parents[1]


class QuietRequestHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class QuietThreadingHTTPServer(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


class FrontendSeleniumTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        handler = partial(QuietRequestHandler, directory=str(ROOT))
        cls.server = QuietThreadingHTTPServer(("127.0.0.1", 0), handler)
        cls.server_thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.server_thread.start()
        cls.base_url = "http://127.0.0.1:{}/".format(cls.server.server_port)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.server_thread.join()

    def setUp(self):
        self.step_delay = max(0.0, float(os.getenv("SELENIUM_STEP_DELAY", "0.35")))
        options = webdriver.ChromeOptions()
        if os.getenv("SELENIUM_HEADLESS", "1").lower() not in ("0", "false", "no"):
            options.add_argument("--headless=new")
        options.add_argument("--window-size=1440,1200")
        self.driver = webdriver.Chrome(options=options)
        self.wait = WebDriverWait(self.driver, 10)
        self.driver.get(self.base_url)
        self.wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "nav.view-switch")))
        self.driver.execute_script("localStorage.clear(); sessionStorage.clear(); location.reload();")
        self.wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "nav.view-switch")))
        self.driver.execute_script(
            """
            window.__mockApi = {
                groceries: [
                    { id: 101, name: "Tomater", ingredient: "tomato", quantity: 4 },
                    { id: 102, name: "Mælk", ingredient: "milk", quantity: 1 },
                    { id: 103, name: "Gammel vare", ingredient: "salt", quantity: 0 }
                ],
                recipes: [
                    {
                        id: 201, name: "Taco", category: "Aftensmad",
                        instructions: "Varm fyldet.", ingredientStrings: ["tomato", "onion", "tortillas"]
                    },
                    {
                        id: 202, name: "Pasta", category: "Frokost",
                        instructions: "Kog pastaen.", ingredientStrings: ["tomato", "pasta"]
                    },
                    {
                        id: 203, name: "Salat", category: "Frokost",
                        instructions: "Bland ingredienserne.", ingredientStrings: ["cucumber", "tomato"]
                    }
                ],
                madeRecipes: [],
                nextId: 300
            };

            const clone = (value) => JSON.parse(JSON.stringify(value));
            window.axios.get = (url, config) => {
                if (url.includes("mymemory.translated.net")) {
                    const word = (config && config.params && config.params.q)
                        || new URL(url, location.href).searchParams.get("q")
                        || "ingredient";
                    return Promise.resolve({
                        data: { responseStatus: 200, responseData: { translatedText: word.toLowerCase() } }
                    });
                }
                if (url.endsWith("/groceries")) {
                    return Promise.resolve({ data: clone(window.__mockApi.groceries) });
                }
                if (url.endsWith("/recipes")) {
                    return Promise.resolve({ data: clone(window.__mockApi.recipes) });
                }
                if (url.endsWith("/PreviouslyMadeRecipe")) {
                    return Promise.resolve({ data: clone(window.__mockApi.madeRecipes) });
                }
                return Promise.reject(new Error("Unexpected GET: " + url));
            };

            window.axios.post = (url, body) => {
                if (url.endsWith("/auth/login") || url.endsWith("/auth/register")) {
                    return Promise.resolve({ data: { token: "selenium-test-token" } });
                }
                if (url.endsWith("/groceries/Manuel")) {
                    const item = { id: window.__mockApi.nextId++, ...body };
                    window.__mockApi.groceries.push(item);
                    return Promise.resolve({ data: clone(item) });
                }
                if (url.endsWith("/recipes")) {
                    const recipe = {
                        id: window.__mockApi.nextId++,
                        ...body,
                        thumbnailUrl: ""
                    };
                    window.__mockApi.recipes.push(recipe);
                    return Promise.resolve({ data: clone(recipe) });
                }
                if (url.includes("/PreviouslyMadeRecipe/")) {
                    const id = Number(url.split("/").pop());
                    const recipe = window.__mockApi.recipes.find((item) => item.id === id);
                    if (recipe && !window.__mockApi.madeRecipes.some((item) => item.id === id)) {
                        window.__mockApi.madeRecipes.push(clone(recipe));
                    }
                    return Promise.resolve({ data: {} });
                }
                return Promise.reject(new Error("Unexpected POST: " + url));
            };

            window.axios.put = (url, body) => {
                const id = Number(url.split("/").pop());
                const index = window.__mockApi.groceries.findIndex((item) => item.id === id);
                if (index < 0) {
                    return Promise.reject(new Error("Unknown grocery item: " + id));
                }
                window.__mockApi.groceries[index] = { ...window.__mockApi.groceries[index], ...body };
                return Promise.resolve({ data: clone(window.__mockApi.groceries[index]) });
            };
            window.axios.delete = () => Promise.resolve({ data: {} });
            """
        )

    def tearDown(self):
        self.driver.quit()

    def pause(self):
        if self.step_delay:
            time.sleep(self.step_delay)

    def click(self, element):
        element.click()
        self.pause()

    def enter_text(self, element, text):
        element.send_keys(text)
        self.pause()

    def clear_field(self, element):
        element.clear()
        self.pause()

    def select_by_value(self, select, value):
        select.select_by_value(value)
        self.pause()

    def select_by_visible_text(self, select, text):
        select.select_by_visible_text(text)
        self.pause()

    def click_button(self, text):
        button = self.wait.until(
            EC.element_to_be_clickable((By.XPATH, "//button[normalize-space()='" + text + "']"))
        )
        self.click(button)
        return button

    def click_view(self, label):
        button = self.wait.until(
            EC.element_to_be_clickable(
                (By.XPATH, "//nav[contains(@class,'view-switch')]//button[contains(normalize-space(.), '" + label + "')]")
            )
        )
        self.click(button)

    def login(self, username="selenium-user"):
        self.click(self.driver.find_element(By.ID, "loginDropdown"))
        self.enter_text(self.driver.find_element(By.ID, "loginUsername"), username)
        self.enter_text(self.driver.find_element(By.ID, "loginPassword"), "test-password")
        self.click(self.driver.find_element(By.ID, "loginButton"))
        self.wait.until(EC.text_to_be_present_in_element((By.ID, "loginStatusSpan"), username))
        if not self.driver.find_elements(By.CSS_SELECTOR, ".grocery-table"):
            self.click_view("Varer")
        self.wait.until(lambda driver: len(driver.find_elements(By.CSS_SELECTOR, ".grocery-table tbody tr")) >= 2)

    def test_account_registration_validates_password_and_logs_in(self):
        self.click(self.driver.find_element(By.ID, "loginDropdown"))
        self.click_button("Opret")
        self.enter_text(self.driver.find_element(By.ID, "loginUsername"), "new-user")
        self.enter_text(self.driver.find_element(By.ID, "loginPassword"), "test-password")
        self.enter_text(self.driver.find_element(By.ID, "confirmPassword"), "different-password")
        self.enter_text(self.driver.find_element(By.ID, "registerEmail"), "new-user@example.test")
        self.click_button("Opret bruger")
        self.wait.until(EC.text_to_be_present_in_element((By.ID, "dropdownAuthMessage"), "Kodeord er ikke ens."))

        self.clear_field(self.driver.find_element(By.ID, "confirmPassword"))
        self.enter_text(self.driver.find_element(By.ID, "confirmPassword"), "test-password")
        self.click_button("Opret bruger")
        self.wait.until(EC.text_to_be_present_in_element((By.ID, "loginStatusSpan"), "new-user"))
        self.click_button("Log ud")
        self.wait.until(EC.presence_of_element_located((By.ID, "loginDropdown")))

    def test_grocery_edit_and_partial_removal(self):
        self.login()
        tomato_row = self.driver.find_element(By.XPATH, "//tr[td[normalize-space()='Tomater']]")
        self.click(tomato_row.find_element(By.XPATH, ".//button[normalize-space()='Rediger']"))
        self.wait.until(EC.visibility_of_element_located((By.ID, "editItemModal")))
        name = self.driver.find_element(By.ID, "editItemName")
        self.clear_field(name)
        self.enter_text(name, "Cherry tomatoes")
        quantity = self.driver.find_element(By.ID, "editItemQuantity")
        self.clear_field(quantity)
        self.enter_text(quantity, "3")
        self.click_button("Gem ændringer")
        self.wait.until(EC.presence_of_element_located(
            (By.XPATH, "//tr[td[normalize-space()='Cherry tomatoes'] and td[normalize-space()='3']]")
        ))

        tomato_row = self.driver.find_element(By.XPATH, "//tr[td[normalize-space()='Cherry tomatoes']]")
        self.click(tomato_row.find_element(By.XPATH, ".//button[normalize-space()='Fjern']"))
        amount = self.wait.until(EC.visibility_of_element_located((By.ID, "removeAmount")))
        self.clear_field(amount)
        self.enter_text(amount, "2")
        self.click_button("Fortsæt")
        self.wait.until(EC.visibility_of_element_located((By.ID, "removeConfirmModal")))
        self.click_button("Ja, fjern")
        self.wait.until(EC.presence_of_element_located(
            (By.XPATH, "//tr[td[normalize-space()='Cherry tomatoes'] and td[normalize-space()='1']]")
        ))

    def test_recipe_search_filters_sorting_details_and_shopping_list(self):
        self.login()
        self.click_button("Opskrifter")
        self.wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, ".recipe-result")))

        sort = Select(self.driver.find_element(By.ID, "recipe-sort"))
        names = [item.text for item in self.driver.find_elements(By.CSS_SELECTOR, ".recipe-result h4")]
        self.assertEqual(names, ["Pasta", "Salat", "Taco"])
        self.select_by_value(sort, "asc")
        names = [item.text for item in self.driver.find_elements(By.CSS_SELECTOR, ".recipe-result h4")]
        self.assertEqual(names, ["Pasta", "Salat", "Taco"])
        self.select_by_value(sort, "desc")
        names = [item.text for item in self.driver.find_elements(By.CSS_SELECTOR, ".recipe-result h4")]
        self.assertEqual(names, ["Taco", "Salat", "Pasta"])

        search = self.driver.find_element(By.ID, "recipe-name-search")
        self.enter_text(search, "taco")
        ingredient = self.driver.find_element(By.ID, "recipe-ingredient-filter")
        self.enter_text(ingredient, "tomatoes")
        self.click(ingredient.find_element(
            By.XPATH, "./ancestor::div[contains(@class,'input-group')]//button"
        ))
        self.select_by_visible_text(
            Select(self.driver.find_element(By.ID, "recipe-type-filter")), "Aftensmad"
        )
        self.click(self.driver.find_element(By.CSS_SELECTOR, "#recipe-type-filter").find_element(
            By.XPATH, "./following-sibling::button"
        ))
        cards = self.driver.find_elements(By.CSS_SELECTOR, ".recipe-result")
        self.assertEqual(len(cards), 1)
        self.assertEqual(cards[0].find_element(By.TAG_NAME, "h4").text, "Taco")

        self.click(cards[0])
        self.wait.until(EC.visibility_of_element_located((By.ID, "recipe-details-title")))
        self.assertTrue(self.driver.find_element(By.TAG_NAME, "body").text.find("Varm fyldet.") >= 0)
        self.click_button("Markér som lavet")
        self.wait.until(lambda driver: driver.find_element(
            By.XPATH, "//button[normalize-space()='Markeret som lavet']"
        ).get_attribute("disabled") is not None)
        self.click_button("Tilføj til indkøbsliste")
        self.wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".view-switch"), "1"))
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".modal button[aria-label='Luk']"))

        self.click_view("Indkøbsliste")
        self.wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".shopping-list"), "Mangler 2 af 3"))
        self.driver.execute_script(
            """
            window.__pdfSaved = "";
            window.jspdf = {
                jsPDF: function () {
                    this.internal = { pageSize: { getHeight: () => 297 } };
                    this.setFont = () => {};
                    this.setFontSize = () => {};
                    this.splitTextToSize = (text) => [text];
                    this.text = () => {};
                    this.addPage = () => {};
                    this.save = (name) => { window.__pdfSaved = name; };
                }
            };
            """
        )
        self.click_button("Download som PDF")
        self.wait.until(lambda driver: driver.execute_script("return window.__pdfSaved") == "indkoebsliste.pdf")
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".shopping-list button[aria-label^='Fjern Taco']"))
        self.wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".shopping-list"), "Indkøbslisten er tom"))

        self.click_view("Opskrifter")
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".recipe-result[aria-label='Se opskrift: Pasta']"))
        self.wait.until(EC.visibility_of_element_located((By.ID, "recipe-details-title")))
        self.click_button("Tilføj til indkøbsliste")
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".modal button[aria-label='Luk']"))
        self.click_view("Indkøbsliste")
        self.click_button("Ryd indkøbsliste")
        self.wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".shopping-list"), "Indkøbslisten er tom"))

    def test_new_recipe_adds_and_removes_ingredients(self):
        self.login()
        self.click_button("Tilføj opskrift")
        self.enter_text(self.driver.find_element(By.ID, "recipe-name"), "New soup")
        self.enter_text(self.driver.find_element(By.ID, "recipe-description"), "Simmer until ready.")
        self.enter_text(self.driver.find_element(By.ID, "recipe-type"), "Aftensmad")
        self.click_button("Gem opskrift")
        self.wait.until(EC.text_to_be_present_in_element(
            (By.CSS_SELECTOR, ".add-recipe-form"), "Tilføj mindst én ingrediens."
        ))
        ingredient = self.driver.find_element(By.ID, "recipe-ingredient")
        self.enter_text(ingredient, "tomato")
        self.click_button("Tilføj ingrediens")
        self.enter_text(ingredient, " TOMATO ")
        self.click_button("Tilføj ingrediens")
        self.enter_text(ingredient, "beans")
        self.click_button("Tilføj ingrediens")

        self.assertEqual(len(self.driver.find_elements(By.CSS_SELECTOR, "ul[aria-label='Opskriftens ingredienser'] li")), 2)
        self.click(self.driver.find_element(By.CSS_SELECTOR, "button[aria-label='Fjern tomato']"))
        self.click_button("Gem opskrift")
        self.wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".add-recipe-form"), "Opskriften blev gemt."))
        self.assertEqual(self.driver.find_element(By.ID, "recipe-name").get_attribute("value"), "")

    def test_new_grocery_item_is_translated_saved_and_displayed(self):
        self.login()
        self.click_button("Tilføj vare")
        self.enter_text(self.driver.find_element(By.ID, "item-name"), "Beans")
        self.enter_text(self.driver.find_element(By.ID, "item-ingredient"), "beans")
        quantity = self.driver.find_element(By.ID, "item-quantity")
        self.clear_field(quantity)
        self.enter_text(quantity, "2")
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".add-item-form button[type='submit']"))
        self.wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".add-item-form"), 'Item added as "beans".'))
        self.assertEqual(self.driver.find_element(By.ID, "item-name").get_attribute("value"), "")
        self.click_button("Varer")
        self.wait.until(EC.presence_of_element_located((By.XPATH, "//tr[td[normalize-space()='Beans']]")))

    def test_previous_recipes_requires_login_then_shows_made_recipe(self):
        self.click_button("Seneste lavede opskrifter")
        self.wait.until(EC.text_to_be_present_in_element(
            (By.CSS_SELECTOR, ".shopping-list"), "Log ind for at se dine tidligere opskrifter."
        ))
        self.login()
        self.click_button("Opskrifter")
        self.wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, ".recipe-result")))
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".recipe-result[aria-label='Se opskrift: Taco']"))
        self.wait.until(EC.visibility_of_element_located((By.ID, "recipe-details-title")))
        self.click_button("Markér som lavet")
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".modal button[aria-label='Luk']"))
        self.click_button("Seneste lavede opskrifter")
        self.wait.until(EC.presence_of_element_located(
            (By.CSS_SELECTOR, ".recipe-result[aria-label='Se opskrift: Taco']")
        ))
        self.click(self.driver.find_element(By.CSS_SELECTOR, ".recipe-result[aria-label='Se opskrift: Taco']"))
        self.wait.until(EC.visibility_of_element_located((By.ID, "previous-recipe-details-title")))
        self.assertIn("Varm fyldet.", self.driver.find_element(By.TAG_NAME, "body").text)


if __name__ == "__main__":
    unittest.main()
