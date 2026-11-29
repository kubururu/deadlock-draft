const firebaseConfig = {
    apiKey: "AIzaSyA18C9ytHmvK6n6gBASD6BYekZCbjlsjwY",
    authDomain: "deadlock-mixy-staty.firebaseapp.com",
    projectId: "deadlock-mixy-staty",
    storageBucket: "deadlock-mixy-staty.firebasestorage.app",
    messagingSenderId: "703690432848",
    appId: "1:703690432848:web:23f889e3c143a415434c55",
    measurementId: "G-KW11RCZ3FJ"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

let players = [];
let playerCounter = 0;

let souls = parseInt(localStorage.getItem('draft_souls'));
if(isNaN(souls)) souls = 1000;

let currentBet = 10;
let isGameActive = false;
let currentUserNick = null;

function saveState() {
    try {
        localStorage.setItem('draft_players', JSON.stringify(players));
        localStorage.setItem('draft_counter', playerCounter.toString());
        localStorage.setItem('draft_souls', souls.toString());
    } catch(e) {
        console.error("Błąd zapisu stanu do localStorage:", e);
    }
}

function loadState() {
    try {
        let savedPlayers = localStorage.getItem('draft_players');
        if (savedPlayers) {
            const parsed = JSON.parse(savedPlayers);
            if (Array.isArray(parsed)) {
                players = parsed;
                playerCounter = parseInt(localStorage.getItem('draft_counter')) || 0;

                players.forEach(p => {
                    if (p && p.id) {
                        const match = p.id.match(/^player-(\d+)$/);
                        if (match) {
                            const num = parseInt(match[1]);
                            if (num >= playerCounter) playerCounter = num + 1;
                        }
                    }
                });

                players.forEach(p => {
                    if (!p || !p.id) return;
                    const token = document.createElement('div');
                    token.className = 'player-token';
                    token.id = p.id;
                    token.draggable = true;
                    token.innerText = p.name;
                    token.ondragstart = drag;
                    initTouchDrag(token);

                    if(p.isCaptain) token.classList.add('captain');

                    const dropzone = document.getElementById(p.dropzoneId || 'drop-spec');
                    if(dropzone) {
                        dropzone.appendChild(token);
                        updatePlayerColor(token, dropzone.id);
                    }
                });

                const captains = players.filter(p => p.isCaptain);
                if (captains[0]) document.getElementById('cap1-slot').innerText = captains[0].name;
                if (captains[1]) document.getElementById('cap2-slot').innerText = captains[1].name;
            }
        }
    } catch(e) {
        console.error("Błąd odczytu stanu z localStorage:", e);
    }
}

function toggleBrainrot() {
    document.body.classList.toggle('brainrot-mode');
}

function clearPlayers() {
    if(confirm("Czy na pewno chcesz usunąć wszystkich zawodników z planszy i listy?\nKasyno (dusze i twój nick) pozostaną nietknięte.")) {
        localStorage.removeItem('draft_players');
        localStorage.removeItem('draft_counter');

        players = [];
        playerCounter = 0;

        document.getElementById('drop-spec').innerHTML = '';
        document.getElementById('drop-hk').innerHTML = '';
        document.getElementById('drop-am').innerHTML = '';
        document.getElementById('cap1-slot').innerText = '';
        document.getElementById('cap2-slot').innerText = '';

        updateModalLists();
        alert("Usunięto wszystkich zawodników!");
    }
}

function handleCoinflipClick(event) {
    if (event.altKey) {
        localStorage.removeItem('draft_nickname');
        currentUserNick = null;
        alert('Pamięć przeglądarki wyczyszczona. Nick kasyna został zresetowany.');
    } else {
        openModal('modal-coinflip');
    }
}

function openModal(id) {
    if (id === 'modal-stats') {
        document.getElementById(id).classList.add('active'); document.body.classList.add('modal-open');
        fetchStats();
    } else if (id === 'modal-casino') {
        currentUserNick = localStorage.getItem('draft_nickname');

        if (!currentUserNick) {
            let inputNick = prompt("Witaj w kasynie! Podaj swój nick, aby wejść:");
            if (inputNick && inputNick.trim().length > 0) {
                currentUserNick = inputNick.trim();
                localStorage.setItem('draft_nickname', currentUserNick);
            } else { return; }
        }

        let lowerNick = currentUserNick.toLowerCase();
        if (lowerNick === "ati" || lowerNick === "atquickie") {
            alert("Limity kasyna przekroczone, rób te teamy a nie kręć");
            return;
        }

        document.getElementById(id).classList.add('active'); document.body.classList.add('modal-open');
        document.getElementById('casino-title').innerText = `Witaj ${currentUserNick} w kasynie!`;

        updateWalletUI();
        setBet(currentBet);
        document.getElementById('reel-1').style.backgroundImage = `url('${slotImages[6]}')`;
        document.getElementById('reel-2').style.backgroundImage = `url('${slotImages[6]}')`;
        document.getElementById('reel-3').style.backgroundImage = `url('${slotImages[6]}')`;

        if(rouletteArray.length === 0) setupRoulette();
    } else {
        document.getElementById(id).classList.add('active'); document.body.classList.add('modal-open');
        if (id === 'modal-add') document.getElementById('player-input').focus();
        if (id === 'modal-coinflip') resetCoinflip();
    }
    updateModalLists();
}

function closeModal(id) {
    if(id === 'modal-casino' && isGameActive) {
        alert("Dokończ grę przed zamknięciem kasyna!");
        return;
    }
    if(id === 'modal-coinflip') {
        if(swapInterval) clearInterval(swapInterval);
        isFlipping = false;
    }
    if(id === 'modal-admin') {
        resetAdminForm();
    }
    document.getElementById(id).classList.remove('active'); document.body.classList.remove('modal-open');
}

function closeOnOutside(event) {
    if (event.target.classList.contains('modal-overlay')) {
        if(event.target.id === 'modal-casino' && isGameActive) return;
        if(event.target.id === 'modal-coinflip') {
            if(swapInterval) clearInterval(swapInterval);
            isFlipping = false;
        }
        if(event.target.id === 'modal-admin') {
            resetAdminForm();
        }
        event.target.classList.remove('active'); document.body.classList.remove('modal-open');
    }
}

async function openAdminPanel() {
    let pass = prompt("Podaj hasło do panelu:");
    if (pass === null) return;

    try {
        const configDoc = await db.collection('globalne').doc('config').get();
        if (!configDoc.exists) {
            alert("Błąd: Dokument konfiguracji (globalne/config) nie istnieje w bazie!");
            return;
        }
        const serverPass = configDoc.data().admin_password;
        if (!serverPass || pass.trim() !== String(serverPass).trim()) {
            alert("Błędne hasło!");
            return;
        }
    } catch(e) {
        console.error("Błąd autoryzacji admina:", e);
        alert("Błąd połączenia z bazą podczas sprawdzania hasła!");
        return;
    }

    document.getElementById('modal-admin').classList.add('active');
    document.body.classList.add('modal-open');

    if(document.getElementById('admin-win-players').children.length === 0) {
        await loadAdminData();
    }
}

function createAdminToggleItem(value, isSelected, onToggle) {
    const item = document.createElement('div');
    item.className = 'admin-toggle-item' + (isSelected ? ' selected' : '');
    item.dataset.value = value;

    const label = document.createElement('span');
    label.textContent = value;

    const check = document.createElement('span');
    check.className = 'admin-check';
    check.textContent = '✓';

    item.appendChild(label);
    item.appendChild(check);

    item.addEventListener('click', () => {
        item.classList.toggle('selected');
        if (onToggle) onToggle();
    });

    return item;
}

function renderAdminToggleList(containerId, items, selectedValues, onToggle) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const selectedSet = new Set(selectedValues || []);
    container.innerHTML = '';
    items.forEach(val => {
        container.appendChild(createAdminToggleItem(val, selectedSet.has(val), onToggle));
    });
}

