// /components/RecipeView.js
app.component('recipe-view', {
    props: {
        recipes: {
            type: Array,
            required: true,
        },
        stock: {
            type: Array,
            default: () => [],
        },
        isDemoData: {
            type: Boolean,
            default: false,
        },
        shoppingList: {
            type: Array,
            default: () => [],
        },
        madeRecipeIds: {
            type: Array,
            default: () => [],
        },
        errorMessage: {
            type: String,
            default: '',
        },
    },
    emits: ['add-to-shopping-list', 'mark-as-made'],
    data() {
        return {
            nameSearch: '',
            ingredientInput: '',
            typeInput: '',
            activeIngredients: [],
            activeTypes: [],
            showOnlyUserRecipes: false,
            sortDirection: 'missing',
            selectedRecipe: null,
        }
    },
    computed: {
        stockedIngredients() {
            const names = new Set()
            this.stock
                .filter((item) => Number(item.quantity) > 0)
                .forEach((item) => {
                    names.add(this.normalizeIngredient(item.ingredient))
                })
            return names
        },
        isOnShoppingList() {
            return Boolean(this.selectedRecipe)
                && this.shoppingList.some((entry) => entry.id === this.selectedRecipe.id)
        },
        isMarkedAsMade() {
            return Boolean(this.selectedRecipe)
                && this.madeRecipeIds.includes(this.selectedRecipe.id)
        },
        ingredientOptions() {
            const ingredients = this.recipes.flatMap((recipe) => recipe.ingredients)
            return [...new Set(ingredients)].sort((first, second) => first.localeCompare(second, 'da'))
        },
        typeOptions() {
            return [...new Set(this.recipes.map((recipe) => recipe.type))]
                .sort((first, second) => first.localeCompare(second, 'da'))
        },
        filteredRecipes() {
            const searchTerm = this.nameSearch.trim().toLocaleLowerCase('da')
            const selectedIngredients = this.activeIngredients.map((ingredient) => this.normalizeIngredient(ingredient))
            const recipes = this.recipes.filter((recipe) => {
                const matchesName = recipe.name.toLocaleLowerCase('da').includes(searchTerm)
                const recipeIngredients = recipe.ingredients.map((ingredient) => this.normalizeIngredient(ingredient))
                const hasAllIngredients = selectedIngredients.every((ingredient) =>
                    recipeIngredients.includes(ingredient))
                const matchesType = this.activeTypes.length === 0 || this.activeTypes.includes(recipe.type)
                const hasUserId = Number.isFinite(Number(recipe.userId)) && Number(recipe.userId) !== 0
                const matchesUserId = !this.showOnlyUserRecipes || hasUserId
                return matchesName && hasAllIngredients && matchesType && matchesUserId
            })

            return recipes.sort((first, second) => {
                if (this.sortDirection === 'missing') {
                    const difference = this.missingPercent(first) - this.missingPercent(second)
                    if (difference !== 0) {
                        return difference
                    }
                    return first.name.localeCompare(second.name, 'da')
                }

                const order = first.name.localeCompare(second.name, 'da')
                return this.sortDirection === 'asc' ? order : -order
            })
        },
    },
    methods: {
        singularize(word) {
            if (word.length <= 3) {
                return word
            }
            if (word.endsWith('ies')) {
                return word.slice(0, -3) + 'y'
            }
            if (word.endsWith('oes')) {
                return word.slice(0, -2)
            }
            if (/(ss|us|is)$/.test(word)) {
                return word
            }
            if (/(ches|shes|xes|sses)$/.test(word)) {
                return word.slice(0, -2)
            }
            if (word.endsWith('s')) {
                return word.slice(0, -1)
            }
            return word
        },
        normalizeIngredient(name) {
            return String(name || '')
                .trim()
                .toLocaleLowerCase('da')
                .split(/\s+/)
                .map((word) => this.singularize(word))
                .join(' ')
        },
        formatIngredient(recipe, index) {
            const measure = Array.isArray(recipe.measures) && typeof recipe.measures[index] === 'string'
                ? recipe.measures[index].trim()
                : ''
            return measure ? recipe.ingredients[index] + ' ' + measure : recipe.ingredients[index]
        },
        missingPercent(recipe) {
            const total = recipe.ingredients.length
            if (total === 0) {
                return 0
            }

            const missing = recipe.ingredients.filter((ingredient) => !this.isInStock(ingredient)).length
            return (missing / total) * 100
        },
        isInStock(ingredient) {
            return this.stockedIngredients.has(this.normalizeIngredient(ingredient))
        },
        addIngredientFilter() {
            const ingredient = this.ingredientInput.trim()
            const normalizedIngredient = ingredient.toLocaleLowerCase('da')
            if (!ingredient || this.activeIngredients.some((activeIngredient) =>
                activeIngredient.toLocaleLowerCase('da') === normalizedIngredient)) {
                return
            }

            this.activeIngredients.push(ingredient)
            this.ingredientInput = ''
        },
        addTypeFilter() {
            if (!this.typeInput || this.activeTypes.includes(this.typeInput)) {
                return
            }

            this.activeTypes.push(this.typeInput)
            this.typeInput = ''
        },
        clearNameSearch() {
            this.nameSearch = ''
        },
        removeIngredientFilter(ingredientToRemove) {
            this.activeIngredients = this.activeIngredients.filter((ingredient) =>
                ingredient !== ingredientToRemove)
        },
        removeTypeFilter(typeToRemove) {
            this.activeTypes = this.activeTypes.filter((type) => type !== typeToRemove)
        },
        clearFilters() {
            this.nameSearch = ''
            this.activeIngredients = []
            this.activeTypes = []
            this.showOnlyUserRecipes = false
        },
    },
    template:
        /*html*/
        `<section class="recipe-browser card shadow-sm border-0" aria-label="Opskrifter">
            <header class="card-heading d-flex justify-content-between align-items-center gap-3">
                <div>
                    <h2 class="h5 mb-1">Opskrifter</h2>
                    <p class="small text-secondary mb-0">Find opskrifter efter ingredienser eller retstype</p>
                </div>
                <span v-if="isDemoData" class="badge rounded-pill text-bg-warning">Demodata</span>
            </header>

            <div v-if="errorMessage" class="api-notice alert alert-warning mb-0" role="alert">
                {{ errorMessage }}
            </div>

            <div class="recipe-filters p-4 border-bottom">
                <div class="mb-3">
                    <label class="form-label" for="recipe-name-search">Søg efter opskriftens navn</label>
                    <input id="recipe-name-search" v-model="nameSearch" class="form-control" type="search"
                        placeholder="Skriv et opskriftsnavn" autocomplete="off">
                </div>
                <div class="row g-3 align-items-end">
                    <div class="col-md-5">
                        <label class="form-label" for="recipe-ingredient-filter">Ingrediens</label>
                        <div class="input-group">
                            <input id="recipe-ingredient-filter" v-model="ingredientInput" class="form-control"
                                type="text" list="recipe-ingredient-options" placeholder="Søg efter ingrediens"
                                @keydown.enter.prevent="addIngredientFilter">
                            <datalist id="recipe-ingredient-options">
                                <option v-for="ingredient in ingredientOptions" :key="ingredient" :value="ingredient">
                                </option>
                            </datalist>
                            <button id="recipeIngredientFilterAdd" class="btn btn-outline-success" type="button"
                                :disabled="!ingredientInput.trim()"
                                @click="addIngredientFilter">
                                Tilføj filter
                            </button>
                        </div>
                    </div>
                    <div class="col-md-4">
                        <label class="form-label" for="recipe-type-filter">Retstype</label>
                        <div class="input-group">
                            <select id="recipe-type-filter" v-model="typeInput" class="form-select">
                                <option value="">Vælg retstype</option>
                                <option v-for="type in typeOptions" :key="type" :value="type">{{ type }}</option>
                            </select>
                            <button id="recipeTypeFilterAdd" class="btn btn-outline-success" type="button"
                                :disabled="!typeInput"
                                @click="addTypeFilter">
                                Tilføj filter
                            </button>
                        </div>
                    </div>
                    <div class="col-md-3">
                        <label class="form-label" for="recipe-sort">Sortér efter</label>
                        <select id="recipe-sort" v-model="sortDirection" class="form-select">
                            <option value="missing">Færrest manglende ingredienser</option>
                            <option value="asc">Navn A-Å</option>
                            <option value="desc">Navn Å-A</option>
                        </select>
                    </div>
                </div>

                <div class="form-check mt-3">
                    <input id="recipe-user-filter" v-model="showOnlyUserRecipes" class="form-check-input"
                        type="checkbox">
                    <label class="form-check-label" for="recipe-user-filter">
                        Vis kun brugeropskrifter (userid forskellig fra 0)
                    </label>
                </div>

                <div v-if="nameSearch.trim() || activeIngredients.length || activeTypes.length || showOnlyUserRecipes"
                    class="d-flex flex-wrap align-items-center gap-2 mt-3" aria-label="Aktive filtre">
                    <span class="small fw-semibold text-secondary">Aktive filtre:</span>
                    <button v-if="nameSearch.trim()" class="btn btn-sm btn-outline-primary rounded-pill"
                        type="button" :aria-label="'Fjern navnesøgning ' + nameSearch"
                        @click="clearNameSearch">
                        Navn: {{ nameSearch }} <span aria-hidden="true">×</span>
                    </button>
                    <button v-for="ingredient in activeIngredients" :key="'ingredient-' + ingredient"
                        class="btn btn-sm btn-outline-success rounded-pill" type="button"
                        :aria-label="'Fjern ingrediensfilter ' + ingredient"
                        @click="removeIngredientFilter(ingredient)">
                        {{ ingredient }} <span aria-hidden="true">×</span>
                    </button>
                    <button v-for="type in activeTypes" :key="'type-' + type"
                        class="btn btn-sm btn-outline-secondary rounded-pill" type="button"
                        :aria-label="'Fjern retstypefilter ' + type"
                        @click="removeTypeFilter(type)">
                        {{ type }} <span aria-hidden="true">×</span>
                    </button>
                    <span v-if="showOnlyUserRecipes" class="badge rounded-pill text-bg-primary">
                        Brugeropskrifter
                    </span>
                    <button class="btn btn-sm btn-link" type="button" @click="clearFilters">Ryd søgning og filtre</button>
                </div>
            </div>

            <div class="p-4">
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <h3 class="h6 mb-0">Resultater</h3>
                    <span class="small text-secondary">
                        {{ filteredRecipes.length }} {{ filteredRecipes.length === 1 ? 'opskrift' : 'opskrifter' }}
                    </span>
                </div>

                <div v-if="filteredRecipes.length === 0" class="alert alert-light border mb-0" role="status">
                    Ingen opskrifter matcher søgningen og de valgte filtre.
                </div>
                <div v-else id="recipeResults" class="row g-3">
                    <article v-for="recipe in filteredRecipes" :key="recipe.id" class="col-md-6 col-lg-4">
                        <div class="recipe-result card h-100" role="button" tabindex="0"
                            :aria-label="'Se opskrift: ' + recipe.name"
                            @click="selectedRecipe = recipe"
                            @keydown.enter="selectedRecipe = recipe">
                            <div class="card-body">
                                <span class="badge rounded-pill text-bg-success-subtle mb-2">{{ recipe.type }}</span>
                                <h4 class="h6">{{ recipe.name }}</h4>
                                <p class="small text-secondary mb-2">Ingredienser</p>
                                <div class="d-flex flex-wrap gap-1">
                                    <span v-for="(ingredient, index) in recipe.ingredients" :key="index"
                                        class="ingredient-tag badge rounded-pill"
                                        :class="{ 'ingredient-missing': !isInStock(ingredient) }">
                                        {{ formatIngredient(recipe, index) }}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </article>
                </div>
            </div>

            <teleport to="body">
                <div v-if="selectedRecipe">
                    <div id="recipeDetailsModal" class="modal fade show d-block" tabindex="-1" role="dialog"
                        aria-modal="true"
                        aria-labelledby="recipe-details-title" @click.self="selectedRecipe = null">
                        <div class="modal-dialog modal-xl modal-dialog-centered">
                            <div class="modal-content border-0 shadow">
                                <div class="modal-header py-3">
                                    <div>
                                        <span class="badge rounded-pill text-bg-success-subtle mb-1">{{ selectedRecipe.type }}</span>
                                        <h2 id="recipe-details-title" class="modal-title h4 mb-0">{{ selectedRecipe.name }}</h2>
                                    </div>
                                    <button type="button" class="btn-close" aria-label="Luk" @click="selectedRecipe = null"></button>
                                </div>
                                <div class="modal-body p-4">
                                    <div class="row g-4">
                                        <div v-if="selectedRecipe.imageLink" class="col-md-4">
                                            <img :src="selectedRecipe.imageLink" :alt="selectedRecipe.name"
                                                class="img-fluid rounded w-100"
                                                style="max-height: 220px; object-fit: cover;">
                                        </div>
                                        <div :class="selectedRecipe.imageLink ? 'col-md-8' : 'col-12'">
                                            <h3 class="h6 text-secondary mb-2">Ingredienser</h3>
                                            <div class="d-flex flex-wrap gap-2 mb-3">
                                                <span v-for="(ingredient, index) in selectedRecipe.ingredients" :key="index"
                                                    class="ingredient-tag badge rounded-pill"
                                                    :class="{ 'ingredient-missing': !isInStock(ingredient) }">
                                                    {{ formatIngredient(selectedRecipe, index) }}
                                                </span>
                                            </div>

                                            <template v-if="selectedRecipe.description">
                                                <h3 class="h6 text-secondary mb-2">Fremgangsmåde</h3>
                                                <p class="mb-0">{{ selectedRecipe.description }}</p>
                                            </template>
                                        </div>
                                    </div>
                                </div>
                                <div class="modal-footer py-2">
                                    <button type="button" class="btn btn-outline-success" :disabled="isMarkedAsMade"
                                        @click="$emit('mark-as-made', selectedRecipe)">
                                        {{ isMarkedAsMade ? 'Markeret som lavet' : 'Markér som lavet' }}
                                    </button>
                                    <button type="button" class="btn btn-success" :disabled="isOnShoppingList"
                                        @click="$emit('add-to-shopping-list', selectedRecipe)">
                                        {{ isOnShoppingList ? 'På indkøbslisten' : 'Tilføj til indkøbsliste' }}
                                    </button>
                                    <button type="button" class="btn btn-outline-secondary" @click="selectedRecipe = null">Luk</button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="modal-backdrop fade show"></div>
                </div>
            </teleport>
        </section>`,
})