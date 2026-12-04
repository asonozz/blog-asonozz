// === CONFIGURAÇÃO DO FIREBASE ===
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCEqUzJpfX4l4hSjHpOUr9n2o8F4anRsVA",
  authDomain: "blog-asonozz.firebaseapp.com",
  projectId: "blog-asonozz",
  storageBucket: "blog-asonozz.firebasestorage.app",
  messagingSenderId: "7978098749",
  appId: "1:7978098749:web:bd3a2508b094aa6d43a394"
};

const HAS_FIREBASE = Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
const GUESTBOOK_POST_ID = "__guestbook__";
const CODE_FENCE = "\u0060\u0060\u0060";

const STORAGE_KEYS = {
  profile: "asonozz_v3_profile",
  posts: "asonozz_v3_posts",
  photos: "asonozz_v3_photos",
  projects: "asonozz_v3_projects",
  comments: "asonozz_v3_comments",
  reactions: "asonozz_v3_reactions",
  myReactions: "asonozz_v3_my_reactions",
  voterId: "asonozz_v3_voter_id",
  theme: "asonozz_v3_theme",
  demoOwner: "asonozz_v3_demo_owner"
};

const DEFAULT_PROFILE = {
  name: "asonozz.",
  handle: "@asonozz",
  tagline: "noites longas, pensamentos calmos e coisas que ainda estão tomando forma.",
  bio: "building things. learning along the way. um pequeno quarto na internet para guardar textos, fotos, tentativas e ideias que começaram com um 'e se eu tentasse isso?'.",
  quote: "Look at the light.",
  avatar: "",
  statusWeather: "",
  statusMood: "",
  statusNote: "",
  statusUpdatedAt: "",
  likesTitle: "Coisas que eu curto",
  likes: ["jogos", "código", "madrugadas calmas", "criar coisas aleatórias"],
  aboutExtra: "Este espaço nasceu para guardar ideias, textos, polaroids e experimentos sem a pressa das redes sociais. Tudo aqui é feito à mão de propósito: um pequeno quarto na internet que muda conforme eu mudo.",
  links: {
    github: "https://github.com/asonozz",
    instagram: "https://instagram.com/asonozz",
    x: "https://x.com/asonozz",
    guns: "https://guns.lol/asonozz"
  }
};

let cloud = {
  enabled: false,
  auth: null,
  db: null,
  fns: null,
  subscribed: false
};

let pushState = {
  ready: false,
  oneSignal: null,
  appId: ""
};

let toastTimer = null;

let state = {
  profile: HAS_FIREBASE
    ? structuredClone(DEFAULT_PROFILE)
    : { ...DEFAULT_PROFILE, ...loadFromStorage(STORAGE_KEYS.profile, DEFAULT_PROFILE) },
  posts: HAS_FIREBASE ? [] : loadFromStorage(STORAGE_KEYS.posts, []),
  photos: HAS_FIREBASE ? [] : loadFromStorage(STORAGE_KEYS.photos, []),
  projects: HAS_FIREBASE ? [] : loadFromStorage(STORAGE_KEYS.projects, []),
  comments: HAS_FIREBASE ? [] : loadFromStorage(STORAGE_KEYS.comments, []),
  reactions: HAS_FIREBASE ? [] : loadFromStorage(STORAGE_KEYS.reactions, []),
  myReactions: loadFromStorage(STORAGE_KEYS.myReactions, {}),
  lastfmTopTracks: [],
  isOwner: false,
  focusMode: false,
  activeView: "home",
  activeCategory: "todos",
  activeMuralTag: "todos",
  activeProjectStatus: "todos",
  searchQuery: "",
  currentPostId: null,
  pendingPostIdFromHash: null,
  postFormInitialSnapshot: "",
  storyTheme: "light",
  storyFormat: "story",
  storyPhotoMode: "cover",
  storyPhotoScale: 44,
  cachedStoryImgSrc: "",
  cachedStoryImg: null,
  currentLightboxPhotoId: null,
  tempPostImage: "",
  tempProfileAvatar: "",
  tempMuralPhoto: ""
};

// Utilitários seguros
function showToast(message, duration = 3600) {
  const el = document.getElementById("siteToast");
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, duration);
}

function getVoterId() {
  let id = localStorage.getItem(STORAGE_KEYS.voterId);
  if (!id) {
    id = "v_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem(STORAGE_KEYS.voterId, id);
  }
  return id;
}

function sanitizeExternalUrl(url = "") {
  let trimmed = String(url || "").trim();
  if (!trimmed) return "";

  const spotifyUri = trimmed.match(/^spotify:(track|album|playlist|episode|show):([a-zA-Z0-9]+)/i);
  if (spotifyUri) {
    return `https://open.spotify.com/${spotifyUri[1].toLowerCase()}/${spotifyUri[2]}`;
  }

  if (/^(www\.|open\.spotify\.com|spotify\.link|youtu\.be|youtube\.com|music\.youtube\.com)/i.test(trimmed)) {
    trimmed = "https://" + trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
}

function getSpotifyEmbedUrl(url = "") {
  const safe = sanitizeExternalUrl(url);
  if (!safe) return "";
  const match = safe.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show)\/([a-zA-Z0-9]+)/i);
  if (!match) return "";
  const type = match[1].toLowerCase();
  const id = match[2];
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  return `https://open.spotify.com/embed/${type}/${id}?utm_source=generator${isDark ? "&theme=0" : ""}`;
}

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function loadFromStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    alert("O armazenamento local do navegador ficou cheio. Tente usar links de imagem ou fotos menores.");
  }
}