function filterAdminList(containerId, query) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const q = (query || '').trim().toLowerCase();
    Array.from(container.children).forEach(item => {
        const val = (item.dataset.value || '').toLowerCase();
        item.style.display = val.includes(q) ? '' : 'none';
    });
}

function resetAdminForm() {
    const modal = document.getElementById('modal-admin');
    if (!modal) return;
    modal.querySelectorAll('.admin-toggle-item.selected').forEach(el => el.classList.remove('selected'));
    modal.querySelectorAll('.admin-toggle-item').forEach(el => el.style.display = '');
    modal.querySelectorAll('.admin-search-input').forEach(inp => inp.value = '');
    const newPlayerInp = document.getElementById('admin-new-player');
    if (newPlayerInp) newPlayerInp.value = '';
    updateAdminCounts();
    const mvp = document.getElementById('admin-mvp');
    if (mvp) mvp.innerHTML = '';
    const key = document.getElementById('admin-key');
    if (key) key.innerHTML = '';
}

const defaultHeroes = [
    "Abrams", "Apollo", "Baba", "Bebop", "Billy", "Calico", "Celeste",
    "Deadman Danny", "Doorman", "Drifter", "Dynamo", "Graves", "Grey Talon",
    "Haze", "Holliday", "Infernus", "Ivy", "Kelvin", "Lady Geist", "Lash",
    "McGinnis", "Mina", "Mirage", "Mo&Krill", "Nurse Harrow", "Paige",
    "Paradox", "Pocket", "Rat King", "Rem", "Seven", "Shiv", "Silver",
    "Sinclair", "Solomon", "Venator", "Victor", "Vindicta", "Violet",
    "Viscous", "Vyper", "Warden", "Wraith", "Yamato"
];

async function loadAdminData() {
    try {
        const graczeSnap = await db.collection('gracze').get();
        const postacieSnap = await db.collection('postacie').get();

        let gracze = [];
        graczeSnap.forEach(doc => { if (doc.id) gracze.push(doc.id); });
        gracze.sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase()));

        let postacie = [];
        postacieSnap.forEach(doc => { if (doc.id) postacie.push(doc.id); });
        if (postacie.length === 0) {
            postacie = [...defaultHeroes];
        }
        postacie.sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase()));

        renderAdminToggleList('admin-win-players', gracze, [], updateAdminCounts);
        renderAdminToggleList('admin-lose-players', gracze, [], updateAdminCounts);
        renderAdminToggleList('admin-win-heroes', postacie, [], updateAdminCounts);
        renderAdminToggleList('admin-lose-heroes', postacie, [], updateAdminCounts);
        renderAdminToggleList('admin-bans', postacie, [], updateAdminCounts);
    } catch(e) {
        alert("Błąd pobierania danych do panelu admina z bazy.");
        console.error(e);
    }
}

function adminAddNewPlayer() {
    const input = document.getElementById('admin-new-player');
    if (!input) return;
    const name = input.value.trim();
    if (!name) return;

    const winP = document.getElementById('admin-win-players');
    const loseP = document.getElementById('admin-lose-players');

    const existing = Array.from(winP.querySelectorAll('.admin-toggle-item')).map(el => el.dataset.value.toLowerCase());
    if (existing.includes(name.toLowerCase())) {
        alert("Gracz '" + name + "' znajduje się już na liście!");
        return;
    }

    ['admin-win-players', 'admin-lose-players'].forEach(listId => {
        const container = document.getElementById(listId);
        if (!container) return;
        const selectedVals = getSelected(listId);
        const vals = Array.from(container.querySelectorAll('.admin-toggle-item')).map(el => el.dataset.value);
        vals.push(name);
        vals.sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase()));
        renderAdminToggleList(listId, vals, selectedVals, updateAdminCounts);
        const searchInput = container.previousElementSibling;
        if (searchInput && searchInput.classList.contains('admin-search-input') && searchInput.value) {
            filterAdminList(listId, searchInput.value);
        }
    });

    input.value = '';
    alert("Dodano gracza '" + name + "' do listy! Możesz go teraz przypisać do wygranych lub przegranych.");
}

function getSelected(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return [];
    return Array.from(el.querySelectorAll('.admin-toggle-item.selected')).map(item => item.dataset.value);
}

function updateAdminCounts() {
    document.getElementById('win-p-count').innerText = getSelected('admin-win-players').length;
    document.getElementById('lose-p-count').innerText = getSelected('admin-lose-players').length;
    document.getElementById('win-h-count').innerText = getSelected('admin-win-heroes').length;
    document.getElementById('lose-h-count').innerText = getSelected('admin-lose-heroes').length;
    document.getElementById('ban-count').innerText = getSelected('admin-bans').length;
    refreshAdminDropdowns();
}

function refreshAdminDropdowns() {
    const winP = getSelected('admin-win-players');
    const loseP = getSelected('admin-lose-players');
    const allSelected = [...winP, ...loseP];

    const mvp = document.getElementById('admin-mvp');
    const key = document.getElementById('admin-key');

    const prevMvp = mvp ? mvp.value : '';
    const prevKeys = key ? getSelected('admin-key') : [];

    if (mvp) {
        mvp.innerHTML = '';
        mvp.add(new Option("Brak", ""));
        allSelected.forEach(g => {
            const opt = new Option(g, g);
            if (g === prevMvp) opt.selected = true;
            mvp.add(opt);
        });
    }

    if (key) {
        renderAdminToggleList('admin-key', allSelected, prevKeys, null);
    }
}

