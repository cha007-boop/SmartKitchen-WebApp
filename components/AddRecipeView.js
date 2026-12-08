app.component('add-recipe-view', {
    props: {
        isSubmitting: Boolean,
        postMessage: String,
        postError: String,
        apiConfigured: Boolean,
        availableIngredients: {
            type: Array,
            default: () => [],
        },
    },
    emits: ['submit-recipe'],
    data() {
        return {
            ingredientInput: '',
            validationError: '',
            recipe: {
                id: null,
                name: '',
                description: '',
                type: 'Andet',
                ingredients: [],
            },
        }
    },
    methods: {
        addIngredient() {
            const ingredient = this.ingredientInput.trim()
            const normalizedIngredient = ingredient.toLocaleLowerCase('da')
            if (!ingredient || this.recipe.ingredients.some((existingIngredient) =>
                existingIngredient.toLocaleLowerCase('da') === normalizedIngredient)) {
                return
            }
            if (this.recipe.ingredients.length >= 20) {
                this.validationError = 'En opskrift kan højst have 20 ingredienser.'
                return
            }

            this.recipe.ingredients.push(ingredient)
            this.ingredientInput = ''
            this.validationError = ''
        },
        removeIngredient(ingredientToRemove) {
            this.recipe.ingredients = this.recipe.ingredients.filter((ingredient) =>
                ingredient !== ingredientToRemove)
            this.validationError = ''
        },
        submitRecipe() {
            if (this.recipe.ingredients.length === 0) {
                this.validationError = 'Tilføj mindst én ingrediens.'
                return
            }

            this.validationError = ''
            this.$emit('submit-recipe', {
                ...this.recipe,
                ingredients: [...this.recipe.ingredients],
            })
        },
    },
    watch: {
        postMessage(message) {
            if (message) {
                this.recipe = {
                    id: null,
                    name: '',
                    description: '',
                    type: 'Andet',
                    ingredients: [],
                };
                this.ingredientInput = ''
                this.validationError = ''
            }
        },
    },
    template:
        /*html*/
        `<section class="add-recipe-card card shadow-sm border-0" aria-label="Tilføj en opskrift">
            <div class="card-heading card-body">
                <h2 class="h5 mb-1">Ny opskrift</h2>
                <p class="small text-secondary mb-0">Udfyld oplysningerne for opskriften</p>
            </div>

            <form id="addRecipeForm" class="add-recipe-form p-4" @submit.prevent="submitRecipe">
                <div v-if="!apiConfigured" class="api-notice alert alert-info py-2 mb-4" role="status">
                    Opskriften kan først gemmes, når URL-adressen til SmartKitchen-API’en er konfigureret.
                </div>
                <div class="row g-3">
                    <div class="col-md-6">
                        <label class="form-label" for="recipe-name">Navn</label>
                        <input type="text" class="form-control" id="recipe-name" v-model.trim="recipe.name" required>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label" for="recipe-description">Beskrivelse</label>
                        <textarea class="form-control" id="recipe-description" v-model.trim="recipe.description"></textarea>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label" for="recipe-type">Retstype</label>
                        <input type="text" class="form-control" id="recipe-type" v-model.trim="recipe.type" required>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label" for="recipe-ingredient">Ingrediens</label>
                        <div class="input-group">
                            <input type="text" class="form-control" id="recipe-ingredient"
                                v-model="ingredientInput" list="recipe-ingredient-options"
                                @keydown.enter.prevent="addIngredient">
                            <datalist id="recipe-ingredient-options">
                                <option v-for="ingredient in availableIngredients" :key="ingredient" :value="ingredient">
                                </option>
                            </datalist>
                            <button class="btn btn-outline-success" type="button"
                                :disabled="!ingredientInput.trim()" @click="addIngredient">
                                Tilføj ingrediens
                            </button>
                        </div>
                    </div>
                    <div class="col-12">
                        <p v-if="recipe.ingredients.length === 0" class="small text-secondary mb-0">
                            Tilføj mindst én ingrediens til opskriften.
                        </p>
                        <ul v-else id="recipeIngredientList" class="list-unstyled d-flex flex-wrap gap-2 mb-0"
                            aria-label="Opskriftens ingredienser">
                            <li v-for="ingredient in recipe.ingredients" :key="ingredient"
                                class="ingredient-tag badge rounded-pill d-inline-flex align-items-center gap-2">
                                {{ ingredient }}
                                <button class="btn btn-sm btn-link p-0 text-success text-decoration-none"
                                    type="button" :aria-label="'Fjern ' + ingredient"
                                    @click="removeIngredient(ingredient)">×</button>
                            </li>
                        </ul>
                    </div>
                </div>

                <div v-if="validationError" id="addRecipeValidationError" class="alert alert-danger mt-4 mb-0"
                    role="alert">
                    {{ validationError }}
                </div>
                <div v-if="postMessage" id="addRecipeSuccess" class="alert alert-success mt-4 mb-0" role="status">
                    {{ postMessage }}
                </div>
                <div v-if="postError" class="alert alert-danger mt-4 mb-0" role="alert">{{ postError }}</div>

                <div class="d-flex justify-content-end mt-4">
                    <button id="addRecipeSubmit" class="btn btn-success px-4" type="submit"
                        :disabled="isSubmitting || !apiConfigured">
                        {{ isSubmitting ? 'Gemmer...' : 'Gem opskrift' }}
                    </button>
                </div>
            </form>
        </section>`,
})