// auth.js - Sistema de autenticação

class Auth {
    constructor() {
        this.user = null;
        this.token = null;
        this.init();
    }

    async init() {
        // Verificar autenticação ao carregar
        await this.checkAuth();
    }

    async checkAuth() {
        try {
            const response = await fetch('/api/verify');
            const data = await response.json();
            
            if (data.authenticated && data.user) {
                this.user = data.user;
                this.token = this.getCookie('token');
                this.onLoginSuccess(data.user);
                return true;
            } else {
                this.onLogout();
                return false;
            }
        } catch (error) {
            console.error('Erro ao verificar autenticação:', error);
            return false;
        }
    }

    async login(email, password) {
        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password }),
                credentials: 'include'
            });

            const data = await response.json();

            if (data.success) {
                this.user = data.user;
                this.token = data.token;
                this.onLoginSuccess(data.user);
                return { success: true, user: data.user };
            } else {
                return { success: false, error: data.error };
            }
        } catch (error) {
            console.error('Erro no login:', error);
            return { success: false, error: 'Erro de conexão' };
        }
    }

    async register(email, password, username) {
        try {
            const response = await fetch('/api/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password, username }),
                credentials: 'include'
            });

            const data = await response.json();

            if (data.success) {
                this.user = data.user;
                this.token = data.token;
                this.onLoginSuccess(data.user);
                return { success: true, user: data.user };
            } else {
                return { success: false, error: data.error };
            }
        } catch (error) {
            console.error('Erro no registro:', error);
            return { success: false, error: 'Erro de conexão' };
        }
    }

    async logout() {
        try {
            await fetch('/api/logout', {
                method: 'POST',
                credentials: 'include'
            });
            
            this.user = null;
            this.token = null;
            this.onLogout();
            
            return { success: true };
        } catch (error) {
            console.error('Erro no logout:', error);
            return { success: false, error: 'Erro de conexão' };
        }
    }

    isAuthenticated() {
        return this.user !== null;
    }

    getUser() {
        return this.user;
    }

    getToken() {
        return this.token;
    }

    onLoginSuccess(user) {
        // Disparar evento personalizado
        const event = new CustomEvent('auth:login', { detail: { user } });
        document.dispatchEvent(event);
        
        // Redirecionar para dashboard se estiver em login/register
        if (window.location.pathname.includes('login') || 
            window.location.pathname.includes('register')) {
            window.location.href = '/dashboard.html';
        }
    }

    onLogout() {
        // Disparar evento personalizado
        document.dispatchEvent(new CustomEvent('auth:logout'));
        
        // Redirecionar para home se estiver em página protegida
        if (window.location.pathname.includes('dashboard') || 
            window.location.pathname.includes('settings')) {
            window.location.href = '/';
        }
    }

    getCookie(name) {
        const cookies = document.cookie.split(';');
        for (let cookie of cookies) {
            const [cookieName, cookieValue] = cookie.trim().split('=');
            if (cookieName === name) {
                return cookieValue;
            }
        }
        return null;
    }

    // Middleware para páginas protegidas
    async requireAuth() {
        const isAuthenticated = await this.checkAuth();
        
        if (!isAuthenticated) {
            // Salvar URL atual para redirecionar depois do login
            sessionStorage.setItem('redirectAfterLogin', window.location.pathname);
            window.location.href = '/login.html';
            return false;
        }
        
        return true;
    }

    // Middleware para páginas de guest (login/register)
    async requireGuest() {
        const isAuthenticated = await this.checkAuth();
        
        if (isAuthenticated) {
            window.location.href = '/dashboard.html';
            return false;
        }
        
        return true;
    }
}

// Criar instância global
window.auth = new Auth();

// Exportar para usar em outros arquivos
export default window.auth;