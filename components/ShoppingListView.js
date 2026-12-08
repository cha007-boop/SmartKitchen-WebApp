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
    data() {
        return {
            downloadError: '',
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
        isInStock(ingredient) {
            return this.stockedIngredients.has(this.normalizeIngredient(ingredient))
        },
        missingCount(entry) {
            return entry.ingredients.filter((ingredient) => !this.isInStock(ingredient)).length
        },
        downloadPdf() {
            this.downloadError = ''
            if (!window.jspdf) {
                this.downloadError = 'PDF-biblioteket kunne ikke indlæses. Tjek din internetforbindelse og prøv igen.'
                return
            }

            const { jsPDF } = window.jspdf
            const doc = new jsPDF()
            const margin = 20
            const lineHeight = 7
            const textWidth = 170
            const pageHeight = doc.internal.pageSize.getHeight()
            let y = margin

            const addLine = (text, { bold = false, size = 11, indent = 0, gapAfter = 0 } = {}) => {
                doc.setFont('helvetica', bold ? 'bold' : 'normal')
                doc.setFontSize(size)
                doc.splitTextToSize(text, textWidth - indent).forEach((line) => {
                    if (y + lineHeight > pageHeight - margin) {
                        doc.addPage()
                        y = margin
                    }
                    doc.text(line, margin + indent, y)
                    y += lineHeight
                })
                y += gapAfter
            }

            // Combine the missing ingredients from every recipe into one list.
            const toBuy = new Map()
            this.shoppingList.forEach((entry) => {
                entry.ingredients.forEach((ingredient, index) => {
                    if (!this.isInStock(ingredient)) {
                        const key = this.normalizeIngredient(ingredient)
                        if (!toBuy.has(key)) {
                            toBuy.set(key, this.formatIngredient(entry, index).trim())
                        }
                    }
                })
            })
            const toBuyList = [...toBuy.values()].sort((first, second) => first.localeCompare(second, 'da'))

            addLine('Indkøbsliste', { bold: true, size: 20 })
            addLine(new Date().toLocaleDateString('da-DK'), { size: 10, gapAfter: 4 })

            addLine('Du skal købe', { bold: true, size: 14, gapAfter: 1 })
            if (toBuyList.length === 0) {
                addLine('Du har alle ingredienser.', { gapAfter: 4 })
            } else {
                toBuyList.forEach((ingredient) => addLine('[  ]  ' + ingredient, { indent: 2 }))
                y += 4
            }

            addLine('Opskrifter', { bold: true, size: 14, gapAfter: 1 })
            this.shoppingList.forEach((entry) => {
                addLine(entry.name + ' (' + entry.type + ')', { bold: true })
                const missing = entry.ingredients
                    .map((ingredient, index) => ({ ingredient, index }))
                    .filter(({ ingredient }) => !this.isInStock(ingredient))
                if (missing.length === 0) {
                    addLine('Du har alle ingredienser', { indent: 4, size: 10 })
                } else {
                    addLine('Mangler: ' + missing
                        .map(({ index }) => this.formatIngredient(entry, index))
                        .join(', '), { indent: 4, size: 10 })
                }
                y += 2
            })

            doc.save('indkoebsliste.pdf')
        },
    },
    template:
        /*html*/
        `<section id="shoppingListSection" class="shopping-list card shadow-sm border-0" aria-label="Indkøbsliste">
            <header class="card-heading d-flex justify-content-between align-items-center gap-3">
                <div>
                    <h2 class="h5 mb-1">Indkøbsliste</h2>
                    <p class="small text-secondary mb-0">Ingredienser du mangler er markeret med rødt</p>
                </div>
                <div v-if="shoppingList.length" class="d-flex gap-2">
                    <button type="button" class="btn btn-sm btn-success" @click="downloadPdf">
                        Download som PDF
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-secondary"
                        @click="$emit('clear-list')">
                        Ryd indkøbsliste
                    </button>
                </div>
            </header>

            <div v-if="downloadError" class="api-notice alert alert-warning mb-0" role="alert">
                {{ downloadError }}
            </div>

            <div class="p-4">
                <div v-if="shoppingList.length === 0" id="shoppingListEmptyState"
                    class="alert alert-light border mb-0" role="status">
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
                                    <span v-for="(ingredient, index) in entry.ingredients" :key="index"
                                        class="ingredient-tag badge rounded-pill"
                                        :class="{ 'ingredient-missing': !isInStock(ingredient) }">
                                        {{ formatIngredient(entry, index) }}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </article>
                </div>
            </div>
        </section>`,
})