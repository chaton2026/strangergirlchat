// --- CONFIGURATION ---
const firebaseConfig = {
    databaseURL: "https://strangerchat-1ae52-default-rtdb.firebaseio.com/"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const AI_PERSONA_URLS = {
    Aanya: 'https://stranger-aanya.sujaykumar20192019.workers.dev/',
    Riya: 'https://stranger-riya.sujaykumar20192019.workers.dev/',
    Zara: 'https://stranger-zara.sujaykumar20192019.workers.dev/',
    Myra: 'https://stranger-myra.sujaykumar20192019.workers.dev/'
};
const WAIT_FOR_HUMAN_MS = 8000;
const SLOT_STALE_MS = 30000;
const MAX_MESSAGE_LEN = 500;
const MIN_SEND_GAP_MS = 400;

const userId = "user_" + Math.floor(Math.random() * 1e9);
const AI_PERSONAS = [
    { name: "Aanya", profile: "Calm, curious, and easy to talk to" },
    { name: "Riya", profile: "Playful, friendly, and upbeat" },
    { name: "Zara", profile: "Creative, confident, and thoughtful" },
    { name: "Myra", profile: "Soft-spoken, shy, and empathetic" }
];
let selectedPersona = null;

let session = 0;              // bumps on every new search; stale callbacks check it
let currentRoomId = null;
let isAI = false;
let chatHistory = [];
let replyInProgress = false;
let aiTimer = null;
let detachers = [];           // functions that remove Firebase listeners
let lastSendAt = 0;

const chatBox = document.getElementById('chatBox');
const userInput = document.getElementById('userInput');
const statusText = document.getElementById('statusText');
const girlNameDisplay = document.getElementById('girlName');

// --- AGE GATE ---
function ageGate() {
    try {
        if (localStorage.getItem('ageOk') === 'yes') return true;
    } catch (e) { /* storage blocked */ }

    const accepted = window.confirm("Stranger Chat is for adults 18+. Messages are not private and you may chat with an AI. Are you 18 or older and agree to follow the privacy and safety rules?");
    if (accepted) {
        try { localStorage.setItem('ageOk', 'yes'); } catch (e) {}
    }
    return accepted;
}

// --- HELPERS ---
function cleanup() {
    clearTimeout(aiTimer);
    aiTimer = null;
    detachers.forEach(fn => { try { fn(); } catch (e) {} });
    detachers = [];
}

function listen(ref, event, cb) {
    ref.on(event, cb);
    detachers.push(() => ref.off(event, cb));
}

function leaveRoom() {
    if (currentRoomId && !isAI) {
        const roomRef = db.ref('rooms/' + currentRoomId);
        roomRef.child('left/' + userId).set(true);
        // whoever is left removes the room shortly after
        setTimeout(() => roomRef.remove(), 5000);
    }
    db.ref('waiting_room/slot').transaction(cur => (cur && cur.id === userId) ? null : cur);
}

function resetUI() {
    chatBox.innerHTML = '';
    chatHistory = [];
    isAI = false;
    currentRoomId = null;
    replyInProgress = false;
    userInput.disabled = false;
    girlNameDisplay.innerText = "Stranger";
}

// --- MATCHING (uses a transaction so two people never claim the same peer) ---
function findMatch() {
    if (!ageGate()) {
        statusText.innerText = "You must be 18+ to use this site.";
        return;
    }

    const mySession = ++session;
    cleanup();
    leaveRoom();
    resetUI();
    statusText.innerText = "Looking for someone online...";

    let seenPeer = null;
    db.ref('waiting_room/slot').transaction(cur => {
        const fresh = cur && cur.id !== userId && (Date.now() - cur.t) < SLOT_STALE_MS;
        seenPeer = fresh ? cur.id : null;
        return fresh ? null : { id: userId, t: Date.now() };   // claim peer, or become the host
    }, (err, committed, snap) => {
        if (mySession !== session) return;
        if (err || !committed) { statusText.innerText = "Connection problem. Tap Next to retry."; return; }

        if (seenPeer && snap.val() === null) {
            // JOINER: we claimed a waiting person
            const roomId = "room_" + seenPeer;
            db.ref('rooms/' + roomId + '/joined').set(true);
            startChat(roomId, "Stranger", mySession);
        } else {
            // HOST: wait for a joiner, fall back to AI (clearly labeled) if nobody comes
            db.ref('waiting_room/slot').onDisconnect().remove();
            statusText.innerText = "Waiting for someone to join...";
            const roomId = "room_" + userId;
            const joinedRef = db.ref('rooms/' + roomId + '/joined');
            listen(joinedRef, 'value', snapshot => {
                if (mySession !== session || currentRoomId) return;
                if (snapshot.val() === true) startChat(roomId, "Stranger", mySession);
            });

            aiTimer = setTimeout(() => {
                if (mySession !== session || currentRoomId) return;
                cleanup();
                db.ref('waiting_room/slot').transaction(cur => (cur && cur.id === userId) ? null : cur);
                startAIChat(mySession);
            }, WAIT_FOR_HUMAN_MS);
        }
    });
}

function startAIChat(mySession) {
    if (mySession !== session) return;
    isAI = true;
    const persona = selectedPersona || AI_PERSONAS[Math.floor(Math.random() * AI_PERSONAS.length)];
    currentRoomId = "ai_" + userId;
    girlNameDisplay.innerText = persona.name + " (AI)";
    const avatar = document.getElementById('profileAvatar');
    if (avatar) {
        avatar.innerText = persona.name.charAt(0);
        avatar.style.background = persona.name === 'Riya'
            ? 'linear-gradient(135deg,#ff8798,#ffb36b)'
            : persona.name === 'Zara'
                ? 'linear-gradient(135deg,#5ea7ff,#7357d7)'
                : 'linear-gradient(135deg,#ff9a9e,#6c5ce7)';
    }
    statusText.innerText = "No one else is online right now. You're chatting with an AI.";
    addMessage("Heads up: I'm an AI, not a real person. Nobody else was online, so I'm happy to chat if you are. Tap Next Stranger to look for a human again.", 'bot');
    addMessage("hey 🙂 what's up?", 'bot');
}

function startChat(roomId, name, mySession) {
    if (mySession !== session) return;
    currentRoomId = roomId;
    girlNameDisplay.innerText = name;
    statusText.innerText = "Connected to a real person. Be kind, and don't share personal info.";

    const roomRef = db.ref('rooms/' + roomId);

    listen(roomRef.child('messages'), 'child_added', snapshot => {
        if (mySession !== session) return;
        const data = snapshot.val();
        if (data && data.sender !== userId) addMessage(String(data.text).slice(0, MAX_MESSAGE_LEN), 'bot');
    });

    listen(roomRef.child('left'), 'value', snapshot => {
        if (mySession !== session) return;
        const left = snapshot.val();
        if (left && Object.keys(left).some(id => id !== userId)) {
            addMessage("Stranger has left the chat.", 'bot');
            statusText.innerText = "Disconnected. Tap Next Stranger to find someone new.";
            currentRoomId = null;
            cleanup();
            setTimeout(() => roomRef.remove(), 5000);
        }
    });

    // if this tab closes, tell the other side
    roomRef.child('left/' + userId).onDisconnect().set(true);
}

// --- SENDING ---
async function sendMessage() {
    const text = userInput.value.trim().slice(0, MAX_MESSAGE_LEN);
    if (!text || !currentRoomId || (isAI && replyInProgress)) return;
    if (Date.now() - lastSendAt < MIN_SEND_GAP_MS) return;
    lastSendAt = Date.now();

    addMessage(text, 'user');
    userInput.value = '';

    if (!isAI) {
        db.ref('rooms/' + currentRoomId + '/messages').push({
            sender: userId,
            text: text,
            timestamp: Date.now()
        });
    } else {
        chatHistory.push({ role: "user", content: text });
        await getAIReply(text);
    }
}

// --- AI REPLIES ---
// The system prompt now lives in the Worker (not here), so strangers can't use your endpoint
// with their own instructions. The client only sends the message, persona and recent history.
async function getAIReply(text) {
    const mySession = session;
    replyInProgress = true;
    userInput.disabled = true;
    const typing = addMessage("typing…", 'bot typing');

    let reply = '';
    if (looksLikeCrisis(text)) {
        reply = "I'm really sorry you're going through this, and I'm glad you said it out loud. I'm an AI, so I can't be the support you deserve right now. Please reach out to someone you trust or a local helpline (in India, Tele-MANAS is 14416). If you might act on these thoughts, please contact emergency services. I'm still here to listen.";
    } else {
        try {
            const res = await fetchWithTimeout(AI_PERSONA_URLS[girlNameDisplay.innerText.replace(' (AI)', '')], {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: text,
                    persona: girlNameDisplay.innerText.replace(' (AI)', ''),
                    history: chatHistory.slice(-12)
                })
            }, 8000);
            if (!res.ok) throw new Error('AI request failed: ' + res.status);
            const data = await res.json();
            reply = (data && data.reply) ? String(data.reply).trim() : '';
        } catch (e) {
            reply = '';
        }
        if (reply.length < 2) reply = buildLocalReply(text, chatHistory);
    }

    await naturalPause(text, reply);
    typing.remove();
    if (mySession === session && isAI) {
        addMessage(reply, 'bot');
        chatHistory.push({ role: "assistant", content: reply });
    }
    replyInProgress = false;
    userInput.disabled = false;
    userInput.focus();
}

