// Navigation und Bilderwechsel nach Infradot
(() => {
  document.documentElement.classList.add('js');

  // infradot Header – weisse Fläche beim Scrollen, weisses Aufklapp-Panel (Desktop), Menü-Knopf (Handy)
  (() => {
    const header = document.querySelector('[data-header]');
    if (!header) return;

    // Header: Hintergrund beim Scrollen
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    // Desktop: Maus über der Navigation → Header wird weiss und klappt alle Unterpunkte auf
    const nav = header.querySelector('[data-nav]');
    const list = nav?.querySelector('.mainnav-list');
    const desktop = window.matchMedia('(min-width: 921px)');
    const canHover = window.matchMedia('(hover: hover)');
    let timer;
    const setPanel = (open, delay = 0) => {
      clearTimeout(timer);
      timer = setTimeout(() => header.classList.toggle('is-open', open), delay);
    };
    list?.addEventListener('mouseenter', () => desktop.matches && canHover.matches && setPanel(true, 60));
    header.addEventListener('mouseleave', () => setPanel(false, 140));
    header.addEventListener('focusin', (e) => desktop.matches && nav?.contains(e.target) && setPanel(true));
    header.addEventListener('focusout', (e) => !header.contains(e.relatedTarget) && setPanel(false));

    // Handy/Tablet: Menü-Knopf klappt die Navigation unter dem Header auf
    const root = document.documentElement;
    const toggle = header.querySelector('[data-menu-toggle]');
    const isMenuOpen = () => root.classList.contains('menu-open');
    const setMenu = (open) => {
      root.classList.toggle('menu-open', open);
      toggle?.setAttribute('aria-expanded', String(open));
      const label = toggle?.querySelector('.sr-only');
      if (label) label.textContent = open ? 'Menü schliessen' : 'Menü öffnen';
      document.body.style.overflow = open ? 'hidden' : '';
    };
    toggle?.addEventListener('click', () => setMenu(!isMenuOpen()));
    document.querySelectorAll('[data-menu-close]').forEach((el) => el.addEventListener('click', () => setMenu(false)));
    nav?.querySelectorAll('a').forEach((a) =>
      a.addEventListener('click', () => {
        setMenu(false);
        setPanel(false);
      })
    );
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (isMenuOpen()) {
        setMenu(false);
        toggle?.focus({ preventScroll: true });
      }
      setPanel(false);
    });
    desktop.addEventListener('change', () => {
      setMenu(false);
      setPanel(false);
    });
  })();

  // Elemente beim Scrollen einblenden (gestaffelt pro Gruppe)
  const items = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .forEach((e, i) => {
            e.target.style.setProperty('--delay', `${Math.min(i, 6) * 0.07}s`);
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          });
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    items.forEach((el) => io.observe(el));
  } else {
    items.forEach((el) => el.classList.add('is-in'));
  }

})();
/* ---------- Über-uns-Slider ----------
   Bilder fahren nach oben, der Text wechselt mit – endlos: nach dem letzten Bild kommt das erste von unten.
   Wechselt nur, solange der Abschnitt sichtbar ist.
   Die Lesedauer pro Folie steht im Attribut data-interval.
   Pause bei Tastatur-Fokus und per Knopf; Tastatur (Pfeile) und Wischen (links/rechts) auf dem Handy. */
