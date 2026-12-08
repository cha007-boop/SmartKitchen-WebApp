// /components/PreviouslyMadeRecipes.js
app.component('previously-made-recipes', {
    data() {
        return {
            recipes: [],
            isLoading: false,
            errorMessage: '',
            selectedRecipe: null,
        }
    },
    mounted() {
        this.loadRecipes()
    },
    methods: {
        getToken() {
            const userInfoStr = sessionStorage.getItem(tokenName)
            if (userInfoStr == null) {
                return ''
            }
            try {
                return JSON.parse(userInfoStr).token || ''
            } catch (error) {
                return ''
            }
        },
        mapRecipe(recipe) {
            const ingredientEntries = Array.isArray(recipe.ingredientStrings)
                ? recipe.ingredientStrings
                    .map((ingredient, index) => ({
                        ingredient,
                        measure: Array.isArray(recipe.measures)
                            && typeof recipe.measures[index] === 'string'
                            ? recipe.measures[index].trim()
                            : '',
                    }))
                    .filter(({ ingredient }) =>
                        typeof ingredient === 'string' && ingredient.trim())
                : []

            return {
                id: recipe.id,
                name: recipe.name || '',
                type: recipe.category || 'Andet',
                description: recipe.instructions || '',
                imageLink: recipe.thumbnailUrl || recipe.imageLink || '',
                ingredients: ingredientEntries.map(({ ingredient }) => ingredient.trim()),
                measures: ingredientEntries.map(({ measure }) => measure),
            }
        },
        formatIngredient(recipe, index) {
            const measure = Array.isArray(recipe.measures) && typeof recipe.measures[index] === 'string'
                ? recipe.measures[index].trim()
                : ''
            return measure ? recipe.ingredients[index] + ' ' + measure : recipe.ingredients[index]
        },
        loadRecipes() {
            const token = this.getToken()
            if (!token) {
                this.recipes = []
                this.errorMessage = 'Log ind for at se dine tidligere opskrifter.'
                return
            }

            this.isLoading = true
            this.errorMessage = ''
            axios
                .get(`${apiBaseURL}PreviouslyMadeRecipe`, {
                    headers: {
                        'Authorization': 'Bearer ' + token
                    }
                })
                .then((response) => {
                    this.recipes = Array.isArray(response.data)
                        ? response.data.map((recipe) => this.mapRecipe(recipe))
                        : []
                })
                .catch((error) => {
                    if (error.response?.status === 404) {
                        this.recipes = []
                        return
                    }
                    console.error('loadRecipes failed:', error)
                    this.recipes = []
                    this.errorMessage = error.response?.data?.title || error.message || 'Forespørgslen mislykkedes.'
                })
                .finally(() => {
                    this.isLoading = false
                })
        },
    },
    template:
        /*html*/
        `<section class="shopping-list card shadow-sm border-0" aria-label="Tidligere opskrifter">
            <header class="card-heading d-flex justify-content-between align-items-center gap-3">
                <div>
                    <h2 class="h5 mb-1">Tidligere opskrifter</h2>
                    <p class="small text-secondary mb-0">Senest lavede opskrifter står øverst</p>
                </div>
            </header>

            <div v-if="errorMessage" class="api-notice alert alert-warning mb-0" role="alert">
                {{ errorMessage }}
            </div>

            <div class="p-4">
                <div v-if="isLoading" class="alert alert-light border mb-0" role="status">
                    Henter opskrifter...
                </div>
                <div v-else-if="recipes.length === 0" class="alert alert-light border mb-0" role="status">
                    Du har ikke lavet nogen opskrifter endnu.
                </div>
                <div v-else id="previousRecipeResults" class="row g-3">
                    <article v-for="entry in recipes" :key="entry.id" class="col-md-6 col-lg-4">
                        <div class="recipe-result card h-100" role="button" tabindex="0"
                            :aria-label="'Se opskrift: ' + entry.name"
                            @click="selectedRecipe = entry"
                            @keydown.enter="selectedRecipe = entry">
                            <div class="card-body">
                                <span class="badge rounded-pill text-bg-success-subtle mb-2">{{ entry.type }}</span>
                                <h4 class="h6 mb-2">{{ entry.name }}</h4>
                                <div class="d-flex flex-wrap gap-1">
                                    <span v-for="(ingredient, index) in entry.ingredients" :key="index"
                                        class="ingredient-tag badge rounded-pill">
                                        {{ formatIngredient(entry, index) }}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </article>
                </div>
            </div>

            <teleport to="body">
                <div v-if="selectedRecipe">
                    <div id="previousRecipeDetailsModal" class="modal fade show d-block" tabindex="-1"
                        role="dialog" aria-modal="true"
                        aria-labelledby="previous-recipe-details-title" @click.self="selectedRecipe = null">
                        <div class="modal-dialog modal-xl modal-dialog-centered">
                            <div class="modal-content border-0 shadow">
                                <div class="modal-header py-3">
                                    <div>
                                        <span class="badge rounded-pill text-bg-success-subtle mb-1">{{ selectedRecipe.type }}</span>
                                        <h2 id="previous-recipe-details-title" class="modal-title h4 mb-0">{{ selectedRecipe.name }}</h2>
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
                                                    class="ingredient-tag badge rounded-pill">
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