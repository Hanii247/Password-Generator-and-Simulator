// script.js — updated: attack log includes timestamps & crack times (success or failure)

// DOM refs
const passwordInput = document.getElementById('passwordInput');
const generateBtn = document.getElementById('generateBtn');
const simulateBtn = document.getElementById('simulateBtn');
const clearBtn = document.getElementById('clearBtn');
const lengthRange = document.getElementById('lengthRange');
const lenLabel = document.getElementById('lenLabel');
const includeUpper = document.getElementById('includeUpper');
const includeNumbers = document.getElementById('includeNumbers');
const includeSymbols = document.getElementById('includeSymbols');

const planet = document.getElementById('planet');
const progressOrbit = document.getElementById('progressOrbit'); // ensure this exists in DOM
const logArea = document.getElementById('logArea');
const resultBadge = document.getElementById('resultBadge');
const crackTimeEl = document.getElementById('crackTime');
const satellites = document.querySelectorAll('.satellite');
const starsCanvas = document.getElementById('stars-canvas');

// keep length label in sync
if (lenLabel && lengthRange) {
  lenLabel.textContent = lengthRange.value;
  lengthRange.addEventListener('input', () => lenLabel.textContent = lengthRange.value);
}

// ---------- lightweight starfield ----------
const ctx = starsCanvas && starsCanvas.getContext && starsCanvas.getContext('2d');
if (ctx) {
  function resizeCanvas(){
    starsCanvas.width = window.innerWidth;
    starsCanvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  const stars = [];
  const STAR_COUNT = Math.max(80, Math.round((window.innerWidth * window.innerHeight) / 90000));
  for (let i=0;i<STAR_COUNT;i++){
    stars.push({ x: Math.random()*starsCanvas.width, y: Math.random()*starsCanvas.height, r: Math.random()*1.4+0.2, a: Math.random()*0.8+0.2, v: Math.random()*0.2 });
  }
  (function drawStars(){
    ctx.clearRect(0,0,starsCanvas.width,starsCanvas.height);
    for(const s of stars){
      ctx.beginPath();
      ctx.fillStyle = `rgba(255,255,255,${s.a})`;
      ctx.arc(s.x, s.y, s.r, 0, Math.PI*2);
      ctx.fill();
      s.x += s.v;
      if (s.x > starsCanvas.width) s.x = 0;
    }
    requestAnimationFrame(drawStars);
  })();
}

// ---------- utilities ----------
function nowTime() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2,'0');
  const mm = String(d.getMinutes()).padStart(2,'0');
  const ss = String(d.getSeconds()).padStart(2,'0');
  return `${hh}:${mm}:${ss}`;
}
function clearLogs(){ logArea.innerHTML = ''; }
function logLine(text){
  const d = document.createElement('div');
  d.textContent = `[${nowTime()}] ${text}`;
  logArea.appendChild(d);
  logArea.scrollTop = logArea.scrollHeight;
}
function wait(ms){ return new Promise(r => setTimeout(r, ms)); }

// generator
function generatePassword(length = 16, upper=true, numbers=true, symbols=true){
  const lower = "abcdefghijklmnopqrstuvwxyz";
  const upp = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const nums = "0123456789";
  const syms = "!@#$%^&*()-_=+[]{};:;<>/?";
  let pool = lower;
  if (upper) pool += upp;
  if (numbers) pool += nums;
  if (symbols) pool += syms;
  let out = '';
  for (let i=0;i<length;i++) out += pool.charAt(Math.floor(Math.random()*pool.length));
  return out;
}

// entropy & crack-time estimate helpers
function charsetSize(pw){
  let size = 0;
  if (/[a-z]/.test(pw)) size += 26;
  if (/[A-Z]/.test(pw)) size += 26;
  if (/[0-9]/.test(pw)) size += 10;
  if (/[^A-Za-z0-9]/.test(pw)) size += 32;
  return Math.max(size,1);
}
function entropyBits(pw){
  const cs = charsetSize(pw);
  return pw.length * Math.log2(cs);
}
// returns seconds (average attempts / guessesPerSec)
function secondsToCrack(bits, guessesPerSec=1e7){
  const tries = Math.pow(2, Math.max(0, bits - 1));
  return tries / guessesPerSec;
}
function readableTime(seconds){
  if (!isFinite(seconds) || seconds > 60*60*24*365*1e8) return 'centuries (practically uncrackable)';
  if (seconds < 60) return Math.round(seconds) + ' seconds';
  if (seconds < 3600) return Math.round(seconds/60) + ' minutes';
  if (seconds < 3600*24) return Math.round(seconds/3600) + ' hours';
  if (seconds < 3600*24*30) return Math.round(seconds/(3600*24)) + ' days';
  if (seconds < 3600*24*365) return Math.round(seconds/(3600*24*30)) + ' months';
  return Math.round(seconds/(3600*24*365)) + ' years';
}

