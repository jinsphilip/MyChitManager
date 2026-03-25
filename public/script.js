// ─── State ────────────────────────────────────────────────────────────────────
let historicalAuctions = [];
let lastResults = null; // holds { inputs, financials, bidAnalysis } for saving

// ─── Utilities ────────────────────────────────────────────────────────────────
function parseCurrency(value) {
    if (!value) return 0;
    const n = parseFloat(value.toString().replace(/[^0-9.-]/g, ''));
    return isNaN(n) ? 0 : n;
}

function formatCurrency(amount) {
    if (isNaN(amount) || amount === null) return '₹0';
    return '₹' + Math.round(amount).toLocaleString('en-IN');
}

function getInputs() {
    return {
        sumAmount:    parseCurrency(document.getElementById('sumAmount').value),
        totalMonths:  parseInt(document.getElementById('totalMonths').value) || 0,
        auctionMonth: parseInt(document.getElementById('auctionMonth').value) || 0,
        interestRate: (parseFloat(document.getElementById('interestRate').value) || 0) / 100,
        interestType: document.getElementById('interestType').value,
        taxRate:      (parseFloat(document.getElementById('taxRate').value) || 0) / 100,
        safetyFactor: parseFloat(document.getElementById('safetyFactor').value),
    };
}

function validateInputs(inputs) {
    if (!inputs.sumAmount || inputs.sumAmount <= 0)
        return 'Please enter a valid Sum Amount.';
    if (!inputs.totalMonths || inputs.totalMonths < 2)
        return 'Total Months must be at least 2.';
    if (!inputs.auctionMonth || inputs.auctionMonth < 1)
        return 'Auction Month must be at least 1.';
    if (inputs.auctionMonth >= inputs.totalMonths)
        return 'Auction Month must be less than Total Months.';
    if (inputs.interestRate < 0)
        return 'Interest Rate cannot be negative.';
    return null;
}

function showToast(msg, isError = false) {
    const toast = document.getElementById('toast');
    const toastMsg = document.getElementById('toastMsg');
    toastMsg.textContent = msg;
    toastMsg.className = `px-5 py-3 rounded-lg shadow-lg text-white text-sm font-medium ${isError ? 'bg-red-600' : 'bg-green-600'}`;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
}

// ─── Tab switching ─────────────────────────────────────────────────────────────
function showTab(name) {
    document.getElementById('tab-calculator').style.display = name === 'calculator' ? 'block' : 'none';
    document.getElementById('tab-history').style.display   = name === 'history'    ? 'block' : 'none';
    if (name === 'history') loadHistory();
}

// ─── Commission ────────────────────────────────────────────────────────────────
function getCommissionAmount() {
    const commissionType = document.getElementById('commissionType').value;
    const sumAmount = parseCurrency(document.getElementById('sumAmount').value);
    if (commissionType === 'custom') {
        return parseCurrency(document.getElementById('customCommission').value);
    }
    return sumAmount * (parseFloat(commissionType) / 100);
}

function handleCommissionTypeChange() {
    const isCustom = document.getElementById('commissionType').value === 'custom';
    document.getElementById('customCommission').style.display = isCustom ? 'block' : 'none';
    updateCommissionNote();
}

// FIX: commission note computed dynamically from actual sum amount
function updateCommissionNote() {
    const commissionType = document.getElementById('commissionType').value;
    if (commissionType === 'custom') {
        document.getElementById('commissionNote').textContent = '';
        return;
    }
    const sumAmount = parseCurrency(document.getElementById('sumAmount').value);
    if (!sumAmount) {
        document.getElementById('commissionNote').textContent = '';
        return;
    }
    const amount = sumAmount * (parseFloat(commissionType) / 100);
    document.getElementById('commissionNote').textContent = `= ${formatCurrency(amount)} for your sum amount`;
}

// ─── Slider ────────────────────────────────────────────────────────────────────
function updateSliderValues() {
    const v = document.getElementById('safetyFactor').value;
    document.getElementById('safetyFactorValue').textContent = Math.round(v * 100) + '%';
}

// ─── Month options ─────────────────────────────────────────────────────────────
function updateMonthOptions() {
    const auctionMonth = parseInt(document.getElementById('auctionMonth').value) || 0;
    const monthSelect = document.getElementById('historicalMonth');
    const currentVal = monthSelect.value;

    monthSelect.innerHTML = '<option value="">Choose a month...</option>';

    for (let i = 1; i < auctionMonth; i++) {
        const option = document.createElement('option');
        option.value = i;
        option.textContent = 'Month ' + i;
        if (historicalAuctions.some(a => a.month === i)) {
            option.disabled = true;
            option.textContent += ' (added)';
        }
        monthSelect.appendChild(option);
    }

    // Restore selection if still valid
    if (currentVal) monthSelect.value = currentVal;
}

