import { useEffect } from 'react';

// Pauses the CSS animations of page sections that are scrolled out of view
// (they cost work on every frame even when nobody sees them). Marks each
// section with data-offscreen; the pausing itself is in index.css.
export function usePauseOffscreen() {
  useEffect(() => {
    const main = document.querySelector('main');
    if (!main) return undefined;

    const visibility = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        target.toggleAttribute('data-offscreen', !isIntersecting);
      });
    }, { rootMargin: '150px 0px' });

    // Observing an element twice does nothing, so this is safe to repeat.
    const watch = () => {
      [...main.children, ...document.querySelectorAll('footer')].forEach((el) => visibility.observe(el));
    };
    watch();
    // Some sections appear only after their data loads.
    const added = new MutationObserver(watch);
    added.observe(main, { childList: true });

    return () => {
      added.disconnect();
      visibility.disconnect();
    };
  }, []);
}
