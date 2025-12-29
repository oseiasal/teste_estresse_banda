let stressTestRunning = false;
let stressTestData = {
    speeds: [],
    totalBytes: 0,
    peakSpeed: 0,
    speedHistory: []
};

// Variáveis para o teste de Upload
let uploadStressTestRunning = false;
let uploadStressTestData = {
    speeds: [],
    totalBytes: 0,
    peakSpeed: 0,
    speedHistory: []
};

async function startSpeedTest() {
    const btn = document.getElementById('speedTestBtn');
    const progress = document.getElementById('speedProgress');
    const status = document.getElementById('speedStatus');
    const result = document.getElementById('speedResult');
    
    btn.disabled = true;
    result.style.display = 'none';
    progress.style.width = '0%';
    status.textContent = 'Medindo latência...';
    
    try {
        // Teste de latência
        const latencyStart = performance.now();
        try {
            await Promise.race([
                fetch('https://www.cloudflare.com/cdn-cgi/trace', { cache: 'no-cache' }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
            ]);
        } catch (e) {}
        
        const latency = Math.round(performance.now() - latencyStart);
        
        progress.style.width = '30%';
        status.textContent = 'Medindo velocidade de download...';
        
        // Teste de download
        const testSize = 5 * 1024 * 1024; // 5MB
        const url = `https://speed.cloudflare.com/__down?bytes=${testSize}`;
        
        const start = performance.now();
        const response = await Promise.race([
            fetch(url),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 15000))
        ]);
        const blob = await response.blob();
        
        const duration = (performance.now() - start) / 1000;
        const speedMbps = (testSize * 8) / (duration * 1000000);
        
        progress.style.width = '100%';
        status.textContent = 'Teste concluído!';
        
        // Mostrar resultados
        const downloadSpeedEl = document.getElementById('downloadSpeed');
        const latencyEl = document.getElementById('latency');
        
        downloadSpeedEl.textContent = `${speedMbps.toFixed(2)} Mbps`;
        latencyEl.textContent = `${latency} ms`;
        
        // Colorir baseado na qualidade
        downloadSpeedEl.className = 'result-value ' + 
            (speedMbps > 50 ? 'good' : speedMbps > 25 ? 'medium' : 'bad');
        latencyEl.className = 'result-value ' + 
            (latency < 50 ? 'good' : latency < 100 ? 'medium' : 'bad');
        
        result.style.display = 'block';
        
    } catch (error) {
        status.textContent = 'Erro no teste. Tente novamente.';
        console.error('Erro:', error);
    }
    
    btn.disabled = false;
}

async function startStressTest() {
    const connections = parseInt(document.getElementById('connections').value);
    const duration = parseInt(document.getElementById('duration').value);
    const btn = document.getElementById('stressBtn');
    const stopBtn = document.getElementById('stopStressBtn');
    const progress = document.getElementById('stressProgress');
    const status = document.getElementById('stressStatus');
    const result = document.getElementById('stressResult');
    const activeConns = document.getElementById('activeConnections');
    
    stressTestRunning = true;
    stressTestData = {
        speeds: [],
        totalBytes: 0,
        peakSpeed: 0,
        speedHistory: []
    };
    
    btn.style.display = 'none';
    stopBtn.style.display = 'block';
    result.style.display = 'none';
    activeConns.style.display = 'block';
    activeConns.innerHTML = '';
    progress.style.width = '0%';
    status.textContent = 'Iniciando conexões...';
    
    const startTime = Date.now();
    
    // Criar múltiplas conexões
    const downloads = [];
    for (let i = 0; i < connections; i++) {
        downloads.push(downloadStream(i, activeConns));
    }
    
    // Atualizar progresso
    const progressInterval = setInterval(() => {
        if (!stressTestRunning) {
            clearInterval(progressInterval);
            return;
        }
        
        const elapsed = Date.now() - startTime;
        const progressPercent = Math.min((elapsed / (duration * 1000)) * 100, 100);
        progress.style.width = `${progressPercent}%`;
        
        const currentSpeed = stressTestData.speeds.filter(s => s > 0).reduce((a, b) => a + b, 0);
        stressTestData.speedHistory.push(currentSpeed);
        
        status.textContent = `Teste em andamento... ${currentSpeed.toFixed(2)} Mbps | ${(stressTestData.totalBytes / 1024 / 1024).toFixed(2)} MB transferidos`;
        
        if (elapsed >= duration * 1000) {
            stopStressTest();
        }
    }, 200);
    
    // Aguardar duração
    setTimeout(() => {
        if (stressTestRunning) {
            stopStressTest();
        }
    }, duration * 1000);
}