// ─── Historical Auctions ───────────────────────────────────────────────────────
function addHistoricalAuction() {
    const month  = parseInt(document.getElementById('historicalMonth').value);
    const amount = parseCurrency(document.getElementById('historicalAmount').value);

    if (!month) { showToast('Please select a month.', true); return; }
    if (!amount || amount <= 0) { showToast('Please enter a valid auction amount.', true); return; }

    const inputs = getInputs();
    if (inputs.sumAmount > 0 && amount >= inputs.sumAmount) {
        showToast('Auction amount must be less than sum amount.', true);
        return;
    }

    historicalAuctions.push({ month, amount });
    updateHistoricalAuctionsList();
    updateMonthOptions();

    document.getElementById('historicalMonth').value  = '';
    document.getElementById('historicalAmount').value = '';
}

function removeHistoricalAuction(month) {
    historicalAuctions = historicalAuctions.filter(a => a.month !== month);
    updateHistoricalAuctionsList();
    updateMonthOptions();
}

function clearHistoricalAuctions() {
    historicalAuctions = [];
    updateHistoricalAuctionsList();
    updateMonthOptions();
}

function updateHistoricalAuctionsList() {
    const container = document.getElementById('historicalAuctionsList');
    if (historicalAuctions.length === 0) {
        container.innerHTML = '<p class="text-sm text-gray-500">No historical data added yet.</p>';
        return;
    }
    const sorted = [...historicalAuctions].sort((a, b) => a.month - b.month);
    container.innerHTML = sorted.map(a => `
        <div class="flex items-center justify-between p-3 bg-gray-50 rounded border border-gray-200">
            <span class="text-sm font-medium text-gray-900">
                Month ${a.month}: ${formatCurrency(a.amount)}
                <span class="text-gray-500 font-normal ml-2">
                    (Dividend: ${formatCurrency(parseCurrency(document.getElementById('sumAmount').value) - a.amount)})
                </span>
            </span>
            <button onclick="removeHistoricalAuction(${a.month})"
                    class="px-3 py-1 bg-red-500 text-white text-sm rounded hover:bg-red-600">
                Remove
            </button>
        </div>
    `).join('');
}

// ─── Core Calculations ────────────────────────────────────────────────────────

function calculateInterest(principal, months, rate, type) {
    if (principal <= 0 || months <= 0 || rate <= 0) return 0;
    if (type === 'simple') {
        return principal * rate * (months / 12);
    }
    return principal * (Math.pow(1 + rate / 12, months) - 1);
}

// FIX: Past benefit = sum of chit dividends you received as a non-winner.
// When month M was auctioned at bidAmount, the discount (sumAmount - bidAmount)
// was distributed equally to all totalMonths members as a dividend.
// Your share = (sumAmount - bidAmount) / totalMonths per past auction.
function calculatePastBenefits(inputs) {
    let total = 0;
    for (const auction of historicalAuctions) {
        if (auction.month < inputs.auctionMonth) {
            const discount = inputs.sumAmount - auction.amount;
            total += discount / inputs.totalMonths;
        }
    }
    return total;
}

