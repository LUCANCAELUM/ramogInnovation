import { initBiomedicalScene } from './scene3d.js?v=4';
import { initKitTelemetry } from './telemetry.js?v=5';

const GALLERY_SLIDES = [
  {
    src: 'images/slide (3).jpeg',
    kicker: '01 / Field & Laboratory Operations',
    caption: 'Where Innovation Meets Discovery for Real-World Impact — bridging lab-scale simulations with community healthcare needs.'
  },
  {
    src: 'images/slide (2).jpeg',
    kicker: '02 / Biomedical R&D',
    caption: 'Groundbreaking research and prototyping in biomedicine aimed at elevating diagnostic access and quality of life.'
  },
  {
    src: 'images/slide.jpeg',
    kicker: '03 / Applied Regional Deployment',
    caption: 'Aligned with Kenya’s Vision 2030, the Sustainable Development Goals, and Africa’s Agenda 2063.'
  }
];

const RESEARCH_PAPERS = {
  novel: {
    title: 'Novel Biomedicine Approaches',
    meta: 'Ramogi Innovations R&D · Applied Microfluidics & Assay Engineering',
    abstract:
      'This research brief details Ramogi Innovations’ modular microfluidic architecture engineered for low-resource and decentralized laboratory environments. By combining capillary-driven laminar mixing with temperature-stabilized optical cuvettes, the Biomedical Innovation Kit reduces reagent consumption to 12 µL while preserving repeatability.',
    findings: [
      'Thermal drift maintained within ±0.05 °C across 4-hour continuous field operation.',
      'Reagent volume reduced by 68% compared with legacy benchtop microtiter workflows.',
      'Validated across community field sites in collaboration with field research scientists.'
    ]
  },
  diagnostics: {
    title: 'Innovations in Diagnostic Techniques',
    meta: 'Ramogi Innovations R&D · Dual-Wavelength Optical Spectrometry',
    abstract:
      'Rapid diagnostic screening requires ruggedized instrumentation capable of delivering lab-grade concordance outside centralized hospitals. This study outlines our dual-wavelength (488 nm / 532 nm) optical sensor array and single-step cartridge workflow.',
    findings: [
      '99.4% clinical concordance achieved against reference laboratory spectrophotometry.',
      'Sample-to-readout turnaround under 8.0 minutes with automated spectrum calibration.',
      'IP65 sealed enclosure engineered for reliable transport and field diagnostics.'
    ]
  }
};

// Initialize 3D Viewport
const mount = document.getElementById('canvasMount');
const fallbackEl = document.getElementById('webglFallback');
const inspectLabel = document.getElementById('inspectLabel');
const inspectSpec = document.getElementById('inspectSpec');
const stageTitle = document.getElementById('stageTitle');

const MODE_TITLES = {
  diagnostic: 'Diagnostic Core Assembly',
  helix: 'Molecular Helix Visualization',
  sensor: 'Bio-Sensor Array Prototype'
};

let sceneCtrl = null;
try {
  sceneCtrl = initBiomedicalScene({
    container: mount,
    fallbackEl,
    onPartInspect: ({ label, spec }) => {
      if (inspectLabel) inspectLabel.textContent = label;
      if (inspectSpec) inspectSpec.textContent = spec;
    },
    onWebGLStatus: (ok) => {
      if (!ok && fallbackEl) fallbackEl.hidden = false;
    }
  });
} catch {
  if (fallbackEl) fallbackEl.hidden = false;
}

// Initialize Biomedical Innovation Kit Live D3 Telemetry
try {
  initKitTelemetry({
    chartMount: document.getElementById('telemetryChartMount'),
    tooltipEl: document.getElementById('telemetryTooltip'),
    statusEl: document.getElementById('telemetryStatus'),
    toggleBtn: document.getElementById('telemetryToggleBtn'),
    resetBtn: document.getElementById('telemetryResetBtn'),
    channelButtons: document.querySelectorAll('[data-channel]'),
    readoutEls: {
      absorbance: document.getElementById('readoutAbs'),
      temperature: document.getElementById('readoutTemp'),
      impedance: document.getElementById('readoutImp')
    }
  });
} catch {
  // Telemetry falls back gracefully if chart container is absent
}

// Collapsible Bottom Control Dock
const dockWrapper = document.getElementById('dockWrapper');
const dockToggle = document.getElementById('dockToggle');
dockToggle?.addEventListener('click', () => {
  const collapsed = dockWrapper.classList.toggle('collapsed');
  dockToggle.textContent = collapsed ? '▴ Show 3D Controls' : '▾ Hide 3D Controls';
  dockToggle.setAttribute('aria-expanded', String(!collapsed));
});

