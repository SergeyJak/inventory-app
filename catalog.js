const state = document.getElementById('catalog-state');
const content = document.getElementById('catalog-content');
const showroom = document.getElementById('showroom');
const modelDetails = document.getElementById('model-details');
const modelExtras = document.getElementById('model-extras');
const modelSwitcher = document.getElementById('model-switcher');
const colorGallery = document.getElementById('color-gallery');
const quickChoose = document.querySelector('.quick-choose');
const detailsGrid = document.getElementById('details-grid');
const detailsExtrasGrid = document.getElementById('details-extras-grid');
const heroImage = document.getElementById('hero-image');
const anglePrev = document.getElementById('angle-prev');
const angleNext = document.getElementById('angle-next');
const contactCta = document.getElementById('contact-cta');
const topContact = document.getElementById('top-contact');
const helpLink = document.getElementById('help-link');
const overlay = document.getElementById('overlay');
const contactPanel = document.getElementById('contact-panel');
const contactClose = document.getElementById('contact-close');
const contactActions = document.getElementById('contact-actions');
const questionActions = document.getElementById('question-actions');
const assistantFab = document.getElementById('assistant-fab');
const assistantPanel = document.getElementById('assistant-panel');
const assistantClose = document.getElementById('assistant-close');
const assistantOptions = document.getElementById('assistant-options');
const assistantResult = document.getElementById('assistant-result');
const faqMessages = document.getElementById('faq-messages');
const faqQuick = document.getElementById('faq-quick');
const faqForm = document.getElementById('faq-form');
const faqInput = document.getElementById('faq-input');
const languageSwitcher = document.getElementById('language-switcher');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const CONTACT_CONFIG = {
  whatsappPhone: '37126198525',
  telegramUsername: 'alicestation',
};

const LANGUAGES = ['ru', 'lv', 'en'];
const translations = window.catalogTranslations || {};
const forcedPageLocale = LANGUAGES.includes(window.catalogPageLocale) ? window.catalogPageLocale : '';
let currentLang = resolveInitialLanguage();

function resolveInitialLanguage() {
  if (forcedPageLocale) return forcedPageLocale;
  const saved = localStorage.getItem('catalogLanguage');
  if (LANGUAGES.includes(saved)) return saved;
  const browserLang = String(navigator.language || '').slice(0, 2).toLowerCase();
  return LANGUAGES.includes(browserLang) ? browserLang : 'ru';
}

function dict(path, lang = currentLang) {
  return path.split('.').reduce((value, key) => value?.[key], translations[lang]) ??
    path.split('.').reduce((value, key) => value?.[key], translations.ru);
}

function money(value) {
  return `${Number(value || 0).toLocaleString(currentLang === 'en' ? 'en-US' : currentLang)} €`;
}

const PHOTO_MODELS = [
  {
    id: 'light2',
    aliases: ['лайт 2', 'light 2', 'light2', 'lite 2', 'lite2'],
    glow: 'rgba(65, 178, 255, .18)',
    wash: '#f2f7fb',
    photos: [
      { colorKey: 'blue', photos: ['/images/catalog/light-2/blue/01.webp'], aliases: ['голуб'], transparent: true },
      { colorKey: 'violet', photos: ['/images/catalog/light-2/violet/01.webp'], aliases: ['фиолет'], transparent: true },
      { colorKey: 'green', photos: ['/images/catalog/light-2/green/01.webp'], aliases: ['зелен', 'зелён'], transparent: true },
      { colorKey: 'pink', photos: ['/images/catalog/light-2/pink/01.webp'], aliases: ['розов'], transparent: true },
      { colorKey: 'coral', photos: ['/images/catalog/light-2/coral/01.webp'], aliases: ['корал'], transparent: true },
      { colorKey: 'black', photos: ['/images/catalog/light-2/black/01.webp'], aliases: ['черн', 'чёрн', 'графит'], transparent: true },
    ],
  },
  {
    id: 'mini3',
    aliases: ['мини 3', 'mini 3', 'mini3'],
    glow: 'rgba(120, 160, 150, .18)',
    wash: '#f3f6f4',
    photos: [
      { colorKey: 'gray', photos: ['/images/catalog/mini-3/gray/gallery-front.webp', '/images/catalog/mini-3/gray/gallery-back.webp', '/images/catalog/mini-3/gray/gallery-detail.webp'], aliases: ['сер', 'сереб'], transparent: true },
      { colorKey: 'black', photos: ['/images/catalog/1000139772-1.png'], aliases: ['черн', 'чёрн', 'black'], transparent: true },
      { colorKey: 'violet', photos: ['/images/catalog/mini-3/violet/transparent.webp'], aliases: ['фиолет', 'лилов', 'purple', 'lilac'], transparent: true },
    ],
  },
  {
    id: 'miniPro',
    aliases: ['мини 3 про', 'мини про', 'mini 3 pro', 'mini3 pro', 'mini pro', 'minipro'],
    glow: 'rgba(84, 139, 255, .16)',
    wash: '#f1f4f8',
    photos: [
      { colorKey: 'green', photos: ['/images/catalog/mini-pro/green/gallery-front.webp', '/images/catalog/mini-pro/green/gallery-back.webp', '/images/catalog/mini-pro/green/gallery-detail.webp'], aliases: ['зелен', 'зелён'], transparent: true },
      { colorKey: 'blue', photos: ['/images/catalog/mini-pro/blue/gallery-front.webp', '/images/catalog/mini-pro/blue/gallery-back.webp', '/images/catalog/mini-pro/blue/gallery-detail.webp'], aliases: ['голуб', 'син'], transparent: true },
      { colorKey: 'gray', photos: ['/images/catalog/mini-pro/gray/01.webp'], aliases: ['сер', 'сереб'], transparent: true },
      { colorKey: 'graphite', photos: ['/images/catalog/mini-pro/graphite/01.png'], aliases: ['черн', 'чёрн', 'графит'], transparent: true },
    ],
  },
  {
    id: 'midi',
    aliases: ['миди', 'midi'],
    glow: 'rgba(120, 120, 160, .16)',
    wash: '#f3f4f7',
    photos: [
      { colorKey: 'black', photos: ['/images/catalog/midi/black/01.png'], aliases: ['черн', 'чёрн', 'графит', 'black', 'graphite'] },
      { colorKey: 'gray', photos: ['/images/catalog/midi/gray/front.webp', '/images/catalog/midi/gray/back.webp', '/images/catalog/midi/gray/top.webp'], aliases: ['сер', 'сереб', 'grey'], transparent: true },
    ],
  },
  {
    id: 'street',
    aliases: ['стрит', 'street'],
    glow: 'rgba(190, 185, 130, .2)',
    wash: '#f4f1e8',
    photos: [
      { colorKey: 'gray', photos: ['/images/catalog/street/gray/01.webp'], aliases: ['сер', 'сереб'] },
      { colorKey: 'violet', photos: ['/images/catalog/street/violet/gallery-front.webp', '/images/catalog/street/violet/gallery-back.webp', '/images/catalog/street/violet/gallery-detail.webp'], aliases: ['фиолет'] },
      { colorKey: 'green', photos: ['/images/catalog/street/green/01.webp', '/images/catalog/street/green/02.webp', '/images/catalog/street/green/03.webp'], aliases: ['зелен', 'зелён', 'олив'], transparent: true },
      { colorKey: 'black', photos: ['/images/catalog/street/black/gallery-front.webp', '/images/catalog/street/black/gallery-back.webp', '/images/catalog/street/black/gallery-detail.webp'], aliases: ['черн', 'чёрн', 'графит'] },
    ],
  },
];

let models = [];
let activeModel = 0;
let activeColor = 0;
let activeAngle = 0;
let faqItems = [];
let assistantEngine = null;
let keyboardMeasureTimer = null;
let hasScrolledToHashSelection = false;
let hasAppliedInitialUrlSelection = false;
let assistantKeyboardModeTimer = null;