function escapeHtml(text = "") {
  const div = document.createElement("div");
  div.textContent = String(text);
  return div.innerHTML
    .replace(/"/g, "&" + "quot;")
    .replace(/'/g, "&" + "#39;");
}

function formatDate(isoDate) {
  const [y, m, d] = String(isoDate || "").split("-");
  if (!y || !m || !d) return isoDate || "";
  const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${d} ${months[Number(m) - 1]} ${y}`;
}

function formatRelativeTime(unixSeconds) {
  if (!unixSeconds) return "";
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - Number(unixSeconds));
  if (diffSec < 60) return "agora há pouco";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "ontem";
  return `há ${days} dias`;
}

function stripMarkdown(content = "") {
  return String(content)
    .replace(/\u0060{3}[\s\S]*?\u0060{3}/g, " ")
    .replace(/\u0060([^\u0060]+)\u0060/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(text = "") {
  const clean = stripMarkdown(text);
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function estimateReadingTime(text = "") {
  const words = countWords(text);
  const mins = Math.max(1, Math.ceil(words / 180));
  return `${mins} min de leitura`;
}

function formatInlineMarkdown(raw = "") {
  const tokens = [];
  const stash = html => {
    const key = `@@MDTOK_${tokens.length}@@`;
    tokens.push(html);
    return key;
  };

  let working = String(raw);

  working = working.replace(/\u0060([^\u0060\n]+)\u0060/g, (_, code) => {
    return stash(`<code>${escapeHtml(code)}</code>`);
  });

  working = working.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (match, label, url) => {
    const safeUrl = sanitizeExternalUrl(url);
    if (!safeUrl) return match;
    return stash(`<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`);
  });

  working = working.replace(/(https?:\/\/[^\s<]+)/g, rawUrl => {
    const cleanUrl = rawUrl.replace(/[.,;!?)]+$/, "");
    const trailing = rawUrl.slice(cleanUrl.length);
    const safeUrl = sanitizeExternalUrl(cleanUrl);
    if (!safeUrl) return rawUrl;
    const isSpotify = /open\.spotify\.com|spotify\.link/i.test(safeUrl);
    const label = isSpotify ? "♪ Abrir no Spotify ↗" : cleanUrl;
    return stash(`<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`) + trailing;
  });

  working = escapeHtml(working);

  working = working.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  working = working.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

  working = working.replace(/@@MDTOK_(\d+)@@/g, (_, idx) => tokens[Number(idx)] || "");
  return working;
}
function formatPostContent(content = "") {
  const codeBlocks = [];
  const normalized = String(content).replace(/\r\n/g, "\n");

  const withPlaceholders = normalized.replace(/\u0060{3}([a-zA-Z0-9_-]*)\n?([\s\S]*?)\u0060{3}/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const cleanCode = code.replace(/\n$/, "");
    codeBlocks.push(`<pre class="post-code-block"><code>${escapeHtml(cleanCode)}</code></pre>`);
    return `\n\n@@CODEBLOCK_${idx}@@\n\n`;
  });

  return withPlaceholders
    .split(/\n\s*\n/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => {
      const codeMatch = block.match(/^@@CODEBLOCK_(\d+)@@$/);
      if (codeMatch) {
        return codeBlocks[Number(codeMatch[1])] || "";
      }
      if (block.startsWith("### ")) {
        return `<h4>${formatInlineMarkdown(block.slice(4))}</h4>`;
      }
      if (block.startsWith("## ")) {
        return `<h3>${formatInlineMarkdown(block.slice(3))}</h3>`;
      }
      if (block.startsWith(">")) {
        const clean = block
          .split("\n")
          .map(line => line.replace(/^>\s?/, ""))
          .join("\n");
        return `<blockquote>${formatInlineMarkdown(clean).replaceAll("\n", "<br>")}</blockquote>`;
      }
      return `<p>${formatInlineMarkdown(block).replaceAll("\n", "<br>")}</p>`;
    })
    .join("");
}

function getExcerpt(content = "", maxLen = 165) {
  const plain = stripMarkdown(content);
  return plain.length > maxLen ? plain.slice(0, maxLen) + "..." : plain;
}

function getPostShareUrl(postId) {
  if (window.location.protocol.startsWith("http")) {
    return `${window.location.origin}/p/${encodeURIComponent(postId)}`;
  }
  const base = window.location.origin + window.location.pathname;
  return `${base}#post=${encodeURIComponent(postId)}`;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

function compressImageFile(file, maxWidth, callback) {
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      callback(canvas.toDataURL("image/jpeg", 0.74));
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// === EDITOR: CONTADOR, FORMATAÇÃO E PROTEÇÃO CONTRA FECHAR SEM SALVAR ===
function updatePostWordStats() {
  const statsEl = document.getElementById("postWordStats");
  const input = document.getElementById("postContentInput");
  if (!statsEl || !input) return;
  const words = countWords(input.value);
  const wordLabel = words === 1 ? "1 palavra" : `${words} palavras`;
  statsEl.textContent = `${wordLabel} · ${estimateReadingTime(input.value)}`;
}

function syncDraftControls() {
  const draftInput = document.getElementById("postDraftInput");
  const notifyInput = document.getElementById("postNotifyInput");
  const submitBtn = document.getElementById("submitPostBtn");
  const isDraft = Boolean(draftInput?.checked);

  if (notifyInput) {
    if (isDraft) {
      notifyInput.checked = false;
      notifyInput.disabled = true;
    } else {
      notifyInput.disabled = false;
    }
  }
  if (submitBtn) {
    submitBtn.textContent = isDraft ? "Salvar rascunho" : "Publicar";
  }
}

function getPostFormSnapshot() {
  return JSON.stringify({
    title: document.getElementById("postTitleInput")?.value || "",
    category: document.getElementById("postCategoryInput")?.value || "",
    date: document.getElementById("postDateInput")?.value || "",
    mood: document.getElementById("postMoodInput")?.value || "",
    song: document.getElementById("postSongInput")?.value || "",
    songUrl: document.getElementById("postSongUrlInput")?.value || "",
    content: document.getElementById("postContentInput")?.value || "",
    pinned: Boolean(document.getElementById("postPinnedInput")?.checked),
    draft: Boolean(document.getElementById("postDraftInput")?.checked),
    image: state.tempPostImage || ""
  });
}

function hasUnsavedPostChanges() {
  const modal = document.getElementById("postModal");
  if (!modal || modal.hidden) return false;
  return getPostFormSnapshot() !== state.postFormInitialSnapshot;
}

function requestClosePostModal() {
  const modal = document.getElementById("postModal");
  if (!modal || modal.hidden) return;
  if (hasUnsavedPostChanges()) {
    const ok = confirm("Você tem alterações não salvas neste texto. Deseja fechar e descartar?");
    if (!ok) return;
  }
  closePostModal();
}

function applyMarkdownFormat(action) {
  const ta = document.getElementById("postContentInput");
  if (!ta) return;

  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const value = ta.value;
  const selected = value.slice(start, end);

  let replacement = "";
  let cursorOffsetStart = 0;
  let cursorOffsetEnd = 0;

  if (action === "bold") {
    const inner = selected || "texto em negrito";
    replacement = `**${inner}**`;
    cursorOffsetStart = 2;
    cursorOffsetEnd = 2 + inner.length;
  } else if (action === "italic") {
    const inner = selected || "texto em itálico";
    replacement = `*${inner}*`;
    cursorOffsetStart = 1;
    cursorOffsetEnd = 1 + inner.length;
  } else if (action === "code") {
    const inner = selected || "codigo";
    replacement = `\u0060${inner}\u0060`;
    cursorOffsetStart = 1;
    cursorOffsetEnd = 1 + inner.length;
  } else if (action === "codeblock") {
    const inner = selected || "// seu código aqui";
    replacement = `\n${CODE_FENCE}\n${inner}\n${CODE_FENCE}\n`;
    cursorOffsetStart = 5;
    cursorOffsetEnd = 5 + inner.length;
  } else if (action === "heading") {
    const inner = selected || "Subtítulo";
    replacement = `## ${inner}`;
    cursorOffsetStart = 3;
    cursorOffsetEnd = 3 + inner.length;
  } else if (action === "quote") {
    const inner = selected || "Uma citação marcante...";
    replacement = inner
      .split("\n")
      .map(line => `> ${line}`)
      .join("\n");
    cursorOffsetStart = 2;
    cursorOffsetEnd = replacement.length;
  } else if (action === "link") {
    const url = prompt("Cole o endereço do link (https://...):", "https://");
    if (!url || !sanitizeExternalUrl(url)) {
      if (url !== null) showToast("Use um link começando com https:// ou http://");
      return;
    }
    const label = selected || "texto do link";
    replacement = `[${label}](${url.trim()})`;
    cursorOffsetStart = 1;
    cursorOffsetEnd = 1 + label.length;
  }

  ta.value = value.slice(0, start) + replacement + value.slice(end);
  ta.focus();
  ta.setSelectionRange(start + cursorOffsetStart, start + cursorOffsetEnd);
  updatePostWordStats();
}

// === POST-IT DE STATUS NA BARRA LATERAL ===
function renderStatusPostit() {
  const card = document.getElementById("statusPostitCard");
  const pillsEl = document.getElementById("statusMoodPills");
  const textEl = document.getElementById("statusNoteText");
  const dateEl = document.getElementById("statusNoteDate");
  if (!card || !textEl || !dateEl) return;

  const weather = String(state.profile.statusWeather || "").trim();
  const mood = String(state.profile.statusMood || "").trim();
  const note = String(state.profile.statusNote || "").trim();
  const updated = state.profile.statusUpdatedAt || "";
  const hasAny = Boolean(weather || mood || note);

  if (!hasAny && !state.isOwner) {
    card.hidden = true;
    return;
  }

  card.hidden = false;

  if (pillsEl) {
    const badges = [];
    if (weather) badges.push(`<span class="status-chip">☁ ${escapeHtml(weather)}</span>`);
    if (mood) badges.push(`<span class="status-chip is-mood">♡ ${escapeHtml(mood)}</span>`);
    pillsEl.innerHTML = badges.join("");
    pillsEl.hidden = badges.length === 0;
  }

  if (note) {
    textEl.textContent = note;
    textEl.hidden = false;
    textEl.classList.remove("is-empty");
  } else if (!hasAny) {
    textEl.textContent = "Clique em Editar para escrever seu clima e humor de hoje.";
    textEl.hidden = false;
    textEl.classList.add("is-empty");
  } else {
    textEl.textContent = "";
    textEl.hidden = true;
  }

  dateEl.textContent = hasAny && updated ? `atualizado em ${formatDate(updated)}` : "";
  dateEl.hidden = !hasAny || !updated;
}

function toggleStatusNoteEditor(open) {
  const viewEl = document.getElementById("statusNoteView");
  const formEl = document.getElementById("statusNoteForm");
  const weatherEl = document.getElementById("statusWeatherInput");
  const moodEl = document.getElementById("statusMoodInput");
  const inputEl = document.getElementById("statusNoteInput");
  if (!viewEl || !formEl || !inputEl) return;

  if (open) {
    if (weatherEl) weatherEl.value = state.profile.statusWeather || "";
    if (moodEl) moodEl.value = state.profile.statusMood || "";
    inputEl.value = state.profile.statusNote || "";
    viewEl.hidden = true;
    formEl.hidden = false;
    (weatherEl || inputEl).focus();
  } else {
    formEl.hidden = true;
    viewEl.hidden = false;
  }
}

// === REAÇÕES RÁPIDAS (愛) ===
function getReactionCount(postId) {
  return state.reactions.filter(r => r.postId === postId).length;
}

function hasReactedToPost(postId) {
  const voterId = getVoterId();
  return Boolean(
    state.myReactions[postId] ||
    state.reactions.some(r => r.postId === postId && r.voterId === voterId)
  );
}

function refreshPostReactionUI(postId) {
  const btn = document.getElementById("reactPostBtn");
  if (!btn || state.currentPostId !== postId) return;
  const count = getReactionCount(postId);
  const reacted = hasReactedToPost(postId);
  btn.classList.toggle("is-reacted", reacted);
  const labelEl = btn.querySelector(".reaction-label");
  const countEl = btn.querySelector(".reaction-count");
  if (labelEl) labelEl.textContent = reacted ? "Selo deixado" : "Deixar um selo";
  if (countEl) countEl.textContent = String(count);
}

async function stampPostReaction(postId) {
  if (hasReactedToPost(postId)) {
    showToast("Você já deixou seu selo 愛 neste texto.");
    return;
  }

  const voterId = getVoterId();
  const reaction = {
    id: `${postId}__${voterId}`,
    postId,
    voterId,
    createdAt: Date.now()
  };

  state.myReactions[postId] = true;
  saveToStorage(STORAGE_KEYS.myReactions, state.myReactions);

  if (!state.reactions.some(r => r.id === reaction.id)) {
    state.reactions.push(reaction);
  }

  refreshPostReactionUI(postId);
  renderPosts();

  const btn = document.getElementById("reactPostBtn");
  if (btn) {
    btn.classList.remove("just-stamped");
    void btn.offsetWidth;
    btn.classList.add("just-stamped");
  }

  const ok = await persistDoc("reactions", reaction, true);
  if (ok) {
    showToast("Selo 愛 carimbado no texto!");
  } else {
    showToast("Selo salvo neste navegador (confira a regra de reactions no Firebase).");
  }
}

// === MODO FOCO DE LEITURA ===
function setFocusMode(enabled) {
  state.focusMode = Boolean(enabled);
  document.body.classList.toggle("focus-mode", state.focusMode);
  const btn = document.getElementById("toggleFocusModeBtn");
  if (btn) {
    btn.classList.toggle("is-active", state.focusMode);
    btn.textContent = state.focusMode ? "Sair do foco" : "Modo foco";
  }
}

// === CARTÃO LAST.FM (OUVINDO AGORA + MAIS OUVIDAS DA SEMANA) ===
function renderWeeklyTopTracks() {
  const section = document.getElementById("weeklyTracksSection");
  const listEl = document.getElementById("weeklyTracksList");
  if (!section || !listEl) return;

  if (!state.lastfmTopTracks.length) {
    section.hidden = true;
    listEl.innerHTML = "";
    return;
  }

  section.hidden = false;
  listEl.innerHTML = state.lastfmTopTracks
    .map((item, idx) => `
      <li class="weekly-track-item">
        <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">
          <span class="weekly-track-rank">0${idx + 1}</span>
          <span class="weekly-track-main">
            <span class="weekly-track-name">${escapeHtml(item.name)}</span>
            <span class="weekly-track-artist">${escapeHtml(item.artist)}</span>
          </span>
          <span class="weekly-track-plays">${item.playcount ? `${item.playcount}x` : "↗"}</span>
        </a>
      </li>
    `)
    .join("");
}

async function fetchLastFmTrack() {
  const card = document.getElementById("lastfmCard");
  if (!card) return;

  try {
    const res = await fetch("/api/lastfm");
    if (!res.ok) return;
    const data = await res.json();

    if (!data.configured) {
      card.hidden = true;
      return;
    }

    if (Array.isArray(data.topTracks)) {
      state.lastfmTopTracks = data.topTracks;
      renderWeeklyTopTracks();
    }

    if (!data.track) {
      card.hidden = true;
      return;
    }

    const { track, profileUrl } = data;
    const isPlaying = Boolean(track.nowPlaying);

    card.classList.toggle("is-playing", isPlaying);
    document.getElementById("lastfmStatusLabel").textContent = isPlaying ? "Ouvindo agora" : "Última ouvida";
    document.getElementById("lastfmProfileLink").href = profileUrl || track.url;
    document.getElementById("lastfmTrackLink").href = track.url || profileUrl;
    document.getElementById("lastfmTrackName").textContent = track.name;
    document.getElementById("lastfmArtistName").textContent = track.artist;

    const metaParts = [];
    if (isPlaying) {
      metaParts.push("⋆ tocando no Spotify");
    } else if (track.playedAt) {
      metaParts.push(formatRelativeTime(track.playedAt));
    }
    if (track.album) {
      metaParts.push(track.album);
    }
    document.getElementById("lastfmMeta").textContent = metaParts.join(" · ");

    const coverEl = document.getElementById("lastfmCover");
    const fallbackEl = document.getElementById("lastfmFallback");
    if (track.cover) {
      coverEl.src = track.cover;
      coverEl.alt = `${track.name} — ${track.artist}`;
      coverEl.hidden = false;
      fallbackEl.hidden = true;
    } else {
      coverEl.hidden = true;
      fallbackEl.hidden = false;
    }

    card.hidden = false;
  } catch (err) {
    console.error("Erro ao carregar Last.fm:", err);
  }
}

function initLastFmWidget() {
  fetchLastFmTrack();
  setInterval(() => {
    if (document.visibilityState === "visible") {
      fetchLastFmTrack();
    }
  }, 45000);
}

// === NOTIFICAÇÕES PUSH (ONESIGNAL + VERCEL) ===
function updateNotifyButtonUI() {
  const btn = document.getElementById("notifyToggleBtn");
  if (!btn || !pushState.oneSignal) return;
  const optedIn = Boolean(pushState.oneSignal.User?.PushSubscription?.optedIn);
  btn.classList.toggle("is-subscribed", optedIn);
  btn.title = optedIn
    ? "Avisos ativados (clique para desativar)"
    : "Ativar avisos de novos textos";
}

async function initPushNotifications() {
  const btn = document.getElementById("notifyToggleBtn");
  if (!btn) return;

  try {
    const res = await fetch("/api/notify");
    if (!res.ok) return;
    const data = await res.json();
    if (!data.appId) return;
    pushState.appId = data.appId;
  } catch {
    return;
  }

  btn.hidden = false;

  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async function(OneSignal) {
    try {
      await OneSignal.init({
        appId: pushState.appId,
        allowLocalhostAsSecureOrigin: true
      });
      pushState.oneSignal = OneSignal;
      pushState.ready = true;
      updateNotifyButtonUI();

      OneSignal.User.PushSubscription.addEventListener("change", () => {
        updateNotifyButtonUI();
      });
    } catch (err) {
      console.error("Erro ao iniciar OneSignal:", err);
    }
  });
}

async function togglePushSubscription() {
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || Boolean(window.navigator.standalone);
  if (isIos && !isStandalone) {
    showToast("No iPhone, toque em Compartilhar → Adicionar à Tela de Início para ativar avisos.", 5200);
    return;
  }

  if (!("Notification" in window)) {
    showToast("Este navegador não suporta notificações push.");
    return;
  }

  if (Notification.permission === "denied") {
    showToast("As notificações estão bloqueadas no navegador. Libere no cadeado ao lado do link.", 5200);
    return;
  }

  if (!pushState.ready || !pushState.oneSignal) {
    showToast("Carregando serviço de avisos, tente novamente em 2 segundos...");
    return;
  }

  const OneSignal = pushState.oneSignal;
  const optedIn = Boolean(OneSignal.User?.PushSubscription?.optedIn);

  try {
    if (optedIn) {
      await OneSignal.User.PushSubscription.optOut();
      updateNotifyButtonUI();
      showToast("Notificações desativadas.");
    } else {
      await OneSignal.Notifications.requestPermission();
      if (Notification.permission === "granted") {
        await OneSignal.User.PushSubscription.optIn();
        updateNotifyButtonUI();
        showToast("Pronto! Você vai receber avisos dos novos textos.");
      } else {
        showToast("Permissão não concedida no navegador.");
      }
    }
  } catch (err) {
    console.error("Erro ao alternar notificação:", err);
    showToast("Não foi possível alterar as notificações agora.");
  }
}

async function sendPushNotificationForPost(post) {
  if (!cloud.enabled || !cloud.auth?.currentUser || post.draft) return;

  try {
    const idToken = await cloud.auth.currentUser.getIdToken();
    const res = await fetch("/api/notify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        heading: `${state.profile.name || "asonozz."} — novo texto`,
        message: `${post.title}: ${getExcerpt(post.content, 110)}`,
        url: getPostShareUrl(post.id)
      })
    });

    if (res.ok) {
      showToast("Notificação enviada para os inscritos!");
    } else {
      const errData = await res.json().catch(() => ({}));
      console.error("Falha ao enviar push:", errData);
      showToast("Texto publicado, mas o envio do aviso push falhou.");
    }
  } catch (err) {
    console.error("Erro ao chamar /api/notify:", err);
    showToast("Texto publicado, mas não foi possível contactar o serviço de avisos.");
  }
}

// === CAMADA DE PERSISTÊNCIA EM TEMPO REAL (FIREBASE) ===
async function initFirebaseIfConfigured() {
  if (!HAS_FIREBASE) {
    state.isOwner = localStorage.getItem(STORAGE_KEYS.demoOwner) === "true";
    syncOwnerUI();
    checkUrlHash();
    return;
  }

  try {
    const [appMod, authMod, fsMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
    ]);

    const app = appMod.initializeApp(FIREBASE_CONFIG);
    cloud.auth = authMod.getAuth(app);
    cloud.db = fsMod.getFirestore(app);
    cloud.fns = { ...authMod, ...fsMod };
    cloud.enabled = true;

    document.getElementById("firebaseNotice").textContent = "Conectado ao Firebase. Entre com seu e-mail e senha de dono.";
    document.getElementById("demoLoginBtn").hidden = true;

    subscribeToCloud();

    cloud.fns.onAuthStateChanged(cloud.auth, user => {
      state.isOwner = Boolean(user);
      if (user) closeLoginModal();
      syncOwnerUI();
      checkUrlHash();
    });
  } catch (err) {
    console.error("Erro ao iniciar Firebase:", err);
  }
}

function subscribeToCloud() {
  if (!cloud.enabled || cloud.subscribed) return;
  cloud.subscribed = true;

  const { doc, collection, onSnapshot } = cloud.fns;

  onSnapshot(
    doc(cloud.db, "site", "profile"),
    snap => {
      if (snap.exists()) {
        state.profile = { ...DEFAULT_PROFILE, ...snap.data() };
      } else {
        state.profile = structuredClone(DEFAULT_PROFILE);
      }
      renderProfile();
    },
    err => console.error("Erro ao sincronizar perfil:", err)
  );

  onSnapshot(
    collection(cloud.db, "posts"),
    snap => {
      state.posts = snap.docs
        .map(d => d.data())
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderPosts();
      if (state.activeView === "archive") renderArchive();

      if (state.pendingPostIdFromHash) {
        const targetId = state.pendingPostIdFromHash;
        if (state.posts.some(p => p.id === targetId)) {
          state.pendingPostIdFromHash = null;
          openPostDetail(targetId, true);
          return;
        }
      }

      if (state.activeView === "post" && state.currentPostId) {
        const stillExists = state.posts.some(p => p.id === state.currentPostId);
        if (stillExists) openPostDetail(state.currentPostId, false);
        else switchView("home");
      }
    },
    err => console.error("Erro ao sincronizar textos:", err)
  );

  onSnapshot(
    collection(cloud.db, "photos"),
    snap => {
      state.photos = snap.docs
        .map(d => d.data())
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderMural();
    },
    err => console.error("Erro ao sincronizar mural:", err)
  );

  onSnapshot(
    collection(cloud.db, "projects"),
    snap => {
      state.projects = snap.docs
        .map(d => d.data())
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderProjects();
    },
    err => console.error("Erro ao sincronizar devaneios:", err)
  );

  onSnapshot(
    collection(cloud.db, "comments"),
    snap => {
      state.comments = snap.docs
        .map(d => d.data())
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      syncOwnerUI();
      renderPosts();
      renderGuestbook();
      if (!document.getElementById("moderationModal").hidden) {
        renderModerationModal();
      }
    },
    err => console.error("Erro ao sincronizar bilhetinhos:", err)
  );

  onSnapshot(
    collection(cloud.db, "reactions"),
    snap => {
      state.reactions = snap.docs.map(d => d.data());
      renderPosts();
      if (state.activeView === "post" && state.currentPostId) {
        refreshPostReactionUI(state.currentPostId);
      }
    },
    err => console.warn("Reações ainda não liberadas nas regras do Firestore:", err.message)
  );
}