async function submitAdminMix() {
    const winP = getSelected('admin-win-players');
    const loseP = getSelected('admin-lose-players');
    const winH = getSelected('admin-win-heroes');
    const loseH = getSelected('admin-lose-heroes');
    const bans = getSelected('admin-bans');
    const mvp = document.getElementById('admin-mvp').value;
    const keys = getSelected('admin-key');

    if(winP.length !== 6 || loseP.length !== 6) { alert("Musisz wybrać dokładnie 6 wygranych i 6 przegranych graczy!"); return; }
    if(winH.length !== 6 || loseH.length !== 6) { alert("Musisz wybrać dokładnie 6 wygranych i 6 przegranych postaci!"); return; }
    if(keys.length > 2) { alert("Wybrałeś za dużo Key Playerów! Zaznacz maksymalnie dwóch."); return; }

    const allP = [...winP, ...loseP];
    if(new Set(allP).size !== 12) { alert("Błąd: Gracz nie może być jednocześnie w obu drużynach, a zawodnicy nie mogą się powtarzać."); return; }

    const allH = [...winH, ...loseH, ...bans];
    if(new Set(allH).size !== allH.length) { alert("Błąd: Postać nie może być zbanowana i wybrana jednocześnie, ani grać w obu drużynach."); return; }

    if(mvp && !allP.includes(mvp)) {
        alert("Błąd: Wybrany MVP (" + mvp + ") nie znajduje się w składzie meczu!");
        return;
    }
    if(keys.some(k => !allP.includes(k))) {
        alert("Błąd: Wybrany Key Player nie znajduje się w składzie meczu!");
        return;
    }

    if(!confirm("Czy na pewno chcesz zapisać ten mix w bazie Firebase?")) return;

    const btn = document.querySelector('button[onclick="submitAdminMix()"]');
    btn.innerText = "ZAPISYWANIE... PROSZĘ CZEKAĆ";
    btn.disabled = true;

    try {
        const batch = db.batch();

        winP.forEach(p => {
            let data = { matches_played: firebase.firestore.FieldValue.increment(1), matches_won: firebase.firestore.FieldValue.increment(1) };
            if(p === mvp) data.mvp = firebase.firestore.FieldValue.increment(1);
            if(keys.includes(p)) data.key_player = firebase.firestore.FieldValue.increment(1);
            batch.set(db.collection('gracze').doc(p), data, { merge: true });
        });

        loseP.forEach(p => {
            let data = { matches_played: firebase.firestore.FieldValue.increment(1) };
            if(p === mvp) data.mvp = firebase.firestore.FieldValue.increment(1);
            if(keys.includes(p)) data.key_player = firebase.firestore.FieldValue.increment(1);
            batch.set(db.collection('gracze').doc(p), data, { merge: true });
        });

        winH.forEach(h => {
            batch.set(db.collection('postacie').doc(h), { picked: firebase.firestore.FieldValue.increment(1), wins: firebase.firestore.FieldValue.increment(1) }, { merge: true });
        });

        loseH.forEach(h => {
            batch.set(db.collection('postacie').doc(h), { picked: firebase.firestore.FieldValue.increment(1) }, { merge: true });
        });

        bans.forEach(b => {
            batch.set(db.collection('postacie').doc(b), { banned: firebase.firestore.FieldValue.increment(1) }, { merge: true });
        });

        batch.set(db.collection('globalne').doc('stats'), { total_matches: firebase.firestore.FieldValue.increment(1) }, { merge: true });

        await batch.commit();

        alert("SUKCES! Statystyki mixa zostały pomyślnie zaktualizowane w Firebase!");
        closeModal('modal-admin');
    } catch(e) {
        console.error(e);
        alert("Wystąpił błąd podczas zapisu do bazy! Sprawdź konsolę.");
    } finally {
        btn.innerText = "ZAPISZ MIX DO BAZY";
        btn.disabled = false;
    }
}

let statsGraczeData = [];
let statsPostacieData = [];
let totalMatchesGlobal = 0;

let currentSortG = { col: 'played', asc: false };
let currentSortP = { col: 'presence', asc: false };

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function switchStatsTab(tab) {
    document.querySelectorAll('.stats-tab').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn-stats').forEach(el => el.classList.remove('active'));

    const targetTab = document.getElementById('stats-tab-' + tab);
    const targetBtn = document.getElementById('btn-stats-' + tab);
    if (targetTab) targetTab.classList.add('active');
    if (targetBtn) targetBtn.classList.add('active');
}

async function fetchStats() {
    const tbodyGracze = document.getElementById('stats-gracze-body');
    const tbodyPostacie = document.getElementById('stats-postacie-body');
    const totalMatchesLabel = document.getElementById('stats-total-matches');

    tbodyGracze.innerHTML = '<tr><td colspan="6" style="text-align:center;">Pobieranie statystyk...</td></tr>';
    tbodyPostacie.innerHTML = '<tr><td colspan="6" style="text-align:center;">Pobieranie statystyk...</td></tr>';

    try {
        const globalDoc = await db.collection('globalne').doc('stats').get();
        totalMatchesGlobal = (globalDoc.exists && typeof globalDoc.data().total_matches === 'number')
            ? globalDoc.data().total_matches
            : (globalDoc.exists && parseInt(globalDoc.data().total_matches)) || 0;
        totalMatchesLabel.innerText = totalMatchesGlobal;

        const graczeSnap = await db.collection('gracze').get();
        let rawGracze = [];
        graczeSnap.forEach(doc => rawGracze.push({ id: doc.id, ...doc.data() }));

        statsGraczeData = rawGracze.map(g => {
            const played = Number(g.matches_played) || 0;
            const won = Number(g.matches_won) || 0;
            return {
                id: String(g.id || ''),
                played: played,
                won: won,
                winRatioVal: played > 0 ? won / played : 0,
                mvp: Number(g.mvp) || 0,
                keyPlayer: Number(g.key_player) || 0
            };
        });

        const postacieSnap = await db.collection('postacie').get();
        let rawPostacie = [];
        postacieSnap.forEach(doc => rawPostacie.push({ id: doc.id, ...doc.data() }));

        statsPostacieData = rawPostacie.map(p => {
            const picked = Number(p.picked) || 0;
            const banned = Number(p.banned) || 0;
            const wins = Number(p.wins) || 0;
            const presence = picked + banned;
            const banRateVal = totalMatchesGlobal > 11 ? banned / (totalMatchesGlobal - 11) : 0;
            return {
                id: String(p.id || ''),
                picked: picked,
                banned: banned,
                wins: wins,
                presence: presence,
                pickRateVal: totalMatchesGlobal > 0 ? picked / totalMatchesGlobal : 0,
                banRateVal: banRateVal,
                winRateVal: picked > 0 ? wins / picked : 0
            };
        });

        applySortGracze(currentSortG.col, currentSortG.asc);
        applySortPostacie(currentSortP.col, currentSortP.asc);
    } catch (e) {
        console.error("Błąd podczas pobierania danych z Firebase:", e);
        tbodyGracze.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#ff4d4d;">Błąd połączenia z bazą.<br>Sprawdź konsolę (F12)</td></tr>`;
        tbodyPostacie.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#ff4d4d;">Błąd połączenia z bazą.<br>Sprawdź konsolę (F12)</td></tr>`;
        if (totalMatchesLabel) totalMatchesLabel.innerText = '-';
    }
}