const FALLBACK_PRODUCTS = [
  { id: 'fallback-light2-blue', productType: 'Light 2', color: 'blue', label: 'Light 2 / blue', sellPrice: 90, inStock: true },
];
const ASSISTANT_SESSION_KEY = 'heysmartAssistantSessionId';
const VISITOR_ID_KEY = 'heysmartVisitorId';
const VISITOR_SESSION_KEY = 'heysmartVisitorSessionId';
const VISITOR_LANDING_KEY = 'heysmartVisitorLandingPage';
const VISITOR_REFERRER_KEY = 'heysmartVisitorReferrer';
let lastTrackedModelView = '';
let pageViewTracked = false;

function randomAnalyticsId(prefix) {
  const raw = window.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${raw}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

function visitorId() {
  let value = localStorage.getItem(VISITOR_ID_KEY);
  if (!value) {
    value = randomAnalyticsId('v');
    localStorage.setItem(VISITOR_ID_KEY, value);
  }
  return value;
}

function visitorSessionId() {
  let value = sessionStorage.getItem(VISITOR_SESSION_KEY);
  if (!value) {
    value = randomAnalyticsId('s');
    sessionStorage.setItem(VISITOR_SESSION_KEY, value);
  }
  return value;
}

function initialTrafficContext() {
  let landingPage = sessionStorage.getItem(VISITOR_LANDING_KEY);
  if (!landingPage) {
    const url = new URL(window.location.href);
    const allowed = new Set(['model', 'color', 'select', 'lang', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']);
    [...url.searchParams.keys()].forEach(key => {
      if (!allowed.has(key)) url.searchParams.delete(key);
    });
    landingPage = `${url.pathname}${url.search}${url.hash}`.slice(0, 500);
    sessionStorage.setItem(VISITOR_LANDING_KEY, landingPage);
  }
  let referrer = sessionStorage.getItem(VISITOR_REFERRER_KEY);
  if (referrer === null) {
    referrer = String(document.referrer || '').slice(0, 500);
    sessionStorage.setItem(VISITOR_REFERRER_KEY, referrer);
  }
  const params = new URL(window.location.href).searchParams;
  return {
    landingPage,
    referrer,
    utmSource: params.get('utm_source') || '',
    utmMedium: params.get('utm_medium') || '',
    utmCampaign: params.get('utm_campaign') || '',
    utmContent: params.get('utm_content') || '',
    utmTerm: params.get('utm_term') || '',
  };
}

function analyticsContext(extra = {}) {
  const { model, photo } = currentSelection();
  return {
    visitorId: visitorId(),
    sessionId: visitorSessionId(),
    page: safePageUrl(),
    ...initialTrafficContext(),
    locale: currentLang,
    modelId: extra.modelId ?? model?.id ?? '',
    color: extra.color ?? photo?.colorKey ?? '',
    ...extra,
  };
}

function trackVisitorEvent(eventType, extra = {}, beacon = false) {
  try {
    const payload = JSON.stringify(analyticsContext({ eventType, ...extra }));
    if (beacon && navigator.sendBeacon) {
      const ok = navigator.sendBeacon('/api/public/analytics/event', new Blob([payload], { type: 'application/json' }));
      if (ok) return;
    }
    fetch('/api/public/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: Boolean(beacon),
    }).catch(() => {});
  } catch {}
}

function isMobileViewport() {
  return window.matchMedia('(max-width: 900px)').matches;
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim();
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function assistantSessionId() {
  let value = sessionStorage.getItem(ASSISTANT_SESSION_KEY);
  if (!value) {
    value = (crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/[^a-zA-Z0-9_-]/g, '');
    sessionStorage.setItem(ASSISTANT_SESSION_KEY, value);
  }
  return value;
}

function safePageUrl() {
  const allowed = new Set(['model', 'color', 'select', 'lang']);
  const url = new URL(window.location.href);
  [...url.searchParams.keys()].forEach(key => {
    if (!allowed.has(key)) url.searchParams.delete(key);
  });
  return `${url.pathname}${url.search}${url.hash}`.slice(0, 300);
}

function setState(message) {
  state.textContent = message;
}

function currentSelection() {
  const model = models[activeModel];
  const photo = model?.photos[activeColor] || model?.photos[0];
  return { model, photo, price: photo?.price || model?.price || 0 };
}

function unavailableText() {
  return currentLang === 'en' ? 'Currently unavailable' : currentLang === 'lv' ? 'Pašlaik nav pieejams' : 'Сейчас нет в наличии';
}

function selectedStockText(photo) {
  if (models[activeModel]?.unavailable) return unavailableText();
  return photo?.product?.inStock ? dict('common.inStock') : dict('common.stockUnknown');
}

function selectModel(index, colorKey) {
  if (!Number.isInteger(index) || index < 0 || index >= models.length) return false;
  activeModel = index;
  activeColor = colorKey ? findColorIndex(models[activeModel], colorKey) : 0;
  activeAngle = 0;
  render();
  return true;
}

function selectModelById(modelId) {
  return selectModel(models.findIndex(model => model.id === modelId));
}

function modelText(model, key) {
  return dict(`models.${model.id}.${key}`);
}

function colorName(photo) {
  if (photo?.stockColorLabel) return photo.stockColorLabel;
  const key = photo?.colorKey || 'gray';
  const translated = dict(`colors.${key}`);
  if (typeof translated === 'string' && translated.trim() && translated !== 'undefined') return translated;
  const fallback = {
    blue: 'Blue', gray: 'Gray', green: 'Green', black: 'Black', white: 'White',
    pink: 'Pink', coral: 'Coral', violet: 'Violet', red: 'Red', graphite: 'Graphite', beige: 'Beige',
  };
  return fallback[key] || key;
}

function buildMessage(topicId = 'availability') {
  const { model, photo, price } = currentSelection();
  return dict('contact.message')({
    modelName: model ? modelText(model, 'title') : 'Station',
    colorName: colorName(photo),
    price: price ? money(price) : '-',
    availability: selectedStockText(photo),
  });
}

function contactUrl(channel, topicId) {
  const message = encodeURIComponent(buildMessage(topicId));
  if (channel === 'whatsapp' && CONTACT_CONFIG.whatsappPhone) {
    return `https://wa.me/${CONTACT_CONFIG.whatsappPhone}?text=${message}`;
  }
  if (channel === 'telegram' && CONTACT_CONFIG.telegramUsername) {
    return `https://t.me/${CONTACT_CONFIG.telegramUsername}`;
  }
  return '';
}

function isContactConfigured(channel) {
  return channel === 'whatsapp' ? Boolean(CONTACT_CONFIG.whatsappPhone) : Boolean(CONTACT_CONFIG.telegramUsername);
}

function setContactLinks(model) {
  contactCta.setAttribute('aria-label', `${dict('common.contact')} ${modelText(model, 'title')}`);
  topContact.setAttribute('aria-label', dict('nav.consultation'));
  contactPanel.setAttribute('aria-label', dict('contact.aria'));
  contactClose.setAttribute('aria-label', dict('common.close'));
  assistantClose.setAttribute('aria-label', dict('common.close'));
}

function matchesModel(product, model) {
  const haystack = normalize([product.productType, product.label, product.color].join(' '));
  if (model.id === 'mini3' && PHOTO_MODELS.find(item => item.id === 'miniPro').aliases.some(alias => haystack.includes(normalize(alias)))) return false;
  return model.aliases.some(alias => haystack.includes(normalize(alias)));
}

function matchesPhoto(product, photo) {
  const haystack = normalize([product.color, product.label, product.productType].join(' '));
  return [photo.colorKey, ...photo.aliases].some(alias => haystack.includes(normalize(alias)));
}

function primaryPhoto(photo) {
  return photo.photos[activeAngle] || photo.photos[0];
}

function photoAt(photo, index = 0) {
  return photo.photos[index] || photo.photos[0];
}

function detailIcon(index) {
  const icons = [
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="14" height="16" rx="4"/><path d="M9 9h6M9 15h6"/></svg>',
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="12" r="3.25"/><circle cx="16" cy="8" r="3.25"/><circle cx="16" cy="16" r="3.25"/></svg>',
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10.5V19h11v-8.5"/><path d="M10 19v-5h4v5"/></svg>',
  ];
  return icons[index % icons.length];
}

function channelIcon(channel) {
  if (channel === 'whatsapp') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.8 18.8 4.5 20l1.1-3.1A8 8 0 1 1 7.8 18.8Z"/><path d="M9.2 8.8c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.6 1.4c.1.3 0 .5-.2.7l-.4.5c.7 1.2 1.7 2.1 3 2.7l.5-.6c.2-.2.4-.3.7-.2l1.4.6c.3.1.4.3.4.6v.4c0 .4-.2.7-.6.9-.6.3-1.5.3-2.7-.1-2.5-.8-4.5-2.7-5.5-5.1-.4-1-.4-1.8 0-2.4Z"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20 5-3.2 14.2c-.1.5-.7.7-1.1.4l-4.1-3-2 1.9c-.3.3-.8.1-.9-.3l-.6-3.8L4.4 13c-.6-.2-.6-1.1.1-1.4L19 4.2c.6-.3 1.2.2 1 1Z"/><path d="m8.2 14.3 8.4-6.2"/></svg>';
}

function openOverlay(panel) {
  overlay.hidden = false;
  requestAnimationFrame(() => {
    overlay.classList.add('open');
    panel.inert = false;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
  });
}

function updateAssistantKeyboardOffset() {
  if (!isMobileViewport() || !assistantPanel.classList.contains('open') || document.activeElement !== faqInput) {
    document.body.style.setProperty('--keyboard-offset', '0px');
    document.body.style.setProperty('--assistant-visible-height', '100svh');
    return;
  }
  const viewport = window.visualViewport;
  const viewportBottom = viewport
    ? viewport.offsetTop + viewport.height
    : window.innerHeight;
  const rawOffset = Math.max(0, window.innerHeight - viewportBottom);
  const offset = Math.min(Math.round(rawOffset), Math.round(window.innerHeight * 0.62));
  document.body.style.setProperty('--keyboard-offset', `${offset}px`);
  document.body.style.setProperty('--assistant-visible-height', `${Math.round(viewport?.height || window.innerHeight)}px`);
  window.setTimeout(() => {
    faqMessages.scrollTop = faqMessages.scrollHeight;
  }, 40);
}

function setAssistantKeyboardMode(enabled) {
  window.clearTimeout(assistantKeyboardModeTimer);
  if (enabled && isMobileViewport() && assistantPanel.classList.contains('open')) {
    assistantPanel.classList.add('keyboard-mode');
    scheduleAssistantKeyboardUpdate();
    return;
  }
  assistantKeyboardModeTimer = window.setTimeout(() => {
    if (document.activeElement === faqInput) return;
    assistantPanel.classList.remove('keyboard-mode');
    if (!assistantPanel.classList.contains('has-dialog')) {
      assistantPanel.classList.remove('chat-mode');
    }
    scheduleAssistantKeyboardUpdate();
  }, 140);
}

function scheduleAssistantKeyboardUpdate() {
  window.clearTimeout(keyboardMeasureTimer);
  updateAssistantKeyboardOffset();
  requestAnimationFrame(updateAssistantKeyboardOffset);
  keyboardMeasureTimer = window.setTimeout(updateAssistantKeyboardOffset, 260);
}

function closeOverlays() {
  const assistantWasOpen = assistantPanel.classList.contains('open');
  window.clearTimeout(keyboardMeasureTimer);
  window.clearTimeout(assistantKeyboardModeTimer);
  document.body.style.setProperty('--keyboard-offset', '0px');
  document.body.style.setProperty('--assistant-visible-height', '100svh');
  overlay.classList.remove('open');
  contactPanel.classList.remove('open');
  assistantPanel.classList.remove('open');
  assistantPanel.classList.remove('keyboard-mode');
  contactPanel.inert = true;
  assistantPanel.inert = true;
  contactPanel.setAttribute('aria-hidden', 'true');
  assistantPanel.setAttribute('aria-hidden', 'true');
  window.setTimeout(() => {
    if (!contactPanel.classList.contains('open') && !assistantPanel.classList.contains('open')) {
      overlay.hidden = true;
    }
  }, 220);
  if (assistantWasOpen) assistantEngine?.reset();
}

function openContactPanel(topicId = 'availability') {
  renderContactPanel(topicId);
  openOverlay(contactPanel);
}

function renderContactPanel(topicId = 'availability') {
  const channels = [
    { id: 'whatsapp', label: 'WhatsApp' },
    { id: 'telegram', label: 'Telegram' },
  ];

  contactActions.innerHTML = channels.map(channel => {
    const url = contactUrl(channel.id, topicId);
    const disabled = !isContactConfigured(channel.id);
    return `
      <a class="channel-link ${disabled ? 'disabled' : ''}" data-channel="${channel.id}" data-topic="${topicId}" ${url ? `href="${url}" target="_blank" rel="noopener"` : 'aria-disabled="true" tabindex="-1"'}>
        <span class="channel-icon">${channelIcon(channel.id)}</span>
        <span>${channel.label}</span>
      </a>
    `;
  }).join('');

  questionActions.innerHTML = '';
}

function pickModel(preferredIds) {
  const available = models.filter(model => !model.unavailable);
  return preferredIds.map(id => available.find(model => model.id === id)).find(Boolean) || available[0] || models[0];
}

function createAssistantEngine() {
  if (!window.AssistantEngine?.createAssistantEngine) return null;
  return window.AssistantEngine.createAssistantEngine({
    models: () => models.filter(model => !model.unavailable),
    knownModels: () => PHOTO_MODELS,
    t: path => dict(path),
    tForLocale: (path, lang) => dict(path, lang),
    modelText,
    modelTextForLocale: (model, key, lang) => dict(`models.${model.id}.${key}`, lang),
    findFaq: findFaqAnswer,
    findFaqForLocale: (question, lang) => findFaqAnswer(question, lang),
    contactMethods: () => [
      CONTACT_CONFIG.whatsappPhone ? { id: 'whatsapp', label: 'WhatsApp' } : null,
      CONTACT_CONFIG.telegramUsername ? { id: 'telegram', label: 'Telegram' } : null,
      CONTACT_CONFIG.whatsappPhone ? { id: 'phone', label: `+${CONTACT_CONFIG.whatsappPhone}` } : null,
    ].filter(Boolean),
  });
}

function assistantScenarios() {
  const scenarios = dict('assistant.scenarios');
  return [
    { id: 'home', modelIds: ['miniPro', 'midi', 'mini3', 'light2'], ...scenarios.home },
    { id: 'music', modelIds: ['midi', 'miniPro', 'street', 'light2'], ...scenarios.music },
    { id: 'child', modelIds: ['light2', 'mini3'], ...scenarios.child },
    { id: 'gift', modelIds: ['light2', 'mini3'], ...scenarios.gift },
  ];
}

function renderAssistant() {
  assistantEngine = createAssistantEngine();
  assistantPanel.classList.remove('keyboard-mode', 'chat-mode', 'has-dialog');
  assistantOptions.classList.remove('is-collapsed');
  assistantOptions.innerHTML = assistantScenarios().map(item => `
    <button class="assistant-chip" type="button" data-scenario="${item.id}">${item.label}</button>
  `).join('');
  assistantResult.hidden = true;
  assistantResult.innerHTML = '';
  renderFaq();
}

function collapseAssistantPrompts() {
  assistantPanel.classList.add('chat-mode', 'has-dialog');
  assistantOptions.classList.add('is-collapsed');
  faqQuick.classList.add('is-collapsed');
  window.setTimeout(() => {
    assistantOptions.innerHTML = '';
    faqQuick.innerHTML = '';
  }, 220);
}

function scenarioPrompt(scenario) {
  return scenario.label;
}

function answerScenario(scenarioId) {
  const scenario = assistantScenarios().find(item => item.id === scenarioId) || assistantScenarios()[0];
  const model = pickModel(scenario.modelIds);
  appendFaqMessage('user', scenarioPrompt(scenario));
  appendFaqMessage('assistant', `${dict('assistant.recommend')} ${modelText(model, 'title')}. ${scenario.reason}`);
  sendAssistantAnalytics({ matched: true, faq: { id: `scenario_${scenario.id}` }, confidence: 1 });
}

function renderFaq() {
  faqQuick.classList.remove('is-collapsed');
  faqQuick.innerHTML = dict('faq.quick').map(question => `
    <button class="faq-chip" type="button" data-faq-question="${escapeHtml(question)}">${escapeHtml(question)}</button>
  `).join('');
  faqMessages.innerHTML = `<div class="faq-message assistant">${escapeHtml(dict('faq.greeting'))}</div>`;
  faqInput.value = '';
}

function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 8) return Math.max(a.length, b.length);
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 0; i < a.length; i += 1) {
    let before = previous[0];
    previous[0] = i + 1;
    for (let j = 0; j < b.length; j += 1) {
      const temp = previous[j + 1];
      previous[j + 1] = Math.min(
        previous[j + 1] + 1,
        previous[j] + 1,
        before + (a[i] === b[j] ? 0 : 1)
      );
      before = temp;
    }
  }
  return previous[b.length];
}

