// Die Startseite lädt entweder die 3D-Szene oder die Aufnahme derselben Kamerafahrt.
(() => {
  const stage = document.querySelector('[data-flight]');
  if (!stage) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = reduced.matches || navigator.connection?.saveData;
  if (!matchMedia('(max-width: 919px), (pointer: coarse)').matches) {
    const preload = document.querySelector('link[data-renderer]');
    if (still) {
      stage.classList.add('is-still');
      stage.dataset.phase = 'landed';
    } else if (preload) {
      const script = document.createElement('script');
      script.src = preload.href;
      script.onerror = () => {
        stage.classList.add('is-still');
        stage.dataset.phase = 'still';
      };
      document.head.appendChild(script);
    }
    // In der portablen HTML-Datei ist das Desktop-Skript eingebettet.
    return;
  }

  const hero = stage.closest('.hero');
  const copy = hero.querySelector('.hero-copy');
  const stacked = matchMedia('(max-width:600px), (max-width:919px) and (min-height:601px)');
  stage.classList.add('is-recorded');
  function measure() {
    const w = stage.clientWidth, h = stage.clientHeight;
    const end = copy.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;
    const room = Math.max(h - end, 1);
    const size = stacked.matches ? Math.min(w, room * .845) : Math.min(w * .54, h * .79);
    hero.style.setProperty('--copy-end', end + 'px');
    stage.style.setProperty('--film-w', size + 'px');
    stage.style.setProperty('--film-y', (stacked.matches ? end + room * .456 : h * .505 + 11) + 'px');
    stage.classList.toggle('inset-film', size < w - 1);
  }
  const resize = new ResizeObserver(measure);
  resize.observe(stage);
  resize.observe(copy);
  measure();

  const endFrame = new Image();
  endFrame.alt = '';
  function loadEnd() {
    if (!endFrame.src) endFrame.src = stage.dataset.last;
  }
  if (still) {
    loadEnd();
    stage.append(endFrame);
    stage.dataset.phase = 'landed';
    return;
  }

  const video = document.createElement('video');
  video.muted = video.defaultMuted = video.playsInline = true;
  video.disablePictureInPicture = video.disableRemotePlayback = true;
  video.poster = stage.dataset.first;
  video.preload = 'auto';
  stage.dataset.phase = 'world';
  stage.append(video);
  let active = false, done = false, started = false, timer;
  const visible = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    sync();
  });
  function finish() {
    if (done) return;
    done = true;
    clearTimeout(timer);
    visible.disconnect();
    document.removeEventListener('visibilitychange', sync);
    reduced.removeEventListener('change', finish);
    video.pause();
    loadEnd();
    // Das letzte Videobild bis zum scharfen Standbild beibehalten.
    endFrame.decode().then(() => {
      stage.replaceChildren(endFrame);
      video.removeAttribute('src');
      video.load();
    }).catch(() => {
      if (!video.ended) stage.replaceChildren(endFrame);
    });
    stage.dataset.phase = 'landed';
  }
  function play() {
    if (done || !active || document.hidden || !video.paused) return;
    started = true;
    clearTimeout(timer);
    video.play().catch(error => {
      if (error.name !== 'AbortError' || (active && !document.hidden && video.paused)) finish();
    });
  }
  function buffered() {
    // Der Globus bleibt sichtbar, während die ersten 650 ms der Fahrt laden.
    if (!started && video.buffered.length && video.buffered.end(0) >= .65) play();
  }
  function sync() {
    if (done) return;
    if (!active || document.hidden) {
      video.pause();
      return;
    }
    if (started) return play();
    if (!video.src) video.src = stage.dataset.movie;
    clearTimeout(timer);
    // Manche Browser laden auf Mobilfunk erst nach dem ersten play()-Aufruf.
    timer = setTimeout(play, 1100);
    buffered();
  }
  video.addEventListener('progress', buffered);
  video.addEventListener('canplaythrough', buffered);
  video.addEventListener('timeupdate', () => {
    if (done) return;
    const p = video.currentTime / video.duration;
    if (p >= .60) loadEnd();
    const phase = p >= .60 ? 'approach' : p >= .26 ? 'alps' : 'world';
    if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
  });
  video.addEventListener('ended', finish);
  video.addEventListener('error', finish);
  reduced.addEventListener('change', finish);
  document.addEventListener('visibilitychange', sync);
  visible.observe(stage);
})();