async function persistProfile() {
  if (!cloud.enabled) {
    saveToStorage(STORAGE_KEYS.profile, state.profile);
    return true;
  }
  if (!state.isOwner) return false;
  try {
    await cloud.fns.setDoc(cloud.fns.doc(cloud.db, "site", "profile"), state.profile);
    return true;
  } catch (err) {
    console.error("Erro ao salvar perfil no Firebase:", err);
    alert("Não foi possível salvar no Firebase. Confira se você está logado como dono e se a imagem não é grande demais.");
    return false;
  }
}

async function persistDoc(colName, item, silent = false) {
  if (!cloud.enabled) {
    if (colName === "posts") saveToStorage(STORAGE_KEYS.posts, state.posts);
    if (colName === "photos") saveToStorage(STORAGE_KEYS.photos, state.photos);
    if (colName === "projects") saveToStorage(STORAGE_KEYS.projects, state.projects);
    if (colName === "comments") saveToStorage(STORAGE_KEYS.comments, state.comments);
    if (colName === "reactions") saveToStorage(STORAGE_KEYS.reactions, state.reactions);
    return true;
  }

  try {
    await cloud.fns.setDoc(cloud.fns.doc(cloud.db, colName, item.id), item);
    return true;
  } catch (err) {
    console.error(`Erro ao salvar em ${colName}:`, err);
    if (!silent) {
      alert("Não foi possível salvar no Firebase. Confira sua conexão ou se as regras de segurança estão com o seu UID certo.");
    }
    return false;
  }
}

async function removeDoc(colName, id) {
  if (!cloud.enabled) {
    if (colName === "posts") saveToStorage(STORAGE_KEYS.posts, state.posts);
    if (colName === "photos") saveToStorage(STORAGE_KEYS.photos, state.photos);
    if (colName === "projects") saveToStorage(STORAGE_KEYS.projects, state.projects);
    if (colName === "comments") saveToStorage(STORAGE_KEYS.comments, state.comments);
    if (colName === "reactions") saveToStorage(STORAGE_KEYS.reactions, state.reactions);
    return true;
  }
  if (!state.isOwner) return false;

  try {
    await cloud.fns.deleteDoc(cloud.fns.doc(cloud.db, colName, id));
    return true;
  } catch (err) {
    console.error(`Erro ao apagar em ${colName}:`, err);
    alert("Não foi possível apagar no Firebase. Confira se você está logado na conta de dono.");
    return false;
  }
}

// Modo dono / visitante & URLs diretas
function syncOwnerUI() {
  document.body.classList.toggle("is-owner", state.isOwner);
  const pendingCount = state.comments.filter(c => !c.approved).length;
  const label = pendingCount === 1 ? "1 recado pendente" : `${pendingCount} recados pendentes`;
  document.getElementById("pendingCountText").textContent = label;

  renderStatusPostit();
  renderPosts();
  if (state.activeView === "archive") renderArchive();
  if (state.activeView === "post" && state.currentPostId) {
    const current = state.posts.find(p => p.id === state.currentPostId);
    if (current?.draft && !state.isOwner) {
      switchView("home");
    } else {
      renderCommentsForPost(state.currentPostId);
    }
  }
  renderGuestbook();
}

function checkUrlHash() {
  const hash = window.location.hash || "";

  if (hash === "#admin" && !state.isOwner) {
    openLoginModal();
    history.replaceState(null, "", window.location.pathname + window.location.search);
    return;
  }

  if (hash.startsWith("#post=")) {
    const postId = decodeURIComponent(hash.slice(6));
    if (!postId) return;
    const found = state.posts.find(p => p.id === postId);
    if (found) {
      state.pendingPostIdFromHash = null;
      openPostDetail(postId, true);
    } else {
      state.pendingPostIdFromHash = postId;
    }
  }
}

// Tema Claro / Noturno
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.getElementById("themeIcon").textContent = theme === "dark" ? "☀" : "☾";
  localStorage.setItem(STORAGE_KEYS.theme, theme);
}

function initTheme() {
  applyTheme(localStorage.getItem(STORAGE_KEYS.theme) || "light");
}

// Renderização
function renderAll() {
  renderProfile();
  renderPosts();
  renderMural();
  renderProjects();
  renderGuestbook();
  renderWeeklyTopTracks();
  syncOwnerUI();
  if (state.activeView === "archive") renderArchive();
  if (state.activeView === "post" && state.currentPostId) openPostDetail(state.currentPostId, false);
}

function getVisiblePosts() {
  return state.isOwner ? state.posts : state.posts.filter(p => !p.draft);
}

function renderCoverStats() {
  const statsEl = document.getElementById("coverStats");
  const publishedCount = state.posts.filter(p => !p.draft).length;
  const postLabel = publishedCount === 1 ? "texto no caderno" : "textos no caderno";
  const photoLabel = state.photos.length === 1 ? "polaroid no mural" : "polaroids no mural";
  statsEl.innerHTML = `
    <span><strong>${publishedCount}</strong> ${postLabel}</span>
    <span>⋆</span>
    <span><strong>${state.photos.length}</strong> ${photoLabel}</span>
  `;
}

function renderCoverPolaroids() {
  const container = document.getElementById("coverPolaroids");
  const picks = state.photos.slice(0, 3);
  if (!picks.length) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = picks
    .map(photo => `
      <div class="cover-polaroid" data-photo-id="${escapeHtml(photo.id)}" title="Clique para ampliar">
        <img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.caption || "Polaroid")}">
        <span>${escapeHtml(photo.caption || formatDate(photo.date))}</span>
      </div>
    `)
    .join("");

  container.querySelectorAll(".cover-polaroid").forEach(card => {
    card.addEventListener("click", () => openLightbox(card.dataset.photoId));
  });
}

function renderProfile() {
  const p = state.profile;
  const cleanName = p.name.replace(/\.$/, "");
  document.getElementById("headerBrandName").textContent = p.name;
  document.getElementById("coverTitle").innerHTML = `${escapeHtml(cleanName)}<span class="dot">.</span>`;
  document.getElementById("coverHandle").textContent = p.handle;
  document.getElementById("coverTagline").textContent = p.tagline;

  document.getElementById("sidebarName").textContent = p.name;
  document.getElementById("sidebarHandle").textContent = p.handle;
  document.getElementById("sidebarBio").textContent = p.bio;
  document.getElementById("footerText").textContent = `${p.name} — ${p.quote || "construído sem pressa."}`;

  const quoteEl = document.getElementById("sidebarQuote");
  if (p.quote && p.quote.trim()) {
    quoteEl.textContent = `"${p.quote}"`;
    quoteEl.hidden = false;
  } else {
    quoteEl.hidden = true;
  }

  const avatarEl = document.getElementById("sidebarAvatar");
  if (p.avatar && p.avatar.trim()) {
    avatarEl.innerHTML = `<img src="${escapeHtml(p.avatar)}" alt="${escapeHtml(p.name)}">`;
  } else {
    avatarEl.innerHTML = `<span class="avatar-seal">愛</span>`;
  }

  const linksContainer = document.getElementById("sidebarLinks");
  const linkItems = [
    { label: "GitHub", url: p.links?.github },
    { label: "Instagram", url: p.links?.instagram },
    { label: "X", url: p.links?.x },
    { label: "guns.lol", url: p.links?.guns }
  ].filter(item => item.url && item.url.trim());

  linksContainer.innerHTML = linkItems
    .map(item => `<a class="social-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${item.label}</a>`)
    .join("");

  const likesCard = document.getElementById("sidebarLikesCard");
  const likesTitleEl = document.getElementById("sidebarLikesTitle");
  const likesListEl = document.getElementById("sidebarLikesList");
  const likesItems = Array.isArray(p.likes) ? p.likes : DEFAULT_PROFILE.likes;

  if (likesCard && likesTitleEl && likesListEl) {
    if (!likesItems.length) {
      likesCard.hidden = true;
    } else {
      likesCard.hidden = false;
      likesTitleEl.textContent = p.likesTitle || "Coisas que eu curto";
      likesListEl.innerHTML = likesItems
        .map(item => `<li>${escapeHtml(item)}</li>`)
        .join("");
    }
  }

  renderStatusPostit();
  renderAbout();
  renderCoverStats();
}