function applySortGracze(col, asc) {
    currentSortG.col = col;
    currentSortG.asc = asc;

    statsGraczeData.sort((a,b) => {
        let vA = a[col] ?? 0;
        let vB = b[col] ?? 0;
        if(typeof vA === 'string') vA = vA.toLowerCase();
        if(typeof vB === 'string') vB = vB.toLowerCase();
        if(vA < vB) return asc ? -1 : 1;
        if(vA > vB) return asc ? 1 : -1;
        return 0;
    });
    renderGraczeTable();
}

function sortGracze(col) {
    const asc = (currentSortG.col === col) ? !currentSortG.asc : (col === 'id');
    applySortGracze(col, asc);
}

function applySortPostacie(col, asc) {
    currentSortP.col = col;
    currentSortP.asc = asc;

    statsPostacieData.sort((a,b) => {
        let vA = a[col] ?? 0;
        let vB = b[col] ?? 0;
        if(typeof vA === 'string') vA = vA.toLowerCase();
        if(typeof vB === 'string') vB = vB.toLowerCase();
        if(vA < vB) return asc ? -1 : 1;
        if(vA > vB) return asc ? 1 : -1;
        return 0;
    });
    renderPostacieTable();
}

function sortPostacie(col) {
    const asc = (currentSortP.col === col) ? !currentSortP.asc : (col === 'id');
    applySortPostacie(col, asc);
}

function renderGraczeTable() {
    const tbody = document.getElementById('stats-gracze-body');
    if (!tbody) return;

    if (statsGraczeData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">Brak danych w bazie</td></tr>';
        return;
    }

    const rows = statsGraczeData.map(g => {
        const winRatioStr = (g.winRatioVal * 100).toFixed(1) + '%';
        const safeId = escapeHtml(g.id);
        return `
            <tr>
                <td style="font-weight:bold; color:#fff; font-size:18px;">${safeId}</td>
                <td>${g.played}</td>
                <td style="color:#00ff88;">${g.won}</td>
                <td style="color:#ffd700; font-weight:bold;">${winRatioStr}</td>
                <td style="color:#ffb347;">${g.mvp}</td>
                <td style="color:#4da6ff;">${g.keyPlayer}</td>
            </tr>
        `;
    });
    tbody.innerHTML = rows.join('');
    updateSortIcons('g');
}

function renderPostacieTable() {
    const tbody = document.getElementById('stats-postacie-body');
    if (!tbody) return;

    if (statsPostacieData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">Brak danych w bazie</td></tr>';
        return;
    }

    const rows = statsPostacieData.map(p => {
        const presenceRate = totalMatchesGlobal > 0 ? ((p.presence / totalMatchesGlobal) * 100).toFixed(1) + '%' : '0.0%';
        const pickRateStr = (p.pickRateVal * 100).toFixed(1) + '%';
        const banRateStr = (p.banRateVal * 100).toFixed(1) + '%';
        const winRateStr = (p.winRateVal * 100).toFixed(1) + '%';
        const safeId = escapeHtml(p.id);
        const iconPath = `ikony/${encodeURIComponent(p.id.toLowerCase())}.png`;

        return `
            <tr>
                <td style="font-weight:bold; color:#fff;">
                    <div class="hero-name-cell">
                        <img src="${iconPath}" class="hero-icon" alt="${safeId}" onerror="this.style.display='none'">
                        <span class="hero-name-text">${safeId}</span>
                    </div>
                </td>
                <td style="color:#ffd700; font-weight:bold;">${presenceRate} (${p.presence})</td>
                <td>${pickRateStr} (${p.picked})</td>
                <td style="color:#ff4d4d;">${banRateStr} (${p.banned})</td>
                <td style="color:#00ff88;">${p.wins}</td>
                <td style="color:#4da6ff;">${winRateStr}</td>
            </tr>
        `;
    });
    tbody.innerHTML = rows.join('');
    updateSortIcons('p');
}

function updateSortIcons(type) {
    const ascIcon = ' 🔼';
    const descIcon = ' 🔽';

    if(type === 'g') {
        const cols = { 'id': 'Gracz', 'played': 'Zagrane', 'won': 'Wygrane', 'winRatioVal': 'Win Ratio', 'mvp': 'MVP', 'keyPlayer': 'Key Player' };
        for(let key in cols) {
            let th = document.getElementById('th-g-' + key);
            if(th) th.innerText = cols[key] + (currentSortG.col === key ? (currentSortG.asc ? ascIcon : descIcon) : '');
        }
    } else {
        const cols = { 'id': 'Postać', 'presence': 'Obecność (P+B)', 'pickRateVal': 'Pick Rate', 'banRateVal': 'Ban Rate', 'wins': 'Wygrane', 'winRateVal': 'Win Rate' };
        for(let key in cols) {
            let th = document.getElementById('th-p-' + key);
            if(th) th.innerText = cols[key] + (currentSortP.col === key ? (currentSortP.asc ? ascIcon : descIcon) : '');
        }
    }
}

function handleEnter(e) { if(e.key === 'Enter') addPlayer(); }

function addPlayer(customName = null) {
    const input = document.getElementById('player-input');
    const name = customName !== null ? customName : input.value.trim();
    if(!name) return;

    const playerId = 'player-' + playerCounter++;
    players.push({ id: playerId, name: name, isCaptain: false, dropzoneId: 'drop-spec' });

    const token = document.createElement('div');
    token.className = 'player-token';
    token.id = playerId;
    token.draggable = true;
    token.innerText = name;
    token.ondragstart = drag;
    initTouchDrag(token);

    document.getElementById('drop-spec').appendChild(token);
    updatePlayerColor(token, 'drop-spec');

    input.value = '';
    input.focus();
    updateModalLists();
    saveState(); // Zapisz po dodaniu
}