async function downloadStream(id, container) {
    const connDiv = document.createElement('div');
    connDiv.className = 'connection-item';
    connDiv.id = `conn-${id}`;
    container.appendChild(connDiv);
    
    let connectionSpeed = 0;
    let speedSamples = [];
    
    while (stressTestRunning) {
        try {
            const size = 5 * 1024 * 1024; // 5MB por requisição
            const url = `https://speed.cloudflare.com/__down?bytes=${size}`;
            
            const start = performance.now();
            
            const response = await Promise.race([
                fetch(url),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000))
            ]);
            
            const reader = response.body.getReader();
            let receivedBytes = 0;
            
            while (stressTestRunning) {
                const { done, value } = await reader.read();
                if (done) break;
                
                receivedBytes += value.length;
                stressTestData.totalBytes += value.length;
                
                const duration = (performance.now() - start) / 1000;
                if (duration > 0) {
                    const speedMbps = (receivedBytes * 8) / (duration * 1000000);
                    connectionSpeed = speedMbps;
                    speedSamples.push(speedMbps);
                    
                    // Atualizar velocidade desta conexão
                    stressTestData.speeds[id] = speedMbps;
                    
                    // Atualizar pico
                    const totalSpeed = stressTestData.speeds.reduce((a, b) => a + b, 0);
                    if (totalSpeed > stressTestData.peakSpeed) {
                        stressTestData.peakSpeed = totalSpeed;
                    }
                    
                    connDiv.textContent = `Conexão ${id + 1}: ${speedMbps.toFixed(2)} Mbps`;
                }
            }
            
        } catch (e) {
            if (stressTestRunning) {
                console.log(`Reconectando conexão ${id}...`);
                await new Promise(resolve => setTimeout(resolve, 500));
            }
        }
    }
    
    connDiv.remove();
}

function stopStressTest() {
    if (!stressTestRunning) return;
    
    stressTestRunning = false;
    
    const btn = document.getElementById('stressBtn');
    const stopBtn = document.getElementById('stopStressBtn');
    const status = document.getElementById('stressStatus');
    const progress = document.getElementById('stressProgress');
    const result = document.getElementById('stressResult');
    const activeConns = document.getElementById('activeConnections');
    
    btn.style.display = 'block';
    stopBtn.style.display = 'none';
    progress.style.width = '100%';
    status.textContent = 'Teste finalizado!';
    
    // Aguardar um pouco para coletar últimos dados
    setTimeout(() => {
        activeConns.style.display = 'none';
        
        // Calcular médias
        const avgSpeed = stressTestData.speedHistory.length > 0 ? 
            stressTestData.speedHistory.reduce((a, b) => a + b, 0) / stressTestData.speedHistory.length : 0;
        const peakSpeed = stressTestData.peakSpeed || Math.max(...stressTestData.speedHistory, 0);
        const totalMB = stressTestData.totalBytes / 1024 / 1024;
        
        // Mostrar resultados
        const avgSpeedEl = document.getElementById('avgSpeed');
        const peakSpeedEl = document.getElementById('peakSpeed');
        const totalDataEl = document.getElementById('totalData');
        
        avgSpeedEl.textContent = `${avgSpeed.toFixed(2)} Mbps`;
        peakSpeedEl.textContent = `${peakSpeed.toFixed(2)} Mbps`;
        totalDataEl.textContent = `${totalMB.toFixed(2)} MB`;
        
        // Colorir resultados
        avgSpeedEl.className = 'result-value ' + 
            (avgSpeed > 50 ? 'good' : avgSpeed > 25 ? 'medium' : 'bad');
        peakSpeedEl.className = 'result-value ' + 
            (peakSpeed > 75 ? 'good' : peakSpeed > 40 ? 'medium' : 'bad');
        
        result.style.display = 'block';
    }, 500);
}

async function startUploadStressTest() {
    const connections = parseInt(document.getElementById('uploadConnections').value);
    const duration = parseInt(document.getElementById('uploadDuration').value);
    const btn = document.getElementById('uploadStressBtn');
    const stopBtn = document.getElementById('stopUploadStressBtn');
    const progress = document.getElementById('uploadStressProgress');
    const status = document.getElementById('uploadStressStatus');
    const result = document.getElementById('uploadStressResult');
    const activeConns = document.getElementById('uploadActiveConnections');
    
    uploadStressTestRunning = true;
    uploadStressTestData = {
        speeds: [],
        totalBytes: 0,
        peakSpeed: 0,
        speedHistory: []
    };
    
    btn.style.display = 'none';
    stopBtn.style.display = 'block';
    result.style.display = 'none';
    activeConns.style.display = 'block';
    activeConns.innerHTML = '';
    progress.style.width = '0%';
    status.textContent = 'Iniciando uploads...';
    
    const startTime = Date.now();
    
    // Criar dados para upload (1MB de lixo)
    const chunkSize = 1024 * 1024; // 1MB
    const data = new Uint8Array(chunkSize);
    for(let i=0; i<chunkSize; i++) data[i] = Math.floor(Math.random() * 255);
    const blob = new Blob([data], { type: 'text/plain' });

    // Criar múltiplas conexões
    const uploads = [];
    for (let i = 0; i < connections; i++) {
        uploads.push(uploadStream(i, activeConns, blob, chunkSize));
    }
    
    // Atualizar progresso
    const progressInterval = setInterval(() => {
        if (!uploadStressTestRunning) {
            clearInterval(progressInterval);
            return;
        }
        
        const elapsed = Date.now() - startTime;
        const progressPercent = Math.min((elapsed / (duration * 1000)) * 100, 100);
        progress.style.width = `${progressPercent}%`;
        
        const currentSpeed = uploadStressTestData.speeds.filter(s => s > 0).reduce((a, b) => a + b, 0);
        uploadStressTestData.speedHistory.push(currentSpeed);
        
        status.textContent = `Teste em andamento... ${currentSpeed.toFixed(2)} Mbps | ${(uploadStressTestData.totalBytes / 1024 / 1024).toFixed(2)} MB enviados`;
        
        if (elapsed >= duration * 1000) {
            stopUploadStressTest();
        }
    }, 200);
    
    // Aguardar duração
    setTimeout(() => {
        if (uploadStressTestRunning) {
            stopUploadStressTest();
        }
    }, duration * 1000);
}