// planet visuals
function applyPlanetStyle(score){
  if (score <= 1) {
    planet.style.background = 'radial-gradient(circle,#ff5b6b,#2a0000)';
    planet.style.boxShadow = '0 0 40px rgba(255,91,107,0.12), inset 0 0 40px rgba(120,0,0,0.4)';
  } else if (score === 2) {
    planet.style.background = 'radial-gradient(circle,#ffb86b,#392200)';
    planet.style.boxShadow = '0 0 40px rgba(255,184,107,0.09), inset 0 0 40px rgba(80,40,10,0.28)';
  } else {
    planet.style.background = 'radial-gradient(circle,#6affb3,#002b27)';
    planet.style.boxShadow = '0 0 80px rgba(111,255,210,0.06), inset 0 0 40px rgba(0,80,80,0.25)';
  }
}
function strengthScore(pw){
  let s = 0;
  if (pw.length >= 12) s++;
  else if (pw.length >= 8) s += 0.5;
  if (/[A-Z]/.test(pw)) s++;
  if (/[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.floor(s);
}

// orbit animation helper
const FULL = 753;
function animateOrbit(from, to, ms){
  return new Promise(resolve=>{
    const start = performance.now();
    function frame(now){
      const t = Math.min(1,(now-start)/ms);
      const eased = t<0.5 ? 2*t*t : -1 + (4-2*t)*t;
      const cur = Math.round(from + (to-from)*eased);
      if (progressOrbit) progressOrbit.style.strokeDashoffset = String(cur);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

// small random guess generator for logs
function randomGuess(len=7){
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s='';
  for (let i=0;i<len;i++) s += chars.charAt(Math.floor(Math.random()*chars.length));
  return s;
}

/* ---------------- main simulation ----------------
   - logs include timestamps
   - on success: logs show simulated crack time (actual simulated duration)
   - on fail: logs show estimated average crack time
*/
async function simulateFlow(pw){
  clearLogs();
  resultBadge.textContent = 'Simulating...';
  resultBadge.className = 'result-badge';
  crackTimeEl.textContent = 'Analyzing...';

  logLine('[hacker] initializing attack vector...');
  await wait(300);
  logLine(`[hacker] scanning target (len=${pw.length})...`);
  await wait(400);

  const bits = Math.round(entropyBits(pw));
  const guessesPerSec = 1e7;
  const estSeconds = secondsToCrack(bits, guessesPerSec);
  const estHuman = readableTime(estSeconds);

  logLine(`[hacker] estimated entropy: ${bits} bits`);
  logLine(`[hacker] estimated avg time to crack (attacker speed ${formatNice(guessesPerSec)} g/s): ${estHuman}`);

  // decide outcome
  const willCrack = bits < 60; // demo threshold: <60 bits considered crackable here
  const targetOffset = willCrack ? Math.round(FULL * 0.25) : 0;
  await animateOrbit(FULL, targetOffset, willCrack ? 4800 : 2400);

  const attempts = willCrack ? 6 : 4;
  for (let i=0;i<attempts;i++){
    logLine(`[hacker] trying: ${randomGuess(6)}`);
    await wait(120 + Math.random()*160);
  }

  if (willCrack){
    // pick simulated actual crack seconds (random fraction)
    let frac = 0.01 + Math.random() * 0.7;
    if (estSeconds > 60*60*24*365) frac = 0.001 + Math.random() * 0.02;
    const usedSeconds = Math.max(1, Math.round(estSeconds * frac));
    const usedHuman = readableTime(usedSeconds);

    logLine(`[hacker] attack succeeded after ${usedHuman}.`);
    logLine('[hacker] elevating privileges... done.');
    resultBadge.textContent = '❌ PASSWORD HACKED';
    resultBadge.className = 'result-badge hacked';
    crackTimeEl.textContent = `Simulated crack time: ${usedHuman}`;

    // Ensure log area has a clear final summary line with time & result
    logLine(`[hacker] SUMMARY: SUCCESS — password compromised in ${usedHuman}`);
    // visual hacked planet
    planet.style.background = 'radial-gradient(circle,#700000,#000000)';
    planet.style.boxShadow = '0 0 40px rgba(255,80,80,0.12), inset 0 0 40px rgba(120,0,0,0.4)';
  } else {
    logLine('[hacker] attack unable to breach defenses. aborting.');
    resultBadge.textContent = '✅ PASSWORD SECURED';
    resultBadge.className = 'result-badge safe';
    crackTimeEl.textContent = `Estimated crack time (avg): ${estHuman}`;

    // final summary in logs
    logLine(`[hacker] SUMMARY: FAILED — estimated avg crack time ${estHuman}`);
    // visual safe planet
    planet.style.background = 'radial-gradient(circle,#6affb3,#002b27)';
    planet.style.boxShadow = '0 0 80px rgba(111,255,210,0.06), inset 0 0 40px rgba(0,80,80,0.25)';
    if (progressOrbit) progressOrbit.style.strokeDashoffset = '0';
  }
}

// small helper to show big numbers nicely
function formatNice(n){
  if (n >= 1e9) return (n/1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n/1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n/1e3).toFixed(1) + 'K';
  return String(n);
}

/* ---------------- UI wiring ---------------- */

// satellites: toggle corresponding checkboxes or suggest passphrase
satellites.forEach(sat=>{
  sat.addEventListener('click', ()=>{
    const option = sat.dataset.option;
    if (!option) return;
    if (option === 'suggestWords'){
      const words = ["nebula","orbit","stellar","quantum","lunar","cosmic","nova","atlas","vector","aether"];
      const pass = `${words[Math.floor(Math.random()*words.length)]}-${words[Math.floor(Math.random()*words.length)]}-${Math.floor(Math.random()*900)+100}`;
      passwordInput.value = pass;
      resultBadge.textContent = 'Suggested passphrase';
      crackTimeEl.textContent = 'Click Simulate to analyze the suggestion';
      return;
    }
    const checkbox = document.getElementById(option);
    if (checkbox) {
      checkbox.checked = !checkbox.checked;
      sat.classList.toggle('active', checkbox.checked);
    }
  });
});

// generate (manual-only)
generateBtn.addEventListener('click', ()=>{
  const len = parseInt(lengthRange.value,10) || 16;
  const upper = includeUpper.checked;
  const numbers = includeNumbers.checked;
  const symbols = includeSymbols.checked;
  const pwd = generatePassword(len, upper, numbers, symbols);
  passwordInput.value = pwd;
  resultBadge.textContent = 'Generated — click Simulate';
  crackTimeEl.textContent = 'Click Simulate to run the attack simulation';
  applyPlanetStyle(0);
  clearLogs();
});

// simulate (explicit action)
simulateBtn.addEventListener('click', async ()=>{
  const pw = passwordInput.value.trim();
  if (!pw) {
    resultBadge.textContent = '❌ Enter a password';
    resultBadge.className = 'result-badge hacked';
    crackTimeEl.textContent = 'Please type or generate a password.';
    return;
  }
  await simulateFlow(pw);
});

// clear UI
clearBtn.addEventListener('click', ()=>{
  passwordInput.value = '';
  clearLogs();
  resultBadge.textContent = 'Awaiting input';
  resultBadge.className = 'result-badge';
  crackTimeEl.textContent = 'Enter or generate a password to analyze';
  if (progressOrbit) progressOrbit.style.strokeDashoffset = String(FULL);
  applyPlanetStyle(0);
});

// live hint while typing
passwordInput.addEventListener('input', ()=>{
  const pw = passwordInput.value;
  if (!pw) { resultBadge.textContent = 'Awaiting input'; resultBadge.className='result-badge'; crackTimeEl.textContent = 'Enter or generate a password to analyze'; return; }
  const bits = Math.round(entropyBits(pw));
  if (bits < 40) resultBadge.textContent = 'Weak (quickly crackable)';
  else if (bits < 60) resultBadge.textContent = 'Moderate';
  else resultBadge.textContent = 'Strong';
});

// init UI
if (progressOrbit) {
  progressOrbit.style.strokeDasharray = String(FULL);
  progressOrbit.style.strokeDashoffset = String(FULL);
}
applyPlanetStyle(0);
clearLogs();
