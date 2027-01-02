"use client";

// This file provides reusable GPU-only Framer Motion primitives with reduced-motion safeguards.
import { MotionConfig, motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import type { ReactNode } from "react";

// This constant defines a smooth editorial cubic-bezier easing curve.
const EDITORIAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

// This wrapper enforces user reduced-motion preferences across descendant motion components.
export function EditorialMotionConfig({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

// This interface defines props for scroll-triggered GPU-only transform and opacity reveals.
export interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

// This component reveals content once in view using only GPU-composited transform and opacity.
export function Reveal({ children, className = "", delay = 0, y = 20 }: RevealProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.55, delay, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// This interface defines props for staggered container reveals.
export interface StaggerGroupProps {
  children: ReactNode;
  className?: string;
  staggerDelay?: number;
}

// This component orchestrates staggered child animations when scrolled into view.
export function StaggerGroup({ children, className = "", staggerDelay = 0.07 }: StaggerGroupProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : "hidden"}
      whileInView="visible"
      viewport={{ once: true, amount: "some" }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: prefersReducedMotion ? 0 : staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// This component animates an individual child item inside a StaggerGroup.
export function StaggerItem({ children, className = "" }: { children: ReactNode; className?: string }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      variants={{
        hidden: prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.45, ease: EDITORIAL_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// This component renders a thin top reading-progress bar driven by page scroll position.
export function ScrollProgressBar() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  if (prefersReducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-accent"
    />
  );
}

// This interface defines props for the pause-on-hover editorial ticker strip.
export interface MarqueeStripProps {
  text: string;
  repeatCount?: number;
  className?: string;
}

// This component renders a smooth infinite horizontal ticker that pauses on hover and respects reduced motion.
export function MarqueeStrip({ text, repeatCount = 8, className = "" }: MarqueeStripProps) {
  const prefersReducedMotion = useReducedMotion();
  const segments = Array.from({ length: repeatCount }, (_, index) => index);

  if (prefersReducedMotion) {
    return (
      <div className={`overflow-hidden whitespace-nowrap ${className}`} aria-hidden="true">
        <div className="flex items-center justify-center gap-6">
          {segments.slice(0, 4).map((index) => (
            <span key={index} className="shrink-0">
              {text}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`lumora-marquee-container overflow-hidden whitespace-nowrap select-none ${className}`} aria-hidden="true">
      {/* This duplicated track loops seamlessly by translating -50% along X. */}
      <div className="lumora-marquee-track">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center gap-8 pr-8">
            {segments.map((index) => (
              <span key={`${copy}-${index}`} className="shrink-0">
                {text}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