function removePlayer(playerId) {
    players = players.filter(p => p.id !== playerId);
    const tokenElement = document.getElementById(playerId);
    if (tokenElement) tokenElement.remove();

    const activeCaptainTokens = document.querySelectorAll('.player-token.captain');
    if (activeCaptainTokens.length < 2) {
        activeCaptainTokens.forEach(el => el.classList.remove('captain'));
        document.getElementById('cap1-slot').innerText = '';
        document.getElementById('cap2-slot').innerText = '';
        players.forEach(p => p.isCaptain = false);
    }

    while (document.getElementById('added-players-list').firstChild) { document.getElementById('added-players-list').removeChild(document.getElementById('added-players-list').firstChild); }
    while (document.getElementById('available-players-list').firstChild) { document.getElementById('available-players-list').removeChild(document.getElementById('available-players-list').firstChild); }
    updateModalLists();
    saveState(); // Zapisz po usunięciu
}

function rerollPlayer(playerId) {
    const playerIndex = players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return;

    const availablePlayers = players.filter(p => !p.isCaptain && p.id !== playerId);

    if (availablePlayers.length === 0) {
        alert("Brak dostępnych graczy do rerollu!");
        return;
    }

    const newCaptainIndex = Math.floor(Math.random() * availablePlayers.length);
    const newCaptain = availablePlayers[newCaptainIndex];

    players[playerIndex].isCaptain = false;

    const newCaptainInMainArray = players.find(p => p.id === newCaptain.id);
    if (newCaptainInMainArray) {
        newCaptainInMainArray.isCaptain = true;
    }

    const oldTok = document.getElementById(playerId);
    const newTok = document.getElementById(newCaptain.id);
    if(oldTok) oldTok.classList.remove('captain');
    if(newTok) newTok.classList.add('captain');

    const captains = players.filter(p => p.isCaptain);
    const cap1Slot = document.getElementById('cap1-slot');
    const cap2Slot = document.getElementById('cap2-slot');
    if (cap1Slot) cap1Slot.innerText = captains[0] ? captains[0].name : '';
    if (cap2Slot) cap2Slot.innerText = captains[1] ? captains[1].name : '';

    updateModalLists();
    saveState(); // Zapisz po rerollu
}

function exportPlayers() {
    if(players.length === 0) {
        alert("Brak zawodników do wyeksportowania!");
        return;
    }
    const playerNames = players.map(p => p.name).join(', ');
    navigator.clipboard.writeText(playerNames).then(() => {
        alert("Lista zawodników skopiowana do schowka!\n\n" + playerNames);
    }).catch(err => {
        prompt("Kopiuj listę ręcznie:", playerNames);
    });
}

function importPlayers() {
    const inputStr = prompt("Wklej listę zawodników oddzielonych przecinkami (np. Tagoz1, Tagoz2, Tagoz3):");
    if(!inputStr) return;

    const names = inputStr.split(',').map(n => n.trim()).filter(n => n.length > 0);
    let addedCount = 0;

    names.forEach(name => {
        addPlayer(name);
        addedCount++;
    });

    if(addedCount > 0) {
        alert("Pomyślnie zaimportowano " + addedCount + " zawodników!");
    }
}

function updateModalLists() {
    const addList = document.getElementById('added-players-list');
    const capList = document.getElementById('available-players-list');

    while (addList.firstChild) { addList.removeChild(addList.firstChild); }
    while (capList.firstChild) { capList.removeChild(capList.firstChild); }

    players.forEach(p => {
        const itemAdd = document.createElement('div');
        itemAdd.className = 'players-list-item';

        const nameSpan = document.createElement('span');
        nameSpan.innerText = p.name;

        const delBtn = document.createElement('button');
        delBtn.className = 'delete-btn';
        delBtn.innerHTML = '&times;';
        delBtn.title = 'Usuń zawodnika';
        delBtn.onclick = () => removePlayer(p.id);

        itemAdd.appendChild(nameSpan);
        itemAdd.appendChild(delBtn);
        addList.appendChild(itemAdd);

        const itemCap = document.createElement('div');
        itemCap.className = 'players-list-item';

        const nameSpanCap = document.createElement('span');
        nameSpanCap.innerText = p.name + (p.isCaptain ? " (Kapitan)" : "");
        if(p.isCaptain) nameSpanCap.style.color = "#ffd700";

        itemCap.appendChild(nameSpanCap);

        if(p.isCaptain) {
            const rerollBtn = document.createElement('button');
            rerollBtn.className = 'reroll-btn';
            rerollBtn.innerHTML = '🔄';
            rerollBtn.title = 'Rerolluj tego kapitana';
            rerollBtn.onclick = () => rerollPlayer(p.id);
            itemCap.appendChild(rerollBtn);
        }

        capList.appendChild(itemCap);
    });
}

function drawCaptains() {
    if (players.length < 2) { alert("Potrzebujesz co najmniej 2 graczy!"); return; }
    players.forEach(p => p.isCaptain = false);
    document.querySelectorAll('.player-token').forEach(el => el.classList.remove('captain'));

    let idx1 = Math.floor(Math.random() * players.length);
    let idx2;
    do { idx2 = Math.floor(Math.random() * players.length); } while (idx1 === idx2);

    players[idx1].isCaptain = true;
    players[idx2].isCaptain = true;

    const cap1Slot = document.getElementById('cap1-slot');
    const cap2Slot = document.getElementById('cap2-slot');
    if (cap1Slot) cap1Slot.innerText = players[idx1].name;
    if (cap2Slot) cap2Slot.innerText = players[idx2].name;

    const tok1 = document.getElementById(players[idx1].id);
    const tok2 = document.getElementById(players[idx2].id);
    if (tok1) tok1.classList.add('captain');
    if (tok2) tok2.classList.add('captain');

    updateModalLists();
    saveState(); // Zapisz po losowaniu kapitanów
}

let isFlipping = false;
let swapInterval = null;

function resetCoinflip() {
    const coin = document.getElementById('coin-element');
    const wrapper = document.getElementById('coin-wrapper');
    coin.classList.remove('spin-fast');
    wrapper.classList.remove('toss-up');
    coin.style.transform = 'rotateY(0deg)';
    coin.style.backgroundImage = "url('orzel.png')";
    document.getElementById('coin-result-text').innerText = '';
    document.getElementById('coin-result-text').style.color = '#ffd700';
    isFlipping = false;
    if(swapInterval) clearInterval(swapInterval);
}