function scoreFaqQuestion(input, candidate) {
  const query = normalize(input);
  const text = normalize(candidate);
  if (!query || !text) return 0;
  if (query === text) return 1;
  if (text.includes(query) || query.includes(text)) return 0.92;
  const queryTokens = query.split(' ').filter(token => token.length > 1);
  const textTokens = text.split(' ').filter(token => token.length > 1);
  const tokenHits = queryTokens.filter(token => textTokens.some(item => item === token || item.includes(token) || token.includes(item))).length;
  const tokenScore = queryTokens.length ? tokenHits / queryTokens.length : 0;
  const distance = levenshtein(query, text);
  const distanceScore = 1 - Math.min(distance / Math.max(query.length, text.length, 1), 1);
  return Math.max(tokenScore * 0.82, distanceScore * 0.72);
}

function findFaqAnswer(question, lang = currentLang) {
  const matches = faqItems.map(item => {
    const questionScore = Math.max(...(item.questions || []).map(candidate => scoreFaqQuestion(question, candidate)));
    const categoryScore = scoreFaqQuestion(question, item.category) * 0.65;
    return { item, confidence: Math.max(questionScore, categoryScore) };
  }).sort((a, b) => b.confidence - a.confidence);
  const best = matches[0];
  if (!best || best.confidence < 0.46) return { matched: false, confidence: best?.confidence || 0 };
  return {
    matched: true,
    faq: best.item,
    confidence: Number(best.confidence.toFixed(2)),
    answer: best.item.answer?.[lang] || best.item.answer?.ru || '',
  };
}

