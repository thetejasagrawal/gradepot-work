// Unified Lenis + GSAP ScrollTrigger choreography across all pages.
// Respects prefers-reduced-motion cleanly (zero spatial animations when reduced).

import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)

export const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches

export function initSmoothScroll({ chapters = [] } = {}) {
  let lenis = null

  if (!prefersReduced) {
    lenis = new Lenis({
      lerp: 0.1,
      smoothWheel: true,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    })

    lenis.on('scroll', ScrollTrigger.update)

    gsap.ticker.add((time) => {
      lenis.raf(time * 1000)
    })
    gsap.ticker.lagSmoothing(0)

    // Smooth compositor-only staggered reveals for [data-reveal] elements
    gsap.utils.toArray('[data-reveal]').forEach((el) => {
      const delay = Number(el.dataset.delay || 0)
      gsap.fromTo(
        el,
        { opacity: 0, y: 28 },
        {
          opacity: 1,
          y: 0,
          duration: 0.85,
          delay,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 88%',
            once: true,
          },
        },
      )
    })

    // Precision hairline rule draw animations
    gsap.utils.toArray('[data-rule]').forEach((el) => {
      gsap.fromTo(
        el,
        { scaleX: 0, transformOrigin: 'left center' },
        {
          scaleX: 1,
          duration: 1.0,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 90%',
            once: true,
          },
        },
      )
    })
  }

  // Smooth anchor jumps
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const id = link.getAttribute('href')
      if (!id || id === '#') return
      if (id === '#top') {
        e.preventDefault()
        if (lenis) lenis.scrollTo(0)
        else window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' })
        return
      }
      const target = document.querySelector(id)
      if (!target) return
      e.preventDefault()
      if (lenis) lenis.scrollTo(target, { offset: -68 })
      else target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' })
    })
  })

  // Optional right-edge vertical chapter progress rail (inspired by michaelgatt.com About)
  if (chapters.length > 0) {
    const rail = document.createElement('aside')
    rail.className = 'chapter-rail'
    rail.setAttribute('aria-label', 'Page sections')
    rail.innerHTML = chapters
      .map(
        (c, i) => `
        <a href="#${c.id}" class="rail-tick${i === 0 ? ' is-active' : ''}" data-chapter="${c.id}" aria-label="${c.label}">
          <span class="tick-bar"></span>
          <span class="tick-label">${c.label}</span>
        </a>`,
      )
      .join('')
    document.body.append(rail)

    const ticks = [...rail.querySelectorAll('.rail-tick')]
    chapters.forEach((c, idx) => {
      const el = document.getElementById(c.id)
      if (!el) return
      ScrollTrigger.create({
        trigger: el,
        start: 'top 52%',
        end: 'bottom 52%',
        onEnter: () => setActive(idx),
        onEnterBack: () => setActive(idx),
      })
    })

    function setActive(idx) {
      ticks.forEach((t, i) => t.classList.toggle('is-active', i === idx))
    }

    // Bind anchor smooth scroll for newly created rail ticks
    ticks.forEach((link) => {
      link.addEventListener('click', (e) => {
        const target = document.querySelector(link.getAttribute('href'))
        if (!target) return
        e.preventDefault()
        if (lenis) lenis.scrollTo(target, { offset: -68 })
        else target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' })
      })
    })
  }

  return { lenis, ScrollTrigger, gsap }
}
