// Interface behaviour. Runs even if the 3D libraries or WebGL fail.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const $ = (id) => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* Headline: split into words, then letters. Screen readers get the whole sentence. */
  const h1 = $('headline');
  const text = h1.textContent.trim();
  let index = 0;
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  text.split(' ').forEach((word, w) => {
    if (w) visual.append(' ');
    const wordEl = document.createElement('span');
    wordEl.className = 'word';
    for (const letter of word) {
      const el = document.createElement('span');
      el.className = 'char';
      el.style.setProperty('--i', index++);
      el.textContent = letter;
      wordEl.append(el);
    }
    visual.append(wordEl);
  });
  const spoken = document.createElement('span');
  spoken.className = 'sr-only';
  spoken.textContent = text;
  h1.replaceChildren(spoken, visual);

  /* Loader */
  let target = 10, shown = 0, finished = false, previous = performance.now();
  window.setProgress = (value) => { target = Math.max(target, value); };
  const finish = () => {
    if (finished) return;
    finished = true;
    $('loader').classList.add('done');
    if (!reduced) $('flash').classList.add('go');
    setTimeout(() => h1.classList.add('show'), reduced ? 100 : 600);
    dispatchEvent(new Event('loaded'));
  };
  const tick = () => {
    if (finished) return;
    // advance by elapsed time, so slow frames cannot stall the counter
    const now = performance.now();
    shown = Math.round(Math.min(target, shown + Math.max(2, (now - previous) / 8)));
    previous = now;
    $('percent').textContent = shown + '%';
    $('bar').style.transform = `scaleX(${shown / 100})`;
    if (shown >= 100) finish(); else setTimeout(tick, 16);
  };
  tick();
  // safety net: only show the static backdrop if the scene never became ready
  setTimeout(() => { if (!finished) { if (target < 100) root.classList.add('no-webgl'); finish(); } }, 12000);

  /* Mobile menu */
  const menuBtn = $('menuBtn'), menu = $('menu');
  const setMenu = (open, restoreFocus) => {
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open);
    menuBtn.textContent = open ? 'Close' : 'Menu';
    document.body.classList.toggle('menu-open', open);
    $('main').inert = open;
    document.querySelector('.dock').inert = open;
    if (open) menu.querySelector('a').focus();
    else if (restoreFocus) menuBtn.focus();
  };
  menuBtn.addEventListener('click', () => setMenu(menu.hidden));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) setMenu(false, true); });
  matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

  /* In-page links (Lenis takes over on laptop when it loads) */
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const section = document.querySelector(link.getAttribute('href'));
    if (!section) return;
    e.preventDefault();
    if (!menu.hidden) setMenu(false);
    if (link.dataset.service) $('form').elements.service.value = link.dataset.service;
    if (link.dataset.topic) $('form').elements.message.value = `I would like to know more about ${link.dataset.topic}.`;
    if (window.lenis) window.lenis.scrollTo(section);
    else section.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    section.setAttribute('tabindex', '-1');
    section.focus({ preventScroll: true });
    history.replaceState(null, '', link.getAttribute('href'));
  });

  /* Highlight the nav link of the section in view */
  const navLinks = [...document.querySelectorAll('.nav a, .menu a')];
  const spy = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    navLinks.forEach((link) => {
      if (link.hash === '#' + entry.target.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }), { rootMargin: '-50% 0px -50% 0px' });
  document.querySelectorAll('.panel').forEach((section) => spy.observe(section));

  /* Form validation */
  /* To send real messages, paste your form service URL (Formspree or Web3Forms).
     Web3Forms also needs its public access key. Leave both empty for demo mode. */
  const FORM_ENDPOINT = '';
  const FORM_KEY = '';
  const form = $('form');
  const submit = form.querySelector('[type="submit"]');
  if (FORM_ENDPOINT) $('formNote').textContent = 'Your details are sent through a form service so we can reply.';
  const send = async () => {
    const body = new FormData(form);
    if (FORM_KEY) body.append('access_key', FORM_KEY);
    const response = await fetch(FORM_ENDPOINT, { method: 'POST', body, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Form service returned ${response.status}`);
  };
  const rules = {
    name: (v) => v.length >= 2 ? '' : 'Enter your name (at least 2 characters).',
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Enter a valid email address.',
    message: (v) => v.length >= 10 ? '' : 'Write at least 10 characters.',
  };
  const check = (field) => {
    const message = rules[field.name](field.value.trim());
    field.setAttribute('aria-invalid', Boolean(message));
    $('err-' + field.name).textContent = message;
    return !message;
  };
  form.addEventListener('input', (e) => {
    $('status').textContent = '';
    if (e.target.getAttribute('aria-invalid') === 'true') check(e.target);
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const invalid = Object.keys(rules).map((n) => form.elements[n]).filter((f) => !check(f));
    if (invalid.length) {
      $('status').textContent = 'Fix the highlighted fields.';
      invalid[0].focus();
      return;
    }
    if (FORM_ENDPOINT) {
      submit.disabled = true;
      $('status').textContent = 'Sending...';
      try {
        await send();
      } catch (error) {
        console.warn(error);
        $('status').textContent = 'Message not sent. Check your connection and try again.';
        return;
      } finally {
        submit.disabled = false;
      }
    }
    form.reset();
    Object.keys(rules).forEach((n) => form.elements[n].removeAttribute('aria-invalid'));
    $('status').textContent = FORM_ENDPOINT ? 'Message sent. Thank you.' : 'Message checked. Demo only, nothing was sent.';
  });

  /* Custom cursor and card tilt: laptop only */
  if (fine && !reduced) {
    root.classList.add('has-cursor');
    const cursor = $('cursor');
    addEventListener('pointermove', (e) => {
      cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      cursor.classList.add('on');
      cursor.classList.toggle('big', Boolean(e.target.closest('a, button, summary')));
    });
    root.addEventListener('mouseleave', () => cursor.classList.remove('on'));
    document.querySelectorAll('.card').forEach((card) => {
      if (card.querySelector('form')) return; // keep form fields steady
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 7}deg`);
        card.style.setProperty('--rx', `${(.5 - (e.clientY - r.top) / r.height) * 7}deg`);
      });
      card.addEventListener('pointerleave', () => { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); });
    });
  }

  /* Ambient sound: generated with Web Audio, off by default */
  let audio, master;
  const soundBtn = $('sound');
  soundBtn.addEventListener('click', () => {
    const on = soundBtn.getAttribute('aria-pressed') !== 'true';
    if (!audio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { soundBtn.hidden = true; return; }
      audio = new Ctx();
      master = audio.createGain();
      master.gain.value = 0;
      const filter = audio.createBiquadFilter();
      filter.frequency.value = 420;
      filter.connect(master).connect(audio.destination);
      [110, 110.7, 164.8, 220.4].forEach((hz) => {
        const osc = audio.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = hz;
        osc.connect(filter);
        osc.start();
      });
    }
    audio.resume();
    master.gain.setTargetAtTime(on ? .05 : 0, audio.currentTime, .5);
    soundBtn.setAttribute('aria-pressed', on);
    soundBtn.textContent = on ? 'Sound on' : 'Sound off';
  });
  document.addEventListener('visibilitychange', () => {
    if (!audio) return;
    if (document.hidden) audio.suspend(); else audio.resume();
  });
})();