function sendAssistantAnalytics(result) {
  try {
    window.gtag?.('event', 'assistant_question', {
      matched: Boolean(result.matched),
      faq_id: result.faq?.id || '',
      locale: result.locale || currentLang,
    });
  } catch {}
  trackVisitorEvent('assistant_question', {
    locale: result.locale || currentLang,
    modelId: result.modelId || '',
    color: result.colorKey || '',
    metadata: {
      matched: Boolean(result.matched),
      responseType: result.type || '',
      intent: result.intent || '',
    },
  });
}

function trackAssistantEvent(name, params = {}) {
  try {
    window.gtag?.('event', name, { locale: currentLang, ...params });
  } catch {}
  const eventType = name === 'assistant_open' || name === 'assistant_recommendation' ? name : '';
  if (eventType) {
    trackVisitorEvent(eventType, {
      modelId: params.model_id || params.modelId || '',
      color: params.color || '',
      metadata: { scenario: params.scenario || '' },
    });
  }
}

function logAssistantQuestion(question, answer, result = {}) {
  return fetch('/api/public/assistant-question', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: String(question || '').slice(0, 300),
      answer: String(answer || '').slice(0, 1200),
      locale: result.locale || currentLang,
      matched: Boolean(result.matched),
      matchedFaqId: result.faq?.id || null,
      confidence: result.confidence || 0,
      responseType: result.type || '',
      intent: result.intent || result.type || '',
      modelId: result.modelId || '',
      colorKey: result.colorKey || '',
      pageUrl: safePageUrl(),
      sessionId: assistantSessionId(),
      messageId: crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`,
      assistantAnswer: String(answer || '').slice(0, 1200),
      sessionContext: assistantEngine?.snapshot?.() || null,
    }),
  })
    .then(res => (res.ok ? res.json() : null))
    .then(data => data?.id && data?.feedbackToken ? data : null)
    .catch(() => null);
}

function appendFaqMessage(role, text) {
  faqMessages.insertAdjacentHTML('beforeend', `<div class="faq-message ${role}">${escapeHtml(text)}</div>`);
  faqMessages.scrollTop = faqMessages.scrollHeight;
  return faqMessages.lastElementChild;
}

function appendAssistantResponse(response) {
  const message = appendFaqMessage('assistant', response.text || dict('faq.fallback'));
  if (response.actions?.length) {
    message.insertAdjacentHTML('beforeend', `
      <div class="assistant-message-actions">
        ${response.actions.map(action => `
          <button class="assistant-action" type="button"
            data-action="${escapeHtml(action.id)}"
            ${action.modelId ? `data-model-id="${escapeHtml(action.modelId)}"` : ''}
            ${action.colorKey ? `data-color-key="${escapeHtml(action.colorKey)}"` : ''}
            ${action.channel ? `data-channel="${escapeHtml(action.channel)}"` : ''}
            ${action.scenarioId ? `data-scenario="${escapeHtml(action.scenarioId)}"` : ''}>
            ${escapeHtml(action.label)}
          </button>
        `).join('')}
      </div>
    `);
    faqMessages.scrollTop = faqMessages.scrollHeight;
  }
  if (response.type === 'recommendation') {
    trackAssistantEvent('assistant_recommendation', { model_id: response.modelId || '', scenario: assistantEngine?.snapshot().selectedScenario || '' });
  }
  return message;
}

function attachAssistantFeedback(message, record) {
  if (!message || !record?.id || !record?.feedbackToken) return;
  const { id: recordId, feedbackToken } = record;
  message.insertAdjacentHTML('beforeend', `
    <div class="assistant-feedback" data-question-id="${escapeHtml(recordId)}" data-feedback-token="${escapeHtml(feedbackToken)}">
      <span>${escapeHtml(dict('faq.feedbackPrompt') || 'Was this useful?')}</span>
      <button type="button" data-feedback="helpful">${escapeHtml(dict('faq.feedbackHelpful') || 'Useful')}</button>
      <button type="button" data-feedback="not_helpful">${escapeHtml(dict('faq.feedbackNotHelpful') || 'Not useful')}</button>
    </div>
  `);
  faqMessages.scrollTop = faqMessages.scrollHeight;
}

function answerFaq(question) {
  const cleanQuestion = String(question || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!cleanQuestion) return;
  collapseAssistantPrompts();
  appendFaqMessage('user', cleanQuestion);
  const response = assistantEngine?.handle(cleanQuestion);
  const result = response?.faq || findFaqAnswer(cleanQuestion);
  const assistantResponse = response || {
    type: result.matched ? 'faq' : 'fallback',
    text: result.matched ? result.answer : dict('faq.fallback'),
    faq: result,
  };
  const message = appendAssistantResponse(assistantResponse);
  const responseLocale = assistantResponse.locale || result.locale || currentLang;
  sendAssistantAnalytics({ ...result, locale: responseLocale });
  const answerText = assistantResponse.text || dict('faq.fallback');
  logAssistantQuestion(cleanQuestion, answerText, {
    ...result,
    locale: responseLocale,
    type: assistantResponse.type,
    intent: assistantResponse.intent,
    modelId: assistantResponse.modelId,
    colorKey: assistantResponse.colorKey,
  }).then(id => attachAssistantFeedback(message, id));
}

function findColorIndex(model, colorKey) {
  const index = model?.photos?.findIndex(photo => photo.colorKey === colorKey);
  return index >= 0 ? index : 0;
}

function highlightElement(node) {
  if (!node) return;
  node.classList.remove('assistant-highlight');
  void node.offsetWidth;
  node.classList.add('assistant-highlight');
  window.setTimeout(() => node.classList.remove('assistant-highlight'), 2000);
}

function showAssistantModel(modelId, colorKey) {
  const modelIndex = models.findIndex(model => model.id === modelId);
  if (!selectModel(modelIndex, colorKey)) return;
  closeOverlays();
  window.setTimeout(() => {
    showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
    highlightElement(showroom);
  }, 180);
  trackAssistantEvent('assistant_show_product', { model_id: modelId, color: colorKey || '' });
}

function showAssistantCompare() {
  closeOverlays();
  window.setTimeout(() => {
    const compareBlock = detailsGrid.querySelector('.compare-block');
    compareBlock?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    highlightElement(compareBlock);
  }, 180);
  trackAssistantEvent('assistant_compare');
}

function showAvailableModels() {
  closeOverlays();
  window.setTimeout(() => {
    showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
    highlightElement(modelSwitcher);
  }, 180);
  trackAssistantEvent('assistant_show_available');
}

function handleAssistantAction(action) {
  trackAssistantEvent('assistant_quick_action', { action: action.dataset.action || '', model_id: action.dataset.modelId || '' });
  if (action.dataset.action === 'show_product') {
    showAssistantModel(action.dataset.modelId, action.dataset.colorKey);
    return;
  }
  if (action.dataset.action === 'compare') {
    showAssistantCompare();
    return;
  }
  if (action.dataset.action === 'show_available') {
    showAvailableModels();
    return;
  }
  if (action.dataset.action === 'alternative') {
    appendAssistantResponse(assistantEngine?.nextAlternative() || { text: dict('faq.fallback') });
    return;
  }
  if (action.dataset.action === 'scenario') {
    answerFaq(action.textContent);
    trackAssistantEvent('assistant_followup', { scenario: action.dataset.scenario || '' });
    return;
  }
  if (action.dataset.action === 'contact') {
    trackAssistantEvent('assistant_contact_clicked', { channel: action.dataset.channel || '' });
    logAssistantQuestion('contact clicked', action.textContent || 'Contact', {
      matched: true,
      confidence: 1,
      type: 'contact_clicked',
      intent: 'human_handoff',
    });
    openContactPanel('question');
    return;
  }
  if (action.dataset.action === 'back') {
    appendAssistantResponse(assistantEngine?.back?.() || { text: dict('faq.greeting') });
  }
}

function showAssistantResult(scenarioId) {
  const scenario = assistantScenarios().find(item => item.id === scenarioId) || assistantScenarios()[0];
  const model = scenario.id === 'budget'
    ? models.filter(item => !item.unavailable).sort((a, b) => (a.price || 0) - (b.price || 0))[0] || models[0]
    : pickModel(scenario.modelIds);
  const modelIndex = models.findIndex(item => item.id === model.id);
  assistantResult.hidden = false;
  assistantResult.innerHTML = `
    <span class="assistant-choice">${scenario.label}</span>
    <strong>${dict('assistant.recommend')} ${modelText(model, 'title')}</strong>
    <p>${scenario.reason}</p>
    <div class="assistant-result-actions">
      <button type="button" data-show-model="${modelIndex}">${dict('common.showModel')}</button>
      <button type="button" data-scenario="compare">${dict('common.compare')}</button>
      <button type="button" data-contact-topic="choose">${dict('common.contact')}</button>
    </div>
  `;
}

function catalogModelPhotos(model, products) {
  const available = products.filter(product => product.inStock);
  const known = model.photos.map(photo => {
    const matches = available.filter(product => matchesPhoto(product, photo));
    if (!matches.length) return null;
    const minPrice = Math.min(...matches.map(product => Number(product.sellPrice)).filter(price => Number.isFinite(price) && price > 0));
    return { ...photo, price: Number.isFinite(minPrice) ? minPrice : 0, product: matches[0] };
  }).filter(Boolean);
  const unpictured = new Map();
  for (const product of available) {
    if (model.photos.some(photo => matchesPhoto(product, photo))) continue;
    const label = String(product.color || '').trim();
    const key = normalize(label).replace(/ +/g, '-');
    const price = Number(product.sellPrice);
    if (!key || !Number.isFinite(price) || price <= 0) continue;
    const colorKey = 'stock-' + key;
    if (!unpictured.has(colorKey) || price < unpictured.get(colorKey).price) {
      unpictured.set(colorKey, { colorKey, stockColorLabel: label,
        photos: ['/images/catalog/photo-unavailable.svg'], price, product });
    }
  }
  return [...known, ...unpictured.values()];
}

function buildModels(publicProducts) {
  return PHOTO_MODELS.map(model => {
    const products = publicProducts.filter(product => matchesModel(product, model));
    if (!products.length && model.id === window.catalogInitialData?.route?.modelId) {
      const colorKey = window.catalogInitialData.initial?.color?.key;
      return { ...model, photos: [{ ...(model.photos.find(photo => photo.colorKey === colorKey) || model.photos[0]), price: 0 }], price: 0, products: [], unavailable: true };
    }
    if (!products.length) return null;

    const photos = catalogModelPhotos(model, products);

    if (!photos.length) return null;

    const minPrice = Math.min(...photos.map(photo => photo.price).filter(Boolean));
    return {
      ...model,
      photos,
      price: minPrice || photos[0].price || 0,
      products,
    };
  }).filter(Boolean);
}

function renderHeroPhoto(photo, model) {
  const src = primaryPhoto(photo);
  const applyImage = () => {
    heroImage.src = src;
    heroImage.alt = `${modelText(model, 'title')}, ${colorName(photo)}`;
    heroImage.decoding = 'async';
  };

  if (prefersReducedMotion.matches || !heroImage.src || heroImage.getAttribute('src') === src) {
    applyImage();
    return;
  }

  heroImage.classList.add('is-switching');
  window.setTimeout(() => {
    applyImage();
    heroImage.classList.remove('is-switching');
    heroImage.classList.add('is-entering');
    window.setTimeout(() => heroImage.classList.remove('is-entering'), 240);
  }, 130);
}

function setAngleControls(photo) {
  const hasAngles = (photo?.photos?.length || 0) > 1;
  anglePrev.hidden = !hasAngles;
  angleNext.hidden = !hasAngles;
  heroImage.classList.toggle('has-angles', hasAngles);
}

function setActiveAngle(nextAngle) {
  const { model, photo } = currentSelection();
  if (!model || !photo || photo.photos.length < 2) return;
  activeAngle = (nextAngle + photo.photos.length) % photo.photos.length;
  renderHeroPhoto(photo, model);
}

function applyStaticTranslations() {
  document.documentElement.lang = currentLang;
  if (!window.catalogInitialData?.route) document.title = dict('meta.title');
  document.querySelectorAll('[data-i18n]').forEach(node => {
    const text = dict(node.dataset.i18n);
    if (text != null) node.textContent = text;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(node => {
    node.setAttribute('placeholder', dict(node.dataset.i18nPlaceholder));
  });
  assistantPanel.setAttribute('aria-label', dict('assistant.kicker'));
  modelSwitcher.setAttribute('aria-label', dict('common.models'));
  colorGallery.setAttribute('aria-label', dict('common.colors'));
  detailsGrid.setAttribute('aria-label', dict('common.aboutModel'));
  languageSwitcher.setAttribute('aria-label', dict('nav.lang'));
  if (helpLink) helpLink.href = `/${currentLang === 'lv' ? 'lv' : forcedPageLocale || currentLang}/help`;
  const shippingGuideLink = document.getElementById('shipping-guide-link');
  if (shippingGuideLink) shippingGuideLink.href = currentLang === 'ru'
    ? '/ru/help/dostavka-yandex-stancii-po-evrope' : '/en/help/yandex-station-delivery-europe';
}

function renderLanguageSwitcher() {
  if (forcedPageLocale) {
    languageSwitcher.innerHTML = ['ru', 'en'].map(lang => lang === currentLang
      ? `<span class="lang-btn active" aria-current="true">${lang.toUpperCase()}</span>`
      : `<a class="lang-btn" href="${catalogLocaleHref(lang)}" hreflang="${lang}" lang="${lang}">${lang.toUpperCase()}</a>`
    ).join('') + `<button class="lang-btn ${currentLang === 'lv' ? 'active' : ''}" type="button" data-lang="lv" aria-pressed="${currentLang === 'lv'}">LV</button>`;
    return;
  }
  languageSwitcher.innerHTML = LANGUAGES.map(lang => `
    <button class="lang-btn ${lang === currentLang ? 'active' : ''}" type="button" data-lang="${lang}" aria-pressed="${lang === currentLang}">
      ${lang.toUpperCase()}
    </button>
  `).join('');
}

function catalogLocaleHref(locale) {
  const route = window.catalogInitialData?.route;
  if (route) return `/${locale}/${route.slug}`;
  const { model, photo } = currentSelection();
  if (!model?.id || !photo?.colorKey) return `/${locale}`;
  return `/${locale}#model=${encodeURIComponent(model.id)}&color=${encodeURIComponent(photo.colorKey)}`;
}

let quickProducts = window.catalogInitialData?.productsVerified === false ? null
  : Array.isArray(window.catalogInitialData?.products) ? window.catalogInitialData.products : null;

let purchaseStripPrice = Infinity;

function syncPurchaseStrip(products) {
  purchaseStripPrice = Math.min(...(products || [])
    .filter(product => product.inStock && PHOTO_MODELS.some(model =>
      matchesModel(product, model) && catalogModelPhotos(model, [product]).length))
    .map(product => Number(product.sellPrice))
    .filter(value => Number.isFinite(value) && value > 0));
  renderPurchaseStrip();
}

function renderPurchaseStrip() {
  const strip = document.getElementById('catalog-purchase-strip');
  if (!strip) return;
  const verified = !window.catalogInitialData?.route && Number.isFinite(purchaseStripPrice);
  const prefix = document.getElementById('catalog-purchase-prefix') || strip.querySelector('[data-i18n="purchaseStrip.from"]');
  if (prefix) prefix.textContent = verified ? (dict('purchaseStrip.from') || '') : '';
  document.getElementById('catalog-purchase-price').textContent = verified ? money(purchaseStripPrice) : '';
  strip.hidden = !verified;
}

function syncQuickChooseCards() {
  quickChoose?.querySelectorAll('[data-quick-model]').forEach(card => {
    const isActive = models[activeModel]?.id === card.dataset.quickModel;
    card.classList.toggle('active', isActive);
    card.setAttribute('aria-pressed', String(isActive));
    const model = PHOTO_MODELS.find(item => item.id === card.dataset.quickModel);
    const available = (quickProducts || []).filter(product => product.inStock && matchesModel(product, model));
    if (model.id === 'midi') {
      const first = catalogModelPhotos(model, available)[0];
      const link = card.querySelector('h3 a');
      const image = card.querySelector('.quick-product');
      if (first && link) {
        const catalogPath = link.getAttribute('href').split('#', 1)[0];
        link.setAttribute('href', `${catalogPath}#model=midi&color=${encodeURIComponent(first.colorKey)}`);
      }
      if (first && image) image.setAttribute('src', photoAt(first));
    }
    const prices = available.map(product => Number(product.sellPrice)).filter(price => Number.isFinite(price) && price > 0);
    const varied = new Set(prices).size > 1 || prices.length < available.length;
    const prefix = currentLang === 'en' ? 'From ' : currentLang === 'lv' ? 'No ' : 'от ';
    const price = prices.length ? `${varied ? prefix : ''}${money(Math.min(...prices))}` : '';
    const status = quickProducts === null ? 'unknown' : available.length ? 'available' : 'unavailable';
    const stock = status === 'unknown' ? dict('common.stockUnknown') : available.length ? dict('common.inStock') : unavailableText();
    let offer = card.querySelector('.quick-offer');
    if (!offer) {
      offer = document.createElement('div');
      offer.className = 'quick-offer';
      card.querySelector('h3').after(offer);
    }
    offer.dataset.status = status;
    offer.innerHTML = `<span class="quick-price"${price ? '' : ' hidden'}>${escapeHtml(price)}</span><span class="quick-stock">${escapeHtml(stock)}</span>`;
  });
}

function render() {
  const model = models[activeModel];
  const photo = model.photos[activeColor] || model.photos[0];
  const price = photo.price || model.price || 0;

  showroom.style.setProperty('--glow', model.glow);
  showroom.style.setProperty('--wash', model.wash);
  const title = document.getElementById('model-title');
  title.textContent = modelText(model, 'title');
  title.dataset.fullTitle = modelText(model, 'title');
  title.classList.toggle('split-title', currentLang !== 'ru');
  document.getElementById('model-line').textContent = modelText(model, 'line');
  document.getElementById('model-price').textContent = model.unavailable ? '' : money(price);
  document.getElementById('model-stock').textContent = model.unavailable ? unavailableText() : (window.catalogInitialData?.route ? selectedStockText(photo) : '');
  document.getElementById('model-stock').hidden = !window.catalogInitialData?.route;
  document.getElementById('details-title').textContent = modelText(model, 'title');
  document.getElementById('details-summary').textContent = modelText(model, 'description');
  renderHeroPhoto(photo, model);
  setAngleControls(photo);
  setContactLinks(model);
  syncQuickChooseCards();
  renderLanguageSwitcher();

  modelSwitcher.innerHTML = models.map((item, index) => `
    <button class="model-btn ${index === activeModel ? 'active' : ''}" data-model="${index}" type="button" aria-pressed="${index === activeModel}">
      ${modelText(item, 'short')}
    </button>
  `).join('');

  colorGallery.innerHTML = model.photos.map((photoItem, index) => `
    <button class="thumb ${index === activeColor ? 'active' : ''}" data-color="${index}" type="button" aria-pressed="${index === activeColor}">
      <img src="${photoAt(photoItem, 0)}" alt="" width="76" height="86" loading="lazy" decoding="async" />
      <span><strong>${escapeHtml(colorName(photoItem))}</strong><span>${model.unavailable ? unavailableText() : dict('common.inStock')}</span></span>
    </button>
  `).join('');

  const sections = modelText(model, 'sections') || [];
  const sectionsHtml = sections.length ? `
    <div class="model-story">
      ${sections.map(section => `
        <article class="story-item">
          <h3>${section[0]}</h3>
          <p>${section[1]}</p>
        </article>
      `).join('')}
    </div>
  ` : '';

  detailsGrid.innerHTML = `
    ${sectionsHtml}
    <div class="detail-list">
      ${modelText(model, 'details').slice(0, 3).map((detail, index) => `
    <div class="detail-item"><span class="detail-icon">${detailIcon(index)}</span><span>${detail}</span></div>
      `).join('')}
    </div>
  `;

  detailsExtrasGrid.innerHTML = `
    <div class="compare-block" aria-label="${dict('sections.choose.title')}">
      <div class="compare-head">
        <h3>${dict('sections.choose.title')}</h3>
        <p>${dict('sections.choose.text')}</p>
      </div>
      <div class="compare-list">
        ${models.map((item, index) => `
          <button class="compare-card ${index === activeModel ? 'active' : ''}" type="button" data-compare-model="${index}" aria-pressed="${index === activeModel}">
            <span class="compare-badge">${modelText(item, 'badge') || dict('common.model')}</span>
            <strong>${modelText(item, 'short')}</strong>
            ${(modelText(item, 'compare') || []).map(text => `<span>${text}</span>`).join('')}
            <em>${item.unavailable ? unavailableText() : money(item.price)}</em>
          </button>
        `).join('')}
      </div>
    </div>
    <div class="trust-block" aria-label="${dict('sections.trust.title')}">
      <div class="compare-head">
        <h3>${dict('sections.trust.title')}</h3>
      </div>
      <div class="trust-list">
        ${dict('sections.trust.items').map(item => `<div><strong>${item[0]}</strong><span>${item[1]}</span></div>`).join('')}
      </div>
    </div>
    <div class="final-cta" aria-label="${dict('sections.final.title')}">
      <div>
        <h3>${dict('sections.final.title')}</h3>
        <p>${dict('sections.final.text')}</p>
      </div>
      <div class="final-actions">
        <a href="${contactUrl('whatsapp', 'question')}" target="_blank" rel="noopener" aria-label="WhatsApp">WhatsApp</a>
        <a href="${contactUrl('telegram', 'question')}" target="_blank" rel="noopener" aria-label="Telegram">Telegram</a>
      </div>
    </div>
  `;

  const modelViewKey = `${model.id}:${photo.colorKey || ''}`;
  if (lastTrackedModelView !== modelViewKey) {
    lastTrackedModelView = modelViewKey;
    trackVisitorEvent('model_view', { modelId: model.id, color: photo.colorKey || '' });
    if (!pageViewTracked) {
      pageViewTracked = true;
      trackVisitorEvent('page_view', { modelId: model.id, color: photo.colorKey || '' });
    }
  }
}

function applyUrlSelection() {
  const route = window.catalogInitialData?.route;
  if (route) {
    const index = models.findIndex(model => model.id === route.modelId);
    if (index >= 0) {
      activeModel = index;
      const color = models[index].photos.findIndex(photo => photo.colorKey === window.catalogInitialData.initial?.color?.key);
      activeColor = color >= 0 ? color : 0;
    }
    // Product pages have a fixed route, but an explicit color hash must still
    // select the requested in-stock variant (e.g. #model=mini3&color=violet).
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (hash.get('model') === route.modelId && hash.has('color')) {
      const requestedColor = String(hash.get('color') || '').toLowerCase();
      const selectedColor = models[activeModel]?.photos.findIndex(photo =>
        String(photo.colorKey || '').toLowerCase() === requestedColor
      ) ?? -1;
      if (selectedColor >= 0) activeColor = selectedColor;
    }
    activeAngle = 0;
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const [selectedModel, selectedColor] = String(params.get('select') || '').split(':');
  const modelId = params.get('model') || selectedModel;
  const rawColor = params.get('color') ?? selectedColor;
  const hasColor = rawColor !== undefined && rawColor !== '';
  const colorIndex = hasColor ? Number(rawColor) : 0;
  const modelIndex = models.findIndex(model => model.id === modelId);
  if (modelIndex >= 0 && Number.isInteger(colorIndex) && colorIndex >= 0 && colorIndex < models[modelIndex].photos.length) {
    activeModel = modelIndex;
    activeColor = colorIndex;
  }
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const hashModelId = hash.get('model');
  const hashModelIndex = models.findIndex(model => model.id === hashModelId);
  if (hashModelIndex >= 0) {
    activeModel = hashModelIndex;
    const hashColor = String(hash.get('color') || '').toLowerCase();
    const hashColorIndex = models[hashModelIndex].photos.findIndex(photo => String(photo.colorKey || '').toLowerCase() === hashColor);
    activeColor = hashColorIndex >= 0 ? hashColorIndex : 0;
    if (!hasScrolledToHashSelection) {
      hasScrolledToHashSelection = true;
      window.requestAnimationFrame(() => showroom.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }
  activeAngle = 0;
}

function openCurrentModelHash() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const id = hash.get('model');
  if (!id || (window.catalogInitialData?.route && window.catalogInitialData.route.modelId !== id)) return;
  if (selectModel(models.findIndex(model => model.id === id), hash.get('color'))) {
    showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

window.addEventListener('hashchange', openCurrentModelHash);
// Following the same model link a second time does not fire hashchange.
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href*="#model="]');
  if (link?.href === window.location.href && !link.target) {
    event.preventDefault();
    openCurrentModelHash();
  }
});

function showCatalog(nextModels) {
  const previousModelId = models[activeModel]?.id;
  const previousColorKey = models[activeModel]?.photos[activeColor]?.colorKey;
  models = nextModels;

  if (!models.length) {
    content.hidden = true;
    modelDetails.hidden = true;
    modelExtras.hidden = true;
    modelSwitcher.innerHTML = '';
    colorGallery.innerHTML = '';
    setState(dict('state.empty'));
    return false;
  }

  activeModel = 0;
  activeColor = 0;
  activeAngle = 0;
  if (!hasAppliedInitialUrlSelection) {
    hasAppliedInitialUrlSelection = true;
    applyUrlSelection();
  } else {
    const previousModelIndex = models.findIndex(model => model.id === previousModelId);
    if (previousModelIndex >= 0) {
      activeModel = previousModelIndex;
      const previousColorIndex = models[previousModelIndex].photos.findIndex(photo => photo.colorKey === previousColorKey);
      activeColor = previousColorIndex >= 0 ? previousColorIndex : 0;
    }
  }
  content.hidden = false;
  modelDetails.hidden = false;
  modelExtras.hidden = false;
  setState('');
  render();
  return true;
}

function initialProducts() {
  return Array.isArray(window.catalogInitialData?.products) ? window.catalogInitialData.products : [];
}

async function refreshCatalog() {
  try {
    const res = await fetch('/api/public/products', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    if (!Array.isArray(data.products)) throw new Error('Invalid product response');
    const products = data.products;
    window.heysmartLiveProducts = products;
    window.heysmartLiveProductsVerified = true;
    quickProducts = products;
    syncPurchaseStrip(products);
    syncQuickChooseCards();
    showCatalog(buildModels(products));
    window.dispatchEvent(new CustomEvent('heysmart:catalog-products', { detail: { products } }));
  } catch (err) {
    console.error('Catalog load error:', err);
    window.heysmartLiveProducts = null;
    window.heysmartLiveProductsVerified = false;
    syncPurchaseStrip(null);
    if (!models.length) showCatalog(buildModels(FALLBACK_PRODUCTS));
    window.dispatchEvent(new Event('heysmart:catalog-products-error'));
  }
}

function loadCatalog() {
  syncPurchaseStrip(quickProducts);
  syncQuickChooseCards();
  const bootModels = buildModels(initialProducts());
  if (bootModels.length) {
    showCatalog(bootModels);
    refreshCatalog();
    return;
  }
  refreshCatalog();
}

// Refresh live availability when a visitor returns to a tab kept in browser history.
window.addEventListener('pageshow', event => {
  if (event.persisted) refreshCatalog();
});

modelSwitcher.addEventListener('click', event => {
  const btn = event.target.closest('[data-model]');
  if (!btn) return;
  const previous = models[activeModel]?.id;
  selectModel(Number(btn.dataset.model));
  const next = models[activeModel];
  if (next?.id && next.id !== previous) trackVisitorEvent('details_open', { modelId: next.id });
});

colorGallery.addEventListener('click', event => {
  const btn = event.target.closest('[data-color]');
  if (!btn) return;
  activeColor = Number(btn.dataset.color);
  activeAngle = 0;
  render();
  const { model, photo } = currentSelection();
  trackVisitorEvent('color_change', { modelId: model?.id || '', color: photo?.colorKey || '' });
});

detailsExtrasGrid.addEventListener('click', event => {
  const btn = event.target.closest('[data-compare-model]');
  if (!btn) return;
  selectModel(Number(btn.dataset.compareModel));
  trackVisitorEvent('details_open');
  showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

quickChoose?.addEventListener('click', event => {
  if (event.target.closest('a')) return;
  const card = event.target.closest('[data-quick-model]');
  if (!card) return;
  if (selectModelById(card.dataset.quickModel)) {
    showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

quickChoose?.addEventListener('keydown', event => {
  if (event.target.closest('a')) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('[data-quick-model]');
  if (!card) return;
  event.preventDefault();
  if (selectModelById(card.dataset.quickModel)) {
    showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

contactCta.addEventListener('click', () => openContactPanel('availability'));
document.getElementById('local-order-contact')?.addEventListener('click', () => openContactPanel('availability'));
heroImage.addEventListener('click', () => setActiveAngle(activeAngle + 1));
anglePrev.addEventListener('click', event => {
  event.stopPropagation();
  setActiveAngle(activeAngle - 1);
});
angleNext.addEventListener('click', event => {
  event.stopPropagation();
  setActiveAngle(activeAngle + 1);
});
topContact.addEventListener('click', () => openContactPanel('question'));
contactClose.addEventListener('click', closeOverlays);
assistantClose.addEventListener('click', closeOverlays);
overlay.addEventListener('click', closeOverlays);

questionActions.addEventListener('click', event => {
  const btn = event.target.closest('[data-topic]');
  if (!btn) return;
  renderContactPanel(btn.dataset.topic);
});

contactActions.addEventListener('click', event => {
  const link = event.target.closest('[data-channel]');
  if (!link) return;
  const channel = link.dataset.channel || '';
  trackVisitorEvent('contact_click', { metadata: { channel, topic: link.dataset.topic || '' } }, true);
  if (channel === 'whatsapp') trackVisitorEvent('whatsapp_click', {}, true);
  if (channel === 'telegram') {
    trackVisitorEvent('telegram_click', {}, true);
    if (CONTACT_CONFIG.telegramUsername) navigator.clipboard?.writeText(buildMessage(link.dataset.topic)).catch(() => {});
  }
});

assistantFab.addEventListener('click', () => {
  renderAssistant();
  openOverlay(assistantPanel);
  trackAssistantEvent('assistant_open');
  if (!isMobileViewport()) {
    window.setTimeout(() => {
      faqInput.focus({ preventScroll: true });
      scheduleAssistantKeyboardUpdate();
    }, 120);
  }
});

assistantOptions.addEventListener('click', event => {
  const btn = event.target.closest('[data-scenario]');
  if (!btn) return;
  answerFaq(btn.textContent);
});

faqMessages.addEventListener('click', event => {
  const feedbackBtn = event.target.closest('[data-feedback]');
  if (feedbackBtn) {
    const box = feedbackBtn.closest('[data-question-id]');
    const id = box?.dataset.questionId;
    const feedback = feedbackBtn.dataset.feedback;
    const feedbackToken = box?.dataset.feedbackToken;
    if (!id || !feedback || !feedbackToken) return;
    box.querySelectorAll('button').forEach(btn => { btn.disabled = true; });
    fetch(`/api/public/assistant-question/${encodeURIComponent(id)}/feedback`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feedback, feedbackToken }),
    }).then(res => {
      if (res.status === 403 || res.status === 404) {
        box.setAttribute('role', 'status');
        box.querySelector('span').textContent = dict('faq.feedbackReload') ||
          'Refresh the page and ask again to leave feedback.';
        return;
      }
      if (!res.ok) throw new Error('feedback failed');
      box.classList.add('is-sent');
      box.querySelector('span').textContent = dict('faq.feedbackThanks') || 'Thanks';
    }).catch(() => {
      box.querySelectorAll('button').forEach(btn => { btn.disabled = false; });
    });
    return;
  }
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  handleAssistantAction(btn);
});

assistantResult.addEventListener('click', event => {
  const modelBtn = event.target.closest('[data-show-model]');
  const scenarioBtn = event.target.closest('[data-scenario]');
  const contactBtn = event.target.closest('[data-contact-topic]');

  if (modelBtn) {
    selectModel(Number(modelBtn.dataset.showModel));
    closeOverlays();
    showroom.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (scenarioBtn) {
    showAssistantResult(scenarioBtn.dataset.scenario);
  }

  if (contactBtn) {
    closeOverlays();
    window.setTimeout(() => openContactPanel(contactBtn.dataset.contactTopic), 180);
  }
});

languageSwitcher.addEventListener('click', event => {
  if (event.target.closest('a[href]')) return;
  const btn = event.target.closest('[data-lang]');
  if (!btn) return;
  if (forcedPageLocale && btn.dataset.lang !== 'lv') return;
  const previousLang = currentLang;
  currentLang = btn.dataset.lang;
  localStorage.setItem('catalogLanguage', currentLang);
  applyStaticTranslations();
  renderPurchaseStrip();
  renderLanguageSwitcher();
  if (models.length) render();
  if (contactPanel.classList.contains('open')) renderContactPanel('question');
  if (assistantPanel.classList.contains('open')) renderAssistant();
  if (previousLang !== currentLang) trackVisitorEvent('language_change', { metadata: { from: previousLang } });
});

faqQuick.addEventListener('click', event => {
  const btn = event.target.closest('[data-faq-question]');
  if (!btn) return;
  answerFaq(btn.dataset.faqQuestion);
});

faqForm.addEventListener('submit', event => {
  event.preventDefault();
  answerFaq(faqInput.value);
  faqInput.value = '';
  scheduleAssistantKeyboardUpdate();
});

faqInput.addEventListener('focus', () => setAssistantKeyboardMode(true));
faqInput.addEventListener('blur', () => {
  setAssistantKeyboardMode(false);
});

window.visualViewport?.addEventListener('resize', scheduleAssistantKeyboardUpdate);
window.visualViewport?.addEventListener('scroll', scheduleAssistantKeyboardUpdate);
window.addEventListener('resize', scheduleAssistantKeyboardUpdate);
window.addEventListener('orientationchange', scheduleAssistantKeyboardUpdate);

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeOverlays();
});

showroom.addEventListener('pointermove', event => {
  if (prefersReducedMotion.matches || window.matchMedia('(max-width: 900px)').matches) return;
  const rect = showroom.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width - 0.5) * 8;
  const y = ((event.clientY - rect.top) / rect.height - 0.5) * 6;
  heroImage.style.setProperty('--parallax-x', `${x}px`);
  heroImage.style.setProperty('--parallax-y', `${y}px`);
});

showroom.addEventListener('pointerleave', () => {
  heroImage.style.setProperty('--parallax-x', '0px');
  heroImage.style.setProperty('--parallax-y', '0px');
});

applyStaticTranslations();
renderLanguageSwitcher();
loadCatalog();
fetch('/faq.json')
  .then(res => (res.ok ? res.json() : []))
  .then(data => { faqItems = Array.isArray(data) ? data : []; })
  .catch(() => { faqItems = []; });

