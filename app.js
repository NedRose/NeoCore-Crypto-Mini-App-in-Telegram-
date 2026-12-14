/* ============================================================
   NeoCore Mini App — Application Logic v3
   Full Web3: MetaMask, Clans, Referral, Extended Tasks
   ============================================================ */

const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); tg.setHeaderColor('#07071a'); tg.setBackgroundColor('#07071a'); }

// ─── State ──────────────────────────────────────────────────
const DEFAULT_STATE = {
  balance: 0, usdt: 0, level: 1, xp: 0, multiplier: 1,
  equippedSkin: 'default', ownedSkins: ['default'], upgrades: {},
  completedTasks: [], streak: 0, lastClaimDate: null, claimedDays: [],
  totalEarned: 0, achievements: [], lastSpinDate: null, extraSpins: 0,
  tapEnergy: 100, lastEnergyTime: Date.now(), rankCache: null,
  walletAddress: null, walletConnected: false, walletBonusClaimed: false, walletNetwork: null,
  clan: null,
  referrals: [], referralEarnings: 0, claimedMilestones: [],
  dailyTapsToday: 0, dailyEarnedToday: 0, lastDailyTaskDate: null,
  completedDailyTasks: [], completedPartnerTasks: [],
};

let state = loadState();
let passiveSaveTimer = 0;
let currentScreen = 'home';
const SCREEN_ORDER = ['home', 'tasks', 'clan', 'friends', 'wallet'];

// ─── Animations & Premium UX ────────────────────────────────
let touchStartX = 0; let touchStartY = 0;
document.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchend', e => {
  if (currentScreen === 'game') return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) {
    const idx = SCREEN_ORDER.indexOf(currentScreen);
    if (dx < 0 && idx < SCREEN_ORDER.length - 1) navigate(SCREEN_ORDER[idx + 1]); // swipe left
    if (dx > 0 && idx > 0) navigate(SCREEN_ORDER[idx - 1]); // swipe right
  }
});

function fireConfetti() {
  const canvas = document.getElementById('confettiCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  const particles = [];
  const colors = ['#06b6d4', '#7c3aed', '#f59e0b', '#10b981', '#ec4899'];
  for (let i = 0; i < 100; i++) {
    particles.push({
      x: canvas.width / 2, y: canvas.height / 2,
      r: Math.random() * 6 + 4,
      dx: Math.random() * 10 - 5, dy: Math.random() * -10 - 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      tilt: Math.floor(Math.random() * 10) - 10,
      tiltAngle: 0, tiltAngleInc: (Math.random() * 0.07) + 0.05
    });
  }
  let animId;
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let active = false;
    particles.forEach(p => {
      p.tiltAngle += p.tiltAngleInc;
      p.y += (Math.cos(p.tiltAngle) + 1 + p.r / 2) / 2;
      p.x += Math.sin(p.tiltAngle) * 2 + p.dx;
      p.dy += 0.1; p.y += p.dy;
      if (p.y <= canvas.height) active = true;
      ctx.beginPath(); ctx.lineWidth = p.r; ctx.strokeStyle = p.color;
      ctx.moveTo(p.x + p.tilt + p.r, p.y); ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r); ctx.stroke();
    });
    if (active) animId = requestAnimationFrame(render);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  render();
  tg?.HapticFeedback?.notificationOccurred('success');
}

function animateValue(obj, start, end, duration) {
  if (!obj) return;
  let startTimestamp = null;
  const step = (timestamp) => {
    if (!startTimestamp) startTimestamp = timestamp;
    const progress = Math.min((timestamp - startTimestamp) / duration, 1);
    obj.innerHTML = formatNumber(Math.floor(progress * (end - start) + start));
    if (progress < 1) requestAnimationFrame(step);
    else obj.innerHTML = formatNumber(end);
  };
  requestAnimationFrame(step);
}

// ─── SVG Icons ───────────────────────────────────────────────
const SVG = {
  default: `<svg width="42" height="42" viewBox="0 0 42 42" fill="none"><polygon points="21,4 38,12.5 38,29.5 21,38 4,29.5 4,12.5" stroke="#7c3aed" stroke-width="1.8" fill="rgba(124,58,237,0.15)"/><circle cx="21" cy="21" r="6" fill="#7c3aed" opacity="0.9"/><circle cx="21" cy="21" r="3" fill="#a855f7"/></svg>`,
  neon_ghost: `<svg width="42" height="42" viewBox="0 0 42 42" fill="none"><path d="M21 6C13 6 8 12 8 20v12l4-3 4 3 4-3 4 3 4-3 4 3V20c0-8-5-14-13-14z" stroke="#06b6d4" stroke-width="1.8" fill="rgba(6,182,212,0.1)"/><circle cx="15" cy="19" r="2.5" fill="#06b6d4"/><circle cx="27" cy="19" r="2.5" fill="#06b6d4"/></svg>`,
  golden_lord: `<svg width="42" height="42" viewBox="0 0 42 42" fill="none"><path d="M21 4l3 8h8l-6.5 5 2.5 8-7-4.5-7 4.5 2.5-8L10 12h8z" stroke="#f59e0b" stroke-width="1.8" fill="rgba(245,158,11,0.15)"/><circle cx="21" cy="32" r="5" stroke="#f59e0b" stroke-width="1.5" fill="rgba(245,158,11,0.1)"/></svg>`,
  cyber_wolf: `<svg width="42" height="42" viewBox="0 0 42 42" fill="none"><path d="M12 8l-4 8 4 4-2 4 4-2 7 4 7-4 4 2-2-4 4-4-4-8-4 4H16z" stroke="#a855f7" stroke-width="1.8" fill="rgba(168,85,247,0.12)"/><circle cx="17" cy="20" r="2" fill="#a855f7"/><circle cx="25" cy="20" r="2" fill="#a855f7"/></svg>`,
  shadow_rex: `<svg width="42" height="42" viewBox="0 0 42 42" fill="none"><path d="M21 5l5 7 6-2-3 6 4 5-7 1-3 7-3-7-7-1 4-5-3-6 6 2z" stroke="#10b981" stroke-width="1.8" fill="rgba(16,185,129,0.12)"/><path d="M14 28l7 9 7-9" stroke="#10b981" stroke-width="1.5" stroke-linejoin="round" fill="none"/></svg>`,
  cosmic_titan: `<svg width="42" height="42" viewBox="0 0 42 42" fill="none"><circle cx="21" cy="21" r="15" stroke="#ec4899" stroke-width="1.8" fill="rgba(236,72,153,0.08)"/><circle cx="21" cy="21" r="8" stroke="#ec4899" stroke-width="1.2" stroke-dasharray="4 3" fill="none"/><circle cx="21" cy="21" r="3" fill="#ec4899"/></svg>`,
  tg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M21 5L2 12.5l7 1.5M21 5l-7 14-4.5-6M21 5L9 14m0 0l.5 5 3-3" stroke="#06b6d4" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  twitter: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 4l16 16M4 20L20 4" stroke="#7c3aed" stroke-width="2" stroke-linecap="round"/><path d="M4 4h5l11 16h-5L4 4z" stroke="#7c3aed" stroke-width="1.7" stroke-linejoin="round" fill="rgba(124,58,237,0.1)"/></svg>`,
  referral: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="7" r="3" stroke="#a855f7" stroke-width="1.7"/><circle cx="17" cy="11" r="2.5" stroke="#a855f7" stroke-width="1.7"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="#a855f7" stroke-width="1.7" stroke-linecap="round"/><path d="M17 16v4m-2-2h4" stroke="#a855f7" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  chat: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" stroke="#06b6d4" stroke-width="1.7" stroke-linejoin="round" fill="rgba(6,182,212,0.08)"/></svg>`,
  share: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="18" cy="5" r="3" stroke="#f59e0b" stroke-width="1.7"/><circle cx="6" cy="12" r="3" stroke="#f59e0b" stroke-width="1.7"/><circle cx="18" cy="19" r="3" stroke="#f59e0b" stroke-width="1.7"/><path d="M8.6 13.5l6.8 4M15.4 10.5L8.6 6.5" stroke="#f59e0b" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  wallet: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><rect x="2" y="6" width="20" height="14" rx="3" stroke="#f97316" stroke-width="1.7"/><path d="M2 10h20" stroke="#f97316" stroke-width="1.7"/><circle cx="17" cy="15" r="1.5" fill="#f97316"/></svg>`,
  clan: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" stroke="#a855f7" stroke-width="1.5" fill="rgba(168,85,247,0.1)"/></svg>`,
};

