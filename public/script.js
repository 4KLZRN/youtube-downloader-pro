// ==================== CONFIGURAÇÃO ====================
const API_BASE = '/api';
let currentVideoId = null;
let currentDownloadId = null;
let selectedFormat = 'video';
let selectedQuality = '720p';
let currentVideoInfo = null;

// ==================== ELEMENTOS DOM ====================
const elements = {
    urlInput: document.getElementById('youtube-url'),
    analyzeBtn: document.getElementById('analyze-btn'),
    videoInfoSection: document.getElementById('video-info-section'),
    videoTitle: document.getElementById('video-title'),
    videoAuthor: document.getElementById('video-author'),
    videoViews: document.getElementById('video-views'),
    videoDate: document.getElementById('video-date'),
    videoThumb: document.getElementById('video-thumb'),
    videoDescription: document.getElementById('video-description'),
    videoDuration: document.getElementById('video-duration'),
    downloadBtn: document.getElementById('download-btn'),
    progressContainer: document.getElementById('progress-container'),
    progressText: document.getElementById('progress-text'),
    progressPercentage: document.getElementById('progress-percentage'),
    progressFill: document.getElementById('progress-fill'),
    downloadReady: document.getElementById('download-ready'),
    downloadLink: document.getElementById('download-link'),
    downloadInfo: document.getElementById('download-info'),
    newDownloadBtn: document.getElementById('new-download'),
    loadingModal: document.getElementById('loading-modal'),
    modalMessage: document.getElementById('modal-message'),
    videoQualityGrid: document.getElementById('video-quality-grid'),
    audioQualityGrid: document.getElementById('audio-quality-grid'),
    videoQualitySection: document.getElementById('video-quality'),
    audioQualitySection: document.getElementById('audio-quality'),
    urlValidation: document.getElementById('url-validation')
};

// ==================== EVENT LISTENERS ====================
document.addEventListener('DOMContentLoaded', () => {
    // Análise de URL
    elements.analyzeBtn.addEventListener('click', analyzeVideo);
    elements.urlInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') analyzeVideo();
    });
    
    // Formato (Vídeo/Audio)
    document.querySelectorAll('.format-option').forEach(option => {
        option.addEventListener('click', function() {
            // Remover active de todos
            document.querySelectorAll('.format-option').forEach(opt => {
                opt.classList.remove('active');
            });
            
            // Adicionar active no clicado
            this.classList.add('active');
            selectedFormat = this.dataset.format;
            
            // Mostrar seção de qualidade correta
            if (selectedFormat === 'video') {
                elements.videoQualitySection.classList.add('active');
                elements.audioQualitySection.classList.remove('active');
                selectedQuality = '720p';
            } else {
                elements.videoQualitySection.classList.remove('active');
                elements.audioQualitySection.classList.add('active');
                selectedQuality = '128kbps';
            }
            
            // Atualizar botão de download
            if (currentVideoId) {
                updateDownloadButton();
            }
        });
    });
    
    // Download
    elements.downloadBtn.addEventListener('click', startDownload);
    elements.newDownloadBtn.addEventListener('click', resetDownload);
    
    // Validação de URL em tempo real
    elements.urlInput.addEventListener('input', validateUrl);
});

// ==================== FUNÇÕES PRINCIPAIS ====================

