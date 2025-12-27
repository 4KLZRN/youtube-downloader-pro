const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const util = require('util');
const { v4: uuidv4 } = require('uuid');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Promisify exec
const execPromise = util.promisify(exec);

// ==================== CONFIGURAÇÃO MIDDLEWARE ====================
app.use(cors({
    origin: true,
    credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// IMPORTANTE: Serve arquivos estáticos da pasta 'public' primeiro
app.use(express.static('public'));

// ==================== CONFIGURAÇÃO DO BANCO DE DADOS ====================
const DB_PATH = path.join(__dirname, 'data');
const USERS_FILE = path.join(DB_PATH, 'users.json');
const HISTORY_FILE = path.join(DB_PATH, 'history.json');
const SETTINGS_FILE = path.join(DB_PATH, 'settings.json');
const THEMES_FILE = path.join(__dirname, 'themes.json');
const QUEUE_FILE = path.join(DB_PATH, 'queue.json');

// Criar pasta de dados se não existir
if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(DB_PATH, { recursive: true });
}

// Inicializar arquivos
const initFiles = () => {
    const defaultFiles = [
        { file: USERS_FILE, content: { users: [], sessions: [] } },
        { file: HISTORY_FILE, content: { history: [] } },
        { file: SETTINGS_FILE, content: { userSettings: {}, appSettings: {} } },
        { file: QUEUE_FILE, content: { queue: [], processing: [] } }
    ];
    
    defaultFiles.forEach(({ file, content }) => {
        if (!fs.existsSync(file)) {
            fs.writeFileSync(file, JSON.stringify(content, null, 2));
        }
    });
    
    // Copiar temas se não existir
    if (!fs.existsSync(THEMES_FILE)) {
        const defaultThemes = {
            themes: {
                default: {
                    name: "Default",
                    colors: {
                        primary: "#FF0000",
                        primaryDark: "#CC0000",
                        secondary: "#282828",
                        background: "#f5f7fa",
                        surface: "#FFFFFF",
                        text: "#0F0F0F",
                        textSecondary: "#909090",
                        success: "#28a745",
                        warning: "#ffc107",
                        danger: "#dc3545",
                        info: "#17a2b8"
                    }
                },
                dark: {
                    name: "Dark Mode",
                    colors: {
                        primary: "#FF3333",
                        primaryDark: "#CC0000",
                        secondary: "#1a1a1a",
                        background: "#0a0a0a",
                        surface: "#1a1a1a",
                        text: "#FFFFFF",
                        textSecondary: "#aaaaaa",
                        success: "#20c997",
                        warning: "#ffc107",
                        danger: "#dc3545",
                        info: "#0dcaf0"
                    }
                },
                blue: {
                    name: "Ocean Blue",
                    colors: {
                        primary: "#2196F3",
                        primaryDark: "#1976D2",
                        secondary: "#1565C0",
                        background: "#E3F2FD",
                        surface: "#FFFFFF",
                        text: "#0D47A1",
                        textSecondary: "#5C6BC0",
                        success: "#4CAF50",
                        warning: "#FF9800",
                        danger: "#F44336",
                        info: "#00BCD4"
                    }
                },
                amoled: {
                    name: "True Black",
                    colors: {
                        primary: "#00FF00",
                        primaryDark: "#00CC00",
                        secondary: "#000000",
                        background: "#000000",
                        surface: "#111111",
                        text: "#FFFFFF",
                        textSecondary: "#888888",
                        success: "#00FF88",
                        warning: "#FFFF00",
                        danger: "#FF4444",
                        info: "#00FFFF"
                    }
                }
            }
        };
        fs.writeFileSync(THEMES_FILE, JSON.stringify(defaultThemes, null, 2));
    }
};

initFiles();

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'yt-downloader-pro-secret-key-2025';
const JWT_EXPIRES_IN = '30d';

// ==================== FUNÇÕES DO BANCO DE DADOS ====================
const readJSON = (file) => {
    try {
        const data = fs.readFileSync(file, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return {};
    }
};

const writeJSON = (file, data) => {
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
};

// Usuários
const findUserByEmail = (email) => {
    const { users } = readJSON(USERS_FILE);
    return users.find(user => user.email === email);
};

const findUserById = (id) => {
    const { users } = readJSON(USERS_FILE);
    return users.find(user => user.id === id);
};

const createUser = (userData) => {
    const data = readJSON(USERS_FILE);
    const newUser = {
        id: uuidv4(),
        ...userData,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString(),
        isActive: true,
        plan: 'free',
        downloadCount: 0,
        settings: {
            theme: 'default',
            autoDownload: false,
            notifications: true,
            language: 'pt-BR',
            downloadPath: 'downloads',
            concurrentDownloads: 3,
            defaultQuality: '720p',
            defaultFormat: 'video',
            enableSounds: true,
            enableAnimations: true,
            darkMode: 'auto'
        }
    };
    
    data.users.push(newUser);
    writeJSON(USERS_FILE, data);
    return newUser;
};

const updateUser = (userId, updates) => {
    const data = readJSON(USERS_FILE);
    const userIndex = data.users.findIndex(user => user.id === userId);
    
    if (userIndex !== -1) {
        data.users[userIndex] = { ...data.users[userIndex], ...updates };
        writeJSON(USERS_FILE, data);
        return data.users[userIndex];
    }
    
    return null;
};

// Histórico
const addToHistory = (userId, downloadData) => {
    const data = readJSON(HISTORY_FILE);
    const historyItem = {
        id: uuidv4(),
        userId,
        ...downloadData,
        timestamp: new Date().toISOString()
    };
    
    data.history.push(historyItem);
    writeJSON(HISTORY_FILE, data);
    return historyItem;
};

const getUserHistory = (userId, limit = 50) => {
    const data = readJSON(HISTORY_FILE);
    return data.history
        .filter(item => item.userId === userId)
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        .slice(0, limit);
};

// Configurações
const getUserSettings = (userId) => {
    const data = readJSON(SETTINGS_FILE);
    return data.userSettings[userId] || {
        theme: 'default',
        autoDownload: false,
        notifications: true,
        language: 'pt-BR',
        downloadPath: 'downloads',
        concurrentDownloads: 3,
        defaultQuality: '720p',
        defaultFormat: 'video',
        enableSounds: true,
        enableAnimations: true,
        darkMode: 'auto'
    };
};

const updateUserSettings = (userId, settings) => {
    const data = readJSON(SETTINGS_FILE);
    data.userSettings[userId] = { ...getUserSettings(userId), ...settings };
    writeJSON(SETTINGS_FILE, data);
    return data.userSettings[userId];
};

// Temas
const getThemes = () => {
    const data = readJSON(THEMES_FILE);
    return data.themes || {};
};

const saveTheme = (themeName, themeData) => {
    const data = readJSON(THEMES_FILE);
    data.themes[themeName] = themeData;
    writeJSON(THEMES_FILE, data);
    return themeData;
};

// Fila de downloads
const addToQueue = (downloadItem) => {
    const data = readJSON(QUEUE_FILE);
    data.queue.push({
        id: uuidv4(),
        ...downloadItem,
        status: 'queued',
        addedAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
        progress: 0
    });
    writeJSON(QUEUE_FILE, data);
    return data.queue[data.queue.length - 1];
};

const getQueue = (userId = null) => {
    const data = readJSON(QUEUE_FILE);
    if (userId) {
        return data.queue.filter(item => item.userId === userId);
    }
    return data.queue;
};

const updateQueueItem = (itemId, updates) => {
    const data = readJSON(QUEUE_FILE);
    const itemIndex = data.queue.findIndex(item => item.id === itemId);
    
    if (itemIndex !== -1) {
        data.queue[itemIndex] = { ...data.queue[itemIndex], ...updates };
        writeJSON(QUEUE_FILE, data);
        return data.queue[itemIndex];
    }
    
    return null;
};

// ==================== AUTENTICAÇÃO ====================
const hashPassword = (password) => {
    return crypto.createHash('sha256').update(password).digest('hex');
};

const generateToken = (userId) => {
    return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

const verifyToken = (token) => {
    try {
        return jwt.verify(token, JWT_SECRET);
    } catch (error) {
        return null;
    }
};

// Middleware de autenticação
const authenticate = (req, res, next) => {
    const token = req.headers.authorization?.replace('Bearer ', '') || 
                  req.cookies?.token || 
                  req.query?.token;
    
    if (!token) {
        return res.status(401).json({ error: 'Não autenticado' });
    }
    
    const decoded = verifyToken(token);
    if (!decoded) {
        return res.status(401).json({ error: 'Token inválido' });
    }
    
    const user = findUserById(decoded.userId);
    if (!user) {
        return res.status(401).json({ error: 'Usuário não encontrado' });
    }
    
    req.user = {
        id: user.id,
        email: user.email,
        username: user.username,
        avatar: user.avatar,
        plan: user.plan,
        settings: user.settings,
        downloadCount: user.downloadCount || 0
    };
    req.userId = user.id;
    
    next();
};

// Middleware opcional
const optionalAuthenticate = (req, res, next) => {
    const token = req.headers.authorization?.replace('Bearer ', '') || 
                  req.cookies?.token || 
                  req.query?.token;
    
    if (token) {
        const decoded = verifyToken(token);
        if (decoded) {
            const user = findUserById(decoded.userId);
            if (user) {
                req.user = {
                    id: user.id,
                    email: user.email,
                    username: user.username,
                    avatar: user.avatar,
                    plan: user.plan,
                    settings: user.settings
                };
                req.userId = user.id;
            }
        }
    }
    
    next();
};

// ==================== DOWNLOADS ====================
const downloads = new Map();
const DOWNLOAD_DIR = path.join(__dirname, 'downloads');

if (!fs.existsSync(DOWNLOAD_DIR)) {
    fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
}

// Limpar arquivos antigos (30 minutos)
setInterval(() => {
    const now = Date.now();
    const maxAge = 30 * 60 * 1000;
    
    for (const [id, data] of downloads.entries()) {
        if (now - data.timestamp > maxAge) {
            if (fs.existsSync(data.filePath)) {
                fs.unlinkSync(data.filePath);
            }
            downloads.delete(id);
        }
    }
    
    fs.readdir(DOWNLOAD_DIR, (err, files) => {
        if (err) return;
        
        files.forEach(file => {
            const filePath = path.join(DOWNLOAD_DIR, file);
            fs.stat(filePath, (err, stats) => {
                if (!err && now - stats.mtimeMs > maxAge) {
                    fs.unlinkSync(filePath);
                }
            });
        });
    });
}, 5 * 60 * 1000);

// Verificar yt-dlp
async function checkYtDlp() {
    const ytdlpPath = path.join(__dirname, 'yt-dlp.exe');
    if (!fs.existsSync(ytdlpPath)) {
        console.log('❌ yt-dlp.exe não encontrado');
        return false;
    }
    
    try {
        const { stdout } = await execPromise(`"${ytdlpPath}" --version`);
        console.log(`✅ yt-dlp versão: ${stdout.trim()}`);
        return true;
    } catch (error) {
        console.log('❌ yt-dlp com problemas:', error.message);
        return false;
    }
}

// ==================== ROTAS DO SITE ====================
// 🟢 ROTA: Página principal (já servida pelo express.static)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 🟢 ROTA: Páginas protegidas (precisam de autenticação)
app.get('/dashboard.html', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/settings.html', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'settings.html'));
});

// ==================== API ====================
// 🟢 ROTA: Registrar usuário
app.post('/api/register', async (req, res) => {
    try {
        const { email, password, username } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ error: 'Email e senha são obrigatórios' });
        }
        
        if (password.length < 6) {
            return res.status(400).json({ error: 'Senha deve ter pelo menos 6 caracteres' });
        }
        
        const existingUser = findUserByEmail(email);
        if (existingUser) {
            return res.status(400).json({ error: 'Email já cadastrado' });
        }
        
        const user = createUser({
            email,
            password: hashPassword(password),
            username: username || email.split('@')[0],
            avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(username || email)}&background=random&color=fff`
        });
        
        const token = generateToken(user.id);
        
        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 30 * 24 * 60 * 60 * 1000
        });
        
        res.json({
            success: true,
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                avatar: user.avatar,
                plan: user.plan,
                settings: user.settings
            },
            token
        });
        
    } catch (error) {
        console.error('Erro no registro:', error);
        res.status(500).json({ error: 'Erro ao registrar usuário' });
    }
});

// 🟢 ROTA: Login
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ error: 'Email e senha são obrigatórios' });
        }
        
        const user = findUserByEmail(email);
        if (!user) {
            return res.status(401).json({ error: 'Usuário não encontrado' });
        }
        
        if (user.password !== hashPassword(password)) {
            return res.status(401).json({ error: 'Senha incorreta' });
        }
        
        updateUser(user.id, { lastLogin: new Date().toISOString() });
        
        const token = generateToken(user.id);
        
        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 30 * 24 * 60 * 60 * 1000
        });
        
        res.json({
            success: true,
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                avatar: user.avatar,
                plan: user.plan,
                settings: user.settings,
                downloadCount: user.downloadCount || 0
            },
            token
        });
        
    } catch (error) {
        console.error('Erro no login:', error);
        res.status(500).json({ error: 'Erro ao fazer login' });
    }
});

// 🟢 ROTA: Dashboard protegida
app.get('/dashboard.html', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// 🟢 ROTA: Login e Register (só para visitantes)
app.get('/login.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

// 🟢 ROTA: Logout
app.post('/api/logout', (req, res) => {
    res.clearCookie('token');
    res.json({ success: true, message: 'Logout realizado' });
});

// 🟢 ROTA: Verificar autenticação
app.get('/api/verify', optionalAuthenticate, (req, res) => {
    if (req.user) {
        res.json({
            authenticated: true,
            user: req.user
        });
    } else {
        res.json({
            authenticated: false
        });
    }
});

// 🟢 ROTA: Analisar vídeo
app.post('/api/analyze', optionalAuthenticate, async (req, res) => {
    try {
        const { url } = req.body;
        
        if (!url) {
            return res.status(400).json({ error: 'URL é necessária' });
        }
        
        const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([^&\n?#]+)/);
        const vid = match ? match[1] : null;
        
        if (!vid) {
            return res.status(400).json({ error: 'URL inválida do YouTube' });
        }
        
        const videoUrl = `https://www.youtube.com/watch?v=${vid}`;
        const ytdlpPath = path.join(__dirname, 'yt-dlp.exe');
        
        const ytdlpAvailable = await checkYtDlp();
        
        if (ytdlpAvailable) {
            try {
                const command = `"${ytdlpPath}" --dump-json --no-warnings "${videoUrl}"`;
                const { stdout } = await execPromise(command, { timeout: 30000 });
                const videoData = JSON.parse(stdout);
                
                const videoInfo = {
                    id: videoData.id,
                    title: videoData.title,
                    author: videoData.uploader,
                    thumbnail: videoData.thumbnail,
                    duration: videoData.duration,
                    views: videoData.view_count,
                    uploadDate: videoData.upload_date,
                    description: videoData.description ? videoData.description.substring(0, 500) : '',
                    isLive: videoData.is_live || false
                };
                
                const formats = [];
                const audioFormats = [];
                const videoFormats = [];
                
                if (videoData.formats) {
                    videoData.formats.forEach(format => {
                        const formatInfo = {
                            itag: format.format_id,
                            quality: format.resolution || format.format_note,
                            qualityLabel: format.resolution || format.format_note,
                            container: format.ext,
                            size: format.filesize ? `${Math.round(format.filesize / (1024 * 1024))} MB` : null,
                            hasAudio: format.acodec !== 'none',
                            hasVideo: format.vcodec !== 'none',
                            vcodec: format.vcodec,
                            acodec: format.acodec,
                            fps: format.fps,
                            bitrate: format.tbr
                        };
                        
                        if (formatInfo.hasVideo && formatInfo.hasAudio) {
                            videoFormats.push({ ...formatInfo, type: 'video' });
                        } else if (formatInfo.hasVideo) {
                            videoFormats.push({ ...formatInfo, type: 'video-only' });
                        } else if (formatInfo.hasAudio) {
                            audioFormats.push({ ...formatInfo, type: 'audio' });
                        }
                    });
                }
                
                videoFormats.sort((a, b) => {
                    const aHeight = parseInt(a.quality) || 0;
                    const bHeight = parseInt(b.quality) || 0;
                    return bHeight - aHeight;
                });
                
                audioFormats.sort((a, b) => {
                    const aBitrate = parseInt(a.bitrate) || 0;
                    const bBitrate = parseInt(b.bitrate) || 0;
                    return bBitrate - aBitrate;
                });
                
                const allFormats = [...videoFormats.slice(0, 10), ...audioFormats.slice(0, 5)];
                
                res.json({
                    success: true,
                    videoInfo,
                    formats: allFormats,
                    hasYtDlp: true
                });
                
                return;
                
            } catch (execError) {
                console.error('Erro no yt-dlp:', execError.message);
            }
        }
        
        // Fallback
        const videoInfo = {
            id: vid,
            title: `YouTube Video (${vid})`,
            author: 'YouTube Creator',
            thumbnail: `https://img.youtube.com/vi/${vid}/maxresdefault.jpg`,
            thumbnail_small: `https://img.youtube.com/vi/${vid}/hqdefault.jpg`,
            duration: 180,
            views: Math.floor(Math.random() * 1000000) + 1000,
            uploadDate: new Date().toISOString().split('T')[0],
            description: 'Vídeo do YouTube',
            isLive: false
        };
        
        const formats = [
            {
                type: 'video',
                itag: '22',
                quality: '720p',
                qualityLabel: '720p HD',
                container: 'mp4',
                size: '~100-200 MB',
                hasAudio: true,
                hasVideo: true
            },
            {
                type: 'video',
                itag: '18',
                quality: '360p',
                qualityLabel: '360p',
                container: 'mp4',
                size: '~50-100 MB',
                hasAudio: true,
                hasVideo: true
            },
            {
                type: 'audio',
                itag: '140',
                quality: '128kbps',
                container: 'm4a',
                bitrate: '128 kbps',
                size: '~5-10 MB'
            }
        ];
        
        res.json({
            success: true,
            videoInfo,
            formats,
            hasYtDlp: false,
            note: 'Modo simulado ativado'
        });
        
    } catch (error) {
        console.error('Erro na análise:', error);
        res.status(500).json({ 
            error: 'Erro ao analisar vídeo',
            details: error.message 
        });
    }
});

// 🟢 ROTA: Iniciar download
app.post('/api/download', optionalAuthenticate, async (req, res) => {
    try {
        const { videoId, format, quality, itag, url } = req.body;
        
        if ((!videoId && !url) || !format) {
            return res.status(400).json({ error: 'Parâmetros inválidos' });
        }
        
        let vid = videoId;
        if (!vid && url) {
            const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/shorts\/)([^&\n?#]+)/);
            vid = match ? match[1] : null;
        }
        
        if (!vid) {
            return res.status(400).json({ error: 'ID do vídeo inválido' });
        }
        
        const videoUrl = `https://www.youtube.com/watch?v=${vid}`;
        const downloadId = uuidv4();
        const safeTitle = `video_${vid}`;
        const extension = format === 'video' ? 'mp4' : 'mp3';
        const filename = `${safeTitle}_${quality || 'best'}_${Date.now()}.${extension}`;
        const filePath = path.join(DOWNLOAD_DIR, filename);
        
        const downloadData = {
            userId: req.userId || 'anonymous',
            videoId: vid,
            format,
            quality,
            itag,
            filename,
            filePath,
            timestamp: Date.now(),
            status: 'processing',
            progress: 0,
            estimatedSize: format === 'video' ? '100-200 MB' : '5-10 MB'
        };
        
        downloads.set(downloadId, downloadData);
        
        if (req.userId) {
            addToHistory(req.userId, {
                videoId: vid,
                format,
                quality,
                filename,
                status: 'started'
            });
            
            const user = findUserById(req.userId);
            if (user) {
                updateUser(req.userId, { 
                    downloadCount: (user.downloadCount || 0) + 1 
                });
            }
        }
        
        // Iniciar download em segundo plano
        startDownload(downloadId, videoUrl, format, quality, itag, filePath);
        
        res.json({
            success: true,
            downloadId,
            progressUrl: `/api/progress/${downloadId}`,
            filename,
            estimatedTime: format === 'video' ? '2-5 minutos' : '1-2 minutos'
        });
        
    } catch (error) {
        console.error('Erro ao iniciar download:', error);
        res.status(500).json({ error: 'Erro ao iniciar download: ' + error.message });
    }
});

// 🟢 ROTA: Verificar progresso
app.get('/api/progress/:id', (req, res) => {
    const { id } = req.params;
    const download = downloads.get(id);
    
    if (!download) {
        return res.status(404).json({ error: 'Download não encontrado' });
    }
    
    res.json({
        id,
        status: download.status,
        progress: download.progress || 0,
        filename: download.filename,
        estimatedSize: download.estimatedSize
    });
});

// 🟢 ROTA: Download do arquivo
app.get('/api/download-file/:id', (req, res) => {
    const { id } = req.params;
    const download = downloads.get(id);
    
    if (!download || !fs.existsSync(download.filePath)) {
        return res.status(404).send('Arquivo não encontrado ou expirado');
    }
    
    download.timestamp = Date.now();
    
    const contentType = download.format === 'video' ? 'video/mp4' : 'audio/mpeg';
    res.setHeader('Content-Disposition', `attachment; filename="${download.filename}"`);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-cache');
    
    const fileStream = fs.createReadStream(download.filePath);
    fileStream.pipe(res);
    
    if (download.userId && download.userId !== 'anonymous') {
        addToHistory(download.userId, {
            videoId: download.videoId,
            format: download.format,
            quality: download.quality,
            filename: download.filename,
            status: 'completed'
        });
    }
});

// 🟢 ROTA: Histórico de downloads
app.get('/api/history', authenticate, (req, res) => {
    try {
        const history = getUserHistory(req.userId, 100);
        res.json({
            success: true,
            history,
            total: history.length
        });
    } catch (error) {
        console.error('Erro ao obter histórico:', error);
        res.status(500).json({ error: 'Erro ao obter histórico' });
    }
});

// 🟢 ROTA: Limpar histórico
app.delete('/api/history', authenticate, (req, res) => {
    try {
        const data = readJSON(HISTORY_FILE);
        data.history = data.history.filter(item => item.userId !== req.userId);
        writeJSON(HISTORY_FILE, data);
        
        res.json({ success: true, message: 'Histórico limpo' });
    } catch (error) {
        console.error('Erro ao limpar histórico:', error);
        res.status(500).json({ error: 'Erro ao limpar histórico' });
    }
});

// 🟢 ROTA: Obter configurações
app.get('/api/settings', authenticate, (req, res) => {
    try {
        const settings = getUserSettings(req.userId);
        const themes = getThemes();
        
        res.json({
            success: true,
            settings,
            themes,
            user: req.user
        });
    } catch (error) {
        console.error('Erro ao obter configurações:', error);
        res.status(500).json({ error: 'Erro ao obter configurações' });
    }
});

// 🟢 ROTA: Atualizar configurações
app.post('/api/settings', authenticate, async (req, res) => {
    try {
        const settings = req.body.settings;
        
        if (!settings) {
            return res.status(400).json({ error: 'Configurações são obrigatórias' });
        }
        
        const updatedSettings = updateUserSettings(req.userId, settings);
        
        if (settings.theme) {
            updateUser(req.userId, { 
                settings: { ...getUserSettings(req.userId), theme: settings.theme }
            });
        }
        
        res.json({
            success: true,
            settings: updatedSettings,
            message: 'Configurações atualizadas'
        });
        
    } catch (error) {
        console.error('Erro ao atualizar configurações:', error);
        res.status(500).json({ error: 'Erro ao atualizar configurações' });
    }
});

// ==================== FUNÇÃO DE DOWNLOAD ====================
async function startDownload(id, videoUrl, format, quality, itag, outputPath) {
    try {
        const download = downloads.get(id);
        if (!download) return;
        
        download.status = 'downloading';
        download.progress = 5;
        
        const ytdlpPath = path.join(__dirname, 'yt-dlp.exe');
        
        let ytdlpAvailable = false;
        try {
            await execPromise(`"${ytdlpPath}" --version`);
            ytdlpAvailable = true;
        } catch (error) {
            console.log('yt-dlp não disponível, usando simulação');
        }
        
        if (ytdlpAvailable) {
            let command;
            
            if (format === 'video') {
                if (quality && quality.includes('p')) {
                    const height = quality.replace('p', '');
                    command = `"${ytdlpPath}" -f "bestvideo[height<=${height}]+bestaudio/best[height<=${height}]" --merge-output-format mp4 --no-part -o "${outputPath}" "${videoUrl}"`;
                } else if (itag) {
                    command = `"${ytdlpPath}" -f ${itag} -o "${outputPath}" "${videoUrl}"`;
                } else {
                    command = `"${ytdlpPath}" -f "best[height<=1080]" --merge-output-format mp4 -o "${outputPath}" "${videoUrl}"`;
                }
            } else {
                command = `"${ytdlpPath}" -f "bestaudio" -x --audio-format mp3 --audio-quality 0 -o "${outputPath}" "${videoUrl}"`;
            }
            
            console.log(`Executando download: ${command.substring(0, 100)}...`);
            
            const child = exec(command, (error, stdout, stderr) => {
                if (error) {
                    console.error(`Erro no download: ${error.message}`);
                    download.status = 'error';
                    download.error = error.message;
                    return;
                }
                
                download.status = 'completed';
                download.progress = 100;
                console.log(`Download completo: ${outputPath}`);
            });
            
            let progress = 5;
            const progressInterval = setInterval(() => {
                if (progress < 95) {
                    progress += Math.random() * 10;
                    download.progress = Math.min(progress, 95);
                }
                
                if (download.status === 'completed' || download.status === 'error') {
                    clearInterval(progressInterval);
                    download.progress = 100;
                }
            }, 2000);
            
            setTimeout(() => {
                if (download.status === 'downloading') {
                    child.kill();
                    download.status = 'timeout';
                    clearInterval(progressInterval);
                    console.log(`Download timeout: ${id}`);
                }
            }, 15 * 60 * 1000);
            
        } else {
            console.log(`Simulando download: ${videoUrl}`);
            
            let progress = 5;
            const simInterval = setInterval(() => {
                if (progress < 100) {
                    progress += Math.random() * 15;
                    download.progress = Math.min(progress, 100);
                }
                
                if (progress >= 100) {
                    clearInterval(simInterval);
                    download.status = 'completed';
                    
                    const exampleContent = `Este é um arquivo de exemplo.\nVídeo: ${videoUrl}\nFormato: ${format}\nQualidade: ${quality || 'best'}\n\nEm produção, este seria o vídeo real.`;
                    fs.writeFileSync(outputPath, exampleContent);
                    
                    console.log(`Simulação completa: ${outputPath}`);
                }
            }, 1000);
        }
        
    } catch (error) {
        console.error('Erro no processamento:', error);
        const download = downloads.get(id);
        if (download) {
            download.status = 'error';
            download.error = error.message;
        }
    }
}

// ==================== INICIAR SERVIDOR ====================
app.listen(PORT, async () => {
    console.log(`===============================================`);
    console.log(`🚀 YT DOWNLOADER PRO - SERVIDOR INICIADO`);
    console.log(`📡 Porta: ${PORT}`);
    console.log(`🌐 URL: http://localhost:${PORT}`);
    console.log(`📁 Diretório: ${__dirname}`);
    console.log(`===============================================`);
    
    console.log('🔍 Verificando dependências...');
    const ytdlpAvailable = await checkYtDlp();
    
    if (ytdlpAvailable) {
        console.log('✅ Tudo pronto para downloads reais!');
    } else {
        console.log('⚠️  yt-dlp não encontrado ou com problemas');
        console.log('💡 O site funcionará em modo de demonstração');
        console.log('💡 Para downloads reais, coloque yt-dlp.exe na pasta');
    }
    
    console.log('===============================================');
    console.log('🎯 Features implementadas:');
    console.log('   ✅ Sistema de usuários completo');
    console.log('   ✅ Download de vídeos e áudio');
    console.log('   ✅ Interface moderna');
    console.log('   ✅ Temas personalizáveis');
    console.log('   ✅ Histórico de downloads');
    console.log('===============================================');
});

// Rota para qualquer outra coisa (404)
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
});