function flipCoin() {
    if(isFlipping) return;
    isFlipping = true;
    const coin = document.getElementById('coin-element');
    const wrapper = document.getElementById('coin-wrapper');
    const resultText = document.getElementById('coin-result-text');

    resultText.innerText = '';
    coin.classList.remove('spin-fast');
    wrapper.classList.remove('toss-up');
    void coin.offsetWidth;
    coin.classList.add('spin-fast');
    wrapper.classList.add('toss-up');

    swapInterval = setInterval(() => {
        const currentBg = coin.style.backgroundImage;
        coin.style.backgroundImage = currentBg.includes('orzel') ? "url('reszka.png')" : "url('orzel.png')";
    }, 150);

    const isHeads = Math.random() < 0.5;
    const isEdge = Math.random() < 0.01;

    const resultImg = isHeads ? 'orzel.png' : 'reszka.png';
    const resultStr = isHeads ? 'ORZEŁ' : 'RESZKA';

    setTimeout(() => {
        clearInterval(swapInterval);
        coin.classList.remove('spin-fast');
        wrapper.classList.remove('toss-up');

        if (isEdge) {
            coin.style.transform = 'rotateY(0deg)';
            coin.style.backgroundImage = `url('kant.png')`; // Podmiana na obrazek kantu
            resultText.innerText = 'KANT';
            resultText.style.color = '#ff4d4d'; // Zostawiamy na czerwono, ewentualnie '#ffd700'
        } else {
            coin.style.transform = 'rotateY(0deg)';
            coin.style.backgroundImage = `url('${resultImg}')`;
            resultText.innerText = resultStr;
        }

        isFlipping = false;
    }, 2000);
}

function drag(ev) { ev.dataTransfer.setData("text", ev.target.id); }
function allowDrop(ev) { ev.preventDefault(); }

function updatePlayerColor(element, dropzoneId) {
    element.classList.remove('hk-player', 'am-player');
    if (dropzoneId === 'drop-hk') element.classList.add('hk-player');
    else if (dropzoneId === 'drop-am') element.classList.add('am-player');
}

function drop(ev) {
    ev.preventDefault();
    const data = ev.dataTransfer.getData("text");
    const draggedEl = document.getElementById(data);

    let dropzone = ev.target.closest('.dropzone');
    if(!dropzone) {
        const section = ev.target.closest('.team-section, .bottom-half');
        if(section) dropzone = section.querySelector('.dropzone');
    }

    if (dropzone && draggedEl) {
        dropzone.appendChild(draggedEl);
        updatePlayerColor(draggedEl, dropzone.id);

        const playerData = players.find(p => p.id === data);
        if(playerData) {
            playerData.dropzoneId = dropzone.id;
            saveState();
        }
    }
}

let touchDraggedToken = null;
let touchGhost = null;
let touchOffsetX = 0;
let touchOffsetY = 0;
let isTouchDragging = false;

function initTouchDrag(token) {
    if (!token) return;
    token.addEventListener('touchstart', handleTokenTouchStart, { passive: false });
}

function handleTokenTouchStart(e) {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchDraggedToken = e.currentTarget;

    const rect = touchDraggedToken.getBoundingClientRect();
    touchOffsetX = touch.clientX - rect.left;
    touchOffsetY = touch.clientY - rect.top;
    isTouchDragging = false;

    window.addEventListener('touchmove', handleTokenTouchMove, { passive: false });
    window.addEventListener('touchend', handleTokenTouchEnd, { passive: false });
    window.addEventListener('touchcancel', handleTokenTouchEnd, { passive: false });
}

function handleTokenTouchMove(e) {
    if (!touchDraggedToken || e.touches.length !== 1) return;
    const touch = e.touches[0];

    if (!isTouchDragging) {
        isTouchDragging = true;
        touchGhost = touchDraggedToken.cloneNode(true);
        touchGhost.id = 'touch-drag-ghost';
        touchGhost.style.position = 'fixed';
        touchGhost.style.pointerEvents = 'none';
        touchGhost.style.zIndex = '99999';
        touchGhost.style.opacity = '0.9';
        touchGhost.style.width = touchDraggedToken.offsetWidth + 'px';
        touchGhost.style.height = touchDraggedToken.offsetHeight + 'px';
        touchGhost.style.transform = 'scale(1.06)';
        touchGhost.style.boxShadow = '0 12px 28px rgba(0,0,0,0.85)';
        touchGhost.style.transition = 'none';
        document.body.appendChild(touchGhost);

        touchDraggedToken.style.opacity = '0.35';
    }

    if (touchGhost) {
        e.preventDefault(); // Blokuj przewijanie strony podczas przeciągania
        touchGhost.style.left = (touch.clientX - touchOffsetX) + 'px';
        touchGhost.style.top = (touch.clientY - touchOffsetY) + 'px';

        const elemBelow = document.elementFromPoint(touch.clientX, touch.clientY);
        highlightActiveDropzone(elemBelow);
    }
}

function highlightActiveDropzone(elem) {
    document.querySelectorAll('.team-section, .bottom-half').forEach(sec => sec.style.outline = 'none');
    if (!elem) return;
    const section = elem.closest('.team-section, .bottom-half');
    if (section) {
        section.style.outline = '3px dashed #ffd700';
    }
}

function handleTokenTouchEnd(e) {
    window.removeEventListener('touchmove', handleTokenTouchMove);
    window.removeEventListener('touchend', handleTokenTouchEnd);
    window.removeEventListener('touchcancel', handleTokenTouchEnd);

    document.querySelectorAll('.team-section, .bottom-half').forEach(sec => sec.style.outline = 'none');

    if (isTouchDragging && touchDraggedToken) {
        let dropX = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : 0;
        let dropY = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : 0;

        if (touchGhost) touchGhost.style.display = 'none';
        const elemBelow = document.elementFromPoint(dropX, dropY);

        let dropzone = null;
        if (elemBelow) {
            dropzone = elemBelow.closest('.dropzone');
            if (!dropzone) {
                const section = elemBelow.closest('.team-section, .bottom-half');
                if (section) dropzone = section.querySelector('.dropzone');
            }
        }

        if (dropzone && touchDraggedToken) {
            dropzone.appendChild(touchDraggedToken);
            updatePlayerColor(touchDraggedToken, dropzone.id);

            const playerData = players.find(p => p.id === touchDraggedToken.id);
            if (playerData) {
                playerData.dropzoneId = dropzone.id;
                saveState();
            }
        }
    }

    if (touchGhost && touchGhost.parentNode) {
        touchGhost.parentNode.removeChild(touchGhost);
    }
    touchGhost = null;

    if (touchDraggedToken) {
        touchDraggedToken.style.opacity = '1';
    }
    touchDraggedToken = null;
    isTouchDragging = false;
}

