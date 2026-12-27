document.addEventListener('DOMContentLoaded', () => {
    const analyticsContext = () => window.htsAnalytics?.context() || {};
    const form = document.getElementById('classify-form');
    const textarea = document.getElementById('product-titles');
    const destination = document.getElementById('destination');
    document.querySelectorAll('a[href="#classify"]').forEach(link => {
        link.addEventListener('click', event => {
            const section = document.getElementById('classify');
            if (!section || !textarea) return;
            event.preventDefault();
            history.replaceState(null, '', '#classify');
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
            window.setTimeout(() => textarea.focus({ preventScroll: true }), reduceMotion ? 0 : 450);
        });
    });
    // ISO 3166-1 destinations, excluding India (the country of export).
    const codes = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    codes.map(code => new Option(names.of(code), code))
        .sort((a, b) => a.text.localeCompare(b.text, 'en'))
        .forEach(option => destination.add(option));
    const submitBtn = document.getElementById('submit-btn');
    const btnText = submitBtn.querySelector('.btn-label');
    const spinner = submitBtn.querySelector('.spinner');
    
    const resultsPanel = document.getElementById('results-panel');
    const resultsBody = document.getElementById('results-body');
    const progressContainer = document.getElementById('progress-container');
    const progressBarFill = document.getElementById('progress-bar-fill');
    const progressText = document.getElementById('progress-text');
    const progressSpeed = document.getElementById('progress-speed');
    const progressActivity = document.getElementById('progress-activity');
    const stopBtn = document.getElementById('stop-btn');
    const activeRequestProgress = new Map();
    let lastRequestTiming = null;
    const formatElapsed = ms => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
    function renderProgressActivity() {
        if (!progressActivity) return;
        if (activeRequestProgress.size) {
            const longest = [...activeRequestProgress.values()].sort((a, b) => b.elapsedMs - a.elapsedMs)[0];
            const activeCount = activeRequestProgress.size;
            progressActivity.textContent = `${longest.stage} · ${formatElapsed(longest.stageElapsedMs)} in this step · ${formatElapsed(longest.elapsedMs)} total${activeCount > 1 ? ` · ${activeCount} items processing` : ''}`;
        } else if (lastRequestTiming) {
            const stageSummary = Object.entries(lastRequestTiming.stageTimings || {})
                .filter(([, ms]) => ms >= 100)
                .map(([stage, ms]) => `${stage}: ${formatElapsed(ms)}`)
                .join(' · ');
            progressActivity.textContent = `Last item: ${formatElapsed(lastRequestTiming.elapsedMs)} total${stageSummary ? ` · ${stageSummary}` : ''}`;
        } else {
            progressActivity.textContent = '';
        }
    }

    // ── CSV Upload Elements ──
    const csvFileInput = document.getElementById('csv-file-input');
    const csvUploadArea = document.getElementById('csv-upload-area');
    const csvPreview = document.getElementById('csv-preview');
    const csvPreviewCount = document.getElementById('csv-preview-count');
    const csvPreviewList = document.getElementById('csv-preview-list');
    const csvClearBtn = document.getElementById('csv-clear-btn');
    const inputTabs = document.querySelectorAll('.input-tab');
    const inputPanels = document.querySelectorAll('.input-method-panel');

    let csvItems = [];
    let isProcessing = false;
    let activeRunController = null;

    // ── Delimited-text Parsing (CSV / TSV) ──
    // Character-scanning parser: CRLF-safe, BOM-safe, quoted fields may
    // contain commas AND newlines. Delimiter auto-detected (, ; or tab).
    function parseDelimited(text) {
        if (typeof text !== 'string') return [];
        text = text.replace(/^\uFEFF/, ''); // Excel BOM

        const firstLine = text.split(/\r\n|\r|\n/).find(l => l.trim()) || '';
        let delimiter = ',';
        const counts = { ',': 0, ';': 0, '\t': 0 };
        let dq = false;
        for (const ch of firstLine) {
            if (ch === '"') dq = !dq;
            else if (!dq && counts[ch] !== undefined) counts[ch]++;
        }
        if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) delimiter = ';';
        else if (counts['\t'] > counts[',']) delimiter = '\t';

        const rows = [];
        let row = [], field = '', inQuotes = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (inQuotes) {
                if (ch === '"') {
                    if (text[i + 1] === '"') { field += '"'; i++; }
                    else inQuotes = false;
                } else field += ch;
            } else if (ch === '"' && field === '') {
                inQuotes = true;
            } else if (ch === delimiter) {
                row.push(field); field = '';
            } else if (ch === '\r' || ch === '\n') {
                if (ch === '\r' && text[i + 1] === '\n') i++; // swallow CRLF pair
                row.push(field); field = '';
                rows.push(row); row = [];
            } else {
                field += ch;
            }
        }
        if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
        return rows.filter(r => r.some(c => String(c).trim() !== ''));
    }

    function normalizeHeader(h) {
        return String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    // Pick the product-title column from a parsed table (rows[0] = header).
    // Preference: known names, then header containing title/product, then col 0.
    function extractItemsFromRows(rows) {
        if (!rows || rows.length === 0) return { items: [], column: null };
        const headers = rows[0].map(normalizeHeader);
        const wanted = ['producttitle', 'title', 'productname', 'product', 'name', 'itemname', 'item', 'description', 'asin', 'url'];
        let col = -1;
        for (const w of wanted) { col = headers.indexOf(w); if (col !== -1) break; }
        if (col === -1) col = headers.findIndex(h => h.includes('title') || h.includes('product'));
        if (col === -1) col = 0;

        const items = [];
        for (let i = 1; i < rows.length; i++) {
            const v = rows[i][col];
            if (v !== undefined && v !== null && String(v).trim() !== '') items.push(String(v).trim());
        }
        return { items, column: rows[0][col] !== undefined ? String(rows[0][col]) : null };
    }

    function parseCSV(text) {
        return extractItemsFromRows(parseDelimited(text)).items;
    }

    // ── Minimal XLSX reader (no dependencies) ──
    // XLSX is a zip of XML; inflate entries with DecompressionStream, then
    // read shared strings + first worksheet into rows of cell values.
    async function unzipEntry(buf, name) {
        const bytes = new Uint8Array(buf);
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        let eocd = -1;
        for (let i = bytes.length - 22; i >= 0; i--) {
            if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
        }
        if (eocd === -1) throw new Error('Not a valid XLSX (zip) file.');
        const cdCount = dv.getUint16(eocd + 10, true);
        let off = dv.getUint32(eocd + 16, true);
        let target = null;
        for (let n = 0; n < cdCount; n++) {
            if (dv.getUint32(off, true) !== 0x02014b50) break;
            const method = dv.getUint16(off + 10, true);
            const cSize = dv.getUint32(off + 20, true);
            const nameLen = dv.getUint16(off + 28, true);
            const extraLen = dv.getUint16(off + 30, true);
            const commentLen = dv.getUint16(off + 32, true);
            const lho = dv.getUint32(off + 42, true);
            const fname = new TextDecoder().decode(bytes.subarray(off + 46, off + 46 + nameLen));
            if (fname === name) { target = { method, cSize, lho }; break; }
            off += 46 + nameLen + extraLen + commentLen;
        }
        if (!target) return null;
        const lNameLen = dv.getUint16(target.lho + 26, true);
        const lExtraLen = dv.getUint16(target.lho + 28, true);
        const start = target.lho + 30 + lNameLen + lExtraLen;
        const raw = bytes.subarray(start, start + target.cSize);
        if (target.method === 0) return new TextDecoder().decode(raw);
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return await new Response(stream).text();
    }

    async function parseXLSX(file) {
        const buf = await file.arrayBuffer();
        const sharedXml = await unzipEntry(buf, 'xl/sharedStrings.xml');
        const shared = [];
        if (sharedXml) {
            const doc = new DOMParser().parseFromString(sharedXml, 'text/xml');
            doc.querySelectorAll('si').forEach(si => {
                shared.push([...si.querySelectorAll('t')].map(t => t.textContent).join(''));
            });
        }
        let sheetXml = await unzipEntry(buf, 'xl/worksheets/sheet1.xml');
        if (!sheetXml) sheetXml = await unzipEntry(buf, 'xl/worksheets/sheet.xml');
        if (!sheetXml) throw new Error('No worksheet found in this XLSX file.');
        const doc = new DOMParser().parseFromString(sheetXml, 'text/xml');
        const rows = [];
        doc.querySelectorAll('row').forEach(rEl => {
            const cells = [];
            rEl.querySelectorAll('c').forEach(cEl => {
                const ref = cEl.getAttribute('r') || '';
                const colMatch = ref.match(/^[A-Z]+/);
                let colIdx = 0;
                if (colMatch) {
                    for (const ch of colMatch[0]) colIdx = colIdx * 26 + (ch.charCodeAt(0) - 64);
                    colIdx -= 1;
                }
                const type = cEl.getAttribute('t');
                const vEl = cEl.querySelector('v');
                const isEl = cEl.querySelector('is');
                let val = '';
                if (type === 's' && vEl) val = shared[parseInt(vEl.textContent, 10)] ?? '';
                else if (type === 'inlineStr' && isEl) val = [...isEl.querySelectorAll('t')].map(t => t.textContent).join('');
                else if (vEl) val = vEl.textContent;
                cells[colIdx] = val;
            });
            if (cells.some(v => String(v ?? '').trim() !== '')) rows.push(cells.map(v => v ?? ''));
        });
        return rows;
    }

    // ── Render CSV Preview ──
    function renderCSVPreview(items) {
        csvPreviewCount.textContent = `${items.length} item${items.length !== 1 ? 's' : ''}`;
        csvPreviewList.innerHTML = items.slice(0, 50).map((item, idx) => 
            `<div class="csv-preview-item">${idx + 1}. ${escapeHTML(item)}</div>`
        ).join('');
        if (items.length > 50) {
            csvPreviewList.innerHTML += `<div class="csv-preview-item" style="color: var(--text-muted); font-style: italic;">... and ${items.length - 50} more items</div>`;
        }
        csvPreview.classList.remove('hidden');
        csvUploadArea.classList.add('hidden');
    }

    // ── Clear CSV ──
    function clearCSV() {
        csvItems = [];
        csvFileInput.value = '';
        csvPreview.classList.add('hidden');
        csvUploadArea.classList.remove('hidden');
    }

    // ── Tab Switching ──
    inputTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const method = tab.dataset.method;
            inputTabs.forEach(t => {
                const selected = t === tab;
                t.classList.toggle('active', selected);
                t.setAttribute('aria-selected', String(selected));
                t.tabIndex = selected ? 0 : -1;
            });
            inputPanels.forEach(panel => {
                const active = panel.dataset.method === method;
                panel.classList.toggle('active', active);
                panel.hidden = !active;
            });

            // A required-but-hidden textarea blocks submission silently
            // ("invalid form control not focusable"), making Classify look
            // dead on the CSV tab. Require it only while Paste is showing.
            textarea.required = method === 'textarea';
        });

        tab.addEventListener('keydown', event => {
            const tabs = Array.from(inputTabs);
            const currentIndex = tabs.indexOf(tab);
            let nextIndex = currentIndex;
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabs.length;
            else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
            else if (event.key === 'Home') nextIndex = 0;
            else if (event.key === 'End') nextIndex = tabs.length - 1;
            else return;
            event.preventDefault();
            tabs[nextIndex].focus();
            tabs[nextIndex].click();
        });
    });

    // ── Drag and Drop ──
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        csvUploadArea.addEventListener(eventName, preventDefaults, false);
        document.body.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        csvUploadArea.addEventListener(eventName, () => csvUploadArea.classList.add('drag-over'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        csvUploadArea.addEventListener(eventName, () => csvUploadArea.classList.remove('drag-over'), false);
    });

    csvUploadArea.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) handleCSVFile(files[0]);
    }, false);

    // ── File Input ──
    csvFileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleCSVFile(e.target.files[0]);
    });

    async function handleCSVFile(file) {
        const lowerName = file.name.toLowerCase();
        const isCSV = lowerName.endsWith('.csv');
        const isXLSX = lowerName.endsWith('.xlsx');
        if (!isCSV && !isXLSX) {
            alert('Please select a CSV or XLSX file.');
            return;
        }

        try {
            let items = [];
            if (isXLSX) {
                const rows = await parseXLSX(file);
                items = extractItemsFromRows(rows).items;
            } else {
                const text = await file.text();
                items = parseCSV(text);
            }
            if (items.length === 0) {
                alert('No valid product titles found in CSV. Ensure it has a column named "product_title", "title", "product", or "name".');
                return;
            }
            csvItems = items;
            renderCSVPreview(items);

            // Auto-switch to CSV tab if on textarea tab
            const csvTab = document.querySelector('.input-tab[data-method="csv"]');
            if (!csvTab.classList.contains('active')) {
                csvTab.click();
            }
        } catch (err) {
            console.error('File parse error:', err);
            alert('Error parsing file: ' + err.message);
        }
    }

    // ── Clear Button ──
    csvClearBtn.addEventListener('click', clearCSV);

    // ── Amazon.in URL scraping via Scrape.do ──────────────────────────
    const AMAZON_IN_REGEX = /^https?:\/\/(?:www\.)?amazon\.in\//i;

    async function scrapeAmazonProduct(url, signal) {
        try {
            const response = await fetch('/api/scrape-amazon', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url }),
                signal: signal
                    ? AbortSignal.any([signal, AbortSignal.timeout(65000)])
                    : AbortSignal.timeout(65000)
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || `Scrape failed: ${response.status}`);
            return data; // { title, image, url }
        } catch (err) {
            console.warn('Scrape.do fetch failed for', url, err);
            return null;
        }
    }

    async function preprocessItems(rawItems, signal, onScrapeProgress) {
        const results = [];
        const amazonUrls = rawItems.filter(item => AMAZON_IN_REGEX.test(item.trim()));

        if (amazonUrls.length > 0) {
            // Show a brief toast/notification that we're fetching product details
            const toast = document.createElement('div');
            toast.className = 'scrape-toast';
            toast.textContent = `Fetching product details for ${amazonUrls.length} Amazon.in link${amazonUrls.length > 1 ? 's' : ''}...`;
            document.body.appendChild(toast);
            setTimeout(() => toast.classList.add('show'), 10);

            // Scrape each Amazon URL in parallel
            let scrapeCompleted = 0;
            const scrapePromises = amazonUrls.map(url =>
                scrapeAmazonProduct(url.trim(), signal).finally(() => onScrapeProgress?.(++scrapeCompleted, amazonUrls.length))
            );
            const scrapeResults = await Promise.all(scrapePromises);

            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);

            // Build lookup map url -> scraped data
            const scrapeMap = new Map();
            amazonUrls.forEach((url, idx) => {
                scrapeMap.set(url.trim(), scrapeResults[idx]);
            });

            for (const item of rawItems) {
                const trimmed = item.trim();
                if (AMAZON_IN_REGEX.test(trimmed)) {
                    const scrapeData = scrapeMap.get(trimmed);
                    if (scrapeData?.title) {
                        results.push({
                            original: trimmed,
                            title: scrapeData.title,
                            image: scrapeData.image,
                            isAmazon: true
                        });
                    } else {
                        results.push({ original: trimmed, title: trimmed, image: null, isAmazon: true, scrapeFailed: true });
                    }
                } else {
                    results.push({ original: trimmed, title: trimmed, image: null, isAmazon: false });
                }
            }
        } else {
            for (const item of rawItems) {
                const trimmed = item.trim();
                results.push({ original: trimmed, title: trimmed, image: null, isAmazon: false });
            }
        }
        return results;
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isProcessing) return;
        
        const destinationName = destination.value ? destination.selectedOptions[0].text : 'Not selected';
        
        // Get items from active input method
        const activeTab = document.querySelector('.input-tab.active');
        const activeMethod = activeTab ? activeTab.dataset.method : 'textarea';
        
        let rawItems = [];
        if (activeMethod === 'csv') {
            rawItems = csvItems;
        } else {
            const text = textarea.value.trim();
            rawItems = text.split('\n').map(s => s.trim()).filter(s => s.length > 0);
        }

        // Fallback: an uploaded CSV should classify even if the active-tab
        // state ever desyncs from the uploaded file.
        if (rawItems.length === 0 && csvItems.length > 0) rawItems = csvItems;

        if (rawItems.length === 0) {
            alert('Please enter product titles or upload a CSV file with product data.');
            return;
        }

        isProcessing = true;
        let isStopped = false;
        activeRunController = new AbortController();
        submitBtn.disabled = true;
        btnText.textContent = 'Preparing...';
        btnText.classList.remove('hidden');
        spinner.classList.remove('hidden');
        resultsPanel.classList.remove('hidden');
        resultsBody.innerHTML = '';
        progressContainer.classList.remove('hidden');
        progressBarFill.style.width = '0%';
        progressBarFill.setAttribute('aria-valuenow', '0');
        progressText.textContent = 'Preparing product details (0%)';
        progressSpeed.textContent = '';
        activeRequestProgress.clear();
        lastRequestTiming = null;
        renderProgressActivity();
        stopBtn.classList.remove('hidden');
        stopBtn.disabled = false;
        stopBtn.textContent = 'Stop Processing';
        stopBtn.onclick = () => {
            isStopped = true;
            stopBtn.disabled = true;
            stopBtn.textContent = 'Stopping...';
            progressText.textContent = 'Stopping processing...';
            activeRunController?.abort();
        };

        const finishRun = () => {
            stopBtn.classList.add('hidden');
            stopBtn.onclick = null;
            submitBtn.disabled = false;
            btnText.textContent = 'Classify Items';
            btnText.classList.remove('hidden');
            spinner.classList.add('hidden');
            activeRunController = null;
            isProcessing = false;
        };

        // Pre-process items: scrape Amazon.in URLs for title & image first (non-blocking)
        let classifiedItems = rawItems.map(item => ({ original: item, title: item, isAmazon: false }));
        try {
            classifiedItems = await preprocessItems(rawItems, activeRunController.signal, (done, total) => {
                const pct = Math.round((done / total) * 15);
                progressBarFill.style.width = `${pct}%`;
                progressBarFill.setAttribute('aria-valuenow', String(pct));
                progressText.textContent = `Preparing product details: ${done} / ${total} (${pct}%)`;
            });
        } catch (err) {
            console.warn('Amazon pre-scrape failed, classifying with original titles:', err);
        }

        if (isStopped) {
            progressText.textContent = 'Stopped during preparation (0%)';
            finishRun();
            return;
        }

        // UI Reset
        btnText.textContent = 'Classifying...';
        const resultsSummary = document.getElementById('results-summary');
        if (resultsSummary) resultsSummary.classList.remove('hidden');

        // Initialize rows
        const rows = [];
        classifiedItems.forEach((item, index) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${escapeHTML(item.title || item.original)}</td>
                <td>${escapeHTML(destinationName)}</td>
                <td class="col-refined">-</td>
                <td class="col-desc">-</td>
                <td class="col-itc">-</td>
                <td class="col-policy">-</td>
                <td class="col-bcd">-</td>
                <td class="col-status"><span class="status-badge status-pending">Pending</span></td>
                <td class="col-actions"><button type="button" class="teach-btn hidden" data-title="${escapeHTML(item.title || item.original)}">✏️ Teach</button></td>
            `;
            resultsBody.appendChild(tr);
            rows.push(tr);
        });

        // Concurrency settings for high throughput (8 concurrent workers for bulk items)
        const CONCURRENCY = 8;
        let completedCount = 0;
        let successCount = 0;
        let errorCount = 0;
        let detailCount = 0;
        // Use classified items (scraped Amazon titles fall back to originals)
        const workingItems = classifiedItems.map(c => c.title || c.original || '');
        const totalItems = workingItems.length;
        await trackEvent('classify', 'classify', `items:${totalItems}`, totalItems);
        const startTime = Date.now();

        function updateProgress() {
            const pct = totalItems > 0 ? 15 + Math.round((completedCount / totalItems) * 85) : 100;
            progressBarFill.style.width = `${pct}%`;
            progressBarFill.setAttribute('aria-valuenow', String(pct));
            const elapsedSec = (Date.now() - startTime) / 1000;
            const rate = elapsedSec > 0.5 ? (completedCount / elapsedSec).toFixed(1) : '0';
            progressText.textContent = `Classified: ${completedCount} / ${totalItems} (${pct}%) • Success: ${successCount} • Needs detail: ${detailCount} • Errors: ${errorCount}`;
            progressSpeed.textContent = `Speed: ${rate} items/sec`;
            const sTotal = document.getElementById('summary-total');
            const sSuccess = document.getElementById('summary-success');
            const sDetail = document.getElementById('summary-detail');
            const sError = document.getElementById('summary-error');
            if (sTotal) sTotal.textContent = completedCount;
            if (sSuccess) sSuccess.textContent = successCount;
            if (sDetail) sDetail.textContent = detailCount;
            if (sError) sError.textContent = errorCount;
        }

        updateProgress();

        async function processItem(i) {
            if (isStopped) return;
            const row = rows[i];
            const statusCell = row.querySelector('.col-status');
            statusCell.innerHTML = '<span class="status-badge status-processing">Starting… 0.0s</span>';

            // Only auto-scroll on small batches to prevent browser jank on 1000 items
            if (totalItems <= 15) {
                row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }

            let requestWasAborted = false;
            const requestId = crypto.randomUUID();
            const requestStartedAt = Date.now();
            const progressController = new AbortController();
            let latestProgress = null;
            let progressPollBusy = false;
            const seconds = ms => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
            activeRequestProgress.set(requestId, { stage: 'Starting classification', elapsedMs: 0, stageElapsedMs: 0 });
            renderProgressActivity();
            const refreshClassificationProgress = async () => {
                if (progressPollBusy || progressController.signal.aborted) return;
                progressPollBusy = true;
                try {
                    const progressResponse = await fetch(`/api/classify-progress/${encodeURIComponent(requestId)}`, {
                        cache: 'no-store',
                        signal: progressController.signal
                    });
                    if (!progressResponse.ok) return;
                    latestProgress = await progressResponse.json();
                    activeRequestProgress.set(requestId, latestProgress);
                    renderProgressActivity();
                    if (!latestProgress.complete) {
                        const currentSeconds = seconds(latestProgress.elapsedMs);
                        const stageSeconds = seconds(latestProgress.stageElapsedMs);
                        statusCell.innerHTML = `<span class="status-badge status-processing" title="Current stage: ${escapeHTML(latestProgress.stage)} for ${stageSeconds}">${escapeHTML(latestProgress.stage)} · ${currentSeconds}</span>`;
                    }
                } catch (progressError) {
                    if (progressError.name !== 'AbortError') console.debug('Classification progress is temporarily unavailable.');
                } finally {
                    progressPollBusy = false;
                }
            };
            const progressTimer = setInterval(refreshClassificationProgress, 900);
            try {
                const classifyRequest = () => fetch('/api/classify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ productTitle: workingItems[i], requestId, ...analyticsContext() }),
                    signal: activeRunController.signal
                });
                refreshClassificationProgress();
                let response = await classifyRequest();

                // Render can briefly return an HTML gateway error while its
                // instance is waking or deploying. Retry transient gateway
                // responses so local tariff matches can finish normally.
                for (let attempt = 0; [502, 503, 504].includes(response.status) && attempt < 2; attempt++) {
                    statusCell.innerHTML = `<span class="status-badge status-processing">Server waking — retrying ${attempt + 1}/2...</span>`;
                    await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 2500 : 5000));
                    response = await classifyRequest();
                }

                // Transient bulk failures (free-tier 429/timeout during heading
                // extraction) surface as 422 "needs detail". Retry once — the
                // classification usually succeeds on a second attempt.
                if (response.status === 422) {
                    const firstText = await response.clone().text();
                    let alreadyDetail = false;
                    try { alreadyDetail = !!JSON.parse(firstText).error; } catch { /* keep false */ }
                    if (alreadyDetail) {
                        await new Promise(r => setTimeout(r, 1500));
                        const retry = await fetch('/api/classify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ productTitle: workingItems[i], requestId, ...analyticsContext() }),
                            signal: activeRunController.signal
                        });
                        if (retry.ok) response = retry;
                    }
                }

                while (progressPollBusy) await new Promise(resolve => setTimeout(resolve, 25));
                await refreshClassificationProgress();
                while (progressPollBusy) await new Promise(resolve => setTimeout(resolve, 25));

                let data;
                const text = await response.text();
                try {
                    data = JSON.parse(text);
                } catch {
                    if (!response.ok) {
                        throw new Error(`Temporary gateway error ${response.status}. The server may be waking or deploying; please retry shortly.`);
                    } else {
                        throw new Error('Invalid JSON response from server.');
                    }
                }

                if (response.status === 422) {
                    statusCell.innerHTML = `<span class="status-badge status-pending" title="Classification request completed in ${seconds(latestProgress?.elapsedMs || Date.now() - requestStartedAt)}">Needs detail · ${seconds(latestProgress?.elapsedMs || Date.now() - requestStartedAt)}</span>`;
                    row.querySelector('.col-desc').textContent = data.error;
                    detailCount++;
                    return;
                }
                if (!response.ok) {
                    const errMsg = data.details || data.error || `Server error ${response.status}`;
                    throw new Error(errMsg);
                }
                
                if (data.data) {
                    row.querySelector('.col-refined').textContent = data.data.productName || 'N/A';
                    if (data.data.listing) {
                        const { title, details } = data.data.listing;
                        row.querySelector('.col-refined').textContent = `${title} — ${details ? 'Image observation: ' + details : 'Listing title only'}`;
                    }
                    row.querySelector('.col-desc').textContent = data.data.articleDescription || 'N/A';
                    if (data.data.india) {
                        row.querySelector('.col-itc').textContent = data.data.india.itcCode || 'N/A';
                        row.querySelector('.col-policy').textContent = data.data.india.importPolicy || 'N/A';
                        row.querySelector('.col-bcd').textContent = data.data.india.indiaDuty || 'N/A';
                    }
                    
                    // Display GSTZen validation if available
                    if (data.data.gstzen) {
                        const gstzen = data.data.gstzen;
                        let gstzenText = 'N/A';
                        if (gstzen.valid === true) {
                            gstzenText = '✅ Valid';
                        } else if (gstzen.valid === false) {
                            gstzenText = '❌ Invalid';
                        } else if (gstzen.valid === null) {
                            gstzenText = gstzen.error || 'Not enabled';
                        }
                        if (gstzen.description) {
                            gstzenText += `: ${gstzen.description}`;
                        }
                        if (gstzen.gstRate) {
                            gstzenText += ` (GST: ${gstzen.gstRate})`;
                        }
                        // Add to article description column or create a new display
                        const descCell = row.querySelector('.col-desc');
                        if (descCell) {
                            descCell.textContent += `\n[GSTZen] ${gstzenText}`;
                        }
                    }
                } else {
                    row.querySelector('.col-desc').textContent = data.result || '';
                }

                const totalSeconds = latestProgress?.elapsedMs || (Date.now() - requestStartedAt);
                const timingDetails = latestProgress?.stageTimings
                    ? Object.entries(latestProgress.stageTimings).map(([stage, ms]) => `${stage}: ${seconds(ms)}`).join(' · ')
                    : 'Total request time';
                statusCell.innerHTML = `<span class="status-badge status-success" title="${escapeHTML(timingDetails)}">Done · ${seconds(totalSeconds)}</span>`;
                const teachBtn = row.querySelector('.teach-btn');
                if (teachBtn) teachBtn.classList.remove('hidden');
                successCount++;

            } catch (err) {
                if (isStopped && err.name === 'AbortError') {
                    requestWasAborted = true;
                    statusCell.innerHTML = '<span class="status-badge status-pending">Stopped</span>';
                    return;
                }
                statusCell.innerHTML = `<span class="status-badge status-error" title="Request time: ${seconds(latestProgress?.elapsedMs || Date.now() - requestStartedAt)}">Error · ${seconds(latestProgress?.elapsedMs || Date.now() - requestStartedAt)}</span>`;
                row.querySelector('.col-desc').textContent = err.message;
                const teachBtn = row.querySelector('.teach-btn');
                if (teachBtn) teachBtn.classList.remove('hidden');
                errorCount++;
            } finally {
                clearInterval(progressTimer);
                progressController.abort();
                activeRequestProgress.delete(requestId);
                lastRequestTiming = latestProgress || { elapsedMs: Date.now() - requestStartedAt, stageTimings: {} };
                renderProgressActivity();
                if (!requestWasAborted) {
                    completedCount++;
                    updateProgress();
                }
            }
        }

        // Concurrency Worker Pool
        let nextIndex = 0;
        async function worker() {
            while (nextIndex < totalItems && !isStopped) {
                const i = nextIndex++;
                await processItem(i);
            }
        }

        const workers = [];
        const workerCount = Math.min(CONCURRENCY, totalItems);
        for (let w = 0; w < workerCount; w++) {
            workers.push(worker());
        }
        await Promise.all(workers);

        if (isStopped) {
            progressText.textContent = `Stopped: ${completedCount} / ${totalItems} completed`;
        } else {
            progressBarFill.style.width = '100%';
            progressBarFill.setAttribute('aria-valuenow', '100');
            progressText.textContent = `Complete: ${completedCount} / ${totalItems} items (100%) • Success: ${successCount} • Needs detail: ${detailCount} • Errors: ${errorCount}`;
        }
        finishRun();
    });

    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g, 
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag] || tag)
        );
    }
    // ── Event tracking: fire clicks / events to /api/analytics/event ──
    async function trackEvent(event, category, label, value) {
        try { await window.htsAnalytics?.track(event, category, label, value); } catch { /* analytics never blocks the UI */ }
    }

    const downloadBtn = document.getElementById('download-btn');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', async () => {
            const rows = Array.from(resultsBody.querySelectorAll('tr'));
            if (rows.length === 0) {
                alert('No results to download yet.');
                return;
            }
            await trackEvent('download', 'download', 'csv', rows.length);

            let csvContent = "Original Title,Export Destination,Refined Name,Article Description,ITC-HS Code,India Import Policy,India BCD,Status\n";

            rows.forEach(row => {
                const cols = Array.from(row.querySelectorAll('td:not(.col-actions)')).map(td => {
                    let text = td.innerText.replace(/"/g, '""'); // escape quotes
                    return `"${text}"`; // wrap in quotes to handle commas
                });
                csvContent += cols.join(',') + "\n";
            });

            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.setAttribute('href', url);
            link.setAttribute('download', 'hs_code_classifications.csv');
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        });
    }
});

// ── Live API Status Checker ──
function updateIndicator(id, isOnline) {
    const el = document.getElementById(id);
    if (!el) return;
    // Preserve the base classes (api-status-item) — replacing className wholesale
    // dropped pill styling and the status-dot layout.
    el.classList.remove('online', 'offline', 'checking', 'disabled');
    el.classList.add(isOnline ? 'online' : 'offline');
}

function checkApiStatus() {
    // Reset active APIs to checking
    ['status-server', 'status-brain', 'status-icegate', 'status-gstzen'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.remove('online', 'offline', 'checking', 'disabled');
            el.classList.add('checking');
        }
    });

    // HTSC is turned off: ensure it remains pinned as disabled with 'HTSC: Off'
    const usitcEl = document.getElementById('status-usitc');
    if (usitcEl) {
        usitcEl.className = 'api-status disabled';
        const txt = usitcEl.querySelector('.status-text');
        if (txt) txt.textContent = 'HTSC: Off';
    }

    fetch('/api/ping')
        .then(response => {
            if (!response.ok) throw new Error('API returned non-ok status');
            return response.json();
        })
        .then(data => {
            updateIndicator('status-server', data.server);
            updateIndicator('status-brain', data.huggingFace || data.openRouter);
            const brainLabel = document.getElementById('brain-label');
            if (brainLabel && data.brain) {
                brainLabel.textContent = data.brain.includes('Qwen') ? 'Qwen 3.8' : 'AI Brain';
            }
            
            // HTSC (USITC) status: show disabled / Off cleanly when turned off
            const usitcEl = document.getElementById('status-usitc');
            if (usitcEl) {
                if (data.usitc === 'disabled' || data.usitc === false) {
                    usitcEl.className = 'api-status disabled';
                    usitcEl.querySelector('.status-text').textContent = 'HTSC: Off';
                } else {
                    usitcEl.className = 'api-status online';
                    usitcEl.querySelector('.status-text').textContent = 'HTSC: On';
                }
            }

            // ICEGate status
            const iceEl = document.getElementById('status-icegate');
            if (iceEl) {
                iceEl.className = data.icegate ? 'api-status online' : 'api-status offline';
                iceEl.querySelector('.status-text').textContent = 'ICEGate';
            }

            // GSTZen HSN Validator status
            const gstzenEl = document.getElementById('status-gstzen');
            if (gstzenEl) {
                if (data.gstzen === 'disabled' || data.gstzen === false) {
                    gstzenEl.className = 'api-status disabled';
                    gstzenEl.querySelector('.status-text').textContent = 'GSTZen: Off';
                } else if (data.gstzen === true) {
                    gstzenEl.className = 'api-status online';
                    gstzenEl.querySelector('.status-text').textContent = 'GSTZen: On';
                } else {
                    gstzenEl.className = 'api-status offline';
                    gstzenEl.querySelector('.status-text').textContent = 'GSTZen: Error';
                }
            }
        })
        .catch(error => {
            console.error('API Status Check Failed:', error);
            updateIndicator('status-server', false);
            updateIndicator('status-brain', false);
            const usitcEl = document.getElementById('status-usitc');
            if (usitcEl) {
                usitcEl.className = 'api-status disabled';
                usitcEl.querySelector('.status-text').textContent = 'HTSC: Off';
            }
            updateIndicator('status-icegate', false);
            const gstzenEl = document.getElementById('status-gstzen');
            if (gstzenEl) {
                gstzenEl.className = 'api-status offline';
                gstzenEl.querySelector('.status-text').textContent = 'GSTZen: Error';
            }
        });
}

// Check immediately on load, then every 30 seconds
checkApiStatus();
setInterval(checkApiStatus, 30000);

// ── Scroll reveal (fade-in-up entry) ──
(function initReveal() {
    const els = document.querySelectorAll('[data-reveal]');
    if (!els.length) return;
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        els.forEach(el => el.classList.add('is-revealed'));
        return;
    }
    const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-revealed');
                io.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    els.forEach(el => io.observe(el));
})();

// ── Bento tab highlight ──
document.querySelectorAll('.bento-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.bento-tab').forEach(t => t.classList.remove('is-active'));
        tab.classList.add('is-active');
        const cards = document.querySelectorAll('.bento-card');
        cards.forEach(c => c.classList.remove('is-highlighted'));
        const idx = { quick: 0, bulk: 1, catalog: 2 }[tab.dataset.tab];
        if (idx !== undefined && cards[idx]) cards[idx].classList.add('is-highlighted');
    });
});

// ── Teach Modal Logic ──
const teachModal = document.getElementById('teach-modal');
const closeModal = document.getElementById('close-modal');
const teachForm = document.getElementById('teach-form');
const teachDisplayTitle = document.getElementById('teach-display-title');
const teachOriginalTitle = document.getElementById('teach-original-title');
const teachHsCode = document.getElementById('teach-hs-code');
const teachSubmitBtn = document.getElementById('teach-submit-btn');

document.addEventListener('click', (e) => {
    if (e.target.classList.contains('teach-btn')) {
        const title = e.target.getAttribute('data-title');
        teachOriginalTitle.value = title;
        teachDisplayTitle.textContent = title;
        teachHsCode.value = '';
        teachModal.classList.remove('modal-hidden');
        teachModal.classList.add('modal-visible');
        teachHsCode.focus();
    }
});

closeModal.addEventListener('click', () => {
    teachModal.classList.add('modal-hidden');
    teachModal.classList.remove('modal-visible');
});

teachModal.addEventListener('click', (e) => {
    if (e.target === teachModal) {
        teachModal.classList.add('hidden');
    }
});

teachForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const productTitle = teachOriginalTitle.value;
    const correctHsCode = teachHsCode.value.replace(/\./g, '');

    await trackEvent('teach', 'teach', correctHsCode, 1);

    teachSubmitBtn.textContent = 'Saving...';
    teachSubmitBtn.disabled = true;

    try {
        const response = await fetch('/api/teach', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ productTitle, correctHsCode })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to save correction');
        }

        teachModal.classList.add('modal-hidden');
        teachModal.classList.remove('modal-visible');
        alert('Correction saved! Please re-run the classification to see the updated results.');
        
    } catch (err) {
        alert('Error: ' + err.message);
    } finally {
        teachSubmitBtn.textContent = 'Save Correction';
        teachSubmitBtn.disabled = false;
    }
});

// ── Feedback Modal Logic ──
const feedbackModal = document.getElementById('feedback-modal');
const closeFeedbackModal = document.getElementById('close-feedback-modal');
const feedbackForm = document.getElementById('feedback-form');
const feedbackSubmitBtn = document.getElementById('feedback-submit-btn');
const feedbackNotice = document.getElementById('feedback-notice');

document.getElementById('footer-feedback-link').addEventListener('click', (e) => {
    e.preventDefault();
    feedbackModal.classList.remove('modal-hidden');
    feedbackModal.classList.add('modal-visible');
    document.getElementById('feedback-message').focus();
});

closeFeedbackModal.addEventListener('click', () => {
    feedbackModal.classList.add('modal-hidden');
    feedbackModal.classList.remove('modal-visible');
});

feedbackModal.addEventListener('click', (e) => {
    if (e.target === feedbackModal) {
        feedbackModal.classList.add('modal-hidden');
        feedbackModal.classList.remove('modal-visible');
    }
});

feedbackForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackSubmitBtn.disabled = true;
    feedbackSubmitBtn.textContent = 'Sending...';

    try {
        const response = await fetch('/api/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                    ...analyticsContext(),
                rating: document.getElementById('feedback-rating').value,
                message: document.getElementById('feedback-message').value.trim(),
                email: document.getElementById('feedback-email').value.trim() || null,
                page: window.location.pathname + window.location.search,
                userAgent: navigator.userAgent
            })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to send feedback');

        feedbackForm.reset();
        feedbackNotice.classList.remove('hidden');
        feedbackSubmitBtn.textContent = 'Send Feedback';
        setTimeout(() => {
            feedbackNotice.classList.add('hidden');
            feedbackModal.classList.add('modal-hidden');
            feedbackModal.classList.remove('modal-visible');
        }, 1200);
    } catch (err) {
        alert('Error: ' + err.message);
    } finally {
        feedbackSubmitBtn.disabled = false;
        feedbackSubmitBtn.textContent = 'Send Feedback';
    }
});