function getChronologicalPosts(includeDrafts = false) {
  const source = includeDrafts ? getVisiblePosts() : state.posts.filter(p => !p.draft);
  return [...source].sort((a, b) => {
    const dateDiff = String(b.date || "").localeCompare(String(a.date || ""));
    if (dateDiff !== 0) return dateDiff;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

function renderPosts() {
  const container = document.getElementById("postsList");
  const emptyState = document.getElementById("emptyState");

  const filtered = getVisiblePosts()
    .filter(post => {
      const matchesCat = state.activeCategory === "todos" || post.category === state.activeCategory;
      const q = state.searchQuery.toLowerCase();
      const matchesQuery =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.content.toLowerCase().includes(q) ||
        post.category.toLowerCase().includes(q) ||
        (post.mood || "").toLowerCase().includes(q) ||
        (post.song || "").toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    })
    .sort((a, b) => {
      const draftDiff = (b.draft ? 1 : 0) - (a.draft ? 1 : 0);
      if (draftDiff !== 0) return draftDiff;
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      const dateDiff = String(b.date || "").localeCompare(String(a.date || ""));
      if (dateDiff !== 0) return dateDiff;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

  if (!filtered.length) {
    container.innerHTML = "";
    emptyState.hidden = false;
    renderCoverStats();
    return;
  }

  emptyState.hidden = true;
  container.innerHTML = filtered
    .map(post => {
      const approvedCount = state.comments.filter(c => c.postId === post.id && c.approved).length;
      const countText = approvedCount === 1 ? "1 bilhetinho" : `${approvedCount} bilhetinhos`;
      const reactionCount = getReactionCount(post.id);
      const safeSongUrl = sanitizeExternalUrl(post.songUrl);
      const songLabel = post.song || (safeSongUrl ? "Ouvir no Spotify" : "");
      const hasExtras = Boolean(post.mood || songLabel);

      return `
        <article class="post-card ${post.pinned ? "is-pinned" : ""} ${post.draft ? "is-draft" : ""}" data-post-id="${escapeHtml(post.id)}">
          ${post.image ? `<div class="post-card-cover-wrap"><img class="post-card-cover" src="${escapeHtml(post.image)}" alt="${escapeHtml(post.title)}"></div>` : ""}
          <div class="post-card-body">
            <div class="post-meta">
              ${post.draft ? `<span class="post-draft-badge">rascunho</span>` : ""}
              ${post.pinned ? `<span class="post-pinned-badge">★ fixado</span>` : ""}
              <span class="post-date">${formatDate(post.date)}</span>
              <span class="post-cat">${escapeHtml(post.category)}</span>
              <span>·</span>
              <span>${estimateReadingTime(post.content)}</span>
            </div>
            <h3 class="post-title">${escapeHtml(post.title)}</h3>
            <p class="post-excerpt">${escapeHtml(getExcerpt(post.content))}</p>
            ${hasExtras ? `
              <div class="post-card-extras">
                ${post.mood ? `<span class="mood-pill">⋆ ${escapeHtml(post.mood)}</span>` : ""}
                ${songLabel ? (
                  safeSongUrl
                    ? `<a class="song-pill" href="${escapeHtml(safeSongUrl)}" target="_blank" rel="noopener noreferrer">♪ ${escapeHtml(songLabel)} ↗</a>`
                    : `<span class="song-pill">♪ ${escapeHtml(songLabel)}</span>`
                ) : ""}
              </div>
            ` : ""}
            <div class="post-card-footer">
              <span class="read-more">${post.draft ? "Continuar rascunho →" : "Ler página inteira →"}</span>
              <span class="post-card-stats">
                ${reactionCount > 0 ? `<span class="reaction-mini-tag">愛 ${reactionCount}</span>` : ""}
                <span class="comment-count-tag">${countText}</span>
              </span>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

    container.querySelectorAll(".post-card").forEach(card => {
      card.addEventListener("click", e => {
        if (e.target.closest("a")) return;
        openPostDetail(card.dataset.postId);
      });
    });

  renderCoverStats();
}

function renderMuralFilters() {
  const bar = document.getElementById("muralFilters");
  if (!bar) return;

  const tagsMap = new Map();
  state.photos.forEach(p => {
    const clean = String(p.tag || "").trim();
    if (clean) {
      const key = clean.toLowerCase();
      if (!tagsMap.has(key)) tagsMap.set(key, clean);
    }
  });

  if (tagsMap.size === 0) {
    state.activeMuralTag = "todos";
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }

  if (state.activeMuralTag !== "todos" && !tagsMap.has(state.activeMuralTag)) {
    state.activeMuralTag = "todos";
  }

  bar.hidden = false;
  const pills = [
    `<button class="pill ${state.activeMuralTag === "todos" ? "active" : ""}" data-mural-tag="todos">Todas</button>`,
    ...[...tagsMap.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([key, label]) => `<button class="pill ${state.activeMuralTag === key ? "active" : ""}" data-mural-tag="${escapeHtml(key)}">${escapeHtml(label)}</button>`)
  ];
  bar.innerHTML = pills.join("");

  bar.querySelectorAll("[data-mural-tag]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.activeMuralTag = btn.dataset.muralTag;
      renderMural();
    });
  });
}

function renderMural() {
  renderMuralFilters();

  const grid = document.getElementById("muralGrid");
  const empty = document.getElementById("muralEmptyState");

  const visiblePhotos = state.photos.filter(photo => {
    if (state.activeMuralTag === "todos") return true;
    return String(photo.tag || "").trim().toLowerCase() === state.activeMuralTag;
  });

  if (!visiblePhotos.length) {
    grid.innerHTML = "";
    empty.hidden = false;
  } else {
    empty.hidden = true;
    grid.innerHTML = visiblePhotos
      .map(photo => `
        <figure class="mural-item" data-photo-id="${escapeHtml(photo.id)}">
          <img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.caption || "Foto do mural")}" loading="lazy">
          <figcaption class="mural-caption-wrap">
            ${photo.caption ? `<p class="mural-caption">${escapeHtml(photo.caption)}</p>` : ""}
            <span class="mural-date">${formatDate(photo.date)}</span>
            ${photo.tag ? `<div><span class="mural-tag-pill">#${escapeHtml(photo.tag)}</span></div>` : ""}
          </figcaption>
        </figure>
      `)
      .join("");

    grid.querySelectorAll(".mural-item").forEach(item => {
      item.addEventListener("click", () => openLightbox(item.dataset.photoId));
    });
  }

  renderSidebarMuralPreview();
  renderCoverPolaroids();
  renderCoverStats();
}

function renderSidebarMuralPreview() {
  const container = document.getElementById("sidebarMuralPreview");
  const previewItems = state.photos.slice(0, 4);

  if (!previewItems.length) {
    container.innerHTML = `<p class="muted-small">Sem fotos ainda.</p>`;
    return;
  }

  container.innerHTML = previewItems
    .map(photo => `
      <div class="sidebar-mural-thumb" data-photo-id="${escapeHtml(photo.id)}" title="${escapeHtml(photo.caption || "Abrir foto")}">
        <img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.caption || "Miniatura do mural")}">
      </div>
    `)
    .join("");

  container.querySelectorAll(".sidebar-mural-thumb").forEach(thumb => {
    thumb.addEventListener("click", () => openLightbox(thumb.dataset.photoId));
  });
}

function renderPostPrevNext(postId) {
  const navEl = document.getElementById("postPrevNext");
  if (!navEl) return;

  const ordered = getChronologicalPosts(false);
  const idx = ordered.findIndex(p => p.id === postId);
  if (idx === -1 || ordered.length <= 1) {
    navEl.innerHTML = "";
    return;
  }

  const olderPost = ordered[idx + 1] || null;
  const newerPost = ordered[idx - 1] || null;

  navEl.innerHTML = `
    ${olderPost ? `
      <button type="button" class="prev-next-card is-prev" data-nav-post-id="${escapeHtml(olderPost.id)}">
        <span class="prev-next-label">← Texto anterior</span>
        <span class="prev-next-title">${escapeHtml(olderPost.title)}</span>
      </button>
    ` : `<span class="prev-next-spacer"></span>`}
    ${newerPost ? `
      <button type="button" class="prev-next-card is-next" data-nav-post-id="${escapeHtml(newerPost.id)}">
        <span class="prev-next-label">Próximo texto →</span>
        <span class="prev-next-title">${escapeHtml(newerPost.title)}</span>
      </button>
    ` : `<span class="prev-next-spacer"></span>`}
  `;

  navEl.querySelectorAll("[data-nav-post-id]").forEach(btn => {
    btn.addEventListener("click", () => openPostDetail(btn.dataset.navPostId, true));
  });
}

function openPostDetail(postId, shouldSwitch = true) {
  const post = state.posts.find(p => p.id === postId);
  if (!post) return;
  if (post.draft && !state.isOwner) {
    showToast("Este texto ainda é um rascunho privado.");
    switchView("home");
    return;
  }

  state.currentPostId = postId;

  const targetHash = `#post=${encodeURIComponent(postId)}`;
  if (window.location.hash !== targetHash) {
    history.replaceState(null, "", targetHash);
  }

  const safeSongUrl = sanitizeExternalUrl(post.songUrl);
  const spotifyEmbedUrl = getSpotifyEmbedUrl(post.songUrl);
  const songLabel = post.song || (safeSongUrl ? "Ouvir trilha do texto" : "");
  const hasMoodOrSong = Boolean(post.mood || songLabel);
  const reactionCount = getReactionCount(post.id);
  const reacted = hasReactedToPost(post.id);

  const detailEl = document.getElementById("postDetailContent");
  detailEl.innerHTML = `
    <div class="post-meta">
      ${post.draft ? `<span class="post-draft-badge">rascunho (só você vê)</span>` : ""}
      ${post.pinned ? `<span class="post-pinned-badge">★ fixado</span>` : ""}
      <span class="post-date">${formatDate(post.date)}</span>
      <span class="post-cat">${escapeHtml(post.category)}</span>
      <span>·</span>
      <span>${estimateReadingTime(post.content)}</span>
    </div>
    <h1 class="post-detail-title">${escapeHtml(post.title)}</h1>

    ${hasMoodOrSong ? `
      <div class="post-mood-strip">
        ${post.mood ? `<span class="mood-pill">⋆ clima: ${escapeHtml(post.mood)}</span>` : ""}
        ${songLabel ? (
          safeSongUrl
            ? `<a class="song-pill" href="${escapeHtml(safeSongUrl)}" target="_blank" rel="noopener noreferrer">♪ ${escapeHtml(songLabel)} ↗</a>`
            : `<span class="song-pill">♪ ${escapeHtml(songLabel)}</span>`
        ) : ""}
      </div>
    ` : ""}

    ${spotifyEmbedUrl ? `
      <div class="post-spotify-card">
        <div class="post-spotify-head">
          <span class="post-spotify-kicker">⋆ trilha desta página</span>
          <a class="text-link" href="${escapeHtml(safeSongUrl)}" target="_blank" rel="noopener noreferrer">abrir no Spotify ↗</a>
        </div>
        <iframe
          class="post-spotify-embed"
          src="${escapeHtml(spotifyEmbedUrl)}"
          width="100%"
          height="152"
          frameborder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          title="Player do Spotify">
        </iframe>
      </div>
    ` : ""}

    ${post.image ? `<img class="post-detail-cover" src="${escapeHtml(post.image)}" alt="${escapeHtml(post.title)}">` : ""}
    <div class="post-body">${formatPostContent(post.content)}</div>

    ${post.draft ? "" : `
      <div class="post-reaction-bar">
        <button type="button" class="reaction-btn ${reacted ? "is-reacted" : ""}" id="reactPostBtn">
          <span class="reaction-seal" aria-hidden="true">愛</span>
          <span class="reaction-label">${reacted ? "Selo deixado" : "Deixar um selo"}</span>
          <span class="reaction-count">${reactionCount}</span>
        </button>
        <span class="muted-small">passou por aqui? carimbe a página</span>
      </div>

      <div class="post-share-bar">
        <span class="post-share-label">⋆ compartilhar esta página</span>
        <div class="post-share-buttons">
          <button class="btn btn-outline btn-sm" id="copyPostLinkBtn">Copiar link</button>
          <button class="btn btn-primary btn-sm" id="openStoryModalBtn">Card pro Story</button>
        </div>
      </div>
    `}

    <div class="post-detail-actions owner-only-flex">
      ${post.draft ? `<button class="btn btn-primary btn-sm" id="publishDraftBtn">Publicar agora</button>` : ""}
      <button class="btn btn-outline btn-sm" id="togglePinPostBtn">${post.pinned ? "Desafixar" : "★ Fixar no topo"}</button>
      <button class="btn btn-outline btn-sm" id="editCurrentPostBtn">Editar texto</button>
      <button class="btn btn-danger btn-sm" id="deleteCurrentPostBtn">Excluir</button>
    </div>
  `;

  const reactBtn = document.getElementById("reactPostBtn");
  if (reactBtn) {
    reactBtn.addEventListener("click", () => stampPostReaction(post.id));
  }

  const copyBtn = document.getElementById("copyPostLinkBtn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      try {
        await copyTextToClipboard(getPostShareUrl(post.id));
        copyBtn.textContent = "✓ Link copiado!";
        setTimeout(() => (copyBtn.textContent = "Copiar link"), 2200);
      } catch {
        alert("Não foi possível copiar o link automaticamente.");
      }
    });
  }

  const storyBtn = document.getElementById("openStoryModalBtn");
  if (storyBtn) {
    storyBtn.addEventListener("click", () => openShareStoryModal(post));
  }

  const publishDraftBtn = document.getElementById("publishDraftBtn");
  if (publishDraftBtn) {
    publishDraftBtn.addEventListener("click", () => publishDraftPost(post.id));
  }

  document.getElementById("togglePinPostBtn").addEventListener("click", () => togglePinPost(post.id));
  document.getElementById("editCurrentPostBtn").addEventListener("click", () => openPostModal(post));
  document.getElementById("deleteCurrentPostBtn").addEventListener("click", () => deletePost(post.id));

  renderPostPrevNext(postId);

  if (shouldSwitch) {
    document.getElementById("commentFeedback").textContent = "";
    switchView("post");
  }

  document.getElementById("commentsSection").hidden = Boolean(post.draft);
  renderCommentsForPost(postId);
}

async function publishDraftPost(postId) {
  if (!state.isOwner) return;
  const post = state.posts.find(p => p.id === postId);
  if (!post) return;
  post.draft = false;
  const ok = await persistDoc("posts", post);
  if (ok) {
    renderPosts();
    openPostDetail(postId, false);
    showToast("Rascunho publicado no caderno!");
  }
}

function openRandomPost() {
  const published = state.posts.filter(p => !p.draft);
  if (!published.length) {
    showToast("Ainda não há textos publicados para sortear.");
    return;
  }
  const pool = published.length > 1 && state.currentPostId
    ? published.filter(p => p.id !== state.currentPostId)
    : published;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  openPostDetail(picked.id, true);
}

// === GERADOR DE CARD PARA STORIES / FEED / QUADRADO ===
async function getSiteCardFonts() {
  const brandEl = document.querySelector(".brand-name") || document.querySelector(".cover-title") || document.body;
  const titleEl = document.querySelector(".post-detail-title") || document.querySelector(".post-title") || document.querySelector(".cover-title") || document.body;
  const bodyEl = document.querySelector(".post-body p") || document.querySelector(".post-excerpt") || document.body;
  const monoEl = document.querySelector(".post-share-label") || document.querySelector(".post-date") || document.querySelector(".cover-eyebrow") || document.body;

  const brandStyle = getComputedStyle(brandEl);
  const titleStyle = getComputedStyle(titleEl);
  const bodyStyle = getComputedStyle(bodyEl);
  const monoStyle = getComputedStyle(monoEl);

  const brandFamily = brandStyle.fontFamily || "'Coolvetica', 'Quicksand', sans-serif";
  const brandWeight = brandStyle.fontWeight || "400";
  const titleFamily = titleStyle.fontFamily || "'Coolvetica', 'Quicksand', sans-serif";
  const titleWeight = titleStyle.fontWeight || "400";
  const bodyFamily = bodyStyle.fontFamily || "'Quicksand', sans-serif";
  const bodyWeight = bodyStyle.fontWeight || "500";
  const monoFamily = monoStyle.fontFamily || "'JetBrains Mono', monospace";

  if (document.fonts) {
    try {
      await Promise.allSettled([
        document.fonts.load(`${brandWeight} 38px ${brandFamily}`),
        document.fonts.load(`${titleWeight} 64px ${titleFamily}`),
        document.fonts.load(`${bodyWeight} 32px ${bodyFamily}`),
        document.fonts.load(`500 22px ${monoFamily}`),
        document.fonts.load(`600 24px ${monoFamily}`),
        document.fonts.ready
      ]);
    } catch {}
  }

  return { brandFamily, brandWeight, titleFamily, titleWeight, bodyFamily, bodyWeight, monoFamily };
}

