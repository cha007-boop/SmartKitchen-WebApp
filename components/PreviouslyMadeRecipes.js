// /components/PreviouslyMadeRecipes.js
app.component('previously-made-recipes', {
    data() {
        return {
            recipes: [],
            isLoading: false,
            errorMessage: '',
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
            return {
                id: recipe.id,
                name: recipe.name || '',
                type: recipe.category || 'Andet',
                ingredients: Array.isArray(recipe.ingredientStrings)
                    ? recipe.ingredientStrings
                        .filter((ingredient) => typeof ingredient === 'string' && ingredient.trim())
                        .map((ingredient) => ingredient.trim())
                    : [],
            }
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
                <div v-else class="row g-3">
                    <article v-for="entry in recipes" :key="entry.id" class="col-md-6 col-lg-4">
                        <div class="card h-100">
                            <div class="card-body">
                                <span class="badge rounded-pill text-bg-success-subtle mb-2">{{ entry.type }}</span>
                                <h4 class="h6 mb-2">{{ entry.name }}</h4>
                                <div class="d-flex flex-wrap gap-1">
                                    <span v-for="ingredient in entry.ingredients" :key="ingredient"
                                        class="ingredient-tag badge rounded-pill">
                                        {{ ingredient }}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </article>
                </div>
            </div>
        </section>`,
})