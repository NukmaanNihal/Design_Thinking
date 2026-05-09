/**
 * VoxTranslate - Voice & Text Translator
 * Uses: Google Translate (via MyMemory free API as fallback) + Web Speech API
 * Full Tamil support with proper voice detection
 */

// =====================================================
// LANGUAGE CONFIGURATION
// =====================================================
const LANG_CONFIG = {
  auto: { name: 'Auto Detect', bcp47: '',     speechCode: '',       gtCode: 'auto' },
  en:   { name: 'English',     bcp47: 'en-US', speechCode: 'en-US', gtCode: 'en'   },
  ta:   { name: 'Tamil',       bcp47: 'ta-IN', speechCode: 'ta-IN', gtCode: 'ta'   },
  hi:   { name: 'Hindi',       bcp47: 'hi-IN', speechCode: 'hi-IN', gtCode: 'hi'   },
  fr:   { name: 'French',      bcp47: 'fr-FR', speechCode: 'fr-FR', gtCode: 'fr'   },
  es:   { name: 'Spanish',     bcp47: 'es-ES', speechCode: 'es-ES', gtCode: 'es'   },
  de:   { name: 'German',      bcp47: 'de-DE', speechCode: 'de-DE', gtCode: 'de'   },
  ar:   { name: 'Arabic',      bcp47: 'ar-SA', speechCode: 'ar-SA', gtCode: 'ar'   },
  zh:   { name: 'Chinese',     bcp47: 'zh-CN', speechCode: 'zh-CN', gtCode: 'zh-CN'},
  ja:   { name: 'Japanese',    bcp47: 'ja-JP', speechCode: 'ja-JP', gtCode: 'ja'   },
  ko:   { name: 'Korean',      bcp47: 'ko-KR', speechCode: 'ko-KR', gtCode: 'ko'   },
  te:   { name: 'Telugu',      bcp47: 'te-IN', speechCode: 'te-IN', gtCode: 'te'   },
  ml:   { name: 'Malayalam',   bcp47: 'ml-IN', speechCode: 'ml-IN', gtCode: 'ml'   },
  kn:   { name: 'Kannada',     bcp47: 'kn-IN', speechCode: 'kn-IN', gtCode: 'kn'   },
  bn:   { name: 'Bengali',     bcp47: 'bn-IN', speechCode: 'bn-IN', gtCode: 'bn'   },
  ru:   { name: 'Russian',     bcp47: 'ru-RU', speechCode: 'ru-RU', gtCode: 'ru'   },
  pt:   { name: 'Portuguese',  bcp47: 'pt-BR', speechCode: 'pt-BR', gtCode: 'pt'   },
  it:   { name: 'Italian',     bcp47: 'it-IT', speechCode: 'it-IT', gtCode: 'it'   },
  ur:   { name: 'Urdu',        bcp47: 'ur-PK', speechCode: 'ur-PK', gtCode: 'ur'   },
};

// =====================================================
// DOM ELEMENTS
// =====================================================
const sourceLangSelect = document.getElementById('source-lang');
const targetLangSelect = document.getElementById('target-lang');
const sourceText       = document.getElementById('source-text');
const outputArea       = document.getElementById('output-area');
const charCount        = document.getElementById('char-count');
const micBtn           = document.getElementById('mic-btn');
const stopBtn          = document.getElementById('stop-btn');
const swapBtn          = document.getElementById('swap-btn');
const clearBtn         = document.getElementById('clear-btn');
const pasteBtn         = document.getElementById('paste-btn');
const copyBtn          = document.getElementById('copy-btn');
const speakBtn         = document.getElementById('speak-btn');
const micStatus        = document.getElementById('mic-status');
const micStatusText    = document.getElementById('mic-status-text');
const detectedLang     = document.getElementById('detected-lang');
const toast            = document.getElementById('toast');
const mainTranslateBtn = document.getElementById('main-translate-btn');
const bigTranslateBtn  = document.getElementById('big-translate-btn');
const translateBtnSrc  = document.getElementById('translate-btn-src');
const chipsContainer   = document.getElementById('chips');