function tryLoadImg(url, useCors) {
  return new Promise(resolve => {
    const img = new Image();
    if (useCors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function loadImageForCanvas(src) {
  if (!src) return null;
  if (state.cachedStoryImgSrc === src && state.cachedStoryImg) {
    return state.cachedStoryImg;
  }

  let img = null;
  if (src.startsWith("data:") || src.startsWith("blob:")) {
    img = await tryLoadImg(src, false);
  } else {
    img = await tryLoadImg(src, true);
    if (!img) {
      const stripped = src.replace(/^https?:\/\//i, "");
      img = await tryLoadImg(`https://wsrv.nl/?url=${encodeURIComponent(stripped)}&output=jpg`, true);
    }
    if (!img) {
      img = await tryLoadImg(src, false);
    }
  }

  if (img) {
    state.cachedStoryImgSrc = src;
    state.cachedStoryImg = img;
  }
  return img;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawImageCover(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapCanvasText(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length || maxLines < 1) return [];

  const lines = [];
  let current = "";
  let consumed = 0;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
      consumed = i + 1;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          current = "";
          break;
        }
        current = word;
        consumed = i + 1;
      } else {
        lines.push(word);
        consumed = i + 1;
        if (lines.length === maxLines) {
          current = "";
          break;
        }
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (consumed < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (ctx.measureText(last + "…").width > maxWidth && last.length > 3) {
      last = last.slice(0, -1).trim();
    }
    lines[lines.length - 1] = last + "…";
  }

  return lines;
}

function computeAdaptiveTypography(ctx, title, excerpt, maxWidth, totalHeight, format, fonts) {
  const isStory = format === "story";
  const isSquare = format === "square";

  const maxTitleSize = isStory ? 68 : isSquare ? 48 : 56;
  const minTitleSize = isStory ? 34 : 28;
  const maxBodySize = isStory ? 36 : isSquare ? 27 : 30;
  const minBodySize = isStory ? 22 : 19;

  const refHeight = isStory ? 680 : isSquare ? 380 : 460;
  const ratio = Math.max(0.35, Math.min(1.15, totalHeight / refHeight));

  let titleSize = Math.round(minTitleSize + (maxTitleSize - minTitleSize) * Math.min(1, ratio));
  let titleLineH = Math.round(titleSize * 1.16);
  let titleLines = [];

  const titleBudget = Math.max(titleLineH, Math.floor(totalHeight * (excerpt ? 0.44 : 0.85)));

  while (titleSize >= minTitleSize) {
    titleLineH = Math.round(titleSize * 1.16);
    const maxTLines = Math.max(1, Math.min(4, Math.floor(titleBudget / titleLineH)));
    ctx.font = `${fonts.titleWeight} ${titleSize}px ${fonts.titleFamily}`;
    titleLines = wrapCanvasText(ctx, title, maxWidth, maxTLines);
    const fullTitleFit = titleLines.join(" ").indexOf("…") === -1;
    const usedH = titleLines.length * titleLineH;
    if ((fullTitleFit && usedH <= titleBudget) || titleSize === minTitleSize) break;
    titleSize -= 2;
  }

  const titleBlockH = titleLines.length * titleLineH;
  const gapBetween = Math.max(10, Math.min(26, Math.round(totalHeight * 0.045)));
  const bodyBudget = Math.max(0, totalHeight - titleBlockH - gapBetween);

  let bodySize = Math.round(minBodySize + (maxBodySize - minBodySize) * Math.min(1, ratio));
  let bodyLineH = Math.round(bodySize * 1.38);
  let bodyLines = [];

  if (excerpt && bodyBudget >= minBodySize * 1.3) {
    while (bodySize > minBodySize) {
      bodyLineH = Math.round(bodySize * 1.38);
      const possibleLines = Math.floor(bodyBudget / bodyLineH);
      if (possibleLines >= 3) break;
      bodySize -= 2;
    }

    ctx.font = `${fonts.bodyWeight} ${bodySize}px ${fonts.bodyFamily}`;
    bodyLineH = Math.round(bodySize * 1.38);
    let maxBLines = Math.max(1, Math.floor(bodyBudget / bodyLineH));
    bodyLines = wrapCanvasText(ctx, excerpt, maxWidth, maxBLines);

    while (
      bodySize < maxBodySize &&
      bodyLines.join(" ").indexOf("…") === -1 &&
      bodyLines.length * Math.round((bodySize + 2) * 1.38) < bodyBudget * 0.65
    ) {
      bodySize += 2;
      bodyLineH = Math.round(bodySize * 1.38);
      ctx.font = `${fonts.bodyWeight} ${bodySize}px ${fonts.bodyFamily}`;
      maxBLines = Math.max(1, Math.floor(bodyBudget / bodyLineH));
      bodyLines = wrapCanvasText(ctx, excerpt, maxWidth, maxBLines);
    }
  }

  return {
    titleSize,
    titleLineH,
    titleLines,
    gapBetween,
    bodySize,
    bodyLineH,
    bodyLines
  };
}

async function renderStoryCard(post) {
  const canvas = document.getElementById("storyCanvas");
  const ctx = canvas.getContext("2d");

  const format = state.storyFormat || "story";
  const theme = state.storyTheme || "light";
  const photoMode = state.storyPhotoMode || "cover";
  const photoScale = Number(state.storyPhotoScale) || 44;

  const presets = {
    story: { W: 1080, H: 1920, padX: 72, cardY: 100, bottomGap: 230, innerPad: 64, headerH: 106, footerH: 118 },
    portrait: { W: 1080, H: 1350, padX: 56, cardY: 52, bottomGap: 52, innerPad: 54, headerH: 92, footerH: 102 },
    square: { W: 1080, H: 1080, padX: 44, cardY: 44, bottomGap: 44, innerPad: 48, headerH: 84, footerH: 92 }
  };
  const cfg = presets[format] || presets.story;
  const { W, H, padX, cardY, bottomGap, innerPad, headerH, footerH } = cfg;

  canvas.width = W;
  canvas.height = H;
  canvas.style.aspectRatio = `${W} / ${H}`;

  const fonts = await getSiteCardFonts();

  const isDark = theme === "dark";
  const palette = isDark
    ? {
        bg: "#130f10",
        card: "#1b1517",
        border: "rgba(227, 61, 72, 0.34)",
        dot: "rgba(255, 255, 255, 0.05)",
        crimson: "#e33d48",
        text: "#f7f1f1",
        muted: "#b9a8ab",
        pillBg: "#271d20",
        pillBorder: "rgba(255, 255, 255, 0.12)",
        polaroidBg: "#f8f4ef",
        watermark: "rgba(227, 61, 72, 0.07)"
      }
    : {
        bg: "#f7f2ec",
        card: "#fcfaf7",
        border: "rgba(184, 29, 39, 0.30)",
        dot: "rgba(184, 29, 39, 0.08)",
        crimson: "#b81d27",
        text: "#221a1c",
        muted: "#6d5c60",
        pillBg: "#f2ebe4",
        pillBorder: "rgba(34, 26, 28, 0.12)",
        polaroidBg: "#ffffff",
        watermark: "rgba(184, 29, 39, 0.055)"
      };

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = palette.dot;
  for (let gx = 48; gx < W; gx += 42) {
    for (let gy = 48; gy < H; gy += 42) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const cardW = W - padX * 2;
  const cardH = H - cardY - bottomGap;

  ctx.save();
  ctx.shadowColor = isDark ? "rgba(0,0,0,0.45)" : "rgba(34,26,28,0.12)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, padX, cardY, cardW, cardH, 34);
  ctx.fillStyle = palette.card;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, padX + 20, cardY + 20, cardW - 40, cardH - 40, 24);
  ctx.setLineDash([12, 12]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.border;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = palette.watermark;
  ctx.font = `700 ${format === "square" ? 400 : 520}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("愛", W / 2 + 110, cardY + cardH * 0.62);
  ctx.restore();

  const contentX = padX + innerPad;
  const contentW = cardW - innerPad * 2;
  const footerY = cardY + cardH - footerH;
  let cursorY = cardY + (format === "story" ? 64 : 44);

  const sealSize = format === "story" ? 68 : 58;
  drawRoundedRect(ctx, contentX, cursorY, sealSize, sealSize, 15);
  ctx.fillStyle = palette.crimson;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${format === "story" ? 38 : 34}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("愛", contentX + sealSize / 2, cursorY + sealSize / 2 + 2);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.text;
  ctx.font = `${fonts.brandWeight} ${format === "story" ? 38 : 34}px ${fonts.brandFamily}`;
  ctx.fillText(state.profile.name || "asonozz.", contentX + sealSize + 18, cursorY + Math.round(sealSize * 0.48));

  ctx.fillStyle = palette.muted;
  ctx.font = `500 ${format === "story" ? 22 : 19}px ${fonts.monoFamily}`;
  ctx.fillText("⋆⭒˚.⋆ novo texto no caderno", contentX + sealSize + 18, cursorY + Math.round(sealSize * 0.90));

  cursorY += headerH;

  const availableH = footerY - cursorY - 20;
  const loadedImg = (photoMode === "none" || !post.image) ? null : await loadImageForCanvas(post.image);

  if (loadedImg) {
    const framePad = format === "square" ? 14 : 18;
    const polaroidBottomLip = format === "square" ? 22 : 34;
    const maxPolH = Math.round(availableH * (photoScale / 100));

    let polW = contentW;
    let polH = maxPolH;

    if (photoMode === "contain") {
      const maxImgW = contentW - framePad * 2;
      const maxImgH = Math.max(80, maxPolH - framePad * 2 - polaroidBottomLip);
      const ratio = Math.min(maxImgW / loadedImg.width, maxImgH / loadedImg.height);
      const drawW = Math.round(loadedImg.width * ratio);
      const drawH = Math.round(loadedImg.height * ratio);
      polW = drawW + framePad * 2;
      polH = drawH + framePad * 2 + polaroidBottomLip;
    } else {
      if (photoScale <= 30) {
        polW = Math.round(contentW * (0.76 + ((photoScale - 22) / 8) * 0.24));
      }
      polH = maxPolH;
    }

    const imgBoxW = Math.max(40, polW - framePad * 2);
    const imgBoxH = Math.max(40, polH - framePad * 2 - polaroidBottomLip);
    const polCenterX = contentX + contentW / 2;
    const polCenterY = cursorY + polH / 2;

    ctx.save();
    ctx.translate(polCenterX, polCenterY);
    ctx.rotate(-0.01);

    ctx.shadowColor = "rgba(0,0,0,0.18)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    drawRoundedRect(ctx, -polW / 2, -polH / 2, polW, polH, 14);
    ctx.fillStyle = palette.polaroidBg;
    ctx.fill();
    ctx.shadowColor = "transparent";

    ctx.save();
    drawRoundedRect(ctx, -polW / 2 + framePad, -polH / 2 + framePad, imgBoxW, imgBoxH, 8);
    ctx.clip();
    if (photoMode === "contain") {
      ctx.drawImage(loadedImg, -polW / 2 + framePad, -polH / 2 + framePad, imgBoxW, imgBoxH);
    } else {
      drawImageCover(ctx, loadedImg, -polW / 2 + framePad, -polH / 2 + framePad, imgBoxW, imgBoxH);
    }
    ctx.restore();

    const tapeW = Math.min(136, Math.round(polW * 0.26));
    ctx.fillStyle = isDark ? "rgba(227, 61, 72, 0.35)" : "rgba(184, 29, 39, 0.22)";
    ctx.fillRect(-tapeW / 2, -polH / 2 - 10, tapeW, 24);

    ctx.restore();
    cursorY += polH + (format === "square" ? 20 : 32);
  } else {
    cursorY += format === "story" ? 28 : 16;
    ctx.fillStyle = palette.crimson;
    ctx.fillRect(contentX, cursorY, 88, 6);
    cursorY += format === "story" ? 48 : 34;
  }

  const remBeforePills = footerY - cursorY;
  const compactMeta = remBeforePills < 260;
  const pillH = compactMeta ? 36 : format === "square" ? 40 : 46;
  const metaFontSize = compactMeta ? 18 : format === "square" ? 19 : 22;

  const dateText = formatDate(post.date);
  const catText = (post.category || "pensamentos").toUpperCase();

  ctx.font = `600 ${metaFontSize}px ${fonts.monoFamily}`;
  const dateW = ctx.measureText(dateText).width + 34;
  const catW = ctx.measureText(catText).width + 34;

  drawRoundedRect(ctx, contentX, cursorY, dateW, pillH, pillH / 2);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.strokeStyle = palette.pillBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = palette.text;
  ctx.textBaseline = "middle";
  ctx.fillText(dateText, contentX + 17, cursorY + pillH / 2 + 1);

  drawRoundedRect(ctx, contentX + dateW + 12, cursorY, catW, pillH, pillH / 2);
  ctx.fillStyle = palette.crimson;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(catText, contentX + dateW + 29, cursorY + pillH / 2 + 1);

  cursorY += pillH + (compactMeta ? 18 : format === "square" ? 26 : 34);

  const cleanExcerpt = stripMarkdown(post.content);

  const textZoneH = Math.max(80, footerY - cursorY - 16);
  const typo = computeAdaptiveTypography(ctx, post.title, cleanExcerpt, contentW, textZoneH, format, fonts);

  ctx.textBaseline = "top";
  ctx.fillStyle = palette.text;
  ctx.font = `${fonts.titleWeight} ${typo.titleSize}px ${fonts.titleFamily}`;
  for (const line of typo.titleLines) {
    ctx.fillText(line, contentX, cursorY);
    cursorY += typo.titleLineH;
  }

  if (typo.bodyLines.length) {
    cursorY += typo.gapBetween;
    ctx.fillStyle = palette.muted;
    ctx.font = `${fonts.bodyWeight} ${typo.bodySize}px ${fonts.bodyFamily}`;
    for (const line of typo.bodyLines) {
      ctx.fillText(line, contentX, cursorY);
      cursorY += typo.bodyLineH;
    }
  }

  ctx.textBaseline = "alphabetic";
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX, footerY);
  ctx.lineTo(contentX + contentW, footerY);
  ctx.stroke();

  ctx.fillStyle = palette.crimson;
  ctx.font = `600 ${format === "square" ? 21 : 24}px ${fonts.monoFamily}`;
  const ctaLine = format === "story"
    ? "toque no link abaixo para ler ↓"
    : "leia o texto completo no blog →";
  ctx.fillText(ctaLine, contentX, footerY + (format === "square" ? 40 : 48));

  ctx.fillStyle = palette.muted;
  ctx.font = `500 ${format === "square" ? 19 : 21}px ${fonts.monoFamily}`;
  const hostDisplay = window.location.host || "asonozz.vercel.app";
  ctx.fillText(`${state.profile.handle || "@asonozz"}  ·  ${hostDisplay}`, contentX, footerY + (format === "square" ? 70 : 82));
}

function getStoryBlob() {
  const canvas = document.getElementById("storyCanvas");
  return new Promise(resolve => {
    try {
      canvas.toBlob(blob => resolve(blob), "image/png");
    } catch {
      resolve(null);
    }
  });
}

function syncStoryPhotoControls(post) {
  const hasImg = Boolean(post?.image);
  const modeRow = document.getElementById("storyPhotoModeRow");
  const scaleRow = document.getElementById("storyPhotoScaleRow");
  modeRow.hidden = !hasImg;
  scaleRow.hidden = !hasImg || state.storyPhotoMode === "none";

  document.querySelectorAll("#storyPhotoModeGroup .pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.storyPhotoMode === state.storyPhotoMode);
  });

  document.getElementById("storyPhotoScaleInput").value = String(state.storyPhotoScale);
  document.getElementById("storyPhotoScaleValue").textContent = `${state.storyPhotoScale}%`;
}

async function openShareStoryModal(post) {
  const currentTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  state.storyTheme = currentTheme;
  state.storyFormat = "story";
  state.storyPhotoMode = "cover";
  state.storyPhotoScale = 44;

  document.getElementById("storyThemeLightBtn").classList.toggle("active", currentTheme === "light");
  document.getElementById("storyThemeDarkBtn").classList.toggle("active", currentTheme === "dark");

  document.querySelectorAll("#storyFormatGroup .pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.storyFormat === state.storyFormat);
  });

  syncStoryPhotoControls(post);

  document.getElementById("storyShareFeedback").textContent = "";
  document.getElementById("shareStoryModal").hidden = false;

  await renderStoryCard(post);

  const nativeBtn = document.getElementById("nativeShareStoryBtn");
  const blob = await getStoryBlob();
  if (blob && navigator.canShare) {
    const testFile = new File([blob], "story-asonozz.png", { type: "image/png" });
    nativeBtn.hidden = !navigator.canShare({ files: [testFile] });
  } else {
    nativeBtn.hidden = true;
  }
}

function closeShareStoryModal() {
  document.getElementById("shareStoryModal").hidden = true;
}

async function togglePinPost(postId) {
  if (!state.isOwner) return;
  const post = state.posts.find(p => p.id === postId);
  if (!post) return;
  post.pinned = !post.pinned;
  const ok = await persistDoc("posts", post);
  if (ok) {
    renderPosts();
    openPostDetail(postId, false);
  }
}

// === BILHETINHOS E LIVRO DE VISITAS ===
function renderNoteItemsHtml(items) {
  return items
    .map(c => {
      const safeSiteUrl = sanitizeExternalUrl(c.site);
      const siteBadge = c.site
        ? (safeSiteUrl
            ? `<a class="guestbook-site-tag" href="${escapeHtml(safeSiteUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.site.replace(/^https?:\/\//i, ""))} ↗</a>`
            : `<span class="guestbook-site-tag">${escapeHtml(c.site)}</span>`)
        : "";

      return `
        <div class="comment-note ${c.approved ? "" : "is-pending"}">
          <div class="comment-note-head">
            <div>
              <span class="comment-author">${escapeHtml(c.author)}</span>
              ${siteBadge}
              ${c.approved ? "" : `<span class="pending-pill">aguardando aprovação</span>`}
            </div>
            <span class="comment-date">${formatDate(c.date)}</span>
          </div>
          <p class="comment-body">${escapeHtml(c.text).replaceAll("\n", "<br>")}</p>
          ${c.reply ? `
            <div class="owner-reply-box">
              <span class="owner-reply-badge">愛 ${escapeHtml(state.profile.handle)} respondeu:</span>
              <p>${escapeHtml(c.reply).replaceAll("\n", "<br>")}</p>
            </div>
          ` : ""}
          <div class="comment-owner-actions owner-only-flex">
            ${c.approved ? "" : `<button class="btn btn-primary btn-sm" data-approve-id="${escapeHtml(c.id)}">Aprovar</button>`}
            <button class="btn btn-outline btn-sm" data-reply-id="${escapeHtml(c.id)}">${c.reply ? "Editar resposta" : "Responder"}</button>
            <button class="btn btn-danger btn-sm" data-delete-comment-id="${escapeHtml(c.id)}">Apagar</button>
          </div>
        </div>
      `;
    })
    .join("");
}

function bindNoteOwnerButtons(container) {
  container.querySelectorAll("[data-approve-id]").forEach(btn => {
    btn.addEventListener("click", () => approveComment(btn.dataset.approveId));
  });
  container.querySelectorAll("[data-reply-id]").forEach(btn => {
    btn.addEventListener("click", () => replyToComment(btn.dataset.replyId));
  });
  container.querySelectorAll("[data-delete-comment-id]").forEach(btn => {
    btn.addEventListener("click", () => deleteComment(btn.dataset.deleteCommentId));
  });
}

function renderCommentsForPost(postId) {
  const listEl = document.getElementById("commentsList");
  const visibleComments = state.comments.filter(
    c => c.postId === postId && (c.approved || state.isOwner)
  );

  if (!visibleComments.length) {
    listEl.innerHTML = `<p class="muted-small">Nenhum bilhetinho por aqui ainda. Seja o primeiro a deixar um recado.</p>`;
    return;
  }

  listEl.innerHTML = renderNoteItemsHtml(visibleComments);
  bindNoteOwnerButtons(listEl);
}

function renderGuestbook() {
  const listEl = document.getElementById("guestbookList");
  if (!listEl) return;

  const visibleEntries = state.comments.filter(
    c => c.postId === GUESTBOOK_POST_ID && (c.approved || state.isOwner)
  );

  if (!visibleEntries.length) {
    listEl.innerHTML = `<p class="muted-small">O livro de visitas ainda está em branco. Seja o primeiro a assinar!</p>`;
    return;
  }

  listEl.innerHTML = renderNoteItemsHtml(visibleEntries);
  bindNoteOwnerButtons(listEl);
}

async function approveComment(commentId) {
  const comment = state.comments.find(c => c.id === commentId);
  if (!comment) return;
  comment.approved = true;
  await persistDoc("comments", comment);
  syncOwnerUI();
  renderPosts();
  renderModerationModal();
}

async function replyToComment(commentId) {
  const comment = state.comments.find(c => c.id === commentId);
  if (!comment) return;
  const answer = prompt(`Responder recado de ${comment.author}:`, comment.reply || "");
  if (answer === null) return;
  comment.reply = answer.trim();
  comment.replyDate = getLocalTodayIso();
  comment.approved = true;
  await persistDoc("comments", comment);
  syncOwnerUI();
  renderPosts();
  renderModerationModal();
}

async function deleteComment(commentId) {
  if (!confirm("Apagar este recado?")) return;
  state.comments = state.comments.filter(c => c.id !== commentId);
  await removeDoc("comments", commentId);
  syncOwnerUI();
  renderPosts();
  renderModerationModal();
}

function renderModerationModal() {
  const listEl = document.getElementById("moderationList");
  const pending = state.comments.filter(c => !c.approved);

  if (!pending.length) {
    listEl.innerHTML = `<p class="muted-small">Tudo em dia! Nenhum recado esperando aprovação.</p>`;
    return;
  }

  listEl.innerHTML = pending
    .map(c => {
      let originLabel = "Texto removido";
      if (c.postId === GUESTBOOK_POST_ID) {
        originLabel = "Livro de visitas";
      } else {
        const post = state.posts.find(p => p.id === c.postId);
        if (post) originLabel = `"${post.title}"`;
      }

      return `
        <div class="comment-note is-pending">
          <div class="comment-note-head">
            <span class="comment-author">${escapeHtml(c.author)}${c.site ? ` (${escapeHtml(c.site)})` : ""}</span>
            <span class="comment-date">${formatDate(c.date)} · em ${escapeHtml(originLabel)}</span>
          </div>
          <p class="comment-body">${escapeHtml(c.text)}</p>
          <div class="comment-owner-actions owner-only-flex">
            <button class="btn btn-primary btn-sm" data-mod-approve="${escapeHtml(c.id)}">Aprovar</button>
            <button class="btn btn-outline btn-sm" data-mod-reply="${escapeHtml(c.id)}">Aprovar e responder</button>
            <button class="btn btn-danger btn-sm" data-mod-delete="${escapeHtml(c.id)}">Apagar</button>
          </div>
        </div>
      `;
    })
    .join("");

  listEl.querySelectorAll("[data-mod-approve]").forEach(btn => {
    btn.addEventListener("click", () => approveComment(btn.dataset.modApprove));
  });
  listEl.querySelectorAll("[data-mod-reply]").forEach(btn => {
    btn.addEventListener("click", () => replyToComment(btn.dataset.modReply));
  });
  listEl.querySelectorAll("[data-mod-delete]").forEach(btn => {
    btn.addEventListener("click", () => deleteComment(btn.dataset.modDelete));
  });
}

function renderArchive() {
  const container = document.getElementById("archiveList");
  const ordered = getChronologicalPosts(true);

  if (!ordered.length) {
    container.innerHTML = `<div class="empty-state"><p>Ainda não há textos no arquivo.</p></div>`;
    return;
  }

  container.innerHTML = ordered
    .map(post => `
      <div class="archive-item" data-post-id="${escapeHtml(post.id)}">
        <span class="archive-item-title">${post.draft ? "[rascunho] " : ""}${post.pinned ? "★ " : ""}${escapeHtml(post.title)}</span>
        <span class="archive-item-date">${formatDate(post.date)} · ${escapeHtml(post.category)}</span>
      </div>
    `)
    .join("");

  container.querySelectorAll(".archive-item").forEach(item => {
    item.addEventListener("click", () => openPostDetail(item.dataset.postId));
  });
}

function renderProjectFilters() {
  const bar = document.getElementById("projectFilters");
  if (!bar) return;

  const statusMap = new Map();
  state.projects.forEach(proj => {
    const clean = String(proj.status || "ideia").trim();
    if (clean) {
      const key = clean.toLowerCase();
      if (!statusMap.has(key)) statusMap.set(key, clean);
    }
  });

  if (statusMap.size <= 1) {
    state.activeProjectStatus = "todos";
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }

  if (state.activeProjectStatus !== "todos" && !statusMap.has(state.activeProjectStatus)) {
    state.activeProjectStatus = "todos";
  }

  bar.hidden = false;
  const pills = [
    `<button class="pill ${state.activeProjectStatus === "todos" ? "active" : ""}" data-project-status="todos">Todos</button>`,
    ...[...statusMap.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([key, label]) => `<button class="pill ${state.activeProjectStatus === key ? "active" : ""}" data-project-status="${escapeHtml(key)}">${escapeHtml(label)}</button>`)
  ];
  bar.innerHTML = pills.join("");

  bar.querySelectorAll("[data-project-status]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.activeProjectStatus = btn.dataset.projectStatus;
      renderProjects();
    });
  });
}

