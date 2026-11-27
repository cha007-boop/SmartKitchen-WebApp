app.component('add-recipe-view', {
    props: {
        isSubmitting: Boolean,
        postMessage: String,
        postError: String,
        apiConfigured: Boolean,
    },
    emits: ['submit-recipe'],
    data() {
        return {
            recipe: {
                id: null,
                name: '',
                description: '',
                ingredients: []
            },
        }
    },
    methods:{
        submitRecipe() {
            this.$emit('submit-recipe', { ...this.recipe })
        },
    },
    watch: {
        postMessage(message) { 
            if (message) {
                this.recipe = {
                    id: null,
                    name: '',
                    description: '',
                    ingredients: []
                };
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

            <form class="add-recipe-form p-4" @submit.prevent="submitRecipe">
                <div v-if="!apiConfigured" class="api-notice alert alert-info py-2 mb-4" role="status">
                    Opskriften kan først gemmes, når URL-adressen til SmartKitchen-API’en er konfigureret.
                </div>
                <div class="row g-3">
                    <div class="col-md-6">
                        <label class="form-label" for="recipe-name">Navn</label>
                        <input type="text" class="form-control" id="recipe-name" v-model="recipe.name" required>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label" for="recipe-description">Beskrivelse</label>
                        <textarea class="form-control" id="recipe-description" v-model="recipe.description"></textarea>
                    </div>
                </div>

                <div v-if="postMessage" class="alert alert-success mt-4 mb-0" role="status">{{ postMessage }}</div>
                <div v-if="postError" class="alert alert-danger mt-4 mb-0" role="alert">{{ postError }}</div>

                <div class="d-flex justify-content-end mt-4">
                    <button class="btn btn-success px-4" type="submit" :disabled="isSubmitting || !apiConfigured">
                        {{ isSubmitting ? 'Gemmer...' : 'Gem opskrift' }}
                    </button>
                </div>
            </form>
        </section>`,
})