// =====================================================
// STATE
// =====================================================
let recognition        = null;
let isRecording        = false;
let lastTranslation    = '';
let autoTranslateTimer = null;
let speechSynthVoices  = [];

// =====================================================
// SPEECH SYNTHESIS INIT
// =====================================================
function loadVoices() {
  speechSynthVoices = window.speechSynthesis.getVoices();
}

if (window.speechSynthesis) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

// =====================================================
// TOAST NOTIFICATION
// =====================================================
let toastTimer = null;
function showToast(msg, type = 'info', duration = 3000) {
  clearTimeout(toastTimer);
  toast.textContent = msg;
  toast.className = `toast ${type}`;
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

// =====================================================
// TRANSLATION API
// =====================================================

/**
 * Primary: Google Translate (unofficial public endpoint)
 * Fallback: MyMemory (free, no key required)
 */
async function translateText(text, sourceLang, targetLang) {
  if (!text.trim()) return '';

  const src = sourceLang === 'auto' ? 'auto' : (LANG_CONFIG[sourceLang]?.gtCode || sourceLang);
  const tgt = LANG_CONFIG[targetLang]?.gtCode || targetLang;

  // Try Google Translate unofficial API
  try {
    const result = await googleTranslate(text, src, tgt);
    if (result) return result;
  } catch (e) {
    console.warn('[Google Translate] Failed, trying fallback...', e.message);
  }

  // Fallback: MyMemory
  try {
    const result = await myMemoryTranslate(text, src === 'auto' ? 'en' : src, tgt);
    if (result) return result;
  } catch (e) {
    console.error('[MyMemory] Failed:', e.message);
  }

  throw new Error('Translation failed. Please check your internet connection.');
}

/** Google Translate unofficial endpoint */
async function googleTranslate(text, src, tgt) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${src}&tl=${tgt}&dt=t&q=${encodeURIComponent(text)}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();

  // Parse nested array response
  let translated = '';
  if (data && data[0]) {
    for (const segment of data[0]) {
      if (segment && segment[0]) {
        translated += segment[0];
      }
    }
  }

  // Update detected language if auto
  if (src === 'auto' && data[2]) {
    const detected = data[2];
    const detectedName = LANG_CONFIG[detected]?.name || detected.toUpperCase();
    detectedLang.textContent = `Detected: ${detectedName}`;
  }

  return translated || null;
}

/** MyMemory API fallback */
async function myMemoryTranslate(text, src, tgt) {
  const langPair = `${src}|${tgt}`;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  if (data.responseStatus === 200 && data.responseData?.translatedText) {
    return data.responseData.translatedText;
  }
  throw new Error(data.responseDetails || 'Unknown error');
}

// =====================================================
// TRANSLATE HANDLER
// =====================================================
async function handleTranslate() {
  const text = sourceText.value.trim();
  if (!text) {
    showToast('Please enter text to translate', 'error');
    sourceText.focus();
    return;
  }

  const src = sourceLangSelect.value;
  const tgt = targetLangSelect.value;

  if (src !== 'auto' && src === tgt) {
    showToast('Source and target languages are the same', 'error');
    return;
  }

  // Show loading
  showLoading();
  detectedLang.textContent = '';

  try {
    const result = await translateText(text, src, tgt);
    if (result) {
      lastTranslation = result;
      showTranslation(result);
    } else {
      showError('No translation returned. Try again.');
    }
  } catch (err) {
    showError(err.message || 'Translation failed');
    showToast('❌ ' + (err.message || 'Translation failed'), 'error');
  }
}

function showLoading() {
  outputArea.innerHTML = `
    <div class="loading-dots">
      <span></span><span></span><span></span>
    </div>
  `;
}

