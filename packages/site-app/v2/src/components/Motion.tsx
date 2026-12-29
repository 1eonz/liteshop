'use client'
/** 增强层按偏好延迟加载，脚本未启动或加载失败时全部内容仍可见，锚点仍由浏览器处理。 */
import { useEffect } from 'react'
/** 动态切换减少动画或离开页面时，释放 GSAP、观察器、平滑滚动实例和每帧回调。 */
export default function Motion() {
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let cycle = 0
    let stop = () => {}
    /** 每次切换先销毁当前实例。旧的 import 即便稍后完成也不能启动第二套监听。 */
    function sync() {
      const sequence = ++cycle
      stop()
      if (media.matches) return
      const targets = Array.from(
        document.querySelectorAll<HTMLElement>('.brand-band[data-motion]:not([data-motion="none"])'),
      )
      if (!targets.length || !('IntersectionObserver' in window)) return
      void Promise.all([import('gsap'), import('lenis')])
        .then(([{ gsap }, { default: Lenis }]) => {
          if (sequence !== cycle) return
          const smooth = new Lenis({ anchors: true, autoRaf: true, smoothWheel: false })
          const observer = new IntersectionObserver((entries) => {
            for (const { target, isIntersecting } of entries) {
              if (!isIntersecting) continue
              observer.unobserve(target)
              const mode = (target as HTMLElement).dataset.motion
              gsap.from(target, {
                opacity: 0.3,
                y: mode === 'rise' ? 18 : 0,
                scale: mode === 'zoom' ? 0.97 : 1,
                duration: 0.5,
                ease: 'power2.out',
                clearProps: 'transform,opacity',
              })
            }
          })
          targets.forEach((el) => observer.observe(el))
          stop = () => {
            observer.disconnect()
            smooth.destroy()
            gsap.killTweensOf(targets)
            targets.forEach((el) => {
              el.style.removeProperty('opacity')
              el.style.removeProperty('transform')
            })
          }
        })
        .catch(() => {
          if (sequence === cycle) stop()
        })
    }
    sync()
    media.addEventListener('change', sync)
    return () => {
      cycle++
      media.removeEventListener('change', sync)
      stop()
    }
  }, [])
  return null
}