// ─── Shop Data ───────────────────────────────────────────────
const SKINS = [
  { id: 'default', name: 'Default Core', icon: SVG.default, desc: 'Default look', price: 0, color: '#7c3aed' },
  { id: 'neon_ghost', name: 'Neon Ghost', icon: SVG.neon_ghost, desc: 'Ghostly glow', price: 500, color: '#06b6d4' },
  { id: 'golden_lord', name: 'Golden Lord', icon: SVG.golden_lord, desc: 'For the truly rich', price: 2000, color: '#f59e0b' },
  { id: 'cyber_wolf', name: 'Cyber Wolf', icon: SVG.cyber_wolf, desc: 'Network predator', price: 5000, color: '#a855f7' },
  { id: 'shadow_rex', name: 'Shadow Rex', icon: SVG.shadow_rex, desc: 'Lizard from the dark', price: 10000, color: '#10b981' },
  { id: 'cosmic_titan', name: 'Cosmic Titan', icon: SVG.cosmic_titan, desc: 'Lord of the galaxy', price: 25000, color: '#ec4899' },
];

const UPGRADES = [
  { id: 'boost_x2', name: 'Double Boost', icon: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" stroke="#a855f7" stroke-width="1.8" stroke-linejoin="round" fill="rgba(168,85,247,0.15)"/></svg>`, desc: 'NCR Multiplier ×2', baseCost: 300, maxLevel: 5, effect: (l) => `×${1 + l}` },
  { id: 'passive_earn', name: 'Passive Farm', icon: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none"><rect x="2" y="7" width="20" height="14" rx="3" stroke="#06b6d4" stroke-width="1.8" fill="rgba(6,182,212,0.1)"/><circle cx="12" cy="14" r="2.5" fill="#06b6d4"/></svg>`, desc: 'Passive income NCR/hr', baseCost: 500, maxLevel: 5, effect: (l) => `+${l * 10}/ч` },
  { id: 'task_bonus', name: 'Task Booster', icon: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none"><polyline points="23,6 13.5,15.5 8.5,10.5 1,18" stroke="#10b981" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`, desc: 'Bonus for task rewards', baseCost: 700, maxLevel: 3, effect: (l) => `+${l * 20}%` },
  { id: 'daily_boost', name: 'Daily Surge', icon: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="#f59e0b" stroke-width="1.8" fill="rgba(245,158,11,0.1)"/><path d="M12 6v6l4 2" stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round"/></svg>`, desc: 'Increases daily bonus', baseCost: 400, maxLevel: 7, effect: (l) => `×${1 + l * 0.5}` },
  { id: 'tap_power', name: 'Tap Power', icon: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M9 11V6a3 3 0 016 0v5" stroke="#22d3ee" stroke-width="1.8" stroke-linecap="round"/><path d="M7 11h10l-1 9H8z" stroke="#22d3ee" stroke-width="1.8" stroke-linejoin="round" fill="rgba(34,211,238,0.1)"/></svg>`, desc: 'More NCR per tap', baseCost: 600, maxLevel: 5, effect: (l) => `+${l * 2}/тап` },
];

const USDT_RATE = 50000;
const USDT_PACKAGES = [
  { usdt: 0.1, ncr: 0.1 * USDT_RATE, label: '0.1 USDT' },
  { usdt: 0.5, ncr: 0.5 * USDT_RATE, label: '0.5 USDT' },
  { usdt: 1, ncr: 1 * USDT_RATE, label: '1 USDT' },
  { usdt: 5, ncr: 5 * USDT_RATE, label: '5 USDT' },
  { usdt: 10, ncr: 10 * USDT_RATE, label: '10 USDT' },
];

// ─── Tasks Data (Extended) ──────────────────────────────────
const TASKS_MAIN = [
  { id: 'tg_channel', name: 'Subscribe to channel', desc: 'Our Telegram channel', icon: SVG.tg, reward: 500, link: 'https://t.me/neocore_official', type: 'link' },
  { id: 'twitter_follow', name: 'Follow on X', desc: 'X/Twitter account', icon: SVG.twitter, reward: 300, link: 'https://x.com/neocore_game', type: 'link' },
  { id: 'invite_friend', name: 'Invite a friend', desc: 'Send ref link', icon: SVG.referral, reward: 1000, type: 'referral' },
  { id: 'tg_chat', name: 'Join chat', desc: 'NeoCore Community', icon: SVG.chat, reward: 200, link: 'https://t.me/neocore_chat', type: 'link' },
  { id: 'share_story', name: 'Share in Stories', desc: 'Tell about NeoCore', icon: SVG.share, reward: 400, type: 'manual' },
  { id: 'connect_wallet', name: 'Connect wallet', desc: 'Connect MetaMask', icon: SVG.wallet, reward: 2000, type: 'wallet' },
  { id: 'join_clan', name: 'Join clan', desc: 'Join the team', icon: SVG.clan, reward: 500, type: 'clan' },
];

const TASKS_DAILY = [
  { id: 'daily_login', name: 'Login to game', desc: 'Just login today', icon: '🎮', reward: 50, type: 'auto' },
  { id: 'daily_tap50', name: 'Make 50 taps', desc: 'Tap hero 50 times', icon: '👆', reward: 100, type: 'progress', target: 50, getProgress: () => state.dailyTapsToday },
  { id: 'daily_earn200', name: 'Earn 200 NCR', desc: 'Collect 200 NCR today', icon: '💰', reward: 150, type: 'progress', target: 200, getProgress: () => state.dailyEarnedToday },
];

const TASKS_PARTNER = [
  { id: 'partner_tonkeeper', name: 'TonKeeper', desc: 'Скачай кошелёк TonKeeper', icon: '💼', reward: 1000, link: 'https://tonkeeper.com', type: 'link' },
  { id: 'partner_getgems', name: 'GetGems NFT', desc: 'Маркетплейс NFT на TON', icon: '💎', reward: 800, link: 'https://getgems.io', type: 'link' },
  { id: 'partner_dedust', name: 'DeDust DEX', desc: 'Децентрализованная биржа', icon: '🔄', reward: 700, link: 'https://dedust.io', type: 'link' },
];

// ─── Daily Bonus Config ──────────────────────────────────────
const DAILY_REWARDS = [
  { day: 1, icon: '💰', amount: 100 }, { day: 2, icon: '💎', amount: 250 }, { day: 3, icon: '⚡', amount: 400 },
  { day: 4, icon: '🔥', amount: 600 }, { day: 5, icon: '🌟', amount: 900 }, { day: 6, icon: '🏆', amount: 1400 },
  { day: 7, icon: '👑', amount: 2500 },
];

// ─── Achievements ─────────────────────────────────────────────
const ACHIEVEMENTS = [
  { id: 'first_run', name: 'Первый забег', desc: 'Сыграй в Neon Runner', icon: '🎮', reward: 200 },
  { id: 'run_1km', name: '1 Километр', desc: 'Пробеги 1000м за одну сессию', icon: '🏃', reward: 500 },
  { id: 'ncr_10k', name: '10K Боец', desc: 'Набери суммарно 10000 NCR', icon: '💎', reward: 1000 },
  { id: 'buy_skin', name: 'Стиль!!', desc: 'Купи любой скин', icon: '🎨', reward: 300 },
  { id: 'streak_7', name: 'Неделя подряд', desc: '7 дней ежедневного бонуса', icon: '🔥', reward: 2500 },
  { id: 'usdt_buyer', name: 'USDT Чемпион', desc: 'Купи USDT за NCR', icon: '💵', reward: 1500 },
  { id: 'spin_winner', name: 'Колесо Судьбы', desc: 'Выиграй крупный приз', icon: '🎰', reward: 500 },
  { id: 'wallet_hero', name: 'Web3 Пионер', desc: 'Connect wallet', icon: '🦊', reward: 500 },
  { id: 'clan_member', name: 'Командный игрок', desc: 'Join clan', icon: '⚔️', reward: 300 },
];

// ─── Spin Prizes ─────────────────────────────────────────────
const SPIN_PRIZES = [
  { label: '50 NCR', value: 50, type: 'ncr', color: '#374151', chance: 30 },
  { label: '200 NCR', value: 200, type: 'ncr', color: '#4338ca', chance: 25 },
  { label: '500 NCR', value: 500, type: 'ncr', color: '#7c3aed', chance: 18 },
  { label: '1K NCR', value: 1000, type: 'ncr', color: '#0891b2', chance: 12 },
  { label: '2K NCR', value: 2000, type: 'ncr', color: '#059669', chance: 8 },
  { label: '5K NCR', value: 5000, type: 'ncr', color: '#d97706', chance: 4 },
  { label: 'JACKPOT', value: 15000, type: 'ncr', color: '#dc2626', chance: 2 },
  { label: '+1 Спин', value: 1, type: 'spin', color: '#6d28d9', chance: 1 },
];

// ─── Mock Data ───────────────────────────────────────────────
const MOCK_LEADERS = [
  { name: 'CryptoKing', level: 42, score: 124500, avatar: '👑' },
  { name: 'ShadowFox', level: 38, score: 98200, avatar: '🦊' },
  { name: 'NeonWolf', level: 35, score: 87000, avatar: '🐺' },
  { name: 'CyberGhost', level: 31, score: 64300, avatar: '👻' },
  { name: 'StarLord', level: 28, score: 52100, avatar: '⭐' },
  { name: 'DarkMage', level: 25, score: 41800, avatar: '🧙' },
  { name: 'FireDrake', level: 22, score: 33500, avatar: '🐉' },
  { name: 'IceBlade', level: 19, score: 26700, avatar: '❄️' },
  { name: 'RoboCore', level: 16, score: 19200, avatar: '🤖' },
  { name: 'VoidWalker', level: 13, score: 12400, avatar: '🕳️' },
];

const MOCK_CLANS = [
  { id: 'alpha', name: 'Alpha Squad', emoji: '🐺', desc: 'Элитный отряд волков', members: 42, totalScore: 1250000 },
  { id: 'cyber', name: 'CyberPunks', emoji: '🤖', desc: 'Мы — будущее', members: 28, totalScore: 890000 },
  { id: 'dragon', name: 'Dragon Force', emoji: '🐉', desc: 'Огненная мощь', members: 35, totalScore: 1100000 },
  { id: 'phantom', name: 'Phantom Crew', emoji: '👻', desc: 'Невидимые и опасные', members: 19, totalScore: 540000 },
  { id: 'star', name: 'StarGaze', emoji: '🌟', desc: 'Покорители галактики', members: 51, totalScore: 1680000 },
];

const MOCK_REFERRALS = [
  { name: 'Alex', avatar: '🦊', earned: 1200, date: '2 дня назад' },
  { name: 'Maria', avatar: '🌸', earned: 800, date: '5 дней назад' },
  { name: 'DarkKnight', avatar: '🦇', earned: 2100, date: '1 день назад' },
];

const CLAN_EMOJIS = ['⚔️', '🐺', '🐉', '🦅', '🔥', '💎', '👑', '🏴', '🌟', '🎯', '🛡️', '⚡'];

const REF_MILESTONES = [
  { count: 3, reward: 2000, name: '3 friend', desc: 'Invite 3 friends' },
  { count: 10, reward: 10000, name: '10 friends', desc: 'Invite 10 friends' },
  { count: 25, reward: 30000, name: '25 friends', desc: 'Invite 25 friends — exclusive bonus' },
];

// ─── XP System ───────────────────────────────────────────────
function xpForLevel(lvl) { return lvl * lvl * 120; }
function addXP(amount) {
  state.xp += amount;
  while (state.xp >= xpForLevel(state.level)) {
    state.xp -= xpForLevel(state.level);
    state.level++;
    const bonus = state.level * 100;
    state.balance += bonus; state.totalEarned += bonus;
    showToast(`🆙 Level ${state.level}! +${formatNumber(bonus)} NCR`);
    checkAchievements();
  }
  saveState();
}

// ─── State Persistence ───────────────────────────────────────
function loadState() {
  try { const s = localStorage.getItem('neocore_state'); return s ? { ...DEFAULT_STATE, ...JSON.parse(s) } : { ...DEFAULT_STATE }; }
  catch { return { ...DEFAULT_STATE }; }
}
function saveState() { localStorage.setItem('neocore_state', JSON.stringify(state)); }

// ─── Navigation ──────────────────────────────────────────────

function navigate(screen) {
  const nav = document.getElementById('bottomNav');
  if (currentScreen === 'game') nav?.classList.remove('hidden');
  document.getElementById(`screen-${currentScreen}`)?.classList.remove('active');
  document.getElementById(`nav-${currentScreen}`)?.classList.remove('active');
  currentScreen = screen;
  document.getElementById(`screen-${screen}`)?.classList.add('active');
  document.getElementById(`nav-${screen}`)?.classList.add('active');
  if (screen === 'game') { nav?.classList.add('hidden'); if (typeof openGame === 'function') openGame(); }
  tg?.HapticFeedback?.impactOccurred('light');
  if (screen === 'shop') renderShop(currentShopTab);
  if (screen === 'tasks') renderTasks();
  if (screen === 'daily') renderDaily();
  if (screen === 'home') updateHomeStats();
  if (screen === 'clan') renderClan();
  if (screen === 'friends') renderFriends();
  if (screen === 'wallet') renderWallet();
}

// ─── Home Screen ─────────────────────────────────────────────
function getSkinFilter(id) {
  switch (id) {
    case 'neon_ghost': return 'hue-rotate(180deg) saturate(200%)';
    case 'golden_lord': return 'hue-rotate(45deg) saturate(250%) brightness(1.2)';
    case 'cyber_wolf': return 'hue-rotate(-60deg) saturate(150%)';
    case 'shadow_rex': return 'hue-rotate(110deg) saturate(120%) brightness(0.8)';
    case 'cosmic_titan': return 'hue-rotate(-30deg) saturate(200%) brightness(1.3)';
    default: return 'none';
  }
}

function updateHomeStats() {
  const user = tg?.initDataUnsafe?.user;
  if (user) { const n = user.first_name || 'Игрок'; document.getElementById('userName').textContent = n; document.getElementById('userAvatar').textContent = n[0].toUpperCase(); }
  document.getElementById('userLevel').textContent = state.level;
  document.getElementById('headerBalance').textContent = formatNumber(state.balance);
  document.getElementById('totalBalance').textContent = formatNumber(state.balance);
  document.getElementById('multiplierStat').textContent = `×${getMultiplier()}`;
  const skinName = getSkinById(state.equippedSkin)?.name?.toUpperCase() || 'DEFAULT CORE';
  const el = document.getElementById('skinName');
  if (el) el.innerHTML = `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="${getSkinById(state.equippedSkin)?.color || '#06b6d4'}" opacity="0.8"/></svg> ${skinName}`;
  const avatar = document.getElementById('heroAvatar');
  if (avatar) avatar.style.filter = getSkinFilter(state.equippedSkin);
  if (!state.rankCache) state.rankCache = Math.floor(Math.random() * 500) + 1;
  document.getElementById('rankStat').textContent = '#' + state.rankCache;
  const xpPct = Math.min(100, Math.floor((state.xp / xpForLevel(state.level)) * 100));
  const xpBar = document.getElementById('xpBar');
  if (xpBar) xpBar.style.width = xpPct + '%';
  updateEnergyBar();
  updateAirdropCard();
  const today = getToday();
  const badge = document.getElementById('dailyBadge');
  if (badge) badge.style.display = state.lastClaimDate !== today ? 'block' : 'none';
}

function updateEnergyBar() {
  const e = document.getElementById('tapEnergyBar');
  if (e) e.style.width = Math.min(100, state.tapEnergy) + '%';
  const n = document.getElementById('tapEnergyNum');
  if (n) n.textContent = Math.floor(state.tapEnergy);
}

function updateAirdropCard() {
  let score = 0, total = 5;
  if (state.walletConnected) score++;
  if (state.clan) score++;
  if (state.referrals.length >= 1) score++;
  if (state.completedTasks.length >= 3) score++;
  if (state.level >= 5) score++;
  const pct = Math.floor((score / total) * 100);
  const bar = document.getElementById('airdropProgressBar');
  if (bar) bar.style.width = pct + '%';
  const stats = document.getElementById('airdropStats');
  if (stats) {
    stats.innerHTML = `<span>Прогресс: <strong>${pct}%</strong></span>
      <span class="${score >= total ? 'done' : ''}">Задания: <strong>${score}/${total}</strong></span>`;
  }
}

function getSkinById(id) { return SKINS.find(s => s.id === id); }
function getMultiplier() { let m = 1; m += state.upgrades['boost_x2'] || 0; return m; }

// ─── Shop Screen ─────────────────────────────────────────────
let currentShopTab = 'skins';
function switchShopTab(tab) {
  currentShopTab = tab;
  document.querySelectorAll('.shop-tab').forEach(t => t.classList.remove('active'));
  document.getElementById(`tab-${tab}`)?.classList.add('active');
  renderShop(tab);
}

function renderShop(tab) {
  updateBalanceDisplays();
  const c = document.getElementById('shopContent');
  if (tab === 'skins') {
    c.innerHTML = SKINS.map(skin => {
      const owned = state.ownedSkins.includes(skin.id), equipped = state.equippedSkin === skin.id;
      let btn;
      if (equipped) btn = `<button class="shop-card-btn equipped" disabled>✓ Equipped</button>`;
      else if (owned) btn = `<button class="shop-card-btn equip" onclick="equipSkin('${skin.id}')">Equippedь</button>`;
      else { const can = state.balance >= skin.price; btn = `<button class="shop-card-btn buy ${can ? '' : 'disabled'}" onclick="${can ? `buySkin('${skin.id}')` : ''}">◈ ${formatNumber(skin.price)}</button>`; }
      const isOwned = owned ? 'owned' : '';
      const isEquipped = equipped ? 'equipped' : '';
      const isRare = (skin.price >= 5000) ? ' holo-card' : '';
      return `<div class="shop-card glass-panel ${isOwned} ${isEquipped} ${isRare}">
        ${owned && !equipped ? '<span class="owned-badge">Есть</span>' : ''}
        <div class="shop-card-icon">${skin.icon}</div>
        <div class="shop-card-name" style="color: ${skin.color}">${skin.name}</div>
        <div class="shop-card-desc">${skin.desc}</div>
        ${skin.price > 0 ? `<div class="shop-card-price"><svg width="11" height="11" viewBox="0 0 24 24" fill="none"><polygon points="12,2 22,8.5 22,15.5 12,22 2,15.5 2,8.5" stroke="#f59e0b" stroke-width="2" fill="rgba(245,158,11,0.2)"/><circle cx="12" cy="12" r="3" fill="#f59e0b"/></svg> ${formatNumber(skin.price)}</div>` : ''}
        ${btn}</div>`;
    }).join('');
  } else if (tab === 'upgrades') {
    c.innerHTML = UPGRADES.map(upg => {
      const cl = state.upgrades[upg.id] || 0, maxed = cl >= upg.maxLevel;
      const cost = Math.floor(upg.baseCost * Math.pow(1.8, cl)), can = state.balance >= cost;
      let btn = maxed ? `<button class="shop-card-btn equipped" disabled>✓ MAX</button>` :
        `<button class="shop-card-btn buy ${can ? '' : 'disabled'}" onclick="${can ? `buyUpgrade('${upg.id}')` : ''}">◈ ${formatNumber(cost)}</button>`;
      return `<div class="shop-card upgrade-card"><div class="shop-card-icon" style="display:flex;align-items:center;justify-content:center">${upg.icon}</div>
        <div class="shop-card-name">${upg.name}</div><div class="upgrade-level">Ур. ${cl}/${upg.maxLevel}</div>
        <div class="shop-card-desc">${upg.desc}</div><div class="shop-card-price">${upg.effect(cl + 1)}</div>${btn}</div>`;
    }).join('');
  } else if (tab === 'usdt') { renderUSDTShop(c); }
}

function renderUSDTShop(c) {
  c.style.gridTemplateColumns = '1fr';
  c.innerHTML = `<div class="usdt-header-card"><div class="usdt-rate-label">Обменный курс</div>
    <div class="usdt-rate-value">1 USDT = <span class="usdt-ncr-amount">${formatNumber(USDT_RATE)} NCR</span></div>
    <div class="usdt-your-balance"><span>Ваш баланс USDT:</span> <strong id="usdtShopBalance">${state.usdt.toFixed(4)}</strong></div>
    <div class="usdt-note">⚠️ Высокий курс — USDT ценен! Копи NCR.</div></div>
    ${USDT_PACKAGES.map(pkg => {
    const can = state.balance >= pkg.ncr;
    return `<div class="usdt-package-card ${can ? '' : 'disabled-pkg'}"><div class="usdt-pkg-icon">💵</div>
        <div class="usdt-pkg-info"><div class="usdt-pkg-amount">${pkg.label}</div><div class="usdt-pkg-cost">Стоимость: <span class="usdt-pkg-ncr">${formatNumber(pkg.ncr)} NCR</span></div></div>
        <button class="usdt-buy-btn ${can ? '' : 'disabled'}" onclick="${can ? `confirmBuyUSDT(${pkg.usdt},${pkg.ncr})` : ''}">${can ? 'Buy' : 'Not enough NCR'}</button></div>`;
  }).join('')}`;
  c.style.gridTemplateColumns = '1fr';
}

function confirmBuyUSDT(u, n) {
  const m = document.getElementById('usdtModal');
  document.getElementById('usdtModalUsdt').textContent = u.toFixed(u < 1 ? 1 : 0) + ' USDT';
  document.getElementById('usdtModalNcr').textContent = formatNumber(n) + ' NCR';
  document.getElementById('usdtConfirmBtn').onclick = () => buyUSDT(u, n);
  m.classList.add('show');
}
function buyUSDT(u, n) {
  if (state.balance < n) { showToast('❌ Недостаточно NCR!'); closeUsdtModal(); return; }
  state.balance -= n; state.usdt = +(state.usdt + u).toFixed(4); state.rankCache = null;
  saveState(); tg?.HapticFeedback?.notificationOccurred('success');
  showToast(`💵 +${u} USDT получено!`); closeUsdtModal(); unlockAchievement('usdt_buyer');
  renderShop('usdt'); updateBalanceDisplays(); updateHomeStats();
}
function closeUsdtModal() { document.getElementById('usdtModal')?.classList.remove('show'); }
function buySkin(id) {
  const s = getSkinById(id); if (!s || state.balance < s.price) return;
  state.balance -= s.price; state.ownedSkins.push(id); state.rankCache = null; addXP(50); saveState();
  tg?.HapticFeedback?.notificationOccurred('success'); showToast(`🎨 ${s.name} куплен!`);
  unlockAchievement('buy_skin'); renderShop('skins'); updateBalanceDisplays();
}
function equipSkin(id) {
  state.equippedSkin = id; saveState(); tg?.HapticFeedback?.impactOccurred('medium');
  showToast('✓ Скин надет'); renderShop('skins'); updateHomeStats();
}
function buyUpgrade(id) {
  const upg = UPGRADES.find(u => u.id === id); if (!upg) return;
  const cl = state.upgrades[id] || 0, cost = Math.floor(upg.baseCost * Math.pow(1.8, cl));
  if (state.balance < cost || cl >= upg.maxLevel) return;
  state.balance -= cost; state.upgrades[id] = cl + 1; state.rankCache = null; addXP(30); saveState();
  tg?.HapticFeedback?.notificationOccurred('success'); showToast(`⚡ ${upg.name} → Ур.${state.upgrades[id]}!`);
  renderShop('upgrades'); updateBalanceDisplays();
}

// ─── Tasks Screen (Extended) ─────────────────────────────────
let currentTaskTab = 'main';
function switchTaskTab(tab) {
  currentTaskTab = tab;
  document.querySelectorAll('.task-tab').forEach(t => t.classList.remove('active'));
  document.getElementById(`ttab-${tab}`)?.classList.add('active');
  renderTasks();
}

function renderTasks() {
  updateBalanceDisplays();
  resetDailyTasksIfNeeded();
  const c = document.getElementById('tasksList');
  if (currentTaskTab === 'main') {
    c.innerHTML = TASKS_MAIN.map(t => renderTaskCard(t, state.completedTasks)).join('');
  } else if (currentTaskTab === 'daily') {
    c.innerHTML = TASKS_DAILY.map(t => renderDailyTaskCard(t)).join('');
  } else {
    c.innerHTML = TASKS_PARTNER.map(t => renderTaskCard(t, state.completedPartnerTasks)).join('');
  }
}

function renderTaskCard(task, completedList) {
  const done = completedList.includes(task.id);
  const iconHtml = task.icon.startsWith('<') ? task.icon : `<span style="font-size:20px">${task.icon}</span>`;
  return `<div class="task-card ${done ? 'completed' : ''}" onclick="${done ? '' : `completeTask('${task.id}','${currentTaskTab}')`}" id="task-${task.id}">
    <div class="task-icon-wrap">${iconHtml}</div>
    <div class="task-info"><div class="task-name">${task.name}</div><div class="task-desc">${task.desc}</div></div>
    <div class="task-reward"><div class="task-reward-amount">+${formatNumber(task.reward)}</div><div class="task-reward-label">NCR</div></div>
    ${done ? '<div class="task-done-icon">✓</div>' : '<svg class="task-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 18l6-6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'}
  </div>`;
}

function renderDailyTaskCard(task) {
  const done = state.completedDailyTasks.includes(task.id);
  const progress = task.getProgress ? task.getProgress() : 0;
  const pct = task.target ? Math.min(100, Math.floor((progress / task.target) * 100)) : (done ? 100 : 0);
  const canClaim = task.type === 'auto' ? !done : (pct >= 100 && !done);
  return `<div class="task-card ${done ? 'completed' : ''}">
    <div class="task-icon-wrap"><span style="font-size:20px">${task.icon}</span></div>
    <div class="task-info">
      <div class="task-name">${task.name}</div>
      <div class="task-desc">${task.desc}${task.target ? ` (${Math.min(progress, task.target)}/${task.target})` : ''}</div>
      ${task.target ? `<div class="task-progress"><div class="task-progress-fill" style="width:${pct}%"></div></div>` : ''}
    </div>
    ${done ? '<div class="task-done-icon">✓</div>' :
      canClaim ? `<button class="task-verify-btn claim" onclick="claimDailyTask('${task.id}')">Забрать</button>` :
        `<div class="task-reward"><div class="task-reward-amount">+${formatNumber(task.reward)}</div><div class="task-reward-label">NCR</div></div>`}
  </div>`;
}

function resetDailyTasksIfNeeded() {
  const today = getToday();
  if (state.lastDailyTaskDate !== today) {
    state.completedDailyTasks = [];
    state.dailyTapsToday = 0;
    state.dailyEarnedToday = 0;
    state.lastDailyTaskDate = today;
    saveState();
  }
}

function claimDailyTask(id) {
  if (state.completedDailyTasks.includes(id)) return;
  const task = TASKS_DAILY.find(t => t.id === id);
  if (!task) return;
  state.completedDailyTasks.push(id);
  const bonus = getTaskBonus();
  const earned = Math.floor(task.reward * (1 + bonus / 100));
  state.balance += earned; state.totalEarned += earned; state.rankCache = null;
  addXP(15); saveState();
  tg?.HapticFeedback?.notificationOccurred('success');
  showToast(`🎯 +${formatNumber(earned)} NCR!`);
  renderTasks(); updateBalanceDisplays();
}

function completeTask(id, tab) {
  const list = tab === 'partner' ? TASKS_PARTNER : TASKS_MAIN;
  const completed = tab === 'partner' ? state.completedPartnerTasks : state.completedTasks;
  const task = list.find(t => t.id === id);
  if (!task || completed.includes(id)) return;

  if (task.type === 'wallet') { navigate('wallet'); return; }
  if (task.type === 'clan') { navigate('clan'); return; }
  if (task.type === 'link') {
    tg?.openLink ? tg.openLink(task.link) : window.open(task.link, '_blank');
    setTimeout(() => claimTask(id, task, tab), 1500);
  } else if (task.type === 'referral') {
    const userId = tg?.initDataUnsafe?.user?.id || 'DEMO';
    const refLink = `https://t.me/neocorebot?start=ref_${userId}`;
    navigator.clipboard?.writeText(refLink).then(() => showToast('📋 Реф-ссылка скопирована!'));
    setTimeout(() => claimTask(id, task, tab), 500);
  } else { claimTask(id, task, tab); }
}

function claimTask(id, task, tab) {
  const bonus = getTaskBonus();
  const earned = Math.floor(task.reward * (1 + bonus / 100));
  state.balance += earned; state.totalEarned += earned;
  if (tab === 'partner') state.completedPartnerTasks.push(id);
  else state.completedTasks.push(id);
  state.rankCache = null; addXP(20); saveState();
  tg?.HapticFeedback?.notificationOccurred('success');
  showToast(`🎉 +${formatNumber(earned)} NCR!`);
  checkAchievements(); renderTasks(); updateBalanceDisplays();
}

function getTaskBonus() { return (state.upgrades['task_bonus'] || 0) * 20; }

// ─── Daily Screen ────────────────────────────────────────────
function renderDaily() {
  const today = getToday(), claimed = state.lastClaimDate === today;
  document.getElementById('streakDays').textContent = state.streak;
  const canSpin = state.lastSpinDate !== today || state.extraSpins > 0;
  const spinBtn = document.getElementById('spinBtn');
  if (spinBtn) { spinBtn.disabled = !canSpin; spinBtn.textContent = canSpin ? (state.lastSpinDate === today ? `Spin (extra ${state.extraSpins})` : 'Free spin!') : 'Spin tomorrow'; }
  const c = document.getElementById('dailyGrid');
  const curIdx = state.streak === 0 ? 0 : (state.streak - 1) % 7;
  c.innerHTML = DAILY_REWARDS.map((r, i) => {
    const isClaimed = (state.claimedDays || []).includes(i + 1);
    const isToday = !claimed && i === curIdx;
    let cls = 'daily-day'; if (isClaimed) cls += ' claimed'; else if (isToday) cls += ' today'; else cls += ' future';
    return `<div class="${cls}"><div class="daily-day-num">д${i + 1}</div><div class="daily-day-icon">${isClaimed ? '✅' : r.icon}</div><div class="daily-day-amount">${formatNumber(r.amount)}</div></div>`;
  }).join('');
  const cb = document.getElementById('claimBtn');
  if (claimed) { cb.disabled = true; cb.querySelector('.claim-btn-text').textContent = '✓ Claimed today'; }
  else { cb.disabled = false; const r = DAILY_REWARDS[state.streak % 7]; cb.querySelector('.claim-btn-text').textContent = `Claim ${formatNumber(r.amount)} NCR`; }
}

function claimDailyBonus() {
  const today = getToday(); if (state.lastClaimDate === today) return;
  const yst = getYesterday();
  if (state.lastClaimDate !== yst) { state.streak = 1; state.claimedDays = [1]; }
  else { state.streak += 1; const d = (state.streak - 1) % 7 + 1; if (d === 1) state.claimedDays = [1]; else state.claimedDays = [...(state.claimedDays || []), d]; }
  const di = (state.streak - 1) % 7, r = DAILY_REWARDS[di];
  const bl = state.upgrades['daily_boost'] || 0, amt = Math.floor(r.amount * (1 + bl * 0.5));
  state.balance += amt; state.totalEarned += amt; state.lastClaimDate = today; state.rankCache = null;
  addXP(40); saveState(); tg?.HapticFeedback?.notificationOccurred('success');
  showToast(`${r.icon} +${formatNumber(amt)} NCR!`);
  if (state.streak >= 7) unlockAchievement('streak_7'); checkAchievements(); renderDaily(); updateBalanceDisplays();
}

// ─── Lucky Spin ──────────────────────────────────────────────
let spinAnimating = false;
function doSpin() {
  if (spinAnimating) return;
  const today = getToday(), hasFree = state.lastSpinDate !== today;
  if (!hasFree && state.extraSpins <= 0) { showToast('❌ Нет доступных спинов!'); return; }
  if (!hasFree) state.extraSpins--; else state.lastSpinDate = today;
  spinAnimating = true;
  document.getElementById('spinWheel')?.classList.add('spinning');
  const tot = SPIN_PRIZES.reduce((s, p) => s + p.chance, 0); let r = Math.random() * tot, prize = SPIN_PRIZES[0];
  for (const p of SPIN_PRIZES) { r -= p.chance; if (r <= 0) { prize = p; break; } }
  setTimeout(() => {
    spinAnimating = false; document.getElementById('spinWheel')?.classList.remove('spinning');
    if (prize.type === 'ncr') { state.balance += prize.value; state.totalEarned += prize.value; state.rankCache = null; addXP(15); showToast(`🎰 ${prize.label} выиграно!`); if (prize.value >= 5000) unlockAchievement('spin_winner'); }
    else if (prize.type === 'spin') { state.extraSpins += prize.value; showToast(`🎰 +${prize.value} доп. спин!`); }
    saveState(); updateBalanceDisplays(); renderDaily();
  }, 2500);
}
function buyExtraSpin() {
  if (state.balance < 2000) { showToast('❌ Недостаточно NCR!'); return; }
  state.balance -= 2000; state.extraSpins++; state.rankCache = null; saveState();
  showToast('🎰 +1 Спин!'); updateBalanceDisplays(); renderDaily();
}

// ─── MetaMask Wallet ─────────────────────────────────────────
async function connectMetaMask() {
  if (typeof window.ethereum !== 'undefined') {
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      if (accounts.length > 0) {
        state.walletAddress = accounts[0];
        state.walletConnected = true;
        const chainId = await window.ethereum.request({ method: 'eth_chainId' });
        state.walletNetwork = chainId;
        if (!state.walletBonusClaimed) {
          state.walletBonusClaimed = true; state.balance += 2000; state.totalEarned += 2000;
          showToast('🎉 +2,000 NCR за привязку кошелька!');
          unlockAchievement('wallet_hero');
          if (!state.completedTasks.includes('connect_wallet')) state.completedTasks.push('connect_wallet');
        }
        saveState(); renderWallet(); updateHomeStats();
      }
    } catch (e) { showToast('❌ Подключение отменено'); }
  } else {
    showToast('🦊 MetaMask не найден!');
    window.open('https://metamask.io/download/', '_blank');
  }
}

function connectDemoWallet() {
  const addr = '0x' + Array.from({ length: 40 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  state.walletAddress = addr; state.walletConnected = true; state.walletNetwork = '0x1';
  if (!state.walletBonusClaimed) {
    state.walletBonusClaimed = true; state.balance += 2000; state.totalEarned += 2000;
    showToast('🎉 +2,000 NCR за привязку кошелька!');
    unlockAchievement('wallet_hero');
    if (!state.completedTasks.includes('connect_wallet')) state.completedTasks.push('connect_wallet');
  }
  saveState(); renderWallet(); updateHomeStats();
}

function disconnectWallet() {
  state.walletAddress = null; state.walletConnected = false; state.walletNetwork = null;
  saveState(); renderWallet(); showToast('Кошелёк отключён');
}

function shortenAddr(a) { return a ? a.slice(0, 6) + '...' + a.slice(-4) : ''; }
function getNetworkName(chainId) {
  if (chainId === '0x1') return { name: 'Ethereum', cls: 'eth' };
  if (chainId === '0x38') return { name: 'BSC', cls: 'bsc' };
  return { name: 'Network', cls: 'other' };
}

function renderWallet() {
  const c = document.getElementById('walletContent');
  if (state.walletConnected && state.walletAddress) {
    const net = getNetworkName(state.walletNetwork);
    c.innerHTML = `
      <div class="wallet-connected-card">
        <div class="wallet-status"><div class="wallet-status-left"><div class="wallet-status-dot"></div><span class="wallet-status-text">CONNECTED</span></div>
          <button class="wallet-disconnect-btn" onclick="disconnectWallet()">Disconnect</button></div>
        <div class="wallet-address-row"><div class="wallet-address-icon">🦊</div>
          <div class="wallet-address-info"><div class="wallet-address-label">Адрес кошелька</div><div class="wallet-address-value">${shortenAddr(state.walletAddress)}</div></div>
          <span class="wallet-network-badge ${net.cls}">${net.name}</span></div>
      </div>
      <div class="wallet-balances">
        <div class="wallet-balance-card ncr"><div class="wallet-balance-icon">◈</div><div class="wallet-balance-value">${formatNumber(state.balance)}</div><div class="wallet-balance-label">NCR Токены</div></div>
        <div class="wallet-balance-card usdt"><div class="wallet-balance-icon">💵</div><div class="wallet-balance-value">${state.usdt.toFixed(2)}</div><div class="wallet-balance-label">USDT</div></div>
      </div>
      <div class="wallet-section-title">💱 Обмен NCR → USDT</div>
      <div id="walletUsdtExchange"></div>`;
    renderWalletUSDT();
  } else {
    c.innerHTML = `
      <div class="wallet-connect-card">
        <div class="wallet-fox-icon">🦊</div>
        <div class="wallet-connect-title">Connect MetaMask</div>
        <div class="wallet-connect-desc">Connect wallet для участия в Airdrop, торговли NFT и вывода средств</div>
        <button class="metamask-btn" onclick="connectMetaMask()">🦊 Connect MetaMask</button>
        <br><button class="metamask-btn demo" onclick="connectDemoWallet()">🎮 Demo Connect</button>
        ${!state.walletBonusClaimed ? '<div class="wallet-bonus-hint">🎁 +2,000 NCR за первое подключение!</div>' : ''}
      </div>
      <div class="wallet-balances">
        <div class="wallet-balance-card ncr"><div class="wallet-balance-icon">◈</div><div class="wallet-balance-value">${formatNumber(state.balance)}</div><div class="wallet-balance-label">NCR Токены</div></div>
        <div class="wallet-balance-card usdt"><div class="wallet-balance-icon">💵</div><div class="wallet-balance-value">${state.usdt.toFixed(2)}</div><div class="wallet-balance-label">USDT</div></div>
      </div>`;
  }
}

function renderWalletUSDT() {
  const c = document.getElementById('walletUsdtExchange');
  if (!c) return;
  c.innerHTML = USDT_PACKAGES.map(pkg => {
    const can = state.balance >= pkg.ncr;
    return `<div class="usdt-package-card ${can ? '' : 'disabled-pkg'}"><div class="usdt-pkg-icon">💵</div>
      <div class="usdt-pkg-info"><div class="usdt-pkg-amount">${pkg.label}</div><div class="usdt-pkg-cost"><span class="usdt-pkg-ncr">${formatNumber(pkg.ncr)} NCR</span></div></div>
      <button class="usdt-buy-btn ${can ? '' : 'disabled'}" onclick="${can ? `confirmBuyUSDT(${pkg.usdt},${pkg.ncr})` : ''}">${can ? 'Buy' : 'Not enough NCR'}</button></div>`;
  }).join('');
}

// ─── Clan System ─────────────────────────────────────────────
let clanTab = 'members';

function renderClan() {
  const c = document.getElementById('clanContent');
  if (state.clan) {
    const members = generateClanMembers();
    c.innerHTML = `
      <div class="my-clan-header">
        <div class="my-clan-emoji">${state.clan.emoji}</div>
        <div class="my-clan-name">${state.clan.name}</div>
        <div class="my-clan-desc">${state.clan.desc}</div>
        <div class="my-clan-stats">
          <div class="my-clan-stat"><div class="my-clan-stat-value">${members.length}</div><div class="my-clan-stat-label">Members</div></div>
          <div class="my-clan-stat"><div class="my-clan-stat-value">#${Math.floor(Math.random() * 20) + 1}</div><div class="my-clan-stat-label">Rating</div></div>
          <div class="my-clan-stat"><div class="my-clan-stat-value">+${Math.min(25, members.length * 5)}%</div><div class="my-clan-stat-label">Bonus</div></div>
        </div>
      </div>
      <div class="clan-tabs">
        <button class="clan-tab ${clanTab === 'members' ? 'active' : ''}" onclick="clanTab='members';renderClan()">👥 Members</button>
        <button class="clan-tab ${clanTab === 'leaderboard' ? 'active' : ''}" onclick="clanTab='leaderboard';renderClan()">🏆 Leaderboard</button>
      </div>
      <div class="clan-members-list">${clanTab === 'members' ? renderClanMembers(members) : renderLeaderboard()}</div>
      <button class="clan-leave-btn" onclick="leaveClan()">Покинуть клан</button>`;
  } else {
    c.innerHTML = `
      <div class="clan-hero">
        <div class="clan-hero-emoji">⚔️</div>
        <div class="clan-hero-title">Создай свой клан</div>
        <div class="clan-hero-desc">Объединяйся с друзьями, соревнуйся в рейтинге кланов и получай бонусы к добыче NCR</div>
      </div>
      <div class="clan-actions">
        <button class="clan-create-btn" onclick="openCreateClanModal()">СОЗДАТЬ КЛАН<span class="cost-tag">Стоимость: 5,000 NCR</span></button>
      </div>
      <div class="clan-browse-title">Или вступи в существующий</div>
      <div class="clan-list">${MOCK_CLANS.map(cl => `
        <div class="clan-card"><div class="clan-card-emoji">${cl.emoji}</div>
          <div class="clan-card-info"><div class="clan-card-name">${cl.name}</div><div class="clan-card-meta"><span>👥 ${cl.members}</span><span>◈ ${formatNumber(cl.totalScore)}</span></div></div>
          <button class="clan-card-join" onclick="joinClan('${cl.id}')">Вступить</button></div>`).join('')}
      </div>`;
  }
}

function generateClanMembers() {
  const me = { name: tg?.initDataUnsafe?.user?.first_name || 'Вы', score: state.balance, avatar: '⭐', isMe: true };
  const mocks = [
    { name: 'Striker', score: 45200, avatar: '🎯' },
    { name: 'VortexX', score: 38100, avatar: '🌀' },
    { name: 'BladeR', score: 29400, avatar: '⚔️' },
    { name: 'CyberFox', score: 18900, avatar: '🦊' },
  ];
  return [me, ...mocks].sort((a, b) => b.score - a.score);
}

function renderClanMembers(members) {
  return members.map((m, i) => {
    const rank = i + 1, emoji = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
    return `<div class="lb-item ${rank <= 3 ? `top-${rank}` : ''} ${m.isMe ? 'equipped' : ''}">
      <div class="lb-rank ${rank <= 3 ? `r${rank}` : ''}">${emoji}</div>
      <div class="lb-avatar">${m.avatar}</div>
      <div class="lb-info"><div class="lb-name">${m.name}${m.isMe ? ' (Вы)' : ''}</div></div>
      <div class="lb-score">${formatNumber(m.score)}</div></div>`;
  }).join('');
}

function renderLeaderboard() {
  const myScore = state.balance;
  const all = [...MOCK_LEADERS, { name: tg?.initDataUnsafe?.user?.first_name || 'Вы', level: state.level, score: myScore, avatar: '⭐', isMe: true }].sort((a, b) => b.score - a.score);
  return `<div class="your-rank-card"><div class="your-rank-label">Ваша позиция</div><div class="your-rank-value">#${all.findIndex(p => p.isMe) + 1}</div><div class="your-rank-score">${formatNumber(myScore)} NCR</div></div>` +
    all.slice(0, 10).map((p, i) => {
      const r = i + 1, e = r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : r;
      return `<div class="lb-item ${r <= 3 ? `top-${r}` : ''} ${p.isMe ? 'equipped' : ''}"><div class="lb-rank ${r <= 3 ? `r${r}` : ''}">${e}</div>
        <div class="lb-avatar">${p.avatar}</div><div class="lb-info" style="flex:1"><div class="lb-name">${p.name}${p.isMe ? ' (Вы)' : ''}</div><div class="lb-level">Level ${p.level}</div></div>
        <div class="lb-score">${formatNumber(p.score)}</div></div>`;
    }).join('');
}

function openCreateClanModal() {
  document.getElementById('createClanModal').classList.add('show');
  const picker = document.getElementById('clanEmojiPicker');
  picker.innerHTML = CLAN_EMOJIS.map((e, i) => `<div class="modal-emoji-option ${i === 0 ? 'selected' : ''}" onclick="selectClanEmoji(this,'${e}')">${e}</div>`).join('');
  window._selectedClanEmoji = CLAN_EMOJIS[0];
}
function closeCreateClanModal() { document.getElementById('createClanModal').classList.remove('show'); }
function selectClanEmoji(el, emoji) {
  document.querySelectorAll('.modal-emoji-option').forEach(e => e.classList.remove('selected'));
  el.classList.add('selected'); window._selectedClanEmoji = emoji;
}

function confirmCreateClan() {
  const name = document.getElementById('clanNameInput').value.trim();
  const desc = document.getElementById('clanDescInput').value.trim();
  if (!name) { showToast('❌ Введи название клана!'); return; }
  if (state.balance < 5000) { showToast('❌ Нужно 5,000 NCR!'); return; }
  state.balance -= 5000; state.rankCache = null;
  state.clan = { id: 'my_' + Date.now(), name, emoji: window._selectedClanEmoji || '⚔️', desc: desc || 'Новый клан NeoCore' };
  if (!state.completedTasks.includes('join_clan')) state.completedTasks.push('join_clan');
  unlockAchievement('clan_member');
  saveState(); closeCreateClanModal(); renderClan(); updateBalanceDisplays(); updateHomeStats();
  showToast(`⚔️ Клан "${name}" создан!`);
}

function joinClan(id) {
  const cl = MOCK_CLANS.find(c => c.id === id);
  if (!cl) return;
  state.clan = { id: cl.id, name: cl.name, emoji: cl.emoji, desc: cl.desc };
  if (!state.completedTasks.includes('join_clan')) state.completedTasks.push('join_clan');
  unlockAchievement('clan_member');
  saveState(); renderClan(); updateHomeStats();
  showToast(`⚔️ Вы вступили в "${cl.name}"!`);
}

function leaveClan() {
  state.clan = null; saveState(); clanTab = 'members'; renderClan(); updateHomeStats();
  showToast('Вы покинули клан');
}

// ─── Friends / Referral System ───────────────────────────────
function renderFriends() {
  const userId = tg?.initDataUnsafe?.user?.id || 'DEMO';
  const refLink = `https://t.me/neocorebot?start=ref_${userId}`;
  const refs = state.referrals.length > 0 ? state.referrals : MOCK_REFERRALS;
  const refCount = refs.length;
  const totalEarned = refs.reduce((s, r) => s + r.earned, 0);

  const c = document.getElementById('friendsContent');
  c.innerHTML = `
    <div class="ref-card">
      <div class="ref-emoji">🤝</div>
      <div class="ref-title">Приглашай friends</div>
      <div class="ref-desc">Получай <strong>+500 NCR</strong> за каждого friend и <strong>10%</strong> от их заработка!</div>
      <div class="ref-link-box"><div class="ref-link-text">${refLink}</div>
        <button class="ref-copy-btn" onclick="copyRefLink()">Копировать</button></div>
      <div class="ref-buttons">
        <button class="ref-invite-btn" onclick="shareRef()">📨 ПРИГЛАСИТЬ</button>
        <button class="ref-share-btn" onclick="copyRefLink()">📋 Копировать</button>
      </div>
    </div>

    <div class="ref-stats">
      <div class="ref-stat-card"><div class="ref-stat-value">${refCount}</div><div class="ref-stat-label">Друзей</div></div>
      <div class="ref-stat-card"><div class="ref-stat-value">${formatNumber(totalEarned)}</div><div class="ref-stat-label">Заработано</div></div>
    </div>

    <div class="milestones-title">🎯 Вехи</div>
    <div class="milestones-list">${REF_MILESTONES.map(m => {
    const achieved = refCount >= m.count;
    const claimed = (state.claimedMilestones || []).includes(m.count);
    return `<div class="milestone-card ${achieved ? 'achieved' : ''}"><div class="milestone-icon">${achieved ? '✅' : '🎯'}</div>
        <div class="milestone-info"><div class="milestone-name">${m.name}</div><div class="milestone-desc">${m.desc}</div></div>
        <div class="milestone-reward">${claimed ? '✓' : achieved ? `<button class="task-verify-btn claim" onclick="claimMilestone(${m.count},${m.reward})">Забрать</button>` : '+' + formatNumber(m.reward)}</div></div>`;
  }).join('')}</div>

    <div class="friends-list-title">👥 Ваши рефералы</div>
    ${refs.length > 0 ? `<div class="friends-list">${refs.map(f => `
      <div class="friend-card"><div class="friend-avatar">${f.avatar}</div>
        <div class="friend-info"><div class="friend-name">${f.name}</div><div class="friend-meta">${f.date}</div></div>
        <div class="friend-earned">+${formatNumber(f.earned)}</div></div>`).join('')}</div>` :
      `<div class="friends-empty"><div class="friends-empty-emoji">👻</div>Пока нет рефералов.<br>Invite friends и зарабатывай вместе!</div>`}`;
}

function copyRefLink() {
  const userId = tg?.initDataUnsafe?.user?.id || 'DEMO';
  const link = `https://t.me/neocorebot?start=ref_${userId}`;
  navigator.clipboard?.writeText(link).then(() => showToast('📋 Ссылка скопирована!')).catch(() => showToast('📋 Ссылка: ' + link));
}

function shareRef() {
  const userId = tg?.initDataUnsafe?.user?.id || 'DEMO';
  const link = `https://t.me/neocorebot?start=ref_${userId}`;
  const text = '🎮 Присоединяйся к NeoCore! Играй, зарабатывай NCR токены и готовься к Airdrop! 🪂';
  if (tg?.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
  else window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`, '_blank');
}

function claimMilestone(count, reward) {
  if ((state.claimedMilestones || []).includes(count)) return;
  if (!state.claimedMilestones) state.claimedMilestones = [];
  state.claimedMilestones.push(count);
  state.balance += reward; state.totalEarned += reward; state.rankCache = null;
  saveState(); showToast(`🎯 +${formatNumber(reward)} NCR за веху!`);
  renderFriends(); updateBalanceDisplays();
}

// ─── Achievements ────────────────────────────────────────────
function unlockAchievement(id) {
  if (state.achievements.includes(id)) return;
  const ach = ACHIEVEMENTS.find(a => a.id === id); if (!ach) return;
  state.achievements.push(id); state.balance += ach.reward; state.totalEarned += ach.reward;
  saveState(); showToast(`${ach.icon} Достижение: "${ach.name}" +${formatNumber(ach.reward)} NCR!`);
}
function checkAchievements() {
  if (state.totalEarned >= 10000) unlockAchievement('ncr_10k');
  if (state.streak >= 7) unlockAchievement('streak_7');
  if (state.usdt > 0) unlockAchievement('usdt_buyer');
  if (state.ownedSkins.length > 1) unlockAchievement('buy_skin');
  if (state.walletConnected) unlockAchievement('wallet_hero');
  if (state.clan) unlockAchievement('clan_member');
}
function renderAchievements() {
  const c = document.getElementById('achievementsList'); if (!c) return;
  c.innerHTML = ACHIEVEMENTS.map(a => {
    const done = state.achievements.includes(a.id);
    return `<div class="achievement-card ${done ? 'done' : ''}"><div class="ach-icon">${a.icon}</div>
      <div class="ach-info"><div class="ach-name">${a.name}</div><div class="ach-desc">${a.desc}</div></div>
      <div class="ach-reward ${done ? 'earned' : ''}">${done ? '✓' : '+' + formatNumber(a.reward)}</div></div>`;
  }).join('');
}

// ─── Balance Display ─────────────────────────────────────────
function updateBalanceDisplays() {
  const f = formatNumber(state.balance);
  ['headerBalance', 'shopBalance', 'tasksBalance', 'totalBalance'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = f; });
}

// ─── Modal ───────────────────────────────────────────────────
function showComingSoon() { tg?.HapticFeedback?.impactOccurred('heavy'); document.getElementById('comingSoonModal').classList.add('show'); }
function closeModal() { document.getElementById('comingSoonModal').classList.remove('show'); }

// ─── Toast ───────────────────────────────────────────────────
let toastTimer;
function showToast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800); }

// ─── Particles ───────────────────────────────────────────────
function createParticles() {
  const c = document.getElementById('particles'), colors = ['#7c3aed', '#06b6d4', '#f59e0b', '#a855f7', '#22d3ee'];
  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div'); p.className = 'particle';
    p.style.left = `${Math.random() * 100}%`; p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDuration = `${Math.random() * 15 + 10}s`; p.style.animationDelay = `${Math.random() * 10}s`;
    p.style.width = p.style.height = `${Math.random() * 3 + 1}px`; c.appendChild(p);
  }
}

// ─── Format ──────────────────────────────────────────────────
function formatNumber(n) { if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M'; if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'; return Math.floor(n).toString(); }
function getToday() { return new Date().toISOString().slice(0, 10); }
function getYesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); }

// ─── Passive Earning ─────────────────────────────────────────
function startPassiveEarning() {
  setInterval(() => {
    const level = state.upgrades['passive_earn'] || 0;
    if (level > 0) { const perTick = (level * 10) / 3600; state.balance += perTick; state.totalEarned += perTick; passiveSaveTimer++; if (passiveSaveTimer >= 30) { saveState(); passiveSaveTimer = 0; } if (currentScreen === 'home') updateBalanceDisplays(); }
    const now = Date.now(), elapsed = (now - state.lastEnergyTime) / 1000;
    state.lastEnergyTime = now; state.tapEnergy = Math.min(100, state.tapEnergy + elapsed * 0.5);
  }, 1000);
}

// ─── Tap Mining ──────────────────────────────────────────────
function handleCharacterTap() {
  if (state.tapEnergy < 1) { showToast('⚡ Нет энергии!'); return; }
  resetDailyTasksIfNeeded();
  const tapLvl = state.upgrades['tap_power'] || 0;
  const earned = (1 + tapLvl * 2) * getMultiplier();
  state.balance += earned; state.totalEarned += earned;
  state.tapEnergy = Math.max(0, state.tapEnergy - 1); state.rankCache = null;
  state.dailyTapsToday = (state.dailyTapsToday || 0) + 1;
  state.dailyEarnedToday = (state.dailyEarnedToday || 0) + earned;
  tg?.HapticFeedback?.impactOccurred('light');
  spawnTapFloater(earned);
  passiveSaveTimer++; if (passiveSaveTimer >= 10) { saveState(); passiveSaveTimer = 0; }
  updateBalanceDisplays(); updateEnergyBar(); checkAchievements();
  // Auto-claim daily login task
  if (!state.completedDailyTasks.includes('daily_login')) {
    state.completedDailyTasks.push('daily_login');
    state.balance += 50; state.totalEarned += 50; saveState();
  }
}

function spawnTapFloater(amount) {
  const c = document.getElementById('characterContainer'); if (!c) return;
  const el = document.createElement('div'); el.className = 'tap-floater';
  el.textContent = `+${Math.floor(amount)} NCR`;
  el.style.left = (30 + Math.random() * 40) + '%'; el.style.top = '20%';
  c.appendChild(el); setTimeout(() => el.remove(), 900);
}

// ─── MetaMask Event Listeners ────────────────────────────────
function setupMetaMaskListeners() {
  if (window.ethereum) {
    window.ethereum.on?.('accountsChanged', (accounts) => {
      if (accounts.length === 0) disconnectWallet();
      else { state.walletAddress = accounts[0]; saveState(); if (currentScreen === 'wallet') renderWallet(); }
    });
    window.ethereum.on?.('chainChanged', (chainId) => {
      state.walletNetwork = chainId; saveState(); if (currentScreen === 'wallet') renderWallet();
    });
  }
}

// ─── Init ────────────────────────────────────────────────────
function init() {
  createParticles(); updateHomeStats(); updateBalanceDisplays();
  const today = getToday();
  const badge = document.getElementById('dailyBadge');
  if (state.lastClaimDate !== today && badge) badge.style.display = 'block';
  startPassiveEarning();
  resetDailyTasksIfNeeded();
  setupMetaMaskListeners();

  // Dev shortcut
  let hCount = 0, hTimer;
  document.addEventListener('keydown', e => {
    if (e.key === 'h' || e.key === 'H') { hCount++; clearTimeout(hTimer); hTimer = setTimeout(() => hCount = 0, 1000); if (hCount >= 5) { addDemoBalance(1000); hCount = 0; } }
  });

  document.getElementById('characterContainer').addEventListener('click', handleCharacterTap);
}

function addDemoBalance(amount) {
  state.balance += amount; state.totalEarned += amount; state.rankCache = null; addXP(10); saveState();
  updateBalanceDisplays(); showToast(`+${formatNumber(amount)} NCR`); checkAchievements();
}

// ─── Game API ────────────────────────────────────────────────
window.onGameEnd = function (meters, ncr) {
  if (ncr > 0) {
    const key = 'neocore_game_ncr_' + getToday();
    const earned = +localStorage.getItem(key) || 0, canEarn = Math.max(0, 300 - earned);
    const actual = Math.min(ncr, canEarn);
    if (actual > 0) {
      state.balance += actual; state.totalEarned += actual; state.rankCache = null;
      localStorage.setItem(key, String(earned + actual));
      addXP(Math.floor(actual / 5)); saveState(); checkAchievements();
      if (ncr > 0) unlockAchievement('first_run');
      if (meters >= 1000) unlockAchievement('run_1km');
    }
  }
};

document.addEventListener('DOMContentLoaded', init);
