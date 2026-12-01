app.component('shopping-list-view', {
    props: {
        shoppingList: {
            type: Array,
            default: () => [],
        },
        stock: {
            type: Array,
            default: () => [],
        },
    },
    emits: ['remove-recipe', 'clear-list'],
    computed: {
        stockedIngredients() {
            const names = new Set()
            this.stock
                .filter((item) => Number(item.quantity) > 0)
                .forEach((item) => {
                    names.add(String(item.ingredient || '').trim().toLocaleLowerCase('da'))
                })
            return names
        },
    },
    methods: {
        isInStock(ingredient) {
            return this.stockedIngredients.has(String(ingredient).trim().toLocaleLowerCase('da'))
        },
        missingCount(entry) {
            return entry.ingredients.filter((ingredient) => !this.isInStock(ingredient)).length
        },
    },
    template:
        /*html*/
        `<section class="shopping-list card shadow-sm border-0" aria-label="Indkøbsliste">
            <header class="card-heading d-flex justify-content-between align-items-center gap-3">
                <div>
                    <h2 class="h5 mb-1">Indkøbsliste</h2>
                    <p class="small text-secondary mb-0">Ingredienser du mangler er markeret med rødt</p>
                </div>
                <button v-if="shoppingList.length" type="button" class="btn btn-sm btn-outline-secondary"
                    @click="$emit('clear-list')">
                    Ryd indkøbsliste
                </button>
            </header>

            <div class="p-4">
                <div v-if="shoppingList.length === 0" class="alert alert-light border mb-0" role="status">
                    Indkøbslisten er tom. Åbn en opskrift og vælg "Tilføj til indkøbsliste".
                </div>
                <div v-else class="row g-3">
                    <article v-for="entry in shoppingList" :key="entry.id" class="col-md-6 col-lg-4">
                        <div class="card h-100">
                            <div class="card-body">
                                <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                                    <div>
                                        <span class="badge rounded-pill text-bg-success-subtle mb-2">{{ entry.type }}</span>
                                        <h4 class="h6 mb-0">{{ entry.name }}</h4>
                                    </div>
                                    <button type="button" class="btn-close"
                                        :aria-label="'Fjern ' + entry.name + ' fra indkøbslisten'"
                                        @click="$emit('remove-recipe', entry.id)"></button>
                                </div>
                                <p class="small text-secondary mb-2">
                                    {{ missingCount(entry) === 0
                                        ? 'Du har alle ingredienser'
                                        : 'Mangler ' + missingCount(entry) + ' af ' + entry.ingredients.length }}
                                </p>
                                <div class="d-flex flex-wrap gap-1">
                                    <span v-for="ingredient in entry.ingredients" :key="ingredient"
                                        class="ingredient-tag badge rounded-pill"
                                        :class="{ 'ingredient-missing': !isInStock(ingredient) }">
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