function resetDraft() {
    players.forEach(p => { p.isCaptain = false; p.dropzoneId = 'drop-spec'; });
    const tokens = document.querySelectorAll('.player-token');
    const specDrop = document.getElementById('drop-spec');
    tokens.forEach(token => {
        token.classList.remove('captain', 'hk-player', 'am-player');
        specDrop.appendChild(token);
    });
    document.getElementById('cap1-slot').innerText = '';
    document.getElementById('cap2-slot').innerText = '';
    updateModalLists();
    saveState(); // Zapisz po resecie planszy
}

function updateWalletUI() {
    document.getElementById('wallet-balance').innerText = souls;
    if(souls === 0 && !isGameActive) {
        document.getElementById('wallet-balance').style.color = "#ff4d4d";
        document.getElementById('buy-in-btn').style.display = 'block';
    } else {
        document.getElementById('wallet-balance').style.color = "#00ff88";
        document.getElementById('buy-in-btn').style.display = 'none';
    }
    saveState(); // Zapisujemy stan dusz po każdej zmianie w portfelu
}

function buyIn() {
    window.open('https://paypal.me/kuburu', '_blank');
    souls += 1000;
    updateWalletUI();
    setBet(10);
}

function switchCasinoTab(tabName) {
    if(isGameActive) return;
    document.querySelectorAll('.casino-tab').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

    document.getElementById('casino-tab-' + tabName).classList.add('active');
    document.getElementById('tabbtn-' + tabName).classList.add('active');
}

function setBet(amount, mode='fixed') {
    if(isGameActive) return;

    if(mode === 'half') currentBet = Math.floor(souls / 2);
    else if(mode === 'all') currentBet = souls;
    else currentBet = amount;

    if(currentBet > souls) currentBet = souls;
    if(currentBet < 0) currentBet = 0;

    document.getElementById('current-bet-display').innerText = currentBet;
}

function setCustomBet() {
    if(isGameActive) return;
    let val = prompt("Podaj własną stawkę (ilość dusz):");
    if(val === null || val.trim() === "") return;
    let amount = parseInt(val);
    if(isNaN(amount) || amount <= 0) {
        alert("Podaj prawidłową liczbę większą od zera!");
        return;
    }
    setBet(amount);
}

const slotImages = ['slot_soul.png', 'slot_trooper.png', 'slot_urn.png', 'slot_box.png', 'slot_midboss.png', 'slot_rejuv.png', 'slot_seven.png'];
const slotMultipliers = [4, 10, 25, 75, 250, 1000, 10000];
const slotWeights = [50, 25, 12, 7, 4, 1.5, 0.5];
let slotsInterval;

function getWeightedSlotRoll() {
    let sum = slotWeights.reduce((a,b)=>a+b, 0);
    let roll = Math.random() * sum;
    for(let i=0; i<slotImages.length; i++) {
        if(roll < slotWeights[i]) return i;
        roll -= slotWeights[i];
    }
    return 0;
}

function playSlots() {
    if(isGameActive || currentBet <= 0 || currentBet > souls) return;

    isGameActive = true;
    souls -= currentBet;
    updateWalletUI();

    document.getElementById('slots-msg').innerText = "Kręcenie...";
    document.getElementById('slots-msg').style.color = "#fff";

    const r1 = document.getElementById('reel-1'), r2 = document.getElementById('reel-2'), r3 = document.getElementById('reel-3');
    let ticks = 0;

    slotsInterval = setInterval(() => {
        r1.style.backgroundImage = `url('${slotImages[Math.floor(Math.random() * slotImages.length)]}')`;
        r2.style.backgroundImage = `url('${slotImages[Math.floor(Math.random() * slotImages.length)]}')`;
        r3.style.backgroundImage = `url('${slotImages[Math.floor(Math.random() * slotImages.length)]}')`;
        ticks++;

        if(ticks > 20) {
            clearInterval(slotsInterval);
            let res = [getWeightedSlotRoll(), getWeightedSlotRoll(), getWeightedSlotRoll()];

            r1.style.backgroundImage = `url('${slotImages[res[0]]}')`;
            r2.style.backgroundImage = `url('${slotImages[res[1]]}')`;
            r3.style.backgroundImage = `url('${slotImages[res[2]]}')`;

            if(res[0] === res[1] && res[1] === res[2]) {
                let win = currentBet * slotMultipliers[res[0]]; souls += win;
                document.getElementById('slots-msg').innerText = `WYGRANA! +${win} Dusz!`;
                document.getElementById('slots-msg').style.color = "#00ff88";
            } else {
                document.getElementById('slots-msg').innerText = "Brak wygranej. Spróbuj ponownie.";
                document.getElementById('slots-msg').style.color = "#ff4d4d";
            }

            isGameActive = false;
            updateWalletUI();
            if(currentBet > souls) setBet(souls);
        }
    }, 100);
}

let rouletteArray = [];
let currentRouletteIndex = 0;
const itemWidth = 80;
const roulettePattern = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 2];

function createRouletteItemElement(val) {
    let div = document.createElement('div');
    div.className = 'roulette-item';
    if(val === 0) {
        div.classList.add('r-hk');
        div.innerHTML = `<img src="roulette_king.png" style="max-width:90%; max-height:90%; object-fit:contain;" alt="HK">`;
    } else if(val === 1) {
        div.classList.add('r-am');
        div.innerHTML = `<img src="roulette_arch.png" style="max-width:90%; max-height:90%; object-fit:contain;" alt="AM">`;
    } else {
        div.classList.add('r-shop');
        div.innerHTML = `<img src="roulette_shop.png" style="width: 100%; height: 100%; object-fit: cover; display: block;" alt="Shop">`;
    }
    return div;
}

function appendRouletteRounds(roundsCount) {
    const track = document.getElementById('roulette-track');
    for(let r = 0; r < roundsCount; r++) {
        roulettePattern.forEach(val => {
            rouletteArray.push(val);
            track.appendChild(createRouletteItemElement(val));
        });
    }
}

function setupRoulette() {
    const track = document.getElementById('roulette-track');
    track.innerHTML = '';
    rouletteArray = [];
    currentRouletteIndex = 0;

    appendRouletteRounds(6);

    track.style.transition = 'none';
    track.style.transform = `translateX(0px)`;
}