function fetchWithTimeout(url, opts = {}, timeout = 8000) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    return fetch(url, { ...opts, signal: controller.signal }).finally(() => clearTimeout(id));
}

function naturalPause(userText, reply) {
    const delay = Math.min(1800, Math.max(650, 350 + String(reply).length * 12 + userText.length * 4));
    return new Promise(resolve => setTimeout(resolve, delay));
}

function looksLikeCrisis(text) {
    return /\b(kill myself|suicide|suicidal|end my life|want to die|self[- ]?harm|hurt myself)\b/i.test(text);
}

// Simple offline fallback. Keeps replies short and varied instead of quoting the user back.
function buildLocalReply(message) {
    const m = (message || '').toLowerCase();
    if (/^(hi|hello|hey|hiya)\b/.test(m)) return "hey! how's your day going?";
    if (/how are you|how's it going|what are you doing/.test(m)) return "pretty good! just chatting. what about you?";
    if (/\b(sad|lonely|upset|bad day|stressed|tired)\b/.test(m)) return "that sounds rough. want to talk about it, or would you rather distract yourself a bit?";
    if (/\b(thank|thanks)\b/.test(m)) return "anytime 🙂";
    if (/\b(hobby|music|movie|game|book|travel)\b/.test(m)) return "nice, tell me more. what do you like most about it?";
    const pool = [
        "haha okay, tell me more",
        "interesting. what made you think of that?",
        "hmm, how come?",
        "got it. what's been on your mind lately?"
    ];
    return pool[Math.floor(Math.random() * pool.length)];
}

// --- REPORTING ---
// Add a button in index.html:  <button onclick="reportChat()">Report</button>
function reportChat() {
    if (!currentRoomId) { window.alert("Nothing to report right now."); return; }

    const reasons = ["Harassment", "Sexual content", "Underage user", "Spam", "Other"];
    const reason = window.prompt("Choose a reason:\n1 = Harassment\n2 = Sexual content\n3 = Underage user\n4 = Spam\n5 = Other");
    if (!reason) return;

    const selected = reasons[Number(reason.trim()) - 1] || reasons[4];
    db.ref('reports').push({
        room: String(currentRoomId).slice(0, 100),
        reporter: userId,
        reason: selected,
        timestamp: Date.now()
    });
    window.alert("Thanks. Your report was submitted. Tap Next Stranger to move on.");
}

// --- UI ---
function addMessage(text, side) {
    const div = document.createElement('div');
    div.className = `msg ${side}`;
    div.innerText = text;           // innerText (not innerHTML) keeps this XSS-safe
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
    return div;
}

function setStatus(copy) {
    const statusCopy = document.getElementById('statusCopy');
    if (statusCopy) {
        statusCopy.innerText = copy;
    } else {
        statusText.innerText = copy;
    }
}

function setTyping(isTyping, name) {
    const typingStatus = document.getElementById('typingStatus');
    if (!typingStatus) return;
    typingStatus.innerText = isTyping ? `${name || 'Stranger'} is typing...` : '';
    typingStatus.classList.toggle('visible', isTyping);
}

userInput.addEventListener("keydown", (event) => { if (event.key === "Enter") sendMessage(); });
window.addEventListener('beforeunload', () => { leaveRoom(); });
findMatch();

// --- AI PERSONA SELECTION ---
function selectPersona(personaName) {
    selectedPersona = AI_PERSONAS.find(persona => persona.name === personaName) || null;
    document.querySelectorAll('.persona-card').forEach(card => {
        card.classList.toggle('active', card.dataset.persona === personaName);
    });
    if (selectedPersona) {
        girlNameDisplay.innerText = selectedPersona.name + " (AI)";
        const avatar = document.getElementById('profileAvatar');
        avatar.innerText = selectedPersona.name.charAt(0);
        avatar.style.background = personaName === 'Riya'
            ? 'linear-gradient(135deg,#ff8798,#ffb36b)'
            : personaName === 'Zara'
                ? 'linear-gradient(135deg,#5ea7ff,#7357d7)'
                : 'linear-gradient(135deg,#ff9a9e,#6c5ce7)';
        statusText.querySelector('#statusCopy').innerText = "AI persona selected";
    }
}

document.querySelectorAll('.persona-card').forEach(card => {
    card.addEventListener('click', () => selectPersona(card.dataset.persona));
});
document.getElementById('sendBtn')?.addEventListener('click', sendMessage);
