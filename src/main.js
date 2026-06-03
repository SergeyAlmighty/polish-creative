import './style.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initRouter } from './router.js';
import { Variant1Experience } from './experiences/variant1.js';
import { Variant2Experience } from './experiences/variant2.js';
import { Variant3Experience } from './experiences/variant3.js';
import { Variant4Experience } from './experiences/variant4.js';
import { Variant5Experience } from './experiences/variant5.js';
import { Variant6Experience } from './experiences/variant6.js';
import { Variant7Experience } from './experiences/variant7.js';
import { Variant8Experience } from './experiences/variant8.js';
import { Variant9Experience } from './experiences/variant9.js';
import { Variant10Experience } from './experiences/variant10.js';

gsap.registerPlugin(ScrollTrigger);

const canvas = document.getElementById('webgl');
const loader = document.getElementById('loader');
const progressFill = document.getElementById('progress-fill');

const EXPERIENCE_MAP = {
  variant1: Variant1Experience,
  variant2: Variant2Experience,
  variant3: Variant3Experience,
  variant4: Variant4Experience,
  variant5: Variant5Experience,
  variant6: Variant6Experience,
  variant7: Variant7Experience,
  variant8: Variant8Experience,
  variant9: Variant9Experience,
  variant10: Variant10Experience,
};

let activeExperience = null;
let activeVariant = null;
let rafId = null;
let scrollTriggers = [];

function hideLoader() {
  loader.classList.add('hidden');
}

function showLoaderError() {
  loader.querySelector('.loader-label').textContent = 'Failed to load model';
}

function destroyScrollUX() {
  scrollTriggers.forEach((st) => st.kill());
  scrollTriggers = [];
  ScrollTrigger.getAll().forEach((st) => st.kill());
}

function setupVariant1UX(experience) {
  destroyScrollUX();

  const panels = document.querySelectorAll('[data-ui-variant="variant1"] .scroll-panel');

  scrollTriggers.push(
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        if (progressFill) progressFill.style.width = `${self.progress * 100}%`;
        experience.setScrollProgress(self.progress);
      },
    })
  );

  panels.forEach((panel, i) => {
    scrollTriggers.push(
      gsap.from(panel.children, {
        scrollTrigger: {
          trigger: panel,
          start: 'top 85%',
          end: 'top 40%',
          scrub: 0.6,
        },
        y: 60,
        opacity: 0,
        stagger: 0.12,
        ease: 'power2.out',
      })
    );

    if (i === 1) {
      scrollTriggers.push(
        ScrollTrigger.create({
          trigger: panel,
          start: 'top center',
          end: 'bottom center',
          onEnter: () => experience.triggerBurst(),
          once: true,
        })
      );
    }
  });

  ScrollTrigger.refresh();
}

async function mountVariant(variantId) {
  if (activeVariant === variantId && activeExperience && activeExperience.isReady !== false) {
    return;
  }

  if (activeExperience) {
    activeExperience.dispose?.();
    activeExperience = null;
  }

  destroyScrollUX();

  loader.classList.remove('hidden');
  loader.querySelector('.loader-label').textContent = 'Polishing';

  document.body.dataset.variant = variantId;
  document.documentElement.style.overflowY = variantId === 'variant1' ? '' : 'hidden';

  if (progressFill) {
    progressFill.style.width = variantId === 'variant1' ? '0%' : '0%';
    progressFill.parentElement.hidden = variantId !== 'variant1';
  }

  const ExperienceClass = EXPERIENCE_MAP[variantId];
  const experience = new ExperienceClass(canvas);
  activeExperience = experience;
  activeVariant = variantId;

  try {
    await experience.ready;
    hideLoader();

    if (variantId === 'variant1') {
      setupVariant1UX(experience);
    }
  } catch (err) {
    console.error(err);
    showLoaderError();
  }
}

function loop() {
  if (activeExperience && activeExperience.isReady !== false) {
    activeExperience.update();
  }
  rafId = requestAnimationFrame(loop);
}

initRouter((variantId) => {
  mountVariant(variantId);
});

loop();

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && activeVariant === 'variant1' && activeExperience?.triggerBurst) {
    e.preventDefault();
    activeExperience.triggerBurst();
  }
});