function showTranslation(text) {
  outputArea.innerHTML = `<div class="translation-text">${escapeHtml(text)}</div>`;
}

function showError(msg) {
  outputArea.innerHTML = `<div class="translation-error">⚠️ ${escapeHtml(msg)}</div>`;
  lastTranslation = '';
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\n/g, '<br>');
}

// =====================================================
// WEB SPEECH API - VOICE INPUT
// =====================================================
function setupSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return null;

  const rec = new SpeechRecognition();
  rec.continuous     = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  rec.onstart = () => {
    isRecording = true;
    micBtn.classList.add('recording');
    micBtn.querySelector('.voice-btn-text').textContent = 'Recording';
    micStatus.classList.add('active');
    micStatusText.textContent = 'Listening... Speak now';
  };

  rec.onresult = (event) => {
    let interimTranscript = '';
    let finalTranscript   = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    if (finalTranscript) {
      sourceText.value = (sourceText.value + ' ' + finalTranscript).trim();
      updateCharCount();
      micStatusText.textContent = '✓ Got it! Keep speaking or stop.';
    } else if (interimTranscript) {
      micStatusText.textContent = `🎤 "${interimTranscript.slice(0, 40)}..."`;
    }
  };

  rec.onerror = (event) => {
    console.error('Speech recognition error:', event.error);
    let errMsg = 'Voice input error';
    switch (event.error) {
      case 'no-speech':         errMsg = 'No speech detected. Try again.'; break;
      case 'audio-capture':     errMsg = 'Microphone not found. Check permissions.'; break;
      case 'not-allowed':       errMsg = 'Microphone permission denied.'; break;
      case 'network':           errMsg = 'Network error during voice input.'; break;
      case 'language-not-supported': errMsg = 'Language not supported for voice. Try English.'; break;
      default:                  errMsg = `Voice error: ${event.error}`; break;
    }
    showToast('🎤 ' + errMsg, 'error');
    stopRecording();
  };

  rec.onend = () => {
    if (isRecording) {
      // Auto-translate after voice stops
      if (sourceText.value.trim()) {
        clearTimeout(autoTranslateTimer);
        autoTranslateTimer = setTimeout(handleTranslate, 600);
      }
    }
    stopRecordingUI();
  };

  return rec;
}

function startRecording() {
  const srcLang = sourceLangSelect.value;
  if (srcLang === 'auto') {
    showToast('ℹ️ Set a specific source language for best voice results.', 'info');
  }

  if (!recognition) {
    recognition = setupSpeechRecognition();
  }

  if (!recognition) {
    showToast('❌ Voice input not supported in this browser. Try Chrome.', 'error');
    return;
  }

  // Set language for recognition
  const langCode = srcLang === 'auto' ? 'en-US' : (LANG_CONFIG[srcLang]?.speechCode || 'en-US');
  recognition.lang = langCode;

  try {
    recognition.start();
  } catch (e) {
    showToast('⚠️ Could not start microphone: ' + e.message, 'error');
    stopRecordingUI();
  }
}

function stopRecording() {
  isRecording = false;
  if (recognition) {
    try { recognition.stop(); } catch (e) {}
  }
  stopRecordingUI();
}

function stopRecordingUI() {
  isRecording = false;
  micBtn.classList.remove('recording');
  const btnText = micBtn.querySelector('.voice-btn-text');
  if (btnText) btnText.textContent = 'Speak';
  micStatus.classList.remove('active');
  micStatusText.textContent = 'Listening...';
}