function renderProjects() {
  renderProjectFilters();

  const container = document.getElementById("projectsGrid");
  const empty = document.getElementById("projectsEmptyState");

  const visibleProjects = state.projects.filter(proj => {
    if (state.activeProjectStatus === "todos") return true;
    return String(proj.status || "ideia").trim().toLowerCase() === state.activeProjectStatus;
  });

  if (!visibleProjects.length) {
    container.innerHTML = "";
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  container.innerHTML = visibleProjects
    .map(proj => `
      <div class="project-card">
        <div class="project-card-top">
          <span class="project-status">${escapeHtml(proj.status || "ideia")}</span>
          <div class="project-card-actions owner-only-flex">
            <button class="project-edit" data-edit-project-id="${escapeHtml(proj.id)}" title="Editar devaneio" aria-label="Editar devaneio">✎</button>
            <button class="project-delete" data-project-id="${escapeHtml(proj.id)}" title="Remover devaneio" aria-label="Remover devaneio">✕</button>
          </div>
        </div>
        <h3>${escapeHtml(proj.title)}</h3>
        <p>${escapeHtml(proj.description)}</p>
        ${proj.url ? `<a class="project-link" href="${escapeHtml(proj.url)}" target="_blank" rel="noopener noreferrer">abrir link →</a>` : ""}
      </div>
    `)
    .join("");

  container.querySelectorAll("[data-edit-project-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      const proj = state.projects.find(p => p.id === btn.dataset.editProjectId);
      if (proj) openProjectModal(proj);
    });
  });

  container.querySelectorAll(".project-delete").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm("Remover esta ficha de devaneio?")) return;
      const id = btn.dataset.projectId;
      const ok = await removeDoc("projects", id);
      if (ok) {
        state.projects = state.projects.filter(p => p.id !== id);
        renderProjects();
      }
    });
  });
}

function renderAbout() {
  const p = state.profile;
  const extra = p.aboutExtra !== undefined ? p.aboutExtra : DEFAULT_PROFILE.aboutExtra;
  document.getElementById("aboutContent").innerHTML = `
    <span class="section-kicker">⋆˚࿔ quem escreve</span>
    <h2>Sobre ${escapeHtml(p.name)}</h2>
    <p>${escapeHtml(p.bio)}</p>
    ${extra && extra.trim() ? `<p>${escapeHtml(extra).replaceAll("\n", "<br>")}</p>` : ""}
    ${p.quote ? `<blockquote class="profile-quote">"${escapeHtml(p.quote)}"</blockquote>` : ""}
  `;
}