(() => {
  document.querySelectorAll('[data-us-slider]').forEach((root) => {
    const slides = [...root.querySelectorAll('.us-slide')];
    const copies = [...root.querySelectorAll('.us-copy')];
    const dots = [...root.querySelectorAll('.us-dot')];
    const toggle = root.querySelector('.us-toggle');
    const current = root.querySelector('.us-count b');
    const live = root.querySelector('.us-copies');
    const interval = Number(root.dataset.interval) || 3500;
    const total = slides.length;
    if (total < 2) return;

    // Auf kleinen Displays lud der Browser trotz loading="lazy" sofort alle Fotos.
    const preparePhotos = () => {
      slides.forEach((slide, i) => {
        const img = slide.querySelector('img[data-src]');
        if (!img) return;
        img.fetchPriority = i ? 'low' : 'auto';
        img.srcset = img.dataset.srcset;
        img.src = img.dataset.src;
        img.removeAttribute('data-src');
        img.removeAttribute('data-srcset');
      });
    };
    if ('IntersectionObserver' in window) {
      const preload = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        preload.disconnect();
        preparePhotos();
      }, {rootMargin: '420px 0px'});
      preload.observe(root);
    } else preparePhotos();

    let index = 0;
    let timer = null;
    let startedAt = null;
    let remaining = interval;
    let visible = false;
    let held = false; // Tastatur-Fokus im Abschnitt
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let stopped = reducedMotion.matches;

    const pad = (n) => String(n + 1).padStart(2, '0');
    const running = () => visible && !held && !stopped && !document.hidden;

    function cancelTimer(preserveTime = true) {
      if (timer !== null) {
        clearTimeout(timer);
        if (preserveTime && startedAt !== null) {
          remaining = Math.max(0, remaining - (performance.now() - startedAt));
        }
      }
      timer = null;
      startedAt = null;
    }

    function schedule() {
      if (timer !== null) return;
      startedAt = performance.now();
      timer = setTimeout(() => {
        timer = null;
        startedAt = null;
        if (running()) go(index + 1);
        else sync();
      }, remaining);
    }

    // Wiederholte Sichtbarkeits-/Fokus-Ereignisse verschieben keinen laufenden Wechsel.
    function sync() {
      const run = running();
      root.classList.toggle('is-paused', !run);
      root.classList.toggle('is-stopped', stopped);
      live?.setAttribute('aria-live', run ? 'off' : 'polite');
      toggle?.setAttribute('aria-label', stopped ? 'Bildwechsel fortsetzen' : 'Bildwechsel anhalten');
      toggle?.setAttribute('aria-pressed', String(stopped));
      if (run) schedule();
      else cancelTimer();
    }

    // dir: 1 = das neue Bild kommt von unten (weiter), -1 = von oben (zurück)
    function go(to, dir = 1) {
      const next = ((to % total) + total) % total;
      cancelTimer(false);
      remaining = interval;

      if (next !== index) {
        const incoming = slides[next];
        const outgoing = slides[index];
        root.dataset.dir = dir > 0 ? 'up' : 'down';

        // Startseite setzen, bevor die Fahrt beginnt – ausser das Bild ist selbst noch unterwegs
        if (!incoming.classList.contains('is-leaving')) {
          incoming.style.setProperty('--us-enter', dir);
          void incoming.offsetHeight;
        }
        outgoing.style.setProperty('--us-exit', -dir);
        // Bei schnellem Wechsel darf nur das letzte Bild noch ausfahren.
        slides.forEach((slide, i) => {
          slide.classList.toggle('is-active', i === next);
          slide.classList.toggle('is-leaving', slide === outgoing && !reducedMotion.matches);
          slide.setAttribute('aria-hidden', String(i !== next));
        });
        copies.forEach((copy, i) => {
          copy.classList.toggle('is-leaving', i === index);
          copy.classList.toggle('is-active', i === next);
          copy.inert = i !== next;
          copy.setAttribute('aria-hidden', String(i !== next));
        });
      }
      dots.forEach((dot, i) => {
        dot.classList.toggle('is-active', i === next);
        if (i === next) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
      if (current) current.textContent = pad(next);

      index = next;
      sync();
    }

    // Hinausgefahrene Bilder wieder verstecken
    slides.forEach((slide) =>
      slide.addEventListener('transitionend', (e) => {
        if (e.target === slide && e.propertyName === 'transform') slide.classList.remove('is-leaving');
      })
    );

    dots.forEach((dot, i) => dot.addEventListener('click', () => go(i, i < index ? -1 : 1)));

    toggle?.addEventListener('click', () => {
      stopped = !stopped;
      sync();
    });

    // Ein ruhender Mauszeiger hält den Wechsel nicht an. Tastatur-Fokus pausiert weiterhin.
    root.addEventListener('focusin', (e) => {
      held = e.target.matches(':focus-visible');
      sync();
    });
    root.addEventListener('focusout', (e) => {
      if (root.contains(e.relatedTarget)) return;
      held = false;
      sync();
    });

    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') go(index - 1, -1);
      else return;
      e.preventDefault();
    });

    // Wischen nur waagrecht – senkrecht bleibt Scrollen der Seite
    let x0 = 0;
    let y0 = 0;
    root.addEventListener(
      'touchstart',
      (e) => {
        x0 = e.changedTouches[0].clientX;
        y0 = e.changedTouches[0].clientY;
      },
      { passive: true }
    );
    root.addEventListener(
      'touchend',
      (e) => {
        const dx = e.changedTouches[0].clientX - x0;
        const dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      },
      { passive: true }
    );

    document.addEventListener('visibilitychange', sync);

    // Einblenden beim ersten Hineinscrollen, Wechsel nur solange sichtbar
    if ('IntersectionObserver' in window) {
      root.classList.add('is-armed');
      new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting && entry.intersectionRatio >= 0.35;
          if (visible) root.classList.add('is-in');
          sync();
        },
        { threshold: 0.35 }
      ).observe(root);
    } else {
      visible = true;
    }
    sync();
  });
})();