// =====================================================
// TEXT-TO-SPEECH (SPEAK TRANSLATION)
// =====================================================
function speakTranslation() {
  if (!lastTranslation) {
    showToast('Nothing to speak yet', 'error');
    return;
  }

  if (!window.speechSynthesis) {
    showToast('Text-to-speech not supported in this browser', 'error');
    return;
  }

  // Cancel any ongoing speech
  window.speechSynthesis.cancel();

  const tgtLang = targetLangSelect.value;
  const langCode = LANG_CONFIG[tgtLang]?.bcp47 || 'en-US';

  const utterance = new SpeechSynthesisUtterance(lastTranslation);
  utterance.lang  = langCode;
  utterance.rate  = 0.9;
  utterance.pitch = 1;

  // Try to find a voice for the language
  const voices = window.speechSynthesis.getVoices();
  const matchVoice = voices.find(v =>
    v.lang.startsWith(langCode.split('-')[0]) ||
    v.lang === langCode
  );
  if (matchVoice) {
    utterance.voice = matchVoice;
  }

  utterance.onstart = () => {
    speakBtn.style.color = 'var(--green)';
    showToast('🔊 Speaking...', 'info', 2000);
  };

  utterance.onend   = () => { speakBtn.style.color = ''; };
  utterance.onerror = (e) => {
    speakBtn.style.color = '';
    if (e.error !== 'interrupted') {
      showToast('Could not speak: ' + e.error, 'error');
    }
  };

  window.speechSynthesis.speak(utterance);
}

// =====================================================
// COPY TO CLIPBOARD
// =====================================================
async function copyTranslation() {
  if (!lastTranslation) {
    showToast('Nothing to copy yet', 'error');
    return;
  }

  try {
    await navigator.clipboard.writeText(lastTranslation);
    copyBtn.classList.add('copied');
    showToast('✅ Copied to clipboard!', 'success');
    setTimeout(() => copyBtn.classList.remove('copied'), 2000);
  } catch (e) {
    // Fallback
    const ta = document.createElement('textarea');
    ta.value = lastTranslation;
    ta.style.position = 'fixed';
    ta.style.opacity  = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('✅ Copied to clipboard!', 'success');
    } catch (ex) {
      showToast('❌ Copy failed', 'error');
    }
    document.body.removeChild(ta);
  }
}

// =====================================================
// PASTE FROM CLIPBOARD
// =====================================================
async function pasteText() {
  try {
    const text = await navigator.clipboard.readText();
    sourceText.value += text;
    updateCharCount();
    showToast('📋 Pasted!', 'success', 1500);
  } catch (e) {
    showToast('❌ Could not paste: check clipboard permissions', 'error');
  }
}

// =====================================================
// SWAP LANGUAGES
// =====================================================
function swapLanguages() {
  const srcLang   = sourceLangSelect.value;
  const tgtLang   = targetLangSelect.value;
  const srcText   = sourceText.value.trim();
  const outText   = lastTranslation;

  // Don't swap if source is auto
  if (srcLang === 'auto') {
    showToast('Set a specific source language to swap', 'info');
    return;
  }

  // Swap selects
  sourceLangSelect.value = tgtLang;
  targetLangSelect.value = srcLang;

  // Swap text
  if (outText) {
    sourceText.value = outText;
    updateCharCount();
  }
  lastTranslation = '';

  // Reset output
  outputArea.innerHTML = `
    <div class="output-placeholder">
      <div class="output-icon">
        <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M8 16h30M18 10v6M28 28H16M38 16l18 16-18 16" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <p>Translation will appear here</p>
    </div>
  `;
  detectedLang.textContent = '';

  // Sync chips
  updateChips(srcLang);

  // Auto-translate swapped content
  if (sourceText.value.trim()) {
    clearTimeout(autoTranslateTimer);
    autoTranslateTimer = setTimeout(handleTranslate, 400);
  }
}

// =====================================================
// QUICK LANGUAGE CHIPS
// =====================================================
function updateChips(targetLang) {
  document.querySelectorAll('.chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.lang === targetLang);
  });
}

chipsContainer.addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  const lang = chip.dataset.lang;
  targetLangSelect.value = lang;
  updateChips(lang);

  // Translate if there's text
  if (sourceText.value.trim()) {
    clearTimeout(autoTranslateTimer);
    autoTranslateTimer = setTimeout(handleTranslate, 300);
  }
});