// FIX: Extracted shared bid analysis logic (was duplicated in calculateBidAnalysis + analyzeCustomBid)
// FIX: Commission is now correctly included in the deduction alongside the bid amount
function analyzeSingleBid(bidAmount, inputs, commission, pastBenefits) {
    const totalDeduction  = bidAmount + commission;
    const amountReceived  = inputs.sumAmount - totalDeduction;
    const remainingMonths = inputs.totalMonths - inputs.auctionMonth;

    const grossInterest  = calculateInterest(amountReceived, remainingMonths, inputs.interestRate, inputs.interestType);
    const interestEarned = grossInterest * (1 - inputs.taxRate); // FIX: configurable tax rate
    const netGain        = interestEarned + pastBenefits - totalDeduction;

    const monthlyInstallment     = inputs.sumAmount / inputs.totalMonths;
    const remainingInstallments  = inputs.totalMonths - inputs.auctionMonth + 1;
    const totalRemainingPayments = monthlyInstallment * remainingInstallments;
    const roiPercentage = totalRemainingPayments > 0 ? (netGain / totalRemainingPayments) * 100 : 0;
    const bidPercentage = (bidAmount / inputs.sumAmount) * 100;

    const confirmedBenefits  = interestEarned + pastBenefits;
    const confirmedNetGain   = confirmedBenefits - totalDeduction;
    const confirmedROI       = totalRemainingPayments > 0 ? (confirmedNetGain / totalRemainingPayments) * 100 : 0;

    let recommendation, recommendationClass, recommendationClassText;
    if (confirmedNetGain >= 0 && confirmedROI >= 5) {
        recommendation = 'Excellent';
        recommendationClass = 'bg-green-100 text-green-800';
        recommendationClassText = 'text-green-600';
    } else if (confirmedNetGain >= 0 && confirmedROI >= 2) {
        recommendation = 'Good';
        recommendationClass = 'bg-blue-100 text-blue-800';
        recommendationClassText = 'text-blue-600';
    } else if (confirmedNetGain >= 0) {
        recommendation = 'Acceptable';
        recommendationClass = 'bg-yellow-100 text-yellow-800';
        recommendationClassText = 'text-yellow-600';
    } else if (confirmedNetGain >= -totalDeduction * 0.05) {
        recommendation = 'Risky';
        recommendationClass = 'bg-orange-100 text-orange-800';
        recommendationClassText = 'text-orange-600';
    } else {
        recommendation = 'Avoid';
        recommendationClass = 'bg-red-100 text-red-800';
        recommendationClassText = 'text-red-600';
    }

    return {
        bidAmount, bidPercentage, amountReceived, grossInterest, interestEarned,
        pastBenefits, netGain, roiPercentage, totalRemainingPayments,
        confirmedBenefits, confirmedNetGain,
        recommendation, recommendationClass, recommendationClassText
    };
}

function calculateFinancials(inputs) {
    const commission    = getCommissionAmount();
    const pastBenefits  = calculatePastBenefits(inputs);
    const remainingMonths = inputs.totalMonths - inputs.auctionMonth;

    const amountReceived    = inputs.sumAmount - commission;
    const grossInterest     = calculateInterest(amountReceived, remainingMonths, inputs.interestRate, inputs.interestType);
    const interestEarned    = grossInterest * (1 - inputs.taxRate);

    const confirmedBenefits = interestEarned + pastBenefits;
    const netGain           = confirmedBenefits - commission;
    const maxSafeAmount     = confirmedBenefits;
    const bestAuctionAmount = confirmedBenefits * inputs.safetyFactor;

    const monthlyInstallment     = inputs.sumAmount / inputs.totalMonths;
    const remainingInstallments  = inputs.totalMonths - inputs.auctionMonth + 1;
    const totalRemainingPayments = monthlyInstallment * remainingInstallments;
    const roiPercentage = totalRemainingPayments > 0 ? (netGain / totalRemainingPayments) * 100 : 0;

    return {
        commission,
        amountReceived,
        grossInterestEarned: grossInterest,
        interestEarned,
        pastBenefits,
        confirmedBenefits,
        netGain,
        maxSafeAmount,
        bestAuctionAmount,
        recommendedBidNetGain: confirmedBenefits - bestAuctionAmount,
        maxSafeNetGain:        confirmedBenefits - maxSafeAmount,
        roiPercentage,
        totalRemainingPayments
    };
}

function calculateBidAnalysis(inputs) {
    const commission   = getCommissionAmount();
    const pastBenefits = calculatePastBenefits(inputs);
    const results = [];

    for (let pct = 5; pct <= 30; pct++) {
        const bidAmount = inputs.sumAmount * (pct / 100);
        const analysis  = analyzeSingleBid(bidAmount, inputs, commission, pastBenefits);
        results.push({ bidPercent: pct, ...analysis });
    }
    return results;
}

