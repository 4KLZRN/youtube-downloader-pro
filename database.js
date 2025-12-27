const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data');
const USERS_FILE = path.join(DB_PATH, 'users.json');
const HISTORY_FILE = path.join(DB_PATH, 'history.json');
const SETTINGS_FILE = path.join(DB_PATH, 'settings.json');

// Criar pasta de dados se não existir
if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(DB_PATH, { recursive: true });
}

// Inicializar arquivos se não existirem
const initFiles = () => {
    if (!fs.existsSync(USERS_FILE)) {
        fs.writeFileSync(USERS_FILE, JSON.stringify({ users: [] }, null, 2));
    }
    if (!fs.existsSync(HISTORY_FILE)) {
        fs.writeFileSync(HISTORY_FILE, JSON.stringify({ history: [] }, null, 2));
    }
    if (!fs.existsSync(SETTINGS_FILE)) {
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ themes: {}, settings: {} }, null, 2));
    }
};

initFiles();

// Ler dados
const readUsers = () => {
    try {
        const data = fs.readFileSync(USERS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return { users: [] };
    }
};

const readHistory = () => {
    try {
        const data = fs.readFileSync(HISTORY_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return { history: [] };
    }
};

const readSettings = () => {
    try {
        const data = fs.readFileSync(SETTINGS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return { themes: {}, settings: {} };
    }
};

// Escrever dados
const writeUsers = (data) => {
    fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
};

const writeHistory = (data) => {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(data, null, 2));
};

const writeSettings = (data) => {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(data, null, 2));
};

// Funções de usuário
const findUserByEmail = (email) => {
    const { users } = readUsers();
    return users.find(user => user.email === email);
};

const findUserById = (id) => {
    const { users } = readUsers();
    return users.find(user => user.id === id);
};

const createUser = (userData) => {
    const data = readUsers();
    const newUser = {
        id: Date.now().toString(),
        ...userData,
        createdAt: new Date().toISOString(),
        isActive: true,
        plan: 'free',
        settings: {
            theme: 'default',
            autoDownload: false,
            notifications: true,
            language: 'pt-BR'
        }
    };
    
    data.users.push(newUser);
    writeUsers(data);
    return newUser;
};

const updateUser = (userId, updates) => {
    const data = readUsers();
    const userIndex = data.users.findIndex(user => user.id === userId);
    
    if (userIndex !== -1) {
        data.users[userIndex] = { ...data.users[userIndex], ...updates };
        writeUsers(data);
        return data.users[userIndex];
    }
    
    return null;
};

// Funções de histórico
const addToHistory = (userId, downloadData) => {
    const data = readHistory();
    const historyItem = {
        id: Date.now().toString(),
        userId,
        ...downloadData,
        timestamp: new Date().toISOString()
    };
    
    data.history.push(historyItem);
    
    // Manter apenas últimos 1000 itens
    if (data.history.length > 1000) {
        data.history = data.history.slice(-1000);
    }
    
    writeHistory(data);
    return historyItem;
};

const getUserHistory = (userId, limit = 50) => {
    const data = readHistory();
    return data.history
        .filter(item => item.userId === userId)
        .slice(-limit)
        .reverse();
};

// Funções de configurações
const getUserSettings = (userId) => {
    const data = readSettings();
    return data.settings[userId] || {
        theme: 'default',
        autoDownload: false,
        notifications: true,
        language: 'pt-BR',
        downloadPath: 'downloads',
        concurrentDownloads: 1,
        videoQuality: '720p',
        audioQuality: '128kbps'
    };
};

const updateUserSettings = (userId, settings) => {
    const data = readSettings();
    data.settings[userId] = { ...getUserSettings(userId), ...settings };
    writeSettings(data);
    return data.settings[userId];
};

const getThemes = () => {
    const data = readSettings();
    return data.themes;
};

const saveTheme = (themeName, themeData) => {
    const data = readSettings();
    data.themes[themeName] = themeData;
    writeSettings(data);
    return themeData;
};

module.exports = {
    findUserByEmail,
    findUserById,
    createUser,
    updateUser,
    addToHistory,
    getUserHistory,
    getUserSettings,
    updateUserSettings,
    getThemes,
    saveTheme
};