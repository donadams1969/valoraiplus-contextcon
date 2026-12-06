"use client";

import { useEffect, useRef } from "react";
import type { FlowTelemetry } from "@valoraiplus/core";

interface Particle {
  lane: number;
  progress: number;
  speed: number;
  size: number;
  wobble: number;
}

const LANE_COLORS = ["#72b7ff", "#f5b544", "#43d99b"];
const LANE_LABELS = ["Intake", "Compliance", "Decision"];

/**
 * A lightweight canvas rendering of the flow telemetry. The canvas is
 * decorative: the same numbers are printed beside it in text, and the
 * animation stops when the user prefers reduced motion.
 */
export function ValorIntellitreeFlow({ flow }: { flow: FlowTelemetry | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flowRef = useRef<FlowTelemetry | null>(flow);
  flowRef.current = flow;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const particles: Particle[] = Array.from({ length: 72 }, (_, index) => ({
      lane: index % 3,
      progress: (index * 0.137) % 1,
      speed: 0.0012 + ((index * 7) % 13) * 0.00012,
      size: 1.1 + ((index * 3) % 5) * 0.35,
      wobble: index * 0.61,
    }));

    let width = 0;
    let height = 0;
    let frame = 0;
    let raf = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const laneY = (lane: number) => height * (0.26 + lane * 0.24);
    const nodeX = (lane: number) => width * (0.14 + lane * 0.36);

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const current = flowRef.current;
      const pressure = current ? Math.min(1, current.averagePressure * 3) : 0.4;
      const velocity = current ? Math.max(0.08, Math.min(1, current.averageVelocity / 900)) : 0.3;

      // streamlines
      for (let lane = 0; lane < 3; lane += 1) {
        const y = laneY(lane);
        context.beginPath();
        context.strokeStyle = `${LANE_COLORS[lane]!}22`;
        context.lineWidth = 1;
        context.moveTo(nodeX(lane) - 34, y);
        context.bezierCurveTo(width * 0.38, y - 24, width * 0.62, y + 24, width * 0.86 + 34, y);
        context.stroke();
      }

      // particles advected along the lanes
      for (const particle of particles) {
        const lane = particle.lane;
        const start = nodeX(lane);
        const end = lane < 2 ? nodeX(lane + 1) : width * 0.92;
        if (end <= start) continue;
        const t = reduced ? particle.progress : (particle.progress + frame * particle.speed * (0.6 + velocity)) % 1;
        const x = start + (end - start) * t;
        const baseY = laneY(lane);
        const y = baseY + Math.sin(t * Math.PI * 2 + particle.wobble) * (5 + pressure * 8);
        context.beginPath();
        context.arc(x, y, particle.size, 0, Math.PI * 2);
        context.fillStyle = `${LANE_COLORS[lane]!}${Math.round(90 + 120 * (1 - pressure)).toString(16).padStart(2, "0")}`;
        context.fill();
      }

      // agent nodes
      for (let lane = 0; lane < 3; lane += 1) {
        const x = nodeX(lane);
        const y = laneY(lane);
        context.beginPath();
        context.arc(x, y, 13, 0, Math.PI * 2);
        context.fillStyle = "#0d141a";
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = LANE_COLORS[lane]!;
        context.stroke();
        context.beginPath();
        context.arc(x, y, 4.5, 0, Math.PI * 2);
        context.fillStyle = LANE_COLORS[lane]!;
        context.fill();
        context.font = "600 10px ui-sans-serif, system-ui, sans-serif";
        context.fillStyle = "#91a3ae";
        context.textAlign = "center";
        context.fillText(LANE_LABELS[lane]!, x, y + 28);
      }

      // pressure gauge
      const gaugeWidth = Math.min(220, width * 0.32);
      const gaugeX = width - gaugeWidth - 16;
      const gaugeY = 16;
      context.fillStyle = "#5f7480";
      context.font = "600 9px ui-sans-serif, system-ui, sans-serif";
      context.textAlign = "left";
      context.fillText("TOKEN PRESSURE", gaugeX, gaugeY + 9);
      context.fillStyle = "#182730";
      context.fillRect(gaugeX, gaugeY + 16, gaugeWidth, 5);
      context.fillStyle = pressure > 0.66 ? "#ff7373" : pressure > 0.33 ? "#f5b544" : "#43d99b";
      context.fillRect(gaugeX, gaugeY + 16, gaugeWidth * Math.min(1, pressure), 5);
    };

    const tick = () => {
      frame += 1;
      draw();
      if (!reduced) raf = window.requestAnimationFrame(tick);
    };

    resize();
    tick();
    const observer = new ResizeObserver(() => {
      resize();
      draw();
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[210px] md:h-[240px]"
      role="img"
      aria-label="Animated context-flow visualization across the Intake, Compliance, and Decision agents. The same measurements are listed in text beside the canvas."
    />
  );
}