// Validar URL em tempo real
function validateUrl() {
    const url = elements.urlInput.value.trim();
    elements.urlValidation.innerHTML = '';
    
    if (!url) return;
    
    const patterns = [
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/shorts\/)([^&\n?#]+)/,
        /youtube\.com\/playlist\?list=([^&\n?#]+)/,
        /youtube\.com\/live\/([^&\n?#]+)/
    ];
    
    const isValid = patterns.some(pattern => pattern.test(url));
    
    if (!isValid) {
        elements.urlValidation.innerHTML = `
            <div class="validation-error">
                <i class="fas fa-exclamation-circle"></i>
                URL do YouTube inválida
            </div>
        `;
        elements.analyzeBtn.disabled = true;
    } else {
        elements.urlValidation.innerHTML = `
            <div class="validation-success">
                <i class="fas fa-check-circle"></i>
                URL válida do YouTube
            </div>
        `;
        elements.analyzeBtn.disabled = false;
    }
}

// Analisar vídeo
async function analyzeVideo() {
    const url = elements.urlInput.value.trim();
    
    if (!url) {
        showError('Por favor, cole um link do YouTube');
        return;
    }
    
    try {
        // Mostrar loading
        showLoading('Analisando vídeo...');
        
        // Extrair ID do vídeo
        const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([^&\n?#]+)/);
        
        if (!match) {
            throw new Error('URL do YouTube inválida');
        }
        
        currentVideoId = match[1];
        
        // Fazer requisição para a API
        const response = await fetch(`${API_BASE}/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Erro ao analisar vídeo');
        }
        
        // Salvar informações do vídeo
        currentVideoInfo = data.videoInfo;
        
        // Atualizar interface
        updateVideoInfo(data.videoInfo);
        updateQualityOptions(data.formats || []);
        
        // Mostrar seção de informações
        elements.videoInfoSection.classList.remove('hidden');
        
        // Atualizar botão de download
        updateDownloadButton();
        
        // Rolar para as opções
        elements.videoInfoSection.scrollIntoView({ behavior: 'smooth' });
        
        showSuccess('Vídeo analisado com sucesso!');
        
    } catch (error) {
        console.error('Erro:', error);
        showError(`Erro: ${error.message}`);
    } finally {
        hideLoading();
    }
}

// Atualizar informações do vídeo
function updateVideoInfo(videoInfo) {
    elements.videoTitle.textContent = videoInfo.title;
    elements.videoAuthor.textContent = videoInfo.author;
    elements.videoViews.textContent = formatNumber(videoInfo.views) + ' visualizações';
    elements.videoDate.textContent = formatDate(videoInfo.uploadDate);
    elements.videoThumb.src = videoInfo.thumbnail || `https://img.youtube.com/vi/${videoInfo.id}/maxresdefault.jpg`;
    elements.videoThumb.alt = videoInfo.title;
    
    // Descrição (limitada)
    const maxDescLength = 300;
    let description = videoInfo.description || 'Sem descrição disponível';
    if (description.length > maxDescLength) {
        description = description.substring(0, maxDescLength) + '...';
    }
    elements.videoDescription.textContent = description;
    
    // Duração
    if (videoInfo.duration) {
        elements.videoDuration.textContent = formatDuration(videoInfo.duration);
        elements.videoDuration.style.display = 'block';
    } else {
        elements.videoDuration.style.display = 'none';
    }
}

// Atualizar opções de qualidade
function updateQualityOptions(formats) {
    // Limpar grids
    elements.videoQualityGrid.innerHTML = '';
    elements.audioQualityGrid.innerHTML = '';
    
    // Separar formatos de vídeo e áudio
    const videoFormats = formats.filter(f => f.hasVideo);
    const audioFormats = formats.filter(f => !f.hasVideo && f.hasAudio);
    
    // Se não houver formatos da API, usar padrão
    if (videoFormats.length === 0) {
        const defaultVideoQualities = [
            { quality: '1080p', qualityLabel: '1080p Full HD', size: '~150-300 MB', itag: '137' },
            { quality: '720p', qualityLabel: '720p HD', size: '~100-200 MB', itag: '22' },
            { quality: '480p', qualityLabel: '480p', size: '~50-100 MB', itag: '18' },
            { quality: '360p', qualityLabel: '360p', size: '~20-50 MB', itag: '18' }
        ];
        
        defaultVideoQualities.forEach(q => {
            const qualityEl = createQualityElement(q, 'video');
            elements.videoQualityGrid.appendChild(qualityEl);
        });
    } else {
        videoFormats.forEach(format => {
            const qualityEl = createQualityElement(format, 'video');
            elements.videoQualityGrid.appendChild(qualityEl);
        });
    }
    
    // Áudio
    if (audioFormats.length === 0) {
        const defaultAudioQualities = [
            { quality: '320kbps', qualityLabel: '320kbps Alta', size: '~10-20 MB', itag: '140' },
            { quality: '256kbps', qualityLabel: '256kbps Média', size: '~8-15 MB', itag: '139' },
            { quality: '128kbps', qualityLabel: '128kbps Padrão', size: '~5-10 MB', itag: '140' }
        ];
        
        defaultAudioQualities.forEach(q => {
            const qualityEl = createQualityElement(q, 'audio');
            elements.audioQualityGrid.appendChild(qualityEl);
        });
    } else {
        audioFormats.forEach(format => {
            const qualityEl = createQualityElement(format, 'audio');
            elements.audioQualityGrid.appendChild(qualityEl);
        });
    }
    
    // Selecionar primeira qualidade por padrão
    const firstVideoQuality = elements.videoQualityGrid.querySelector('.quality-item');
    const firstAudioQuality = elements.audioQualityGrid.querySelector('.quality-item');
    
    if (firstVideoQuality) {
        firstVideoQuality.classList.add('selected');
        selectedQuality = firstVideoQuality.dataset.quality || '720p';
    }
    if (firstAudioQuality) {
        firstAudioQuality.classList.add('selected');
    }
}

// Criar elemento de qualidade
function createQualityElement(format, type) {
    const div = document.createElement('div');
    div.className = 'quality-item';
    div.dataset.quality = format.quality || format.qualityLabel;
    div.dataset.itag = format.itag;
    div.dataset.type = type;
    
    const size = format.size || 'Tamanho variável';
    const qualityLabel = format.qualityLabel || format.quality;
    
    div.innerHTML = `
        <div class="quality-check">
            <i class="fas fa-check"></i>
        </div>
        <div class="quality-details">
            <span class="quality-label">${qualityLabel}</span>
            <span class="quality-size">${size}</span>
        </div>
        ${format.container ? `<span class="quality-format">${format.container.toUpperCase()}</span>` : ''}
    `;
    
    div.addEventListener('click', function() {
        // Remover selected de todos do mesmo tipo
        document.querySelectorAll(`.quality-item[data-type="${type}"]`).forEach(item => {
            item.classList.remove('selected');
        });
        
        // Adicionar selected no clicado
        this.classList.add('selected');
        selectedQuality = this.dataset.quality;
        
        // Atualizar botão de download
        updateDownloadButton();
    });
    
    return div;
}

// Atualizar botão de download
function updateDownloadButton() {
    if (currentVideoId) {
        elements.downloadBtn.disabled = false;
        elements.downloadBtn.innerHTML = `
            <i class="fas fa-download"></i> 
            Baixar ${selectedFormat === 'video' ? 'Vídeo' : 'Áudio'} 
            (${selectedQuality})
        `;
    }
}

// Iniciar download
async function startDownload() {
    if (!currentVideoId) {
        showError('Por favor, analise um vídeo primeiro');
        return;
    }
    
    try {
        showLoading('Preparando download...');
        
        // Obter qualidade selecionada
        const selectedQualityEl = document.querySelector(`.quality-item.selected[data-type="${selectedFormat}"]`);
        const itag = selectedQualityEl ? selectedQualityEl.dataset.itag : null;
        
        // Preparar dados para a API
        const downloadData = {
            videoId: currentVideoId,
            format: selectedFormat,
            quality: selectedQuality,
            itag: itag,
            url: elements.urlInput.value.trim()
        };
        
        // Fazer requisição para a API
        const response = await fetch(`${API_BASE}/download`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(downloadData)
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Erro ao iniciar download');
        }
        
        // Salvar ID do download
        currentDownloadId = data.downloadId;
        
        // Mostrar progresso
        elements.downloadBtn.disabled = true;
        elements.progressContainer.classList.remove('hidden');
        elements.downloadReady.classList.add('hidden');
        
        // Iniciar monitoramento de progresso
        monitorDownloadProgress(data.downloadId);
        
        hideLoading();
        
    } catch (error) {
        console.error('Erro:', error);
        showError(`Erro: ${error.message}`);
        hideLoading();
    }
}

// Monitorar progresso do download
async function monitorDownloadProgress(downloadId) {
    let progress = 0;
    let attempts = 0;
    const maxAttempts = 300; // 5 minutos (300 * 1s)
    
    const checkProgress = async () => {
        if (attempts >= maxAttempts) {
            showError('Download expirado. Por favor, tente novamente.');
            resetProgress();
            return;
        }
        
        try {
            const response = await fetch(`${API_BASE}/progress/${downloadId}`);
            const data = await response.json();
            
            if (data.status === 'completed') {
                // Download completo
                progress = 100;
                updateProgress(progress, 'Download completo!');
                
                // Mostrar botão de download
                setTimeout(() => {
                    completeDownload(downloadId, data.filename);
                }, 500);
                
                return;
            }
            
            if (data.status === 'error' || data.status === 'timeout') {
                showError(`Erro no download: ${data.error || 'Tempo esgotado'}`);
                resetProgress();
                return;
            }
            
            // Atualizar progresso
            progress = Math.max(progress, data.progress || 0);
            
            let statusText = 'Processando...';
            if (data.status === 'downloading') {
                statusText = 'Baixando...';
            }
            
            updateProgress(progress, statusText);
            
            // Continuar verificando
            attempts++;
            setTimeout(checkProgress, 1000);
            
        } catch (error) {
            console.error('Erro ao verificar progresso:', error);
            attempts++;
            setTimeout(checkProgress, 1000);
        }
    };
    
    // Iniciar verificação
    checkProgress();
}

// Atualizar barra de progresso
function updateProgress(percentage, text) {
    elements.progressText.textContent = text;
    elements.progressPercentage.textContent = `${Math.round(percentage)}%`;
    elements.progressFill.style.width = `${percentage}%`;
}

// Download completo
function completeDownload(downloadId, filename) {
    elements.progressContainer.classList.add('hidden');
    elements.downloadReady.classList.remove('hidden');
    
    // Configurar link de download
    elements.downloadLink.href = `${API_BASE}/download-file/${downloadId}`;
    elements.downloadInfo.textContent = `Arquivo: ${filename}`;
    
    // Mostrar sucesso
    showSuccess('Download pronto! Clique para baixar o arquivo.');
    
    // Rolar para baixo
    elements.downloadReady.scrollIntoView({ behavior: 'smooth' });
}

// Resetar download
function resetDownload() {
    // Resetar tudo
    currentVideoId = null;
    currentDownloadId = null;
    selectedFormat = 'video';
    selectedQuality = '720p';
    currentVideoInfo = null;
    
    // Resetar UI
    elements.urlInput.value = '';
    elements.videoInfoSection.classList.add('hidden');
    elements.downloadReady.classList.add('hidden');
    elements.progressContainer.classList.add('hidden');
    
    // Resetar botões
    elements.downloadBtn.disabled = true;
    elements.downloadBtn.innerHTML = `<i class="fas fa-download"></i> Preparar Download`;
    
    // Resetar formatos
    document.querySelectorAll('.format-option').forEach((opt, index) => {
        if (index === 0) {
            opt.classList.add('active');
        } else {
            opt.classList.remove('active');
        }
    });
    
    elements.videoQualitySection.classList.add('active');
    elements.audioQualitySection.classList.remove('active');
    
    // Resetar seleção de qualidade
    document.querySelectorAll('.quality-item').forEach(item => {
        item.classList.remove('selected');
    });
    
    // Selecionar primeiro item de vídeo
    const firstVideoQuality = elements.videoQualityGrid.querySelector('.quality-item');
    if (firstVideoQuality) {
        firstVideoQuality.classList.add('selected');
        selectedQuality = firstVideoQuality.dataset.quality;
    }
    
    // Focar no input
    elements.urlInput.focus();
    
    showInfo('Pronto para novo download!');
}

// Resetar progresso
function resetProgress() {
    elements.progressContainer.classList.add('hidden');
    elements.downloadBtn.disabled = false;
    updateProgress(0, 'Processando...');
}

// ==================== FUNÇÕES UTILITÁRIAS ====================

// Formatar número
function formatNumber(num) {
    if (!num) return '0';
    
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
}

// Formatar data
function formatDate(dateStr) {
    if (!dateStr) return 'Data desconhecida';
    
    try {
        // Formato YYYYMMDD
        if (/^\d{8}$/.test(dateStr)) {
            const year = dateStr.substring(0, 4);
            const month = dateStr.substring(4, 6);
            const day = dateStr.substring(6, 8);
            return `${day}/${month}/${year}`;
        }
        
        // Tentar parsear como ISO
        const date = new Date(dateStr);
        return date.toLocaleDateString('pt-BR');
    } catch (e) {
        return dateStr;
    }
}

// Formatar duração
function formatDuration(seconds) {
    if (!seconds) return '';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    } else {
        return `${minutes}:${secs.toString().padStart(2, '0')}`;
    }
}

// Mostrar loading
function showLoading(message) {
    elements.modalMessage.textContent = message;
    elements.loadingModal.classList.remove('hidden');
}

// Esconder loading
function hideLoading() {
    elements.loadingModal.classList.add('hidden');
}

// Mostrar mensagem de sucesso
function showSuccess(message) {
    showToast(message, 'success');
}

// Mostrar mensagem de erro
function showError(message) {
    showToast(message, 'error');
}

// Mostrar mensagem de informação
function showInfo(message) {
    showToast(message, 'info');
}

// Mostrar toast
function showToast(message, type = 'info') {
    // Remover toast anterior
    const existingToast = document.querySelector('.toast');
    if (existingToast) {
        existingToast.remove();
    }
    
    // Criar novo toast
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    const icon = type === 'success' ? 'check-circle' : 
                 type === 'error' ? 'exclamation-circle' : 'info-circle';
    
    toast.innerHTML = `
        <i class="fas fa-${icon}"></i>
        <span>${message}</span>
    `;
    
    document.body.appendChild(toast);
    
    // Mostrar
    setTimeout(() => {
        toast.classList.add('show');
    }, 10);
    
    // Remover após 5 segundos
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            if (toast.parentNode) {
                toast.remove();
            }
        }, 300);
    }, 5000);
}

// ==================== INICIALIZAÇÃO ====================
// Adicionar estilos para toast
const toastStyles = document.createElement('style');
toastStyles.textContent = `
    .toast {
        position: fixed;
        top: 20px;
        right: 20px;
        background: white;
        padding: 15px 20px;
        border-radius: 8px;
        box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        display: flex;
        align-items: center;
        gap: 10px;
        transform: translateX(150%);
        transition: transform 0.3s ease;
        z-index: 10000;
        min-width: 300px;
        max-width: 400px;
    }
    
    .toast.show {
        transform: translateX(0);
    }
    
    .toast-success {
        border-left: 4px solid #4CAF50;
        color: #2e7d32;
    }
    
    .toast-error {
        border-left: 4px solid #f44336;
        color: #c62828;
    }
    
    .toast-info {
        border-left: 4px solid #2196F3;
        color: #1565c0;
    }
    
    .toast i {
        font-size: 1.2em;
    }
`;
document.head.appendChild(toastStyles);

// Inicializar validação
validateUrl();