// Navegação
function switchView(viewName, scrollToFeed = false) {
  state.activeView = viewName;
  document.getElementById("siteCover").hidden = viewName !== "home";

  if (viewName !== "post") {
    state.currentPostId = null;
    if (state.focusMode) setFocusMode(false);
    if (window.location.hash.startsWith("#post=")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  document.querySelectorAll(".view").forEach(v => (v.hidden = true));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.hidden = false;

  document.querySelectorAll(".nav-link").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  document.getElementById("mobileNav").hidden = true;

  if (viewName === "mural") renderMural();
  if (viewName === "archive") renderArchive();
  if (viewName === "projects") renderProjects();
  if (viewName === "about") {
    renderAbout();
    renderWeeklyTopTracks();
    renderGuestbook();
  }

  if (scrollToFeed && viewName === "home") {
    document.getElementById("feedStart").scrollIntoView({ behavior: "smooth" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

// Modais
function updateImagePreview(wrapId, imgId, src) {
  const wrap = document.getElementById(wrapId);
  const img = document.getElementById(imgId);
  if (src) {
    img.src = src;
    wrap.hidden = false;
  } else {
    img.src = "";
    wrap.hidden = true;
  }
}

function openLoginModal() {
  document.getElementById("loginStatusMsg").textContent = "";
  document.getElementById("loginModal").hidden = false;
}

function closeLoginModal() {
  document.getElementById("loginModal").hidden = true;
}

function openPostModal(post = null) {
  if (!state.isOwner) return;
  const modal = document.getElementById("postModal");
  document.getElementById("postModalTitle").textContent = post ? "Editar texto" : "Novo texto";
  document.getElementById("postIdInput").value = post ? post.id : "";
  document.getElementById("postTitleInput").value = post ? post.title : "";
  document.getElementById("postCategoryInput").value = post ? post.category : "pensamentos";
  document.getElementById("postMoodInput").value = post?.mood || "";
  document.getElementById("postSongInput").value = post?.song || "";
  document.getElementById("postSongUrlInput").value = post?.songUrl || "";
  document.getElementById("postContentInput").value = post ? post.content : "";
  document.getElementById("postImageFileInput").value = "";

  const dateInput = document.getElementById("postDateInput");
  if (dateInput) dateInput.value = post?.date || getLocalTodayIso();

  const pinInput = document.getElementById("postPinnedInput");
  if (pinInput) pinInput.checked = Boolean(post?.pinned);

  const draftInput = document.getElementById("postDraftInput");
  if (draftInput) draftInput.checked = Boolean(post?.draft);

  const notifyRow = document.getElementById("postNotifyRow");
  const notifyInput = document.getElementById("postNotifyInput");
  if (notifyRow && notifyInput) {
    notifyRow.hidden = !cloud.enabled;
    notifyInput.checked = !post && !post?.draft;
  }

  const isDataUrl = post?.image?.startsWith("data:");
  document.getElementById("postImageUrlInput").value = post?.image && !isDataUrl ? post.image : "";
  state.tempPostImage = post?.image || "";
  updateImagePreview("postImagePreview", "postImagePreviewImg", state.tempPostImage);
  updatePostWordStats();
  syncDraftControls();

  state.postFormInitialSnapshot = getPostFormSnapshot();
  modal.hidden = false;
}

function closePostModal() {
  document.getElementById("postModal").hidden = true;
  state.postFormInitialSnapshot = "";
}

async function deletePost(postId) {
  if (!state.isOwner) return;
  if (!confirm("Tem certeza que deseja excluir este texto?")) return;
  const ok = await removeDoc("posts", postId);
  if (ok) {
    state.posts = state.posts.filter(p => p.id !== postId);
    renderPosts();
    switchView("home", true);
  }
}

function openPhotoModal() {
  if (!state.isOwner) return;
  document.getElementById("photoUrlInput").value = "";
  document.getElementById("photoFileInput").value = "";
  document.getElementById("photoCaptionInput").value = "";
  document.getElementById("photoTagInput").value = "";
  state.tempMuralPhoto = "";
  updateImagePreview("photoPreviewWrap", "photoPreviewImg", "");
  document.getElementById("photoModal").hidden = false;
}

function closePhotoModal() {
  document.getElementById("photoModal").hidden = true;
}

function openProjectModal(proj = null) {
  if (!state.isOwner) return;
  document.getElementById("projectModalTitle").textContent = proj ? "Editar devaneio" : "Novo devaneio";
  document.getElementById("projectIdInput").value = proj ? proj.id : "";
  document.getElementById("projectTitleInput").value = proj ? proj.title : "";
  document.getElementById("projectStatusInput").value = proj ? (proj.status || "ideia") : "em construção";
  document.getElementById("projectDescInput").value = proj ? proj.description : "";
  document.getElementById("projectUrlInput").value = proj ? (proj.url || "") : "";
  document.getElementById("projectModal").hidden = false;
}

function closeProjectModal() {
  document.getElementById("projectModal").hidden = true;
}

function openLightbox(photoId) {
  const photo = state.photos.find(p => p.id === photoId);
  if (!photo) return;
  state.currentLightboxPhotoId = photoId;
  document.getElementById("lightboxImg").src = photo.url;
  document.getElementById("lightboxCaption").textContent = photo.caption || "Sem legenda";
  const dateAndTag = photo.tag
    ? `${formatDate(photo.date)} · #${photo.tag}`
    : formatDate(photo.date);
  document.getElementById("lightboxDate").textContent = dateAndTag;
  document.getElementById("lightboxModal").hidden = false;
}

function closeLightbox() {
  document.getElementById("lightboxModal").hidden = true;
  state.currentLightboxPhotoId = null;
}

async function deleteCurrentPhoto() {
  if (!state.isOwner || !state.currentLightboxPhotoId) return;
  if (!confirm("Remover esta foto do mural?")) return;
  const id = state.currentLightboxPhotoId;
  const ok = await removeDoc("photos", id);
  if (ok) {
    state.photos = state.photos.filter(p => p.id !== id);
    closeLightbox();
    renderMural();
  }
}

function openProfileModal() {
  if (!state.isOwner) return;
  const p = state.profile;
  document.getElementById("profileNameInput").value = p.name || "";
  document.getElementById("profileHandleInput").value = p.handle || "";
  document.getElementById("profileTaglineInput").value = p.tagline || "";
  document.getElementById("profileBioInput").value = p.bio || "";
  document.getElementById("profileQuoteInput").value = p.quote || "";
  document.getElementById("profileAvatarFileInput").value = "";

  const likesTitleInput = document.getElementById("profileLikesTitleInput");
  const likesInput = document.getElementById("profileLikesInput");
  const aboutExtraInput = document.getElementById("profileAboutExtraInput");
  if (likesTitleInput) likesTitleInput.value = p.likesTitle || "Coisas que eu curto";
  if (likesInput) {
    const items = Array.isArray(p.likes) ? p.likes : DEFAULT_PROFILE.likes;
    likesInput.value = items.join("\n");
  }
  if (aboutExtraInput) {
    aboutExtraInput.value = p.aboutExtra !== undefined ? p.aboutExtra : DEFAULT_PROFILE.aboutExtra;
  }

  const isDataUrl = p.avatar?.startsWith("data:");
  document.getElementById("profileAvatarUrlInput").value = p.avatar && !isDataUrl ? p.avatar : "";
  state.tempProfileAvatar = p.avatar || "";

  document.getElementById("profileGithubInput").value = p.links?.github || "";
  document.getElementById("profileInstagramInput").value = p.links?.instagram || "";
  document.getElementById("profileXInput").value = p.links?.x || "";
  document.getElementById("profileGunsInput").value = p.links?.guns || "";
  document.getElementById("profileModal").hidden = false;
}

function closeProfileModal() {
  document.getElementById("profileModal").hidden = true;
}

// Backup
function exportBackup() {
  const data = {
    profile: state.profile,
    posts: state.posts,
    photos: state.photos,
    projects: state.projects,
    comments: state.comments,
    reactions: state.reactions,
    exportedAt: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "blog-asonozz-backup.json";
  a.click();
  URL.revokeObjectURL(url);
}

function importBackup(file) {
  const reader = new FileReader();
  reader.onload = async e => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed.profile) {
        state.profile = { ...DEFAULT_PROFILE, ...parsed.profile };
        await persistProfile();
      }
      if (Array.isArray(parsed.posts)) {
        state.posts = parsed.posts;
        await Promise.all(parsed.posts.map(item => persistDoc("posts", item)));
      }
      if (Array.isArray(parsed.photos)) {
        state.photos = parsed.photos;
        await Promise.all(parsed.photos.map(item => persistDoc("photos", item)));
      }
      if (Array.isArray(parsed.projects)) {
        state.projects = parsed.projects;
        await Promise.all(parsed.projects.map(item => persistDoc("projects", item)));
      }
      if (Array.isArray(parsed.comments)) {
        state.comments = parsed.comments;
        await Promise.all(parsed.comments.map(item => persistDoc("comments", item)));
      }
      if (Array.isArray(parsed.reactions)) {
        state.reactions = parsed.reactions;
        await Promise.all(parsed.reactions.map(item => persistDoc("reactions", item, true)));
      }
      renderAll();
      switchView("home");
      alert("Backup importado e sincronizado com sucesso!");
    } catch {
      alert("Arquivo inválido. Selecione um backup .json gerado pelo blog.");
    }
  };
  reader.readAsText(file);
}

// Eventos
function bindEvents() {
  window.addEventListener("beforeunload", e => {
    if (hasUnsavedPostChanges()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  const backToTopBtn = document.getElementById("backToTopBtn");
  if (backToTopBtn) {
    backToTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const randomBtn = document.getElementById("randomPostBtn");
  if (randomBtn) {
    randomBtn.addEventListener("click", openRandomPost);
  }

  const editStatusBtn = document.getElementById("editStatusNoteBtn");
  if (editStatusBtn) {
    editStatusBtn.addEventListener("click", () => toggleStatusNoteEditor(true));
  }
  const cancelStatusBtn = document.getElementById("cancelStatusNoteBtn");
  if (cancelStatusBtn) {
    cancelStatusBtn.addEventListener("click", () => toggleStatusNoteEditor(false));
  }
  const clearStatusBtn = document.getElementById("clearStatusNoteBtn");
  if (clearStatusBtn) {
    clearStatusBtn.addEventListener("click", async () => {
      if (!state.isOwner) return;
      state.profile.statusWeather = "";
      state.profile.statusMood = "";
      state.profile.statusNote = "";
      state.profile.statusUpdatedAt = "";
      const ok = await persistProfile();
      if (ok) {
        toggleStatusNoteEditor(false);
        renderStatusPostit();
        showToast("Clima & humor limpos.");
      }
    });
  }
  const statusForm = document.getElementById("statusNoteForm");
  if (statusForm) {
    statusForm.addEventListener("submit", async e => {
      e.preventDefault();
      if (!state.isOwner) return;
      const weather = (document.getElementById("statusWeatherInput")?.value || "").trim();
      const mood = (document.getElementById("statusMoodInput")?.value || "").trim();
      const note = (document.getElementById("statusNoteInput")?.value || "").trim();
      const hasAny = Boolean(weather || mood || note);

      state.profile.statusWeather = weather;
      state.profile.statusMood = mood;
      state.profile.statusNote = note;
      state.profile.statusUpdatedAt = hasAny ? getLocalTodayIso() : "";
      const ok = await persistProfile();
      if (ok) {
        toggleStatusNoteEditor(false);
        renderStatusPostit();
        showToast(hasAny ? "Clima & humor atualizados!" : "Clima & humor removidos.");
      }
    });
  }

  const notifyBtn = document.getElementById("notifyToggleBtn");
  if (notifyBtn) {
    notifyBtn.addEventListener("click", togglePushSubscription);
  }

  const focusBtn = document.getElementById("toggleFocusModeBtn");
  if (focusBtn) {
    focusBtn.addEventListener("click", () => setFocusMode(!state.focusMode));
  }

  let sealClicks = 0;
  let sealTimer = null;
  document.getElementById("headerSeal").addEventListener("click", e => {
    sealClicks += 1;
    clearTimeout(sealTimer);
    if (sealClicks >= 3) {
      e.preventDefault();
      e.stopPropagation();
      sealClicks = 0;
      if (!state.isOwner) openLoginModal();
      return;
    }
    sealTimer = setTimeout(() => (sealClicks = 0), 650);
  });

  window.addEventListener("hashchange", checkUrlHash);

  document.getElementById("closeShareStoryModalBtn").addEventListener("click", closeShareStoryModal);

  ["storyThemeLightBtn", "storyThemeDarkBtn"].forEach(btnId => {
    document.getElementById(btnId).addEventListener("click", async e => {
      const theme = e.currentTarget.dataset.storyTheme;
      state.storyTheme = theme;
      document.getElementById("storyThemeLightBtn").classList.toggle("active", theme === "light");
      document.getElementById("storyThemeDarkBtn").classList.toggle("active", theme === "dark");
      const post = state.posts.find(p => p.id === state.currentPostId);
      if (post) await renderStoryCard(post);
    });
  });

  document.querySelectorAll("#storyFormatGroup .pill").forEach(btn => {
    btn.addEventListener("click", async () => {
      state.storyFormat = btn.dataset.storyFormat;
      document.querySelectorAll("#storyFormatGroup .pill").forEach(b => {
        b.classList.toggle("active", b === btn);
      });
      const post = state.posts.find(p => p.id === state.currentPostId);
      if (post) await renderStoryCard(post);
    });
  });

  document.querySelectorAll("#storyPhotoModeGroup .pill").forEach(btn => {
    btn.addEventListener("click", async () => {
      state.storyPhotoMode = btn.dataset.storyPhotoMode;
      const post = state.posts.find(p => p.id === state.currentPostId);
      syncStoryPhotoControls(post);
      if (post) await renderStoryCard(post);
    });
  });

  document.getElementById("storyPhotoScaleInput").addEventListener("input", async e => {
    state.storyPhotoScale = Number(e.target.value);
    document.getElementById("storyPhotoScaleValue").textContent = `${state.storyPhotoScale}%`;
    const post = state.posts.find(p => p.id === state.currentPostId);
    if (post) await renderStoryCard(post);
  });

  document.getElementById("downloadStoryBtn").addEventListener("click", async () => {
    const post = state.posts.find(p => p.id === state.currentPostId);
    const blob = await getStoryBlob();
    if (!blob) {
      document.getElementById("storyShareFeedback").textContent = "O site da foto bloqueou o download direto. Envie a foto do computador/celular no post para baixar.";
      return;
    }
    const slug = (post?.title || "post")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 32);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `asonozz-${state.storyFormat}-${slug || "texto"}.png`;
    a.click();
    URL.revokeObjectURL(url);

    try {
      if (state.currentPostId) {
        await copyTextToClipboard(getPostShareUrl(state.currentPostId));
      }
      document.getElementById("storyShareFeedback").textContent = "✓ Card baixado e link copiado! Cole na figurinha de Link do Story.";
    } catch {
      document.getElementById("storyShareFeedback").textContent = "Card baixado! Use 'Só copiar link' para colar no Story.";
    }
  });

  document.getElementById("nativeShareStoryBtn").addEventListener("click", async () => {
    const post = state.posts.find(p => p.id === state.currentPostId);
    const blob = await getStoryBlob();
    if (!post || !blob) return;
    try {
      await copyTextToClipboard(getPostShareUrl(post.id));
    } catch {}
    const file = new File([blob], "story-asonozz.png", { type: "image/png" });
    try {
      await navigator.share({
        files: [file],
        title: post.title,
        text: `${post.title} — ${getPostShareUrl(post.id)}`
      });
    } catch {}
  });

  document.getElementById("copyStoryLinkBtn").addEventListener("click", async () => {
    if (!state.currentPostId) return;
    try {
      await copyTextToClipboard(getPostShareUrl(state.currentPostId));
      document.getElementById("storyShareFeedback").textContent = "✓ Link direto copiado para a figurinha do Story!";
    } catch {
      document.getElementById("storyShareFeedback").textContent = "Não foi possível copiar o link.";
    }
  });

  document.getElementById("closeLoginModalBtn").addEventListener("click", closeLoginModal);

  document.getElementById("demoLoginBtn").addEventListener("click", () => {
    state.isOwner = true;
    localStorage.setItem(STORAGE_KEYS.demoOwner, "true");
    syncOwnerUI();
    closeLoginModal();
  });

  document.getElementById("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const statusEl = document.getElementById("loginStatusMsg");
    if (!cloud.enabled) {
      statusEl.textContent = "Firebase ainda não configurado. Clique em 'Entrar no modo demonstração' abaixo.";
      return;
    }
    const email = document.getElementById("loginEmailInput").value.trim();
    const password = document.getElementById("loginPasswordInput").value;
    statusEl.textContent = "Entrando...";
    try {
      await cloud.fns.signInWithEmailAndPassword(cloud.auth, email, password);
      closeLoginModal();
    } catch {
      statusEl.textContent = "E-mail ou senha incorretos.";
    }
  });

  document.getElementById("logoutOwnerBtn").addEventListener("click", async () => {
    if (cloud.enabled && cloud.auth) {
      await cloud.fns.signOut(cloud.auth);
    } else {
      state.isOwner = false;
      localStorage.removeItem(STORAGE_KEYS.demoOwner);
      syncOwnerUI();
    }
  });

  document.getElementById("pendingBadgeBtn").addEventListener("click", () => {
    renderModerationModal();
    document.getElementById("moderationModal").hidden = false;
  });
  document.getElementById("closeModerationModalBtn").addEventListener("click", () => {
    document.getElementById("moderationModal").hidden = true;
  });

  document.querySelectorAll("[data-view]").forEach(el => {
    el.addEventListener("click", e => {
      e.preventDefault();
      switchView(el.dataset.view);
    });
  });

  document.getElementById("scrollToFeedBtn").addEventListener("click", () => {
    document.getElementById("feedStart").scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("scrollCueBtn").addEventListener("click", () => {
    document.getElementById("feedStart").scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("openMuralFromCoverBtn").addEventListener("click", () => switchView("mural"));
  document.getElementById("backToHomeBtn").addEventListener("click", () => switchView("home", true));

  document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    const nav = document.getElementById("mobileNav");
    nav.hidden = !nav.hidden;
  });

  document.getElementById("themeToggleBtn").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  document.getElementById("searchInput").addEventListener("input", e => {
    state.searchQuery = e.target.value;
    renderPosts();
  });

  document.querySelectorAll("#categoryFilters .pill").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#categoryFilters .pill").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.activeCategory = btn.dataset.category;
      renderPosts();
    });
  });

  document.getElementById("commentForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!state.currentPostId) return;
    const author = document.getElementById("commentAuthorInput").value.trim();
    const text = document.getElementById("commentTextInput").value.trim();
    if (!author || !text) return;

    const newComment = {
      id: "comm-" + Date.now(),
      postId: state.currentPostId,
      author,
      text,
      date: getLocalTodayIso(),
      createdAt: Date.now(),
      approved: state.isOwner,
      reply: "",
      replyDate: ""
    };

    const ok = await persistDoc("comments", newComment);
    if (!ok) return;

    if (!cloud.enabled) {
      state.comments.unshift(newComment);
      syncOwnerUI();
      renderPosts();
    }

    document.getElementById("commentAuthorInput").value = "";
    document.getElementById("commentTextInput").value = "";
    document.getElementById("commentFeedback").textContent = state.isOwner
      ? "Bilhetinho publicado!"
      : "Bilhetinho enviado! Vai aparecer aqui assim que @asonozz aprovar.";
  });

  document.getElementById("guestbookForm").addEventListener("submit", async e => {
    e.preventDefault();
    const author = document.getElementById("guestbookAuthorInput").value.trim();
    const site = document.getElementById("guestbookSiteInput").value.trim();
    const text = document.getElementById("guestbookTextInput").value.trim();
    if (!author || !text) return;

    const newEntry = {
      id: "gb-" + Date.now(),
      postId: GUESTBOOK_POST_ID,
      author,
      site,
      text,
      date: getLocalTodayIso(),
      createdAt: Date.now(),
      approved: state.isOwner,
      reply: "",
      replyDate: ""
    };

    const ok = await persistDoc("comments", newEntry);
    if (!ok) return;

    if (!cloud.enabled) {
      state.comments.unshift(newEntry);
      syncOwnerUI();
      renderGuestbook();
    }

    document.getElementById("guestbookAuthorInput").value = "";
    document.getElementById("guestbookSiteInput").value = "";
    document.getElementById("guestbookTextInput").value = "";
    document.getElementById("guestbookFeedback").textContent = state.isOwner
      ? "Assinatura publicada no livro de visitas!"
      : "Assinatura enviada! Vai aparecer aqui assim que @asonozz aprovar.";
  });

  document.getElementById("newPostBtn").addEventListener("click", () => openPostModal(null));
  document.getElementById("closePostModalBtn").addEventListener("click", requestClosePostModal);
  document.getElementById("cancelPostBtn").addEventListener("click", requestClosePostModal);

  document.getElementById("postContentInput").addEventListener("input", updatePostWordStats);
  document.getElementById("postDraftInput").addEventListener("change", syncDraftControls);

  document.querySelectorAll("#postFormatToolbar [data-md-action]").forEach(btn => {
    btn.addEventListener("click", () => applyMarkdownFormat(btn.dataset.mdAction));
  });

  document.getElementById("postImageUrlInput").addEventListener("input", e => {
    state.tempPostImage = e.target.value.trim();
    updateImagePreview("postImagePreview", "postImagePreviewImg", state.tempPostImage);
  });

  document.getElementById("postImageFileInput").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    compressImageFile(file, 960, dataUrl => {
      state.tempPostImage = dataUrl;
      document.getElementById("postImageUrlInput").value = "";
      updateImagePreview("postImagePreview", "postImagePreviewImg", dataUrl);
    });
  });

  document.getElementById("clearPostImageBtn").addEventListener("click", () => {
    state.tempPostImage = "";
    document.getElementById("postImageUrlInput").value = "";
    document.getElementById("postImageFileInput").value = "";
    updateImagePreview("postImagePreview", "postImagePreviewImg", "");
  });

  document.getElementById("postForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!state.isOwner) return;
    const id = document.getElementById("postIdInput").value;
    const title = document.getElementById("postTitleInput").value.trim();
    const category = document.getElementById("postCategoryInput").value;
    const date = document.getElementById("postDateInput")?.value || getLocalTodayIso();
    const mood = document.getElementById("postMoodInput")?.value.trim() || "";
    const song = document.getElementById("postSongInput")?.value.trim() || "";
    const songUrl = document.getElementById("postSongUrlInput")?.value.trim() || "";
    const content = document.getElementById("postContentInput").value.trim();
    const pinned = Boolean(document.getElementById("postPinnedInput")?.checked);
    const draft = Boolean(document.getElementById("postDraftInput")?.checked);
    const shouldNotify = !draft && Boolean(document.getElementById("postNotifyInput")?.checked);
    const image = state.tempPostImage;
    if (!title || !content) return;

    let savedPost;
    if (id) {
      const existing = state.posts.find(p => p.id === id);
      savedPost = { ...existing, title, category, date, mood, song, songUrl, content, image, pinned, draft };
    } else {
      savedPost = {
        id: "post-" + Date.now(),
        title,
        category,
        date,
        mood,
        song,
        songUrl,
        createdAt: Date.now(),
        pinned,
        draft,
        image,
        content
      };
    }

    const ok = await persistDoc("posts", savedPost);
    if (!ok) return;

    if (!cloud.enabled) {
      if (id) state.posts = state.posts.map(p => (p.id === id ? savedPost : p));
      else state.posts.unshift(savedPost);
      renderPosts();
    }

    closePostModal();

    if (draft) {
      showToast("Rascunho salvo! Só você consegue ver por enquanto.");
    } else if (shouldNotify) {
      sendPushNotificationForPost(savedPost);
    }

    if (id) openPostDetail(id);
    else switchView("home", true);
  });

  document.getElementById("addPhotoBtn").addEventListener("click", openPhotoModal);
  document.getElementById("closePhotoModalBtn").addEventListener("click", closePhotoModal);
  document.getElementById("cancelPhotoBtn").addEventListener("click", closePhotoModal);

  document.getElementById("photoUrlInput").addEventListener("input", e => {
    state.tempMuralPhoto = e.target.value.trim();
    updateImagePreview("photoPreviewWrap", "photoPreviewImg", state.tempMuralPhoto);
  });

  document.getElementById("photoFileInput").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    compressImageFile(file, 960, dataUrl => {
      state.tempMuralPhoto = dataUrl;
      document.getElementById("photoUrlInput").value = "";
      updateImagePreview("photoPreviewWrap", "photoPreviewImg", dataUrl);
    });
  });

  document.getElementById("clearPhotoInputBtn").addEventListener("click", () => {
    state.tempMuralPhoto = "";
    document.getElementById("photoUrlInput").value = "";
    document.getElementById("photoFileInput").value = "";
    updateImagePreview("photoPreviewWrap", "photoPreviewImg", "");
  });

  document.getElementById("photoForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!state.isOwner) return;
    if (!state.tempMuralPhoto) {
      alert("Escolha uma imagem do computador ou cole o link de uma foto.");
      return;
    }

    const newPhoto = {
      id: "photo-" + Date.now(),
      url: state.tempMuralPhoto,
      caption: document.getElementById("photoCaptionInput").value.trim(),
      tag: document.getElementById("photoTagInput").value.trim(),
      date: getLocalTodayIso(),
      createdAt: Date.now()
    };

    const ok = await persistDoc("photos", newPhoto);
    if (!ok) return;

    if (!cloud.enabled) {
      state.photos.unshift(newPhoto);
      renderMural();
    }
    closePhotoModal();
  });

  document.getElementById("addProjectBtn").addEventListener("click", () => openProjectModal(null));
  document.getElementById("closeProjectModalBtn").addEventListener("click", closeProjectModal);
  document.getElementById("cancelProjectBtn").addEventListener("click", closeProjectModal);

  document.getElementById("projectForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!state.isOwner) return;
    const id = document.getElementById("projectIdInput").value;
    const title = document.getElementById("projectTitleInput").value.trim();
    const status = document.getElementById("projectStatusInput").value.trim() || "ideia";
    const description = document.getElementById("projectDescInput").value.trim();
    const url = document.getElementById("projectUrlInput").value.trim();
    if (!title || !description) return;

    let savedProj;
    if (id) {
      const existing = state.projects.find(p => p.id === id);
      savedProj = { ...existing, title, status, description, url };
    } else {
      savedProj = {
        id: "proj-" + Date.now(),
        title,
        status,
        description,
        url,
        createdAt: Date.now()
      };
    }

    const ok = await persistDoc("projects", savedProj);
    if (!ok) return;

    if (!cloud.enabled) {
      if (id) state.projects = state.projects.map(p => (p.id === id ? savedProj : p));
      else state.projects.unshift(savedProj);
      renderProjects();
    }
    closeProjectModal();
  });

  document.getElementById("closeLightboxBtn").addEventListener("click", closeLightbox);
  document.getElementById("deletePhotoBtn").addEventListener("click", deleteCurrentPhoto);

  document.getElementById("editProfileBtn").addEventListener("click", openProfileModal);
  document.getElementById("closeProfileModalBtn").addEventListener("click", closeProfileModal);
  document.getElementById("cancelProfileBtn").addEventListener("click", closeProfileModal);

  document.getElementById("profileAvatarUrlInput").addEventListener("input", e => {
    state.tempProfileAvatar = e.target.value.trim();
  });

  document.getElementById("profileAvatarFileInput").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    compressImageFile(file, 400, dataUrl => {
      state.tempProfileAvatar = dataUrl;
      document.getElementById("profileAvatarUrlInput").value = "";
    });
  });

  document.getElementById("clearAvatarBtn").addEventListener("click", () => {
    state.tempProfileAvatar = "";
    document.getElementById("profileAvatarUrlInput").value = "";
    document.getElementById("profileAvatarFileInput").value = "";
  });

  document.getElementById("profileForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!state.isOwner) return;

    const likesTitleInput = document.getElementById("profileLikesTitleInput");
    const likesInput = document.getElementById("profileLikesInput");
    const aboutExtraInput = document.getElementById("profileAboutExtraInput");

    const parsedLikes = likesInput
      ? likesInput.value
          .split("\n")
          .map(line => line.trim())
          .filter(Boolean)
      : state.profile.likes;

    state.profile = {
      ...state.profile,
      name: document.getElementById("profileNameInput").value.trim() || "asonozz.",
      handle: document.getElementById("profileHandleInput").value.trim() || "@asonozz",
      tagline: document.getElementById("profileTaglineInput").value.trim(),
      bio: document.getElementById("profileBioInput").value.trim(),
      quote: document.getElementById("profileQuoteInput").value.trim(),
      avatar: state.tempProfileAvatar,
      likesTitle: likesTitleInput ? likesTitleInput.value.trim() || "Coisas que eu curto" : state.profile.likesTitle,
      likes: parsedLikes,
      aboutExtra: aboutExtraInput ? aboutExtraInput.value.trim() : state.profile.aboutExtra,
      links: {
        github: document.getElementById("profileGithubInput").value.trim(),
        instagram: document.getElementById("profileInstagramInput").value.trim(),
        x: document.getElementById("profileXInput").value.trim(),
        guns: document.getElementById("profileGunsInput").value.trim()
      }
    };

    const ok = await persistProfile();
    if (ok) {
      renderProfile();
      closeProfileModal();
    }
  });

  document.getElementById("exportDataBtn").addEventListener("click", exportBackup);
  document.getElementById("importDataInput").addEventListener("change", e => {
    if (e.target.files[0]) importBackup(e.target.files[0]);
    e.target.value = "";
  });

  document.getElementById("postModal").addEventListener("click", e => {
    if (e.target.id === "postModal") requestClosePostModal();
  });

  ["profileModal", "photoModal", "projectModal", "lightboxModal", "loginModal", "moderationModal", "shareStoryModal"].forEach(modalId => {
    const modal = document.getElementById(modalId);
    modal.addEventListener("click", e => {
      if (e.target === modal) modal.hidden = true;
    });
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (!document.getElementById("postModal").hidden) {
        requestClosePostModal();
        return;
      }
      closeProfileModal();
      closePhotoModal();
      closeProjectModal();
      closeLightbox();
      closeLoginModal();
      closeShareStoryModal();
      document.getElementById("moderationModal").hidden = true;
    }
  });
}