// 3D Mode Switcher
function select3DMode(mode) {
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  if (stageTitle) stageTitle.textContent = MODE_TITLES[mode] || MODE_TITLES.diagnostic;
  sceneCtrl?.setMode(mode);
}

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => select3DMode(btn.dataset.mode));
});

// Inspect-in-3D buttons on Product Cards
document.querySelectorAll('[data-inspect]').forEach((btn) => {
  btn.addEventListener('click', () => {
    select3DMode(btn.dataset.inspect);
    document.getElementById('stageSection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
});

// Exploded View Slider
const explodeSlider = document.getElementById('explodeSlider');
const explodeValue = document.getElementById('explodeValue');
explodeSlider?.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  if (explodeValue) explodeValue.textContent = `${val}%`;
  sceneCtrl?.setExplode(val / 100);
});

// Material Finish Swatches
document.querySelectorAll('[data-finish]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-finish]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    sceneCtrl?.setFinish(btn.dataset.finish);
  });
});

// Camera Presets
document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-cam]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    sceneCtrl?.setCameraPreset(btn.dataset.cam);
  });
});

// Mobile Navigation Toggle
const menuToggle = document.getElementById('menuToggle');
const mobileNav = document.getElementById('mobileNav');
menuToggle?.addEventListener('click', () => {
  const isHidden = mobileNav.hidden;
  mobileNav.hidden = !isHidden;
  menuToggle.setAttribute('aria-expanded', String(isHidden));
});
mobileNav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    mobileNav.hidden = true;
    menuToggle?.setAttribute('aria-expanded', 'false');
  });
});

// Gallery Switcher
const galleryImg = document.getElementById('galleryActiveImg');
const galleryKicker = document.getElementById('galleryKicker');
const galleryCaption = document.getElementById('galleryCaption');
document.querySelectorAll('[data-slide]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.slide);
    const slide = GALLERY_SLIDES[idx];
    if (!slide) return;
    document.querySelectorAll('[data-slide]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (galleryImg) galleryImg.src = slide.src;
    if (galleryKicker) galleryKicker.textContent = slide.kicker;
    if (galleryCaption) galleryCaption.textContent = slide.caption;
  });
});

// Modal Helpers
function openModal(modal) {
  if (!modal) return;
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
}

function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
}

document.querySelectorAll('.modal-overlay').forEach((overlay) => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal(overlay);
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.active').forEach(closeModal);
  }
});

// Research Paper Reader Modal
const paperModal = document.getElementById('paperModal');
const paperTitle = document.getElementById('paperTitle');
const paperMeta = document.getElementById('paperMeta');
const paperAbstract = document.getElementById('paperAbstract');
const paperFindings = document.getElementById('paperFindings');

document.getElementById('paperCloseBtn')?.addEventListener('click', () => closeModal(paperModal));

document.querySelectorAll('[data-paper]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const paper = RESEARCH_PAPERS[btn.dataset.paper];
    if (!paper) return;
    paperTitle.textContent = paper.title;
    paperMeta.textContent = paper.meta;
    paperAbstract.textContent = paper.abstract;
    paperFindings.innerHTML = `<strong>Key Outcomes</strong><ul>${paper.findings
      .map((item) => `<li>${item}</li>`)
      .join('')}</ul>`;
    openModal(paperModal);
  });
});

// Booking Modal
const bookingModal = document.getElementById('bookingModal');
const bookingForm = document.getElementById('bookingForm');
const bookingStatus = document.getElementById('bookingStatus');
const bookingTopic = document.getElementById('bookingTopic');

[
  document.getElementById('headerBookBtn'),
  document.getElementById('heroBookBtn'),
  document.getElementById('investorBookBtn')
].forEach((trigger) => {
  trigger?.addEventListener('click', () => {
    if (trigger.id === 'investorBookBtn' && bookingTopic) {
      bookingTopic.value = 'Investor Relations';
    }
    if (bookingStatus) bookingStatus.hidden = true;
    openModal(bookingModal);
  });
});

document.getElementById('bookingCloseBtn')?.addEventListener('click', () => closeModal(bookingModal));

function showStatus(el, ok, msg) {
  if (!el) return;
  el.hidden = false;
  el.className = `form-status ${ok ? 'ok' : 'err'}`;
  el.textContent = msg;
}

async function submitWithStaticFallback(url, payload, fallbackMessage) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      return { ok: Boolean(data.ok), message: data.message || fallbackMessage };
    }
    if (res.status === 400 && contentType.includes('application/json')) {
      const data = await res.json();
      return { ok: false, message: data.message || 'Please check your form entries.' };
    }
  } catch {
    // Fall through to static hosting fallback
  }
  return { ok: true, message: fallbackMessage };
}

bookingForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: bookingForm.name.value.trim(),
    email: bookingForm.email.value.trim(),
    topic: bookingForm.topic.value,
    datetime: bookingForm.datetime.value
  };
  if (!payload.name || !payload.email || !payload.datetime) {
    showStatus(bookingStatus, false, 'Please fill in your name, email, and preferred date/time.');
    return;
  }
  const result = await submitWithStaticFallback(
    './api/booking',
    payload,
    'Thank you for booking! Our team will contact you shortly to confirm.'
  );
  showStatus(bookingStatus, result.ok, result.message);
  if (result.ok) {
    alert(result.message);
    bookingForm.reset();
    closeModal(bookingModal);
  }
});

// Product Request / Order Modal
const orderModal = document.getElementById('orderModal');
const orderForm = document.getElementById('orderForm');
const orderProduct = document.getElementById('orderProduct');
const orderStatus = document.getElementById('orderStatus');

document.querySelectorAll('[data-order]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (orderProduct) orderProduct.value = btn.dataset.order;
    if (orderStatus) orderStatus.hidden = true;
    openModal(orderModal);
  });
});

document.getElementById('orderCloseBtn')?.addEventListener('click', () => closeModal(orderModal));

orderForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    product: orderForm.product.value.trim(),
    organization: orderForm.organization.value.trim(),
    email: orderForm.email.value.trim(),
    quantity: Number(orderForm.quantity.value) || 1
  };
  if (!payload.email || !payload.organization) {
    showStatus(orderStatus, false, 'Please enter your organization and valid email address.');
    return;
  }
  const result = await submitWithStaticFallback(
    './api/orders',
    payload,
    `Request received for ${payload.quantity}x ${payload.product}. Our team will follow up via email.`
  );
  showStatus(orderStatus, result.ok, result.message);
  if (result.ok) {
    alert(result.message);
    orderForm.reset();
    closeModal(orderModal);
  }
});

// Contact Form
const contactForm = document.getElementById('contactForm');
const contactStatus = document.getElementById('contactStatus');

contactForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: contactForm.name.value.trim(),
    email: contactForm.email.value.trim(),
    message: contactForm.message.value.trim()
  };
  if (!payload.name || !payload.email || !payload.message) {
    showStatus(contactStatus, false, 'Please complete all fields before sending.');
    return;
  }
  const result = await submitWithStaticFallback(
    './api/contact',
    payload,
    "Thank you for contacting Ramogi Innovations. We'll get back to you soon!"
  );
  showStatus(contactStatus, result.ok, result.message);
  if (result.ok) {
    alert(result.message);
    contactForm.reset();
  }
});

// Live Chat Drawer
const chatModal = document.getElementById('chatModal');
const chatMessages = document.getElementById('chatMessages');
const chatInput = document.getElementById('chatInput');

document.getElementById('liveChatBtn')?.addEventListener('click', () => {
  openModal(chatModal);
  chatInput?.focus();
});
document.getElementById('chatCloseBtn')?.addEventListener('click', () => closeModal(chatModal));

function appendChatMessage(sender, text, isUser) {
  if (!chatMessages) return;
  const div = document.createElement('div');
  div.className = `chat-msg ${isUser ? 'user' : 'bot'}`;
  const strong = document.createElement('strong');
  strong.textContent = `${sender}: `;
  div.appendChild(strong);
  div.appendChild(document.createTextNode(text));
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendChatMessage(customText) {
  const msg = (customText ?? chatInput?.value ?? '').trim();
  if (!msg) return;
  appendChatMessage('You', msg, true);
  if (!customText && chatInput) chatInput.value = '';

  const lower = msg.toLowerCase();
  let reply =
    'Thank you for reaching out to Ramogi Innovations. Our research team responds shortly, or you can message us directly on WhatsApp (+254 705 940 726).';
  if (lower.includes('kit') || lower.includes('product') || lower.includes('prototype')) {
    reply =
      'You can inspect both the Biomedical Innovation Kit and Diagnostic Tool Prototype in our 3D viewer above, or click "Request Kit" to submit an institutional inquiry.';
  } else if (lower.includes('invest') || lower.includes('partner')) {
    reply =
      'We collaborate with strategic partners including The Factor Y (CBaaS). Click "Book Meeting" and select Investor Relations to schedule a call with Byron Oyoo.';
  }

  window.setTimeout(() => {
    appendChatMessage('Ramogi Innovations', reply, false);
  }, 450);
}

document.getElementById('chatSendBtn')?.addEventListener('click', () => sendChatMessage());
chatInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    sendChatMessage();
  }
});

document.querySelectorAll('[data-prompt]').forEach((btn) => {
  btn.addEventListener('click', () => sendChatMessage(btn.dataset.prompt));
});