function playRoulette(choiceIndex) {
    if(isGameActive || currentBet <= 0 || currentBet > souls) return;

    isGameActive = true;
    souls -= currentBet;
    updateWalletUI();

    const track = document.getElementById('roulette-track');
    const msg = document.getElementById('roulette-msg');
    msg.innerText = "Losowanie...";
    msg.style.color = "#fff";

    let spinDistance = Math.floor(Math.random() * 30) + 55;
    let targetIndex = currentRouletteIndex + spinDistance;

    while(rouletteArray.length < targetIndex + 30) {
        appendRouletteRounds(4);
    }

    let winValue = rouletteArray[targetIndex];
    const containerWidth = document.getElementById('roulette-container').offsetWidth;
    let jitter = Math.floor(Math.random() * 50) - 25; // Delikatne losowe przesunięcie wewnątrz kafelka

    let targetX = -(targetIndex * itemWidth) + (containerWidth / 2) - (itemWidth / 2) + jitter;

    track.style.transition = 'transform 5s cubic-bezier(0.15, 0, 0.05, 1)';
    track.style.transform = `translateX(${targetX}px)`;

    currentRouletteIndex = targetIndex;

    let names = ['Hidden King', 'Archmother', 'Sklepikarz'];

    setTimeout(() => {
        if(choiceIndex === winValue) {
            let multiplier = (winValue === 2) ? 14 : 2;
            let win = currentBet * multiplier;
            souls += win;
            msg.innerText = `${names[winValue]}! Wygrywasz +${win}`;
            msg.style.color = "#00ff88";
        } else {
            msg.innerText = `Wypadł ${names[winValue]}. Przegrywasz.`;
            msg.style.color = "#ff4d4d";
        }

        isGameActive = false;
        updateWalletUI();
        if(currentBet > souls) setBet(souls);
    }, 5200);
}

const suits = ['♠', '♥', '♦', '♣'];
const values = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
let deck = [];
let playerHand = [];
let dealerHand = [];

function buildDeck() {
    deck = [];
    for(let s of suits) {
        for(let v of values) {
            let weight = parseInt(v);
            if(v === 'J' || v === 'Q' || v === 'K') weight = 10;
            if(v === 'A') weight = 11;
            deck.push({ s, v, weight });
        }
    }
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
}

function calculateScore(hand) {
    let score = 0; let aces = 0;
    if (!Array.isArray(hand)) return 0;
    for(let c of hand) {
        if (!c) continue;
        score += (c.weight || 0);
        if(c.v === 'A') aces++;
    }
    while(score > 21 && aces > 0) { score -= 10; aces--; }
    return score;
}

function createCardDOM(card, isHidden = false) {
    const div = document.createElement('div');
    div.className = 'playing-card';
    if(card.s === '♥' || card.s === '♦') div.classList.add('red');
    if(isHidden) {
        div.classList.add('hidden');
        return div;
    }

    div.innerHTML = `
        <div class="card-top">${card.v}<br>${card.s}</div>
        <div class="suit-center">${card.s}</div>
        <div class="card-bottom">${card.v}<br>${card.s}</div>
    `;
    return div;
}

function renderBJ(hideDealerSecondCard) {
    const pDiv = document.getElementById('bj-player-hand');
    const dDiv = document.getElementById('bj-dealer-hand');
    pDiv.innerHTML = ''; dDiv.innerHTML = '';

    playerHand.forEach(c => pDiv.appendChild(createCardDOM(c)));

    dealerHand.forEach((c, index) => {
        if(index === 1 && hideDealerSecondCard) dDiv.appendChild(createCardDOM(c, true));
        else dDiv.appendChild(createCardDOM(c));
    });

    document.getElementById('bj-player-score').innerText = calculateScore(playerHand);

    if(hideDealerSecondCard) {
        document.getElementById('bj-dealer-score').innerText = dealerHand[0].weight;
    } else {
        document.getElementById('bj-dealer-score').innerText = calculateScore(dealerHand);
    }
}

function startBlackjack() {
    if(isGameActive || currentBet <= 0 || currentBet > souls) return;

    isGameActive = true;
    souls -= currentBet;
    updateWalletUI();

    document.getElementById('btn-bj-deal').style.display = 'none';
    document.getElementById('btn-bj-hit').style.display = 'block';
    document.getElementById('btn-bj-stand').style.display = 'block';
    document.getElementById('bj-msg').innerText = "Wybierz akcję";
    document.getElementById('bj-msg').style.color = "#fff";

    buildDeck();
    playerHand = [deck.pop(), deck.pop()];
    dealerHand = [deck.pop(), deck.pop()];

    renderBJ(true);

    if(calculateScore(playerHand) === 21) {
        endBlackjack(true);
    }
}

function hitBlackjack() {
    if(!isGameActive) return;
    playerHand.push(deck.pop());
    renderBJ(true);

    if(calculateScore(playerHand) > 21) endBlackjack(false); // BUST
    else if(calculateScore(playerHand) === 21) standBlackjack();
}

function standBlackjack() {
    if(!isGameActive) return;
    renderBJ(false);

    document.getElementById('btn-bj-hit').style.display = 'none';
    document.getElementById('btn-bj-stand').style.display = 'none';

    function dealerTurn() {
        if(calculateScore(dealerHand) < 17) {
            dealerHand.push(deck.pop());
            renderBJ(false);
            setTimeout(dealerTurn, 800);
        } else {
            endBlackjack(false);
        }
    }
    setTimeout(dealerTurn, 800);
}

function endBlackjack(isNaturalBJ) {
    renderBJ(false);
    let pScore = calculateScore(playerHand);
    let dScore = calculateScore(dealerHand);
    let msg = document.getElementById('bj-msg');

    if(pScore > 21) {
        msg.innerText = "FURA! Przegrywasz."; msg.style.color = "#ff4d4d";
    } else if (dScore > 21) {
        let win = currentBet * 2; souls += win;
        msg.innerText = `Krupier ma furę! WYGRANA +${win}`; msg.style.color = "#00ff88";
    } else if (isNaturalBJ && dScore !== 21) {
        let win = Math.floor(currentBet * 2.5); souls += win;
        msg.innerText = `BLACKJACK! +${win} Dusz`; msg.style.color = "#ffd700";
    } else if (pScore > dScore) {
        let win = currentBet * 2; souls += win;
        msg.innerText = `WYGRANA! +${win} Dusz`; msg.style.color = "#00ff88";
    } else if (pScore === dScore) {
        souls += currentBet;
        msg.innerText = "REMIS. Zwrot stawki."; msg.style.color = "#fff";
    } else {
        msg.innerText = "Krupier wygrywa."; msg.style.color = "#ff4d4d";
    }

    isGameActive = false;
    updateWalletUI();
    if(currentBet > souls) setBet(souls);

    document.getElementById('btn-bj-hit').style.display = 'none';
    document.getElementById('btn-bj-stand').style.display = 'none';
    document.getElementById('btn-bj-deal').style.display = 'block';
}

window.onload = () => {
    loadState();
};
