// main.js — Deck controller: builds slides, handles navigation + keyboard
(function () {
  const deck = document.getElementById('deck');
  const counter = document.getElementById('counter');
  let current = 0;

  // Build all slides
  const slideEls = window.SLIDES.map((s, i) => {
    const el = document.createElement('div');
    el.className = 'slide' + (i === 0 ? ' active' : '');
    el.id = `slide-${i}`;
    el.innerHTML = window.renderSlide(s);
    deck.appendChild(el);
    return el;
  });

  function goto(n) {
    slideEls[current].classList.remove('active');
    current = Math.max(0, Math.min(n, slideEls.length - 1));
    slideEls[current].classList.add('active');
    counter.textContent = `${current + 1} / ${slideEls.length}`;
  }

  document.getElementById('btn-prev').addEventListener('click', () => goto(current - 1));
  document.getElementById('btn-next').addEventListener('click', () => goto(current + 1));

  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') goto(current + 1);
    if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')                    goto(current - 1);
    if (e.key === 'Home') goto(0);
    if (e.key === 'End')  goto(slideEls.length - 1);
  });

  // Touch swipe
  let touchX = null;
  document.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; });
  document.addEventListener('touchend', e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) goto(dx < 0 ? current + 1 : current - 1);
    touchX = null;
  });

  goto(0); // init counter
})();