// ─── Custom Bid ────────────────────────────────────────────────────────────────
function analyzeCustomBid() {
    const resultEl     = document.getElementById('customBidResult');
    const customAmount = parseCurrency(document.getElementById('customBidAmount').value);

    if (!customAmount || customAmount <= 0) {
        resultEl.innerHTML = '<span class="text-red-600">Please enter a valid bid amount.</span>';
        return;
    }

    const inputs      = getInputs();
    const error       = validateInputs(inputs);
    if (error) { resultEl.innerHTML = `<span class="text-red-600">${error}</span>`; return; }

    const commission   = getCommissionAmount();
    const pastBenefits = calculatePastBenefits(inputs);
    const r = analyzeSingleBid(customAmount, inputs, commission, pastBenefits);

    resultEl.innerHTML = `
        <div class="space-y-1 mt-2">
            <p><strong>Bid:</strong> ${formatCurrency(r.bidAmount)} (${r.bidPercentage.toFixed(1)}% of sum)</p>
            <p><strong>Commission:</strong> ${formatCurrency(commission)}</p>
            <p><strong>Amount Received:</strong> ${formatCurrency(r.amountReceived)}</p>
            <p><strong>Interest (after ${Math.round(inputs.taxRate * 100)}% tax):</strong> ${formatCurrency(r.interestEarned)}</p>
            <p><strong>Past Benefits:</strong> ${formatCurrency(r.pastBenefits)}</p>
            <p><strong>Net Gain/Loss:</strong>
               <span class="${r.netGain >= 0 ? 'text-green-600' : 'text-red-600'} font-semibold">
                 ${formatCurrency(r.netGain)}
               </span>
            </p>
            <p><strong>ROI:</strong>
               <span class="${r.netGain >= 0 ? 'text-green-600' : 'text-red-600'} font-semibold">
                 ${r.roiPercentage.toFixed(1)}%
               </span>
            </p>
            <p><strong>Rating:</strong>
               <span class="${r.recommendationClassText} font-semibold">${r.recommendation}</span>
            </p>
        </div>
    `;
}

