const authURL = `${apiBaseURL}auth/`
app.component('login-dropdown', {
    props: {
        theUserInfo: {
            type: Object,
            required: false,
            default: null
        }
    },
    template:
        /*html*/
        `
        <div class="auth-controls d-flex align-items-center gap-2">
            <span v-if="theUserInfo" id="loginStatusSpan" class="login-status">
            <!-- Login status and button -->
                {{ theUserInfo.username }}
            </span>
            
            <button v-if="theUserInfo" type="button" class="btn btn-outline-secondary btn-sm auth-button" @click="logout">
            <!-- Log out button -->
                Log ud
            </button>
            <div v-else class="dropdown">
            <!-- Dropdown menu for logging in -->
                <!-- This opens the dropdown -->
                <button id="loginDropdown" type="button" class="btn btn-primary btn-sm auth-button"
                    data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false"
                    @click="clearAuthMessage">
                    Log ind / Opret
                </button>
                <!-- The dropdown -->
                <div class="dropdown-menu dropdown-menu-end login-dropdown p-3 shadow">
                    <div class="auth-mode-switch" role="group" aria-label="Account options">
                        <button type="button" class="auth-mode-button"
                            :class="{ active: authMode === 'login' }"
                            :aria-pressed="authMode === 'login'" @click="setAuthMode('login')">
                            Log ind
                        </button>
                        <button type="button" class="auth-mode-button"
                            :class="{ active: authMode === 'register' }"
                            :aria-pressed="authMode === 'register'" @click="setAuthMode('register')">
                            Opret
                        </button>
                    </div>
                    <!-- prevent to not reload page on form submit -->
                    <form @submit.prevent="authMode === 'login' ? login() : register()">
                        <h2 class="auth-heading">{{ authMode === 'login' ? 'Velkommen tilbage' : 'Opret bruger' }}</h2>
                        <p class="auth-description">
                            {{ authMode === 'login' ? 'Log ind for at styre dit køkken.' : 'Opret for at bruge SmartKitchen.' }}
                        </p>
                        <div class="mb-3">
                            <label for="loginUsername" class="form-label">Brugernavn</label>
                            <input id="loginUsername" v-model.trim="auth.username" class="form-control"
                                autocomplete="username" required>
                        </div>
                        <div class="mb-3">
                            <label for="loginPassword" class="form-label">Kodeord</label>
                            <input id="loginPassword" v-model="auth.password" type="password" class="form-control"
                                :autocomplete="authMode === 'login' ? 'current-password' : 'new-password'" required>
                        </div>
                        <div v-if="authMode === 'register'" class="mb-3">
                            <label for="confirmPassword" class="form-label">Bekræft kodeord</label>
                            <input id="confirmPassword" v-model="auth.confirmPassword" type="password"
                                class="form-control" autocomplete="new-password" required>
                        </div>
                        <div v-if="authMode === 'register'" class="mb-3">
                            <label for="registerEmail" class="form-label">Email (ikke påkrævet)</label>
                            <input id="registerEmail" v-model.trim="auth.email" type="email" class="form-control"
                                autocomplete="email">
                        </div>
                        <div v-if="authMessage" id="dropdownAuthMessage" class="auth-message mb-3"
                            :class="authMessageType" role="alert">
                            <ul v-if="Array.isArray(authMessage)" class="mb-0 ps-3">
                                <li v-for="(message, index) in authMessage" :key="index">{{ message }}</li>
                            </ul>
                            <span v-else>{{ authMessage }}</span>
                        </div>
                        <button type="submit" id="loginButton" class="btn btn-primary w-100 auth-submit"
                            :disabled="isSubmitting">
                            {{ submitButtonText }}
                        </button>
                    </form>
                </div>
            </div>
        </div>
        `,
    data() {
        return {
            auth: { username: '', password: '', confirmPassword: '', email: '' },
            authMode: 'login',
            authMessage: '',
            authMessageType: 'error',
            isSubmitting: false
        }
    },
    computed: {
        submitButtonText() {
            if (this.isSubmitting) {
                return this.authMode === 'login' ? 'Logger ind...' : 'Opretter...'
            }
            return this.authMode === 'login' ? 'Log ind' : 'Opret bruger'
        }
    },

    methods: {
        parseJwt(token) {
            const payload = token.split('.')[1];

            // Convert Base64URL to regular Base64
            const base64 = payload
                .replace(/-/g, '+')
                .replace(/_/g, '/');

            // Decode and convert to JSON
            const decodedPayload = atob(base64);

            return JSON.parse(decodedPayload);
        },
        clearAuthMessage() {
            this.authMessage = ''
        },
        setAuthMode(mode) {
            this.authMode = mode
            this.clearAuthMessage()
        },
        register() {
            this.authMessage = ''

            if (this.auth.password !== this.auth.confirmPassword) {
                this.authMessageType = 'error'
                this.authMessage = 'Kodeord er ikke ens.'
                return
            }

            this.isSubmitting = true
            const registration = {
                username: this.auth.username,
                password: this.auth.password
            }
            if (this.auth.email) {
                registration.email = this.auth.email
            }

            axios
                .post(authURL + 'register', registration)
                .then(response => {
                    this.authMode = 'login'
                    this.authMessageType = 'success'
                    this.authMessage = 'Bruger oprettet. Du kan nu logge ind.'

                    this.emitLogin(response)
                })
                .catch((error) => {
                    this.authMessageType = 'error'
                    this.authMessage = this.getRequestErrorMessage(error)
                })
                .finally(() => {
                    this.isSubmitting = false
                })
        },
        emitLogin(response) {
            const userInfo = {
                        username: this.auth.username,
                        token: response.data.token
                    }
                    sessionStorage.setItem(tokenName, JSON.stringify(userInfo))
                    this.auth.password = ''
                    this.auth.confirmPassword = ''
                    this.auth.email = ''
                    bootstrap.Dropdown.getOrCreateInstance(document.getElementById('loginDropdown')).hide()
                    this.$emit('login-event', userInfo)
        },
        login() {
            this.isSubmitting = true
            this.authMessage = ''

            axios
                .post(authURL + 'login', {
                    username: this.auth.username,
                    password: this.auth.password
                })
                .then(response => {
                    if (!response.data?.token) {
                        throw new Error('The login response did not include an authentication token.')
                    }
                    this.emitLogin(response)
                    
                })
                .catch((error) => {
                    this.authMessageType = 'error'
                    this.authMessage = this.getRequestErrorMessage(error)
                })
                .finally(() => {
                    this.isSubmitting = false
                })

        },
        logout() {
            sessionStorage.removeItem(tokenName)
            this.auth = { username: '', password: '', confirmPassword: '', email: '' }
            this.authMode = 'login'
            this.clearAuthMessage()
            this.$emit('logout-event')
        },
        getRequestErrorMessage(error) {
            const responseData = error.response?.data
            if (typeof responseData === 'string') {
                return responseData
            }
            const errors = responseData?.errors
            if (Array.isArray(errors) || (errors && typeof errors === 'object')) {
                const errorValues = Array.isArray(errors) ? errors : Object.values(errors)
                const messages = errorValues
                    .flatMap(value => Array.isArray(value) ? value : [value])
                    .filter(message => typeof message === 'string' && message.trim())
                    .map(message => message.trim())
                if (messages.length > 1) {
                    return messages
                }
                if (messages.length === 1) {
                    return messages[0]
                }
            }
            if (responseData?.title || responseData?.message) {
                return responseData.title || responseData.message
            }
            if (responseData && typeof responseData === 'object') {
                return JSON.stringify(responseData)
            }
            return error.message || 'The request failed.'
        },
    }
})