async function uploadStream(id, container, dataBlob, sizeBytes) {
    const connDiv = document.createElement('div');
    connDiv.className = 'connection-item';
    connDiv.id = `up-conn-${id}`;
    container.appendChild(connDiv);
    
    while (uploadStressTestRunning) {
        try {
            const url = 'https://speed.cloudflare.com/__up';
            
            const start = performance.now();
            
            // Nota: Fetch não fornece progresso de upload nativamente da mesma forma que download streams.
            // Calculamos a velocidade baseada no tempo total da requisição.
            await Promise.race([
                fetch(url, {
                    method: 'POST',
                    body: dataBlob,
                    mode: 'cors'
                }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000))
            ]);
            
            const duration = (performance.now() - start) / 1000; // segundos
            
            if (duration > 0) {
                const speedMbps = (sizeBytes * 8) / (duration * 1000000);
                
                // Atualizar dados globais
                uploadStressTestData.totalBytes += sizeBytes;
                uploadStressTestData.speeds[id] = speedMbps;
                
                // Atualizar pico
                const totalSpeed = uploadStressTestData.speeds.reduce((a, b) => a + b, 0);
                if (totalSpeed > uploadStressTestData.peakSpeed) {
                    uploadStressTestData.peakSpeed = totalSpeed;
                }
                
                connDiv.textContent = `Upload ${id + 1}: ${speedMbps.toFixed(2)} Mbps`;
            }
            
        } catch (e) {
            if (uploadStressTestRunning) {
                // console.log(`Erro/Timeout no upload ${id}...`, e);
                // Pequena pausa antes de tentar novamente para não travar o browser em caso de falha imediata
                await new Promise(resolve => setTimeout(resolve, 200));
            }
        }
    }
    
    connDiv.remove();
}

function stopUploadStressTest() {
    if (!uploadStressTestRunning) return;
    
    uploadStressTestRunning = false;
    
    const btn = document.getElementById('uploadStressBtn');
    const stopBtn = document.getElementById('stopUploadStressBtn');
    const status = document.getElementById('uploadStressStatus');
    const progress = document.getElementById('uploadStressProgress');
    const result = document.getElementById('uploadStressResult');
    const activeConns = document.getElementById('uploadActiveConnections');
    
    btn.style.display = 'block';
    stopBtn.style.display = 'none';
    progress.style.width = '100%';
    status.textContent = 'Teste de Upload finalizado!';
    
    setTimeout(() => {
        activeConns.style.display = 'none';
        
        // Calcular médias
        const avgSpeed = uploadStressTestData.speedHistory.length > 0 ? 
            uploadStressTestData.speedHistory.reduce((a, b) => a + b, 0) / uploadStressTestData.speedHistory.length : 0;
        const peakSpeed = uploadStressTestData.peakSpeed || Math.max(...uploadStressTestData.speedHistory, 0);
        const totalMB = uploadStressTestData.totalBytes / 1024 / 1024;
        
        // Mostrar resultados
        const avgSpeedEl = document.getElementById('uploadAvgSpeed');
        const peakSpeedEl = document.getElementById('uploadPeakSpeed');
        const totalDataEl = document.getElementById('uploadTotalData');
        
        avgSpeedEl.textContent = `${avgSpeed.toFixed(2)} Mbps`;
        peakSpeedEl.textContent = `${peakSpeed.toFixed(2)} Mbps`;
        totalDataEl.textContent = `${totalMB.toFixed(2)} MB`;
        
        // Colorir resultados
        avgSpeedEl.className = 'result-value ' + 
            (avgSpeed > 10 ? 'good' : avgSpeed > 5 ? 'medium' : 'bad');
        peakSpeedEl.className = 'result-value ' + 
            (peakSpeed > 15 ? 'good' : peakSpeed > 8 ? 'medium' : 'bad');
        
        result.style.display = 'block';
    }, 500);
}