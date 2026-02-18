/* ==========================================
   BTC ORACLE - Main Application
   ========================================== */

// Configuration
const CONFIG = {
    COINGECKO_API_KEY: 'CG-hhRcyP2WJhZrkfPBbdUXWGo5',
    COINGECKO_BASE_URL: 'https://api.coingecko.com/api/v3',
    STORAGE_KEY: 'btc_oracle_predictions',
    DAYS_TO_FETCH: 60
};

// Vibrant colors for prediction lines
const PREDICTION_COLORS = [
    '#ff00ff', // Magenta
    '#00ff88', // Neon Green
    '#ff6b00', // Orange
    '#00d4ff', // Cyan
    '#ffff00', // Yellow
    '#ff1493', // Deep Pink
    '#7b68ee', // Medium Slate Blue
    '#00ff00', // Lime
    '#ff4500', // Orange Red
    '#1e90ff', // Dodger Blue
    '#ffd700', // Gold
    '#ff69b4', // Hot Pink
];

// State
let predictions = [];
let priceData = [];
let currentPrice = 0;
let chart = null;
let colorIndex = 0;

// DOM Elements
const elements = {
    priceChart: document.getElementById('priceChart'),
    currentPrice: document.getElementById('currentPrice'),
    predictionForm: document.getElementById('predictionForm'),
    xPostUrl: document.getElementById('xPostUrl'),
    predictionDate: document.getElementById('predictionDate'),
    predictionPrice: document.getElementById('predictionPrice'),
    predictionsList: document.getElementById('predictionsList'),
    entryCount: document.getElementById('entryCount'),
    modalOverlay: document.getElementById('modalOverlay'),
    modalContent: document.getElementById('modalContent'),
    modalXLink: document.getElementById('modalXLink'),
    modalDelete: document.getElementById('modalDelete'),
    modalClose: document.getElementById('modalClose'),
    editModalOverlay: document.getElementById('editModalOverlay'),
    editForm: document.getElementById('editForm'),
    editId: document.getElementById('editId'),
    editXPostUrl: document.getElementById('editXPostUrl'),
    editDate: document.getElementById('editDate'),
    editPrice: document.getElementById('editPrice'),
    editModalClose: document.getElementById('editModalClose')
};

// ==========================================
// Initialization
// ==========================================

async function init() {
    setDefaultDate();
    loadPredictions();
    await fetchBitcoinPrices();
    initChart();
    renderPredictionsList();
    setupEventListeners();
}

function setDefaultDate() {
    // Set default date to 30 days from now
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 30);
    elements.predictionDate.value = futureDate.toISOString().split('T')[0];

    // Set min date to tomorrow
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    elements.predictionDate.min = tomorrow.toISOString().split('T')[0];
}

// ==========================================
// CoinGecko API
// ==========================================

