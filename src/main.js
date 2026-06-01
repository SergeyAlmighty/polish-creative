import './style.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Experience } from './experience.js';

gsap.registerPlugin(ScrollTrigger);

const canvas = document.getElementById('webgl');
const loader = document.getElementById('loader');
const progressFill = document.getElementById('progress-fill');
const panels = document.querySelectorAll('.scroll-panel');

const experience = new Experience(canvas);

experience.ready.then(() => {
  loader.classList.add('hidden');
  initScrollUX();
  animatePanels();
  loop();
});

experience.ready.catch((err) => {
  console.error(err);
  loader.querySelector('.loader-label').textContent = 'Failed to load model';
});

function loop() {
  experience.update();
  requestAnimationFrame(loop);
}

function initScrollUX() {
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      progressFill.style.width = `${self.progress * 100}%`;
      experience.setScrollProgress(self.progress);
    },
  });

  ScrollTrigger.refresh();
}

function animatePanels() {
  panels.forEach((panel, i) => {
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
    });

    if (i === 1) {
      ScrollTrigger.create({
        trigger: panel,
        start: 'top center',
        end: 'bottom center',
        onEnter: () => experience.triggerBurst(),
        once: true,
      });
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    experience.triggerBurst();
  }
});