// Sync chips with select change
targetLangSelect.addEventListener('change', () => {
  updateChips(targetLangSelect.value);
});

// =====================================================
// CHARACTER COUNT
// =====================================================
function updateCharCount() {
  const count = sourceText.value.length;
  charCount.textContent = count;
  charCount.parentElement.style.color = count > 4500 ? 'var(--yellow)' : 'var(--text-muted)';
  if (count > 5000) sourceText.value = sourceText.value.slice(0, 5000);
}

// =====================================================
// AUTO-TRANSLATE ON INPUT (debounced)
// =====================================================
sourceText.addEventListener('input', () => {
  updateCharCount();
  const txt = sourceText.value.trim();
  if (!txt) {
    lastTranslation = '';
    outputArea.innerHTML = `
      <div class="output-placeholder">
        <div class="output-icon">
          <svg viewBox="0 0 64 64" fill="none"><path d="M8 16h30M18 10v6M28 28H16M38 16l18 16-18 16" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <p>Translation will appear here</p>
      </div>
    `;
    detectedLang.textContent = '';
    return;
  }
  clearTimeout(autoTranslateTimer);
  autoTranslateTimer = setTimeout(handleTranslate, 1200);
});

// =====================================================
// KEYBOARD SHORTCUT (Ctrl+Enter to translate)
// =====================================================
sourceText.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    clearTimeout(autoTranslateTimer);
    handleTranslate();
  }
});

// =====================================================
// BUTTON EVENT LISTENERS
// =====================================================
micBtn.addEventListener('click', () => {
  if (isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
});

stopBtn.addEventListener('click', () => {
  stopRecording();
});

swapBtn.addEventListener('click', swapLanguages);

clearBtn.addEventListener('click', () => {
  sourceText.value = '';
  updateCharCount();
  lastTranslation = '';
  detectedLang.textContent = '';
  outputArea.innerHTML = `
    <div class="output-placeholder">
      <div class="output-icon">
        <svg viewBox="0 0 64 64" fill="none"><path d="M8 16h30M18 10v6M28 28H16M38 16l18 16-18 16" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
      <p>Translation will appear here</p>
    </div>
  `;
  sourceText.focus();
});

pasteBtn.addEventListener('click', pasteText);
copyBtn.addEventListener('click', copyTranslation);
speakBtn.addEventListener('click', speakTranslation);
mainTranslateBtn.addEventListener('click', () => {
  clearTimeout(autoTranslateTimer);
  handleTranslate();
});
bigTranslateBtn.addEventListener('click', () => {
  clearTimeout(autoTranslateTimer);
  handleTranslate();
});
translateBtnSrc.addEventListener('click', () => {
  clearTimeout(autoTranslateTimer);
  handleTranslate();
});

// =====================================================
// LANGUAGE SELECT SYNC
// =====================================================
sourceLangSelect.addEventListener('change', () => {
  detectedLang.textContent = '';
  if (sourceText.value.trim()) {
    clearTimeout(autoTranslateTimer);
    autoTranslateTimer = setTimeout(handleTranslate, 400);
  }
});

// =====================================================
// INIT
// =====================================================
function init() {
  updateCharCount();
  updateChips('en');

  // Check speech recognition support
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    micBtn.title = 'Voice input requires Chrome browser';
    micBtn.style.opacity = '0.5';
    micBtn.style.cursor  = 'not-allowed';
    micBtn.addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      showToast('🎤 Voice input requires Google Chrome browser', 'error');
    }, { capture: true });
  }

  // Greet
  console.log('%cVoxTranslate Ready! 🚀', 'color:#8b5cf6;font-size:16px;font-weight:bold;');
  console.log('Supports Tamil, English, Hindi and 100+ languages');
}

init();
