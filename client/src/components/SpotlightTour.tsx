import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { TOUR_STEPS } from '../utils/tourSteps';

interface SpotlightTourProps {
  onClose: (completed: boolean) => void;
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const EDGE_MARGIN = 12;
const TARGET_GAP = 14;
const MAX_CARD_WIDTH = 360;
const ESTIMATED_CARD_HEIGHT = 220;

function findVisibleTarget(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const element of candidates) {
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

function measureTarget(selector: string): Box | null {
  const element = findVisibleTarget(selector);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function sameBox(a: Box | null, b: Box | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

export function SpotlightTour({ onClose }: SpotlightTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Box | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 1024 : window.innerWidth,
    height: typeof window === 'undefined' ? 768 : window.innerHeight,
  }));
  const [cardHeight, setCardHeight] = useState(ESTIMATED_CARD_HEIGHT);
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0]!;
  const isLastStep = stepIndex >= TOUR_STEPS.length - 1;

  useEffect(() => {
    const updateViewport = () => {
      setViewport((prev) => {
        const next = { width: window.innerWidth, height: window.innerHeight };
        return prev.width === next.width && prev.height === next.height ? prev : next;
      });
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const selector = step.target;
    const element = findVisibleTarget(selector);
    if (element) {
      const reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center',
        inline: 'center',
      });
    }

    const updateTarget = () => {
      const next = measureTarget(selector);
      setTargetRect((prev) => (sameBox(prev, next) ? prev : next));
    };

    updateTarget();
    const frame = window.requestAnimationFrame(updateTarget);
    window.addEventListener('resize', updateTarget);
    window.addEventListener('scroll', updateTarget, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateTarget);
      window.removeEventListener('scroll', updateTarget, true);
    };
  }, [step.target]);

  useLayoutEffect(() => {
    const element = cardRef.current;
    if (!element) return;
    const measured = element.offsetHeight;
    setCardHeight((prev) => (Math.abs(prev - measured) < 1 ? prev : measured));
  }, [stepIndex, viewport.width, viewport.height]);

  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [stepIndex]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const cardWidth = Math.min(MAX_CARD_WIDTH, Math.max(0, viewport.width - EDGE_MARGIN * 2));

  const cardPosition = useMemo(() => {
    if (targetRect) {
      const left = clamp(
        targetRect.left + targetRect.width / 2 - cardWidth / 2,
        EDGE_MARGIN,
        viewport.width - cardWidth - EDGE_MARGIN,
      );
      const belowTop = targetRect.top + targetRect.height + TARGET_GAP;
      const aboveTop = targetRect.top - TARGET_GAP - cardHeight;
      let top: number;
      if (belowTop + cardHeight <= viewport.height - EDGE_MARGIN) {
        top = belowTop;
      } else if (aboveTop >= EDGE_MARGIN) {
        top = aboveTop;
      } else {
        top = clamp(
          (viewport.height - cardHeight) / 2,
          EDGE_MARGIN,
          viewport.height - cardHeight - EDGE_MARGIN,
        );
      }
      return { top, left };
    }
    return {
      top: clamp(
        (viewport.height - cardHeight) / 2,
        EDGE_MARGIN,
        viewport.height - cardHeight - EDGE_MARGIN,
      ),
      left: clamp(
        (viewport.width - cardWidth) / 2,
        EDGE_MARGIN,
        viewport.width - cardWidth - EDGE_MARGIN,
      ),
    };
  }, [targetRect, cardWidth, cardHeight, viewport]);

  const handleBack = useCallback(() => {
    setStepIndex((index) => Math.max(0, index - 1));
  }, []);

  const handleNext = useCallback(() => {
    if (stepIndex >= TOUR_STEPS.length - 1) {
      onClose(true);
      return;
    }
    setStepIndex((index) => Math.min(TOUR_STEPS.length - 1, index + 1));
  }, [onClose, stepIndex]);

  const handleCardKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const card = cardRef.current;
    if (!card) return;
    const focusables = Array.from(
      card.querySelectorAll<HTMLElement>('button:not([disabled])'),
    );
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (!card.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey) {
      if (active === first || active === card) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="tour-layer">
      {targetRect ? (
        <div
          className="tour-spotlight"
          aria-hidden="true"
          style={{
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
          }}
        />
      ) : (
        <div className="tour-scrim" aria-hidden="true" />
      )}

      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        style={{
          top: `${cardPosition.top}px`,
          left: `${cardPosition.left}px`,
          width: `${cardWidth}px`,
        }}
        onKeyDown={handleCardKeyDown}
      >
        <div className="tour-card-header">
          <span className="badge">
            STEP {stepIndex + 1} / {TOUR_STEPS.length}
          </span>
          <button type="button" className="btn-small" onClick={() => onClose(false)}>
            Skip
          </button>
        </div>
        <h2 id={titleId} className="tour-card-title">
          {step.title}
        </h2>
        <p id={bodyId} className="tour-card-body">
          {step.body}
        </p>
        <div className="tour-card-actions">
          <button
            type="button"
            className="btn-small"
            disabled={stepIndex === 0}
            onClick={handleBack}
          >
            Back
          </button>
          <button type="button" className="btn-small btn-accent" onClick={handleNext}>
            {isLastStep ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