document.querySelector('#anfrage')?.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const subject = 'Erdsondenbohrung in ' + data.get('ort');
  const body = [data.get('nachricht'), '', 'Standort: '+data.get('ort'), data.get('name'), data.get('email')].join('\n');
  const form = event.currentTarget;
  const recipient = form.getAttribute('action');
  form.querySelector('.mail-status').textContent =
    'Falls sich kein E-Mail-Programm öffnet, schicken Sie Ihre Anfrage direkt an ' + recipient.replace('mailto:', '') + '.';
  location.href = recipient + '?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
});

// Der Griff bewegt die Seite über die normale Scrollposition. Touch-Gesten bleiben beim Browser.
(() => {
  const bar = document.querySelector('.drill-scroll');
  if (!bar || !window.ResizeObserver) return;
  const bit = bar.querySelector('.drill-bit');
  const bore = bar.querySelector('.drill-bore');
  const rotor = bit.querySelector('.drill-rotor');
  const root = document.documentElement;
  const services = document.querySelector('.home-services .section-title');
  let range = 0, travel = 0, grab = 0, revealStart = 0, revealLength = 1;

  // 32 Ansichten je Vierteldrehung. Die Richtung folgt dem Scrollen, auch beim Ziehen.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  function inputMode() {
    bar.inert = touch.matches;
  }
  inputMode();
  touch.addEventListener('change', inputMode);
  // Die Scroll-Zeitleiste bleibt auch bei ausgelastetem Hauptthread synchron.
  const supported = typeof ScrollTimeline !== 'undefined' && CSS.supports('animation-timeline: scroll(root block)');
  let native = false, lastPercent = -1, lastPresence = -1, frame = 0;
  function setTimeline() {
    native = supported && !reduced.matches;
    bar.classList.toggle('drill-native', native);
    if (native) {
      bit.style.removeProperty('transform');
      bore.style.removeProperty('clip-path');
    }
  }
  setTimeline();
  const frames = 32;
  let lastY = scrollY, pending = 0, phase = 0, raf = 0, lastTime = 0;
  function spin(now) {
    const dt = Math.min(40, Math.max(1, now - lastTime));
    lastTime = now;
    const advance = Math.sign(pending) * Math.min(Math.abs(pending) * (1 - Math.exp(-dt/43)), .15 * dt);
    phase = (phase + advance + frames) % frames;
    pending -= advance;
    const next = Math.round(phase) % frames;
    if (next !== frame) {
      frame = next;
      rotor.style.transform = 'translateX(' + (-100 * frame / frames) + '%)';
    }
    raf = Math.abs(pending) > .1 ? requestAnimationFrame(spin) : 0;
    if (!raf) bar.classList.remove('is-cutting');
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = pending = 0;
    bar.classList.remove('is-cutting');
    lastY = scrollY;
  }
  reduced.addEventListener('change', () => { stop(); setTimeline(); position(); });
  document.addEventListener('visibilitychange', stop);

  function position() {
    if (!range) return;
    const progress = Math.max(0, Math.min(1, window.scrollY / range));
    if (!native) {
      bit.style.transform = 'translateY(' + (progress * travel) + 'px)';
      bore.style.clipPath = 'inset(0 0 ' + (100 - 100 * progress) + '%)';
    }
    // Nur die Sichtbarkeit verzögern. Der Griff bleibt stets an der echten Seitenposition.
    const presence = services ? Math.max(0, Math.min(1, (scrollY - revealStart) / revealLength)) : 1;
    if (services && presence !== lastPresence) {
      lastPresence = presence;
      bar.style.setProperty('--presence', String(presence));
    }
    const percent = Math.round(progress * 100);
    if (lastPercent !== percent) {
      lastPercent = percent;
      bar.setAttribute('aria-valuenow', String(percent));
      bar.setAttribute('aria-valuetext', percent + ' Prozent');
    }
    const delta = scrollY - lastY;
    lastY = scrollY;
    if (!presence) {
      if (raf) stop();
      return;
    }
    if (!delta || reduced.matches || document.hidden) return;
    // Bei schnellen Gesten die Drehzahl begrenzen und kurz auslaufen lassen.
    bar.classList.toggle('is-cutting', delta > 0);
    if (pending * delta < 0) pending = 0;
    pending = Math.max(-14, Math.min(14, pending + delta / 10));
    if (!raf) {
      lastTime = performance.now();
      raf = requestAnimationFrame(spin);
    }
  }
  function measure() {
    range = Math.max(0, root.scrollHeight - root.clientHeight);
    if (services) {
      const entry = services.getBoundingClientRect().top + scrollY - root.clientHeight;
      revealStart = Math.max(0, Math.min(entry, range * .12));
      revealLength = Math.max(1, Math.min(100, root.clientHeight * .12, range * .15));
    }
    bar.hidden = !range;
    travel = Math.max(0, bar.clientHeight - bit.getBoundingClientRect().height);
    bar.style.setProperty('--travel', travel + 'px');
    position();
  }
  let trackTop = 0;
  function move(event) {
    if (!travel) return;
    const top = event.clientY - trackTop - grab;
    window.scrollTo({top: range * top / travel, behavior:'instant'});
  }
  bar.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    trackTop = bar.getBoundingClientRect().top;
    const rect = bit.getBoundingClientRect();
    grab = event.clientY >= rect.top && event.clientY <= rect.bottom ? event.clientY - rect.top : rect.height / 2;
    bar.setPointerCapture(event.pointerId);
    move(event);
  });
  bar.addEventListener('pointermove', event => {
    if (bar.hasPointerCapture(event.pointerId)) move(event);
  });
  bar.addEventListener('keydown', event => {
    const step = root.clientHeight * .9;
    const target = {
      ArrowUp: scrollY - 40, ArrowDown: scrollY + 40, Home: 0, End: range,
      PageUp: scrollY - step, PageDown: scrollY + step
    }[event.key];
    if (typeof target !== 'number') return;
    event.preventDefault();
    window.scrollTo({top: target, behavior:'instant'});
  });
  root.classList.add('drill-ready');
  const observer = new ResizeObserver(measure);
  observer.observe(document.body);
  if (services) observer.observe(services);
  observer.observe(bar);
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', position, {passive:true});
  measure();
})();
