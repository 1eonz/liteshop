/** H5 滑动视窗。只使用浏览器指针捕获和位移，避免将 Taro 的整套轮播特效引入所有页面。 */
import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { SlideViewportProps } from './SlideViewport';
import './slides.h5.css';

/** 一次主指针操作，记录按下时的帧和坐标。只在横滑意图明确后捕获指针。 */
interface SlideGesture {
  id: number;
  x: number;
  y: number;
  index: number;
  moving: boolean;
}

/** 滑动中压制误触跳转。静止点击与键盘操作继续交给画面中唯一可用的按钮。 */
export default function SlideViewport({ current, children, onSwipe }: SlideViewportProps) {
  const gesture = useRef<SlideGesture>();
  const suppressClick = useRef(false);
  const [offset, setOffset] = useState(0);

  /** 多指缩放与非主键操作由浏览器自行决定。新手势清掉上次滑动残留的点击保护。 */
  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, index: current, moving: false };
  }

  /** 允许 8 个逻辑像素的轻触抖动。上下滚动保持原生行为，横滑时暂停计时并跟随手指。 */
  function follow(event: PointerEvent<HTMLDivElement>) {
    const point = gesture.current;
    if (!point || point.id !== event.pointerId) return;
    const delta = event.clientX - point.x;
    if (!point.moving) {
      if (Math.abs(delta) < 8 || Math.abs(delta) <= Math.abs(event.clientY - point.y)) return;
      event.currentTarget.setPointerCapture(point.id);
      point.moving = true;
      suppressClick.current = true;
      onSwipe(point.index);
    }
    const width = event.currentTarget.clientWidth;
    const before = point.index === 0 ? 0 : width;
    const after = point.index === children.length - 1 ? 0 : width;
    setOffset(Math.max(-after, Math.min(before, delta)));
  }

  /** 浏览器在抬手、取消或节点卸载时释放捕获。横移超过视窗的六分之一才换到相邻帧。 */
  function finish(event: PointerEvent<HTMLDivElement>) {
    const point = gesture.current;
    if (!point || point.id !== event.pointerId) return;
    gesture.current = undefined;
    setOffset(0);
    if (!point.moving || event.type !== 'pointerup') return;
    const delta = event.clientX - point.x;
    if (Math.abs(delta) < event.currentTarget.clientWidth / 6) return;
    const index = point.index + (delta < 0 ? 1 : -1);
    if (index >= 0 && index < children.length) onSwipe(index);
  }

  return (
    <div
      className="home-carousel__slides slide-viewport"
      onPointerDown={start}
      onPointerMove={follow}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={(event) => {
        // 触屏先由图片或文字隐式捕获，再交给视窗。子节点失去捕获会冒泡，不能据此取消手势。
        if (event.currentTarget === event.target) finish(event);
      }}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div
        className={offset ? 'slide-track slide-track--moving' : 'slide-track'}
        style={{ transform: 'translateX(calc(' + (-100 * current) + '% + ' + offset + 'px))' }}
      >
        {children.map((child, index) => (
          <div className="slide-track__frame" key={index} aria-hidden={index !== current}>{child}</div>
        ))}
      </div>
    </div>
  );
}