// ─── Display Results ──────────────────────────────────────────────────────────
function displayResults(financials, inputs, bidAnalysis) {
    const fmt = formatCurrency;

    document.getElementById('currentBidMonth').textContent = inputs.auctionMonth;

    const bestROI    = financials.totalRemainingPayments > 0
        ? (financials.recommendedBidNetGain / financials.totalRemainingPayments) * 100 : 0;
    const maxSafeROI = financials.totalRemainingPayments > 0
        ? (financials.maxSafeNetGain / financials.totalRemainingPayments) * 100 : 0;

    document.getElementById('bestAuctionAmount').textContent  = fmt(financials.bestAuctionAmount);
    document.getElementById('bestAuctionNetGain').textContent = 'Net Gain: ' + fmt(financials.recommendedBidNetGain);
    document.getElementById('bestAuctionROI').textContent     = 'ROI: ' + bestROI.toFixed(1) + '%';

    document.getElementById('maxSafeAmount').textContent      = fmt(financials.maxSafeAmount);
    document.getElementById('maxSafeNetGain').textContent     = 'Net Gain: ' + fmt(financials.maxSafeNetGain);
    document.getElementById('maxSafeROI').textContent         = 'ROI: ' + maxSafeROI.toFixed(1) + '%';

    document.getElementById('safeBidRecommendation').textContent    = fmt(financials.maxSafeAmount);
    document.getElementById('maxSafeNetGainRec').textContent        = 'Net Gain: ' + fmt(financials.maxSafeNetGain);
    document.getElementById('optimalBidRecommendation').textContent = fmt(financials.bestAuctionAmount);
    document.getElementById('recommendedBidNetGain').textContent    = 'Net Gain: ' + fmt(financials.recommendedBidNetGain);

    // Build table — futureBenefits column removed (was always 0, misleading)
    const tbody = document.getElementById('bidAnalysisTableBody');
    tbody.innerHTML = '';
    bidAnalysis.forEach(bid => {
        const gainClass = bid.netGain >= 0 ? 'text-green-600' : 'text-red-600';
        const row = tbody.insertRow();
        row.innerHTML = `
            <td class="px-4 py-3 text-sm font-medium text-gray-900">${bid.bidPercent}%</td>
            <td class="px-4 py-3 text-sm text-gray-900">${fmt(bid.bidAmount)}</td>
            <td class="px-4 py-3 text-sm text-gray-900">${fmt(bid.amountReceived)}</td>
            <td class="px-4 py-3 text-sm text-gray-900">${fmt(bid.interestEarned)}</td>
            <td class="px-4 py-3 text-sm text-gray-900">${fmt(bid.pastBenefits)}</td>
            <td class="px-4 py-3 text-sm font-semibold ${gainClass}">${fmt(bid.netGain)}</td>
            <td class="px-4 py-3 text-sm font-medium ${gainClass}">${bid.roiPercentage.toFixed(1)}%</td>
            <td class="px-4 py-3 text-sm">
                <span class="px-2 py-1 text-xs font-medium rounded ${bid.recommendationClass}">
                    ${bid.recommendation}
                </span>
            </td>
        `;
    });

    document.getElementById('resultsSection').style.display = 'block';
    document.getElementById('resultsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ─── Calculate ────────────────────────────────────────────────────────────────
function calculateResults() {
    const inputs = getInputs();
    const error  = validateInputs(inputs);
    if (error) { showToast(error, true); return; }

    const financials  = calculateFinancials(inputs);
    const bidAnalysis = calculateBidAnalysis(inputs);

    lastResults = { inputs, financials, bidAnalysis };
    displayResults(financials, inputs, bidAnalysis);
}

// ─── Save to DB ───────────────────────────────────────────────────────────────
async function saveCalculation() {
    if (!lastResults) { showToast('Run a calculation first.', true); return; }

    const { inputs, financials, bidAnalysis } = lastResults;
    const name = document.getElementById('calcName').value.trim();

    const commissionType  = document.getElementById('commissionType').value;
    const commissionValue = getCommissionAmount();

    const payload = {
        config: {
            name: name || null,
            sumAmount:      inputs.sumAmount,
            totalMonths:    inputs.totalMonths,
            auctionMonth:   inputs.auctionMonth,
            commissionType,
            commissionValue,
            interestRate:   inputs.interestRate,
            interestType:   inputs.interestType,
            taxRate:        inputs.taxRate,
            safetyFactor:   inputs.safetyFactor,
        },
        historicalAuctions,
        financials,
        bidAnalysis: bidAnalysis.map(b => ({
            bidPercent:    b.bidPercent,
            bidAmount:     b.bidAmount,
            amountReceived:b.amountReceived,
            interestEarned:b.interestEarned,
            pastBenefits:  b.pastBenefits,
            netGain:       b.netGain,
            roiPercentage: b.roiPercentage,
            recommendation:b.recommendation,
        })),
    };

    try {
        const res  = await fetch('/api/calculate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Unknown error');
        showToast('Saved successfully!');
        document.getElementById('calcName').value = '';
    } catch (err) {
        showToast('Save failed: ' + err.message, true);
    }
}

// ─── History ──────────────────────────────────────────────────────────────────
async function loadHistory() {
    const container = document.getElementById('historyList');
    container.innerHTML = '<p class="text-gray-500 text-sm">Loading...</p>';
    try {
        const res  = await fetch('/api/history');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        if (data.length === 0) {
            container.innerHTML = '<p class="text-gray-500 text-sm">No saved calculations yet.</p>';
            return;
        }

        container.innerHTML = `
            <div class="overflow-x-auto">
              <table class="min-w-full divide-y divide-gray-200 text-sm">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sum Amount</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Month</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Best Bid</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Net Gain</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Saved At</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
                  ${data.map(row => `
                    <tr class="hover:bg-gray-50">
                      <td class="px-4 py-3 font-medium text-gray-900">${escHtml(row.name || 'Unnamed')}</td>
                      <td class="px-4 py-3 text-gray-700">${formatCurrency(row.sum_amount)}</td>
                      <td class="px-4 py-3 text-gray-700">${row.auction_month} / ${row.total_months}</td>
                      <td class="px-4 py-3 text-blue-700 font-medium">${formatCurrency(row.best_auction_amount)}</td>
                      <td class="px-4 py-3 font-semibold ${row.net_gain >= 0 ? 'text-green-600' : 'text-red-600'}">
                        ${formatCurrency(row.net_gain)}
                      </td>
                      <td class="px-4 py-3 text-gray-500">${new Date(row.calculated_at).toLocaleString('en-IN')}</td>
                      <td class="px-4 py-3 space-x-2 whitespace-nowrap">
                        <button onclick="viewHistoryDetail(${row.calc_id})"
                                class="px-3 py-1 bg-blue-500 text-white text-xs rounded hover:bg-blue-600">View</button>
                        <button onclick="deleteHistoryItem(${row.calc_id})"
                                class="px-3 py-1 bg-red-500 text-white text-xs rounded hover:bg-red-600">Delete</button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
        `;
    } catch (err) {
        container.innerHTML = `<p class="text-red-500 text-sm">Error loading history: ${escHtml(err.message)}</p>`;
    }
}

async function viewHistoryDetail(calcId) {
    const detailEl  = document.getElementById('historyDetail');
    const contentEl = document.getElementById('historyDetailContent');
    const titleEl   = document.getElementById('historyDetailTitle');

    detailEl.style.display = 'block';
    contentEl.innerHTML    = '<p class="text-gray-500 text-sm">Loading...</p>';
    detailEl.scrollIntoView({ behavior: 'smooth' });

    try {
        const res  = await fetch(`/api/history/${calcId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        const { calc, bids, historicalAuctions: ha } = data;
        titleEl.textContent = `${calc.name || 'Unnamed'} — ${formatCurrency(calc.sum_amount)}, Month ${calc.auction_month}/${calc.total_months}`;

        const haHtml = ha.length === 0
            ? '<p class="text-gray-500 text-sm">None</p>'
            : ha.map(a => `<span class="inline-block bg-gray-100 rounded px-2 py-1 text-xs mr-2 mb-1">Month ${a.month}: ${formatCurrency(a.amount)}</span>`).join('');

        contentEl.innerHTML = `
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              ${statCard('Sum Amount',    formatCurrency(calc.sum_amount))}
              ${statCard('Auction Month', calc.auction_month + ' / ' + calc.total_months)}
              ${statCard('Best Bid',      formatCurrency(calc.best_auction_amount), 'text-blue-700')}
              ${statCard('Net Gain',      formatCurrency(calc.net_gain), calc.net_gain >= 0 ? 'text-green-600' : 'text-red-600')}
              ${statCard('Commission',    formatCurrency(calc.commission))}
              ${statCard('Interest Rate', (calc.interest_rate * 100).toFixed(1) + '% ' + calc.interest_type)}
              ${statCard('Tax Rate',      (calc.tax_rate * 100).toFixed(0) + '%')}
              ${statCard('Past Benefits', formatCurrency(calc.past_benefits))}
            </div>
            <div class="mb-4">
              <p class="text-sm font-medium text-gray-700 mb-2">Historical Auctions:</p>
              ${haHtml}
            </div>
            <div class="overflow-x-auto">
              <table class="min-w-full divide-y divide-gray-200 text-sm">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Bid %</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Bid Amount</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Received</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Interest</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Net Gain</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">ROI %</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Rating</th>
                  </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
                  ${bids.map(b => {
                    const gc = b.net_gain >= 0 ? 'text-green-600' : 'text-red-600';
                    return `
                      <tr>
                        <td class="px-4 py-2 font-medium">${b.bid_percent}%</td>
                        <td class="px-4 py-2">${formatCurrency(b.bid_amount)}</td>
                        <td class="px-4 py-2">${formatCurrency(b.amount_received)}</td>
                        <td class="px-4 py-2">${formatCurrency(b.interest_earned)}</td>
                        <td class="px-4 py-2 font-semibold ${gc}">${formatCurrency(b.net_gain)}</td>
                        <td class="px-4 py-2 ${gc}">${b.roi_percentage.toFixed(1)}%</td>
                        <td class="px-4 py-2">
                          <span class="px-2 py-1 text-xs font-medium rounded bg-gray-100 text-gray-800">
                            ${escHtml(b.recommendation)}
                          </span>
                        </td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
        `;
    } catch (err) {
        contentEl.innerHTML = `<p class="text-red-500 text-sm">Error: ${escHtml(err.message)}</p>`;
    }
}

function statCard(label, value, valueClass = 'text-gray-900') {
    return `
        <div class="bg-gray-50 rounded-lg p-3 border border-gray-200">
            <p class="text-xs text-gray-500">${escHtml(label)}</p>
            <p class="text-sm font-semibold ${valueClass} mt-1">${escHtml(String(value))}</p>
        </div>`;
}

async function deleteHistoryItem(calcId) {
    if (!confirm('Delete this saved calculation?')) return;
    try {
        const res = await fetch(`/api/history/${calcId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error((await res.json()).error);
        showToast('Deleted.');
        closeHistoryDetail();
        loadHistory();
    } catch (err) {
        showToast('Delete failed: ' + err.message, true);
    }
}

function closeHistoryDetail() {
    document.getElementById('historyDetail').style.display = 'none';
}

// Prevent XSS in dynamic HTML
function escHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    updateSliderValues();
    handleCommissionTypeChange();
    updateMonthOptions();
    updateHistoricalAuctionsList();

    document.getElementById('auctionMonth').addEventListener('input', updateMonthOptions);
    document.getElementById('sumAmount').addEventListener('input', () => {
        updateHistoricalAuctionsList(); // refresh dividend display
        updateCommissionNote();
    });
    document.getElementById('customBidAmount').addEventListener('keypress', e => {
        if (e.key === 'Enter') analyzeCustomBid();
    });
});
