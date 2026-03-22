// ==UserScript==
// @name         Redmenta DEBUG Solver 2026 (v24 ORDERING FIX)
// @version      24.0
// @match        *://*.redmenta.com/*
// @grant        GM_xmlhttpRequest
// @connect      generativelanguage.googleapis.com
// ==/UserScript==

(function() {
    'use strict';
    const API_KEY = env.API_KEY; // Your Key
    const MODEL = "gemini-2.5-flash";
    const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

    const ui = document.createElement('div');
    ui.id = "solver-debug-ui";
    ui.style = "position:fixed; top:0; left:0; width:100%; height:150px; background:#000; color:#0f0; z-index:9999999; padding:15px; font-family:monospace; border-bottom:4px solid #FF00FF; box-shadow: 0 4px 20px rgba(0,0,0,0.8); overflow:hidden;";
    ui.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <b style="font-size:18px;">🚀 REDMENTA GHOST v24 (ORDERING FIX)</b>
            <button id="gm-solve-btn" style="background:#00FF00;color:#000;padding:12px 24px;border:3px solid #FF00FF;cursor:pointer;font-weight:900;border-radius:5px;">FORCE SOLVE</button>
        </div>
        <div style="font-size:12px;background:#111;padding:10px;border-radius:3px;border:1px solid #333; height:60px; overflow-y:auto;">
            <b>STATUS:</b> <span id="gm-status" style="color:#0f0">READY</span> |
            <b>AI LOG:</b> <span id="gm-log" style="color:#fff">Waiting...</span>
        </div>
    `;
    document.body.prepend(ui);
    document.documentElement.style.marginTop = "160px";

    function updateUI(status, log = null) {
        const statusEl = document.getElementById('gm-status');
        statusEl.innerText = status;
        statusEl.style.color = (status.includes("FAILED") || status.includes("ERROR")) ? "#FF0000" : "#0f0";
        if (log) document.getElementById('gm-log').innerText = log;
    }

    function getBase64FromUrl(url) {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: 'GET', url: url, responseType: 'blob',
                onload: (res) => {
                    if(res.status === 200) {
                        const reader = new FileReader();
                        reader.onloadend = () => resolve(reader.result.split(',')[1]);
                        reader.readAsDataURL(res.response);
                    } else resolve(null);
                },
                onerror: () => resolve(null)
            });
        });
    }

    document.getElementById('gm-solve-btn').onclick = async () => {
        updateUI("EXTRACTING...", "Parsing task types...");

        try {
            const sections = document.querySelectorAll('section[id^="task-"]');
            let extractedTasks = [];
            let promptParts = [];

            for (let i = 0; i < sections.length; i++) {
                const sec = sections[i];
                const header = sec.querySelector('h2');
                if (!header) continue;

                const rawText = sec.textContent.toLowerCase();
                let type = "mcq";

                // Localization Fix: Detect Hungarian keywords for Ordering
                if (rawText.includes("matching") || rawText.includes("párosítás")) type = "matching";
                else if (rawText.includes("ordering") || rawText.includes("sorrend")) type = "ordering";
                else if (rawText.includes("fill the gaps") || rawText.includes("kiegészítés") || rawText.includes("short answer")) type = "typing";

                const options = [...new Set(Array.from(sec.querySelectorAll('button, label, .task-option-text, .draggable-item'))
                    .map(el => el.textContent.replace(/\s+/g, ' ').trim())
                    .filter(t => t.length > 1))];

                extractedTasks.push({
                    taskIndex: i,
                    type: type,
                    question: header.textContent.trim(),
                    optionsAvailable: options,
                    inputBoxesToFill: sec.querySelectorAll('input, textarea, [contenteditable="true"]').length
                });

                const imgs = sec.querySelectorAll('img');
                for(let img of imgs) {
                    if (img.src && !img.src.includes('icon-') && !img.src.includes('preset_')) {
                        const b64 = await getBase64FromUrl(img.src);
                        if (b64) {
                            promptParts.push({ text: `Image for Task ${i}:` });
                            promptParts.push({ inline_data: { mime_type: "image/jpeg", data: b64 } });
                        }
                    }
                }
            }

            const instruction = `Solve these Hungarian Redmenta tasks. Return ONLY a JSON array.
            Format: {"taskIndex": i, "type": "mcq"|"typing"|"ordering"|"matching", "answers": ["Text1", "Text2"]}
            For Ordering: List the items in the correct order from top to bottom.
            Tasks: ${JSON.stringify(extractedTasks)}`;

            promptParts.unshift({ text: instruction });

            updateUI("THINKING...", "AI is calculating sequence...");

            GM_xmlhttpRequest({
                method: "POST",
                url: API_URL,
                headers: { "Content-Type": "application/json" },
                data: JSON.stringify({
                    contents: [{ parts: promptParts }],
                    generationConfig: { response_mime_type: "application/json" }
                }),
                timeout: 60000,
                onload: (res) => {
                    if (res.status !== 200) return updateUI(`ERROR ${res.status}`);
                    try {
                        const data = JSON.parse(res.responseText);
                        const aiAnswers = JSON.parse(data.candidates[0].content.parts[0].text);
                        updateUI("SUCCESS", "Labels applied.");
                        document.querySelectorAll('.ghost-badge').forEach(b => b.remove());
                        renderEngine(aiAnswers, Array.from(sections));
                    } catch (e) {
                        updateUI("PARSE ERROR");
                    }
                },
                onerror: () => updateUI("NETWORK ERROR")
            });
        } catch (e) {
            updateUI("CRASHED", e.message);
        }
    };

    function renderEngine(aiAnswers, sections) {
        aiAnswers.forEach(ansObj => {
            const sec = sections[ansObj.taskIndex];
            if (!sec || !ansObj.answers) return;

            const inputs = sec.querySelectorAll('input, textarea, .task-gap-input, [contenteditable="true"]');
            if (ansObj.type === "typing") {
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
                ansObj.answers.forEach((text, idx) => {
                    if (inputs[idx]) {
                        if (inputs[idx].tagName === 'INPUT') setter.call(inputs[idx], text);
                        else inputs[idx].innerText = text;
                        inputs[idx].style.border = "4px solid #FF00FF";
                        inputs[idx].dispatchEvent(new Event('input', { bubbles: true }));
                    }
                });
            }

            const items = Array.from(sec.querySelectorAll('button, label, .task-option-text, div'));
            ansObj.answers.forEach((ans, subIdx) => {
                const isMatch = ans.includes('=');
                const terms = isMatch ? ans.split('=').map(s => s.trim().toLowerCase()) : [ans.trim().toLowerCase()];

                terms.forEach(term => {
                    if (term.length < 1) return;
                    items.forEach(el => {
                        // Check if element has text and no large children to avoid parent-container highlighting
                        if (el.children.length > 2) return;
                        const elText = el.textContent.replace(/\s+/g, ' ').trim().toLowerCase();

                        if (elText === term || (elText.includes(term) && Math.abs(elText.length - term.length) <= 5)) {
                            if (ansObj.type === "matching") {
                                const color = ["#0f0", "#00f", "#f0f", "#ff0", "#f00"][subIdx % 5];
                                el.style.border = `5px solid ${color}`;
                                attachBadge(el, `P: ${subIdx + 1}`, "#fff", color);
                            }
                            else if (ansObj.type === "ordering") {
                                // ORDERING VISUAL FIX
                                el.style.border = "4px dashed #00FF00";
                                attachBadge(el, `RANK: ${subIdx + 1}`, "#000", "#00FF00");
                            }
                            else {
                                el.style.border = "5px solid #FF00FF";
                                el.style.backgroundColor = "transparent";
                            }
                        }
                    });
                });
            });
        });
    }

    function attachBadge(el, txt, color, bg) {
        if (el.querySelector('.ghost-badge')) return;
        if (window.getComputedStyle(el).position === 'static') el.style.position = 'relative';
        const b = document.createElement('div');
        b.className = "ghost-badge"; b.innerText = txt;
        b.style = `position:absolute; top:-15px; left:-5px; background:${bg}; color:${color}; font-weight:900; padding:4px 8px; border-radius:6px; font-size:11px; z-index:999; border:1px solid #000; pointer-events:none; white-space:nowrap;`;
        el.prepend(b);
    }
})();