async function fetchBitcoinPrices() {
    try {
        const endDate = Math.floor(Date.now() / 1000);
        const startDate = endDate - (CONFIG.DAYS_TO_FETCH * 24 * 60 * 60);

        const url = `${CONFIG.COINGECKO_BASE_URL}/coins/bitcoin/market_chart/range?vs_currency=usd&from=${startDate}&to=${endDate}`;

        const response = await fetch(url, {
            headers: {
                'x-cg-demo-api-key': CONFIG.COINGECKO_API_KEY
            }
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const data = await response.json();

        // Process price data - get daily prices
        priceData = data.prices.map(([timestamp, price]) => ({
            date: new Date(timestamp),
            price: price
        }));

        // Get current price (last price in data)
        if (priceData.length > 0) {
            currentPrice = priceData[priceData.length - 1].price;
            updateCurrentPriceDisplay();
        }

    } catch (error) {
        console.error('Failed to fetch Bitcoin prices:', error);
        showError('Failed to fetch Bitcoin prices. Please check your API key and try again.');
    }
}

function updateCurrentPriceDisplay() {
    const valueEl = elements.currentPrice.querySelector('.value');
    valueEl.textContent = formatPrice(currentPrice);
}

// ==========================================
// Chart
// ==========================================

function initChart() {
    const ctx = elements.priceChart.getContext('2d');

    // Prepare historical data
    const historicalData = priceData.map(d => ({
        x: d.date,
        y: d.price
    }));

    // Create datasets
    const datasets = [
        {
            label: 'BTC Price (USD)',
            data: historicalData,
            borderColor: '#f7931a',
            backgroundColor: 'rgba(247, 147, 26, 0.1)',
            borderWidth: 2,
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            pointHoverRadius: 6,
            pointHoverBackgroundColor: '#f7931a',
            pointHoverBorderColor: '#fff',
            pointHoverBorderWidth: 2
        }
    ];

    // Add prediction lines
    const predictionDatasets = createPredictionDatasets();
    datasets.push(...predictionDatasets);

    chart = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'nearest',
                axis: 'x',
                intersect: false
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    enabled: true,
                    backgroundColor: 'rgba(10, 10, 15, 0.95)',
                    titleColor: '#00f5ff',
                    bodyColor: '#e0e0e0',
                    borderColor: '#00f5ff',
                    borderWidth: 1,
                    cornerRadius: 8,
                    padding: 12,
                    titleFont: {
                        family: 'Orbitron',
                        size: 12,
                        weight: 'bold'
                    },
                    bodyFont: {
                        family: 'Rajdhani',
                        size: 14
                    },
                    callbacks: {
                        title: function (context) {
                            const dataPoint = context[0];
                            if (dataPoint.dataset.predictionId) {
                                return '◆ PREDICTION';
                            }
                            return formatDate(dataPoint.parsed.x);
                        },
                        label: function (context) {
                            const price = formatPrice(context.parsed.y);

                            if (context.dataset.predictionId) {
                                const prediction = predictions.find(p => p.id === context.dataset.predictionId);
                                if (prediction) {
                                    return [
                                        `Price: ${price}`,
                                        `Date: ${formatDate(new Date(prediction.date))}`,
                                        `Click for details`
                                    ];
                                }
                            }
                            return `Price: ${price}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        displayFormats: {
                            day: 'MMM d'
                        }
                    },
                    grid: {
                        color: 'rgba(0, 245, 255, 0.05)',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#888',
                        font: {
                            family: 'Rajdhani'
                        }
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(0, 245, 255, 0.05)',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#888',
                        font: {
                            family: 'Rajdhani'
                        },
                        callback: function (value) {
                            return '$' + value.toLocaleString();
                        }
                    }
                }
            },
            onClick: function (event, elements) {
                if (elements.length > 0) {
                    const element = elements[0];
                    const dataset = chart.data.datasets[element.datasetIndex];
                    if (dataset.predictionId) {
                        openModal(dataset.predictionId);
                    }
                }
            }
        }
    });
}

function createPredictionDatasets() {
    const datasets = [];

    predictions.forEach(prediction => {
        const startDate = priceData.length > 0 ? priceData[priceData.length - 1].date : new Date();
        const endDate = new Date(prediction.date);

        datasets.push({
            label: `Prediction ${prediction.id}`,
            data: [
                { x: startDate, y: currentPrice },
                { x: endDate, y: prediction.price }
            ],
            borderColor: prediction.color,
            backgroundColor: 'transparent',
            borderWidth: 3,
            borderDash: [5, 5],
            fill: false,
            tension: 0,
            pointRadius: [0, 8],
            pointHoverRadius: [0, 12],
            pointBackgroundColor: [prediction.color, prediction.color],
            pointBorderColor: ['#fff', '#fff'],
            pointBorderWidth: 2,
            predictionId: prediction.id
        });
    });

    return datasets;
}

function updateChart() {
    if (!chart) return;

    // Keep only the first dataset (historical data) and rebuild prediction datasets
    const historicalDataset = chart.data.datasets[0];
    chart.data.datasets = [historicalDataset, ...createPredictionDatasets()];
    chart.update('none');
}

// ==========================================
// Predictions Management
// ==========================================

function loadPredictions() {
    const stored = localStorage.getItem(CONFIG.STORAGE_KEY);
    if (stored) {
        predictions = JSON.parse(stored);
        // Set colorIndex to skip colors that are already used
        colorIndex = predictions.length;
    }
}

function savePredictions() {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(predictions));
}

function getNextColor() {
    // Get colors already in use
    const usedColors = new Set(predictions.map(p => p.color));

    // Find the next color that isn't in use
    for (let i = 0; i < PREDICTION_COLORS.length; i++) {
        const color = PREDICTION_COLORS[(colorIndex + i) % PREDICTION_COLORS.length];
        if (!usedColors.has(color)) {
            colorIndex = (colorIndex + i + 1) % PREDICTION_COLORS.length;
            return color;
        }
    }

    // If all colors are used, just cycle through
    const color = PREDICTION_COLORS[colorIndex % PREDICTION_COLORS.length];
    colorIndex++;
    return color;
}

function addPrediction(xPostUrl, date, price) {
    const prediction = {
        id: Date.now().toString(),
        xPostUrl,
        date,
        price: parseFloat(price),
        color: getNextColor(),
        createdAt: new Date().toISOString()
    };

    predictions.push(prediction);
    savePredictions();
    updateChart();
    renderPredictionsList();
}

function updatePrediction(id, xPostUrl, date, price) {
    const index = predictions.findIndex(p => p.id === id);
    if (index !== -1) {
        predictions[index] = {
            ...predictions[index],
            xPostUrl,
            date,
            price: parseFloat(price)
        };
        savePredictions();
        updateChart();
        renderPredictionsList();
    }
}

function deletePrediction(id) {
    predictions = predictions.filter(p => p.id !== id);
    savePredictions();
    updateChart();
    renderPredictionsList();
    closeModal();
    closeEditModal();
}

// ==========================================
// UI Rendering
// ==========================================

function renderPredictionsList() {
    elements.entryCount.textContent = `${predictions.length} ${predictions.length === 1 ? 'ENTRY' : 'ENTRIES'}`;

    if (predictions.length === 0) {
        elements.predictionsList.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">◇</span>
                <p>No predictions yet. Add your first prediction above.</p>
            </div>
        `;
        return;
    }

    // Sort by date
    const sorted = [...predictions].sort((a, b) => new Date(a.date) - new Date(b.date));

    elements.predictionsList.innerHTML = sorted.map(prediction => `
        <div class="prediction-entry" style="--entry-color: ${prediction.color}">
            <div class="entry-color" style="background-color: ${prediction.color}"></div>
            <div class="entry-info">
                <span class="entry-date">${formatDate(new Date(prediction.date))}</span>
                <span class="entry-price">${formatPrice(prediction.price)}</span>
                <span class="entry-url" title="${prediction.xPostUrl}">${truncateUrl(prediction.xPostUrl)}</span>
            </div>
            <div class="entry-actions">
                <button class="btn-icon edit" onclick="openEditModal('${prediction.id}')" title="Edit">✎</button>
                <button class="btn-icon delete" onclick="deletePrediction('${prediction.id}')" title="Delete">✕</button>
            </div>
        </div>
    `).join('');
}

// ==========================================
// Modal Handling
// ==========================================

function openModal(predictionId) {
    const prediction = predictions.find(p => p.id === predictionId);
    if (!prediction) return;

    elements.modalContent.innerHTML = `
        <div class="modal-detail">
            <span class="label">TARGET DATE</span>
            <span class="value">${formatDate(new Date(prediction.date))}</span>
        </div>
        <div class="modal-detail">
            <span class="label">PREDICTED PRICE</span>
            <span class="value price">${formatPrice(prediction.price)}</span>
        </div>
        <div class="modal-detail">
            <span class="label">PRICE CHANGE</span>
            <span class="value" style="color: ${prediction.price > currentPrice ? '#39ff14' : '#ff4444'}">
                ${prediction.price > currentPrice ? '+' : ''}${((prediction.price - currentPrice) / currentPrice * 100).toFixed(2)}%
            </span>
        </div>
        <div class="modal-detail">
            <span class="label">X POST</span>
            <span class="value" style="font-size: 0.8rem; word-break: break-all;">${prediction.xPostUrl}</span>
        </div>
    `;

    elements.modalXLink.href = prediction.xPostUrl;
    elements.modalDelete.onclick = () => deletePrediction(prediction.id);
    elements.modalOverlay.classList.add('active');
}

function closeModal() {
    elements.modalOverlay.classList.remove('active');
}

function openEditModal(predictionId) {
    const prediction = predictions.find(p => p.id === predictionId);
    if (!prediction) return;

    elements.editId.value = prediction.id;
    elements.editXPostUrl.value = prediction.xPostUrl;
    elements.editDate.value = prediction.date;
    elements.editPrice.value = prediction.price;
    elements.editModalOverlay.classList.add('active');
}

function closeEditModal() {
    elements.editModalOverlay.classList.remove('active');
}

// ==========================================
// Event Listeners
// ==========================================

function setupEventListeners() {
    // Prediction form submission
    elements.predictionForm.addEventListener('submit', (e) => {
        e.preventDefault();
        addPrediction(
            elements.xPostUrl.value,
            elements.predictionDate.value,
            elements.predictionPrice.value
        );
        elements.predictionForm.reset();
        setDefaultDate();
    });

    // Edit form submission
    elements.editForm.addEventListener('submit', (e) => {
        e.preventDefault();
        updatePrediction(
            elements.editId.value,
            elements.editXPostUrl.value,
            elements.editDate.value,
            elements.editPrice.value
        );
        closeEditModal();
    });

    // Modal close buttons
    elements.modalClose.addEventListener('click', closeModal);
    elements.editModalClose.addEventListener('click', closeEditModal);

    // Close modals on overlay click
    elements.modalOverlay.addEventListener('click', (e) => {
        if (e.target === elements.modalOverlay) closeModal();
    });
    elements.editModalOverlay.addEventListener('click', (e) => {
        if (e.target === elements.editModalOverlay) closeEditModal();
    });

    // Close modals on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal();
            closeEditModal();
        }
    });
}

// ==========================================
// Utility Functions
// ==========================================

function formatPrice(price) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(price);
}

function formatDate(date) {
    return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    }).format(date);
}

function truncateUrl(url) {
    if (url.length > 50) {
        return url.substring(0, 47) + '...';
    }
    return url;
}

function showError(message) {
    const chartContainer = document.querySelector('.chart-container');
    chartContainer.innerHTML = `<div class="error-message">${message}</div>`;
}

// ==========================================
// Initialize App
// ==========================================

document.addEventListener('DOMContentLoaded', init);