// === SCROLLTELLING & PARALLAX ===
function initScrollTelling() {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const progressBar = document.getElementById("scrollProgress");
  const header = document.getElementById("siteHeader");
  const cover = document.getElementById("siteCover");
  const coverInner = document.getElementById("coverInner");
  const coverWatermark = document.getElementById("coverWatermark");
  const backToTopBtn = document.getElementById("backToTopBtn");
  let ticking = false;

  function updateOnScroll() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;

    progressBar.style.transform = `scaleX(${progress})`;
    header.classList.toggle("is-scrolled", scrollTop > 14);
    if (backToTopBtn) {
      backToTopBtn.hidden = scrollTop < 420;
    }

    if (!prefersReducedMotion && cover && !cover.hidden) {
      const coverHeight = cover.offsetHeight || window.innerHeight;
      const ratio = Math.min(1, scrollTop / coverHeight);
      coverInner.style.transform = `translateY(${scrollTop * 0.22}px)`;
      coverInner.style.opacity = String(Math.max(0, 1 - ratio * 1.15));
      coverWatermark.style.transform = `translate(-50%, calc(-50% + ${scrollTop * 0.34}px)) scale(${1 + ratio * 0.14})`;
    }

    ticking = false;
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        requestAnimationFrame(updateOnScroll);
        ticking = true;
      }
    },
    { passive: true }
  );
  updateOnScroll();

  if (prefersReducedMotion) return;

  const revealSelectors = [
    ".feed-intro",
    ".toolbar",
    ".post-card",
    ".mural-item",
    ".post-detail-title",
    ".post-detail-cover",
    ".post-body > *",
    ".archive-item",
    ".project-card",
    ".about-card > *",
    ".sidebar .paper-card"
  ].join(", ");

  const revealObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          requestAnimationFrame(() => el.classList.add("is-visible"));
          revealObserver.unobserve(el);
        }
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
  );

  function registerReveals(root = document, reset = false) {
    const elements = root.querySelectorAll(revealSelectors);
    let idx = 0;

    elements.forEach(el => {
      if (el.closest(".view[hidden]")) return;

      if (reset) {
        el.classList.remove("is-visible");
        delete el.dataset.revealReady;
      }

      if (el.dataset.revealReady) return;

      el.dataset.revealReady = "true";
      el.classList.add("reveal");
      el.style.transitionDelay = `${(idx % 5) * 75}ms`;
      idx += 1;
      revealObserver.observe(el);
    });
  }

  const mainCol = document.querySelector(".main-column");
  if (mainCol) {
    const domObserver = new MutationObserver(mutations => {
      mutations.forEach(mutation => {
        if (mutation.type === "attributes" && mutation.attributeName === "hidden") {
          const view = mutation.target;
          if (!view.hidden) {
            registerReveals(view, true);
            updateOnScroll();
          }
        } else if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
          registerReveals(mutation.target, false);
          updateOnScroll();
        }
      });
    });

    domObserver.observe(mainCol, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"]
    });
  }

  registerReveals(document, false);
}

// Inicialização
initTheme();
renderAll();
bindEvents();
initScrollTelling();
checkUrlHash();
initFirebaseIfConfigured();
initPushNotifications();
initLastFmWidget();