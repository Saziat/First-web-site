import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, MessageSquare } from 'lucide-react';

interface InteractiveOasisCardProps {
  transcripts?: Array<{ id: string; sender: 'user' | 'dania'; text: string; timestamp: string }>;
  isCallActive?: boolean;
}

interface ButterflyState {
  id: 'blue' | 'red' | 'orange';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  flapSpeed: number;
  isLanding: boolean;
  scale: number;
}

interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  size: number;
  type: 'leaf' | 'spark' | 'coconut' | 'growth';
  opacity: number;
}

export const InteractiveOasisCard: React.FC<InteractiveOasisCardProps> = ({
  transcripts = [],
  isCallActive = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Sound toggle
  const [soundEnabled, setSoundEnabled] = useState(true);

  // 1. THREE BUTTERFLIES STATE
  const [butterflies, setButterflies] = useState<ButterflyState[]>([
    { id: 'blue', x: 45, y: 40, vx: 0, vy: 0, angle: 0, flapSpeed: 0.12, isLanding: false, scale: 1.0 },
    { id: 'red', x: 55, y: 35, vx: 0, vy: 0, angle: 0, flapSpeed: 0.1, isLanding: false, scale: 0.9 },
    { id: 'orange', x: 38, y: 50, vx: 0, vy: 0, angle: 0, flapSpeed: 0.14, isLanding: false, scale: 0.85 },
  ]);

  const [bfIsLooping, setBfIsLooping] = useState(false);

  // Butterfly Physics Refs
  const bfPhysicsRef = useRef<{
    blue: { x: number; y: number; vx: number; vy: number; angle: number; flapSpeed: number; isLanding: boolean };
    red: { x: number; y: number; vx: number; vy: number; angle: number; flapSpeed: number; isLanding: boolean };
    orange: { x: number; y: number; vx: number; vy: number; angle: number; flapSpeed: number; isLanding: boolean };
  }>({
    blue: { x: 45, y: 40, vx: 0, vy: 0, angle: 0, flapSpeed: 0.12, isLanding: false },
    red: { x: 55, y: 35, vx: 0, vy: 0, angle: 0, flapSpeed: 0.1, isLanding: false },
    orange: { x: 38, y: 50, vx: 0, vy: 0, angle: 0, flapSpeed: 0.14, isLanding: false },
  });

  const targetsRef = useRef<{
    blue: { x: number; y: number };
    red: { x: number; y: number };
    orange: { x: number; y: number };
  }>({
    blue: { x: 45, y: 40 },
    red: { x: 55, y: 35 },
    orange: { x: 38, y: 50 },
  });

  const isFleeingRef = useRef(false);
  const lastTargetChangeRef = useRef({ blue: Date.now(), red: Date.now(), orange: Date.now() });

  // Mouse & Hover
  const mousePosRef = useRef<{ x: number; y: number } | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  // 2. CAR & COCONUT TREE ANIMATION STATE
  const [carX, setCarX] = useState(-20); // Car X position in percentage (-20% to 125%)
  const [carState, setCarState] = useState<'driving' | 'reversing' | 'rebounding' | 'breaking_through' | 'exiting' | 'hidden'>('driving');
  const [hitCount, setHitCount] = useState(0); // 0, 1, 2, 3

  // Coconut Tree States
  const [treeStage, setTreeStage] = useState<'full' | 'shaking1' | 'shaking2' | 'broken' | 'growing'>('full');
  const [treeGrowth, setTreeGrowth] = useState(1.0); // 0.0 to 1.0
  const [treeTilt, setTreeTilt] = useState(0); // degrees tilt when hit or breaking

  // Impact & Particle Effects
  const [isShaking, setIsShaking] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const particleCounterRef = useRef(0);

  // Animation Frame Ref
  const animFrameRef = useRef<number | null>(null);

  // Play synthetic audio effect on hit/break
  const playImpactSound = (type: 'soft' | 'hard' | 'break') => {
    if (!soundEnabled || typeof window === 'undefined' || !('AudioContext' in window)) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (type === 'soft') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(160, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      } else if (type === 'hard') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      } else {
        // Break sound
        osc.type = 'square';
        osc.frequency.setValueAtTime(320, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.5);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (type === 'break' ? 0.5 : 0.3));
    } catch {
      // Audio context error fallback
    }
  };

  // Spawn particles on impact or break
  const spawnImpactParticles = (count: number, type: 'spark' | 'leaf' | 'coconut' | 'growth', originX = 72, originY = 65) => {
    const newParticles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5);
      const speed = 2 + Math.random() * 5;
      particleCounterRef.current += 1;
      newParticles.push({
        id: `p_${particleCounterRef.current}_${Math.random()}`,
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed * (type === 'coconut' ? 0.6 : 1),
        vy: (Math.sin(angle) * speed - (type === 'coconut' ? 1 : 2)) * 0.8,
        rotation: Math.random() * 360,
        vRot: (Math.random() - 0.5) * 15,
        size: type === 'coconut' ? 12 : type === 'leaf' ? 8 : type === 'growth' ? 6 : 5,
        type,
        opacity: 1,
      });
    }
    setParticles((prev) => [...prev.slice(-30), ...newParticles]);
  };

  // Update particles physics
  useEffect(() => {
    if (particles.length === 0) return;
    const interval = setInterval(() => {
      setParticles((prev) =>
        prev
          .map((p) => ({
            ...p,
            x: p.x + p.vx * 0.15,
            y: p.y + p.vy * 0.15 + (p.type === 'growth' ? -0.2 : 0.25), // gravity or floating
            rotation: p.rotation + p.vRot,
            opacity: p.opacity - 0.03,
          }))
          .filter((p) => p.opacity > 0 && p.y < 95)
      );
    }, 30);
    return () => clearInterval(interval);
  }, [particles.length]);

  // 3. BUTTERFLY PHYSICS LOOP (60 FPS)
  useEffect(() => {
    let lastTime = performance.now();

    const updatePhysics = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const keys: Array<'blue' | 'red' | 'orange'> = ['blue', 'red', 'orange'];
      const timeSec = now / 1000;

      keys.forEach((key, idx) => {
        const curr = bfPhysicsRef.current[key];
        const target = targetsRef.current[key];

        // Determine Targets
        if (isFleeingRef.current) {
          // Flee when car collides
          const fleeHeights = { blue: 18, red: 14, orange: 22 };
          const fleeX = { blue: 82, red: 20, orange: 50 };
          target.x = fleeX[key];
          target.y = fleeHeights[key];
        } else if (mousePosRef.current && isHovered) {
          // Follow mouse with organic flock offsets
          const offsets = [
            { x: 0, y: 0 },
            { x: 7 * Math.sin(timeSec * 2), y: -6 * Math.cos(timeSec * 2) },
            { x: -8 * Math.cos(timeSec * 2.5), y: 5 * Math.sin(timeSec * 2.5) },
          ];
          target.x = Math.max(12, Math.min(88, mousePosRef.current.x + offsets[idx].x));
          target.y = Math.max(15, Math.min(82, mousePosRef.current.y + offsets[idx].y));
        } else {
          // Random organic wander
          const nowMs = Date.now();
          if (nowMs - lastTargetChangeRef.current[key] > 3000 + idx * 800) {
            target.x = 15 + Math.random() * 70;
            target.y = 18 + Math.random() * 55;
            lastTargetChangeRef.current[key] = nowMs;
          }
        }

        // Vector to target
        const dx = target.x - curr.x;
        const dy = target.y - curr.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        const speed = isFleeingRef.current ? 50 : isHovered ? 32 : 20 + idx * 3;
        if (dist > 0.5) {
          curr.vx += (dx / dist) * speed * dt * 3.2;
          curr.vy += (dy / dist) * speed * dt * 3.2;
        }

        // Friction / Damping
        curr.vx *= 0.91;
        curr.vy *= 0.91;

        // Position update
        curr.x += curr.vx * dt;
        curr.y += curr.vy * dt;

        // Bounds clamping
        curr.x = Math.max(8, Math.min(92, curr.x));
        curr.y = Math.max(10, Math.min(85, curr.y));

        // Banking Angle
        let targetAngle = Math.atan2(curr.vy, curr.vx) * (180 / Math.PI);
        if (Math.abs(curr.vx) < 0.1 && Math.abs(curr.vy) < 0.1) {
          targetAngle = 0;
        }
        curr.angle += (targetAngle - curr.angle) * 0.12;

        // Flap speed adjustment
        curr.flapSpeed = isFleeingRef.current ? 0.06 : 0.1 + idx * 0.02;
      });

      // Update React state for rendering
      setButterflies([
        { id: 'blue', ...bfPhysicsRef.current.blue, scale: 1.0 },
        { id: 'red', ...bfPhysicsRef.current.red, scale: 0.9 },
        { id: 'orange', ...bfPhysicsRef.current.orange, scale: 0.85 },
      ]);

      animFrameRef.current = requestAnimationFrame(updatePhysics);
    };

    animFrameRef.current = requestAnimationFrame(updatePhysics);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isHovered]);

  // 4. MAIN CAR & COCONUT TREE ANIMATION SEQUENCE (3-SEPARATE-HIT CYCLE WITH 10S PAUSES & SEAMLESS REPEAT)
  useEffect(() => {
    let isCancelled = false;
    let activeTimeout: NodeJS.Timeout | null = null;
    let activeInterval: NodeJS.Timeout | null = null;

    const delay = (ms: number) =>
      new Promise<void>((resolve) => {
        activeTimeout = setTimeout(() => {
          if (!isCancelled) resolve();
        }, ms);
      });

    // Helper: Drive car from x = -20% to x = 65% (tree collision point)
    const driveToTree = () => {
      return new Promise<void>((resolve) => {
        setCarX(-20);
        setCarState('driving');
        let x = -20;
        if (activeInterval) clearInterval(activeInterval);
        activeInterval = setInterval(() => {
          if (isCancelled) {
            if (activeInterval) clearInterval(activeInterval);
            return;
          }
          x += 1.6;
          setCarX(x);
          if (x >= 65) {
            if (activeInterval) clearInterval(activeInterval);
            resolve();
          }
        }, 30);
      });
    };

    // Helper: Reverse car back from x = 65% to x = -25% (off screen on the left)
    const reverseCarOffscreen = () => {
      return new Promise<void>((resolve) => {
        setCarState('reversing');
        let revX = 65;
        if (activeInterval) clearInterval(activeInterval);
        activeInterval = setInterval(() => {
          if (isCancelled) {
            if (activeInterval) clearInterval(activeInterval);
            return;
          }
          revX -= 2.2;
          setCarX(revX);
          if (revX <= -25) {
            if (activeInterval) clearInterval(activeInterval);
            resolve();
          }
        }, 30);
      });
    };

    // Helper: Drive car smoothly right from x = 65% to x = 120% (off screen on the right)
    const driveCarOffscreenRight = () => {
      return new Promise<void>((resolve) => {
        setCarState('breaking_through');
        let driveX = 65;
        if (activeInterval) clearInterval(activeInterval);
        activeInterval = setInterval(() => {
          if (isCancelled) {
            if (activeInterval) clearInterval(activeInterval);
            return;
          }
          driveX += 2.2;
          setCarX(driveX);
          if (driveX >= 120) {
            if (activeInterval) clearInterval(activeInterval);
            resolve();
          }
        }, 25);
      });
    };

    // Helper: Grow tree smoothly from 0.0 to 1.0 over ~3 seconds
    const animateTreeGrowth = () => {
      return new Promise<void>((resolve) => {
        let growthVal = 0;
        if (activeInterval) clearInterval(activeInterval);
        activeInterval = setInterval(() => {
          if (isCancelled) {
            if (activeInterval) clearInterval(activeInterval);
            return;
          }
          growthVal += 0.035;
          const currentGrowth = Math.min(1.0, growthVal);
          setTreeGrowth(currentGrowth);
          spawnImpactParticles(2, 'growth', 72, 75 - currentGrowth * 25);

          if (growthVal >= 1.0) {
            if (activeInterval) clearInterval(activeInterval);
            resolve();
          }
        }, 40);
      });
    };

    const runCarCycle = async () => {
      while (!isCancelled) {
        // Reset Environment & Cycle Parameters
        setCarX(-20);
        setCarState('hidden');
        setHitCount(0);
        setTreeStage('full');
        setTreeGrowth(1.0);
        setTreeTilt(0);
        isFleeingRef.current = false;

        // Brief delay before starting Hit 1
        await delay(2000);
        if (isCancelled) break;

        // ================= HIT 1 =================
        setHitCount(1);
        await driveToTree();
        if (isCancelled) break;

        // Hit 1 impact effect
        setTreeStage('shaking1');
        setTreeTilt(-10);
        setIsShaking(true);
        playImpactSound('soft');
        spawnImpactParticles(8, 'spark', 72, 65);
        spawnImpactParticles(4, 'leaf', 72, 60);
        isFleeingRef.current = true;

        await delay(350);
        if (isCancelled) break;

        setIsShaking(false);
        setTreeTilt(0);
        setTreeStage('full');

        // Pause for 2 seconds after hit before car moves back
        await delay(2000);
        if (isCancelled) break;

        // Reverse car all the way back off-screen left (-25%)
        await reverseCarOffscreen();
        if (isCancelled) break;

        setCarState('hidden');
        // Butterflies return to normal flight
        await delay(1000);
        if (isCancelled) break;
        isFleeingRef.current = false;

        // WAIT 10 SECONDS BEFORE HIT 2 (remaining ~7 seconds after delays)
        await delay(7000);
        if (isCancelled) break;

        // ================= HIT 2 =================
        setHitCount(2);
        await driveToTree();
        if (isCancelled) break;

        // Hit 2 impact effect
        setTreeStage('shaking2');
        setTreeTilt(-18);
        setIsShaking(true);
        playImpactSound('hard');
        spawnImpactParticles(12, 'spark', 72, 65);
        spawnImpactParticles(8, 'leaf', 72, 58);
        spawnImpactParticles(2, 'coconut', 72, 64);
        isFleeingRef.current = true;

        await delay(400);
        if (isCancelled) break;

        setIsShaking(false);
        setTreeTilt(0);
        setTreeStage('full');

        // Pause for 2 seconds after hit before car moves back
        await delay(2000);
        if (isCancelled) break;

        // Reverse car all the way back off-screen left (-25%)
        await reverseCarOffscreen();
        if (isCancelled) break;

        setCarState('hidden');
        // Butterflies return to normal flight
        await delay(1000);
        if (isCancelled) break;
        isFleeingRef.current = false;

        // WAIT 10 SECONDS BEFORE HIT 3 (remaining ~7 seconds after delays)
        await delay(7000);
        if (isCancelled) break;

        // ================= HIT 3 =================
        setHitCount(3);
        await driveToTree();
        if (isCancelled) break;

        // Hit 3 impact effect - TREE BREAKS & FALLS!
        setTreeStage('broken');
        setTreeTilt(82);
        setIsShaking(true);
        setCarState('breaking_through');
        playImpactSound('break');
        spawnImpactParticles(20, 'spark', 72, 65);
        spawnImpactParticles(14, 'leaf', 72, 55);
        spawnImpactParticles(5, 'coconut', 72, 62);
        isFleeingRef.current = true;

        await delay(300);
        if (isCancelled) break;

        setIsShaking(false);

        // Pause for 2 seconds after hit before car moves forward
        await delay(2000);
        if (isCancelled) break;

        // Car continues driving smoothly left-to-right off screen (65% to 120%)
        await driveCarOffscreenRight();
        if (isCancelled) break;

        setCarState('hidden');

        // Tree disappears & new coconut tree slowly grows up from ground
        await delay(600);
        if (isCancelled) break;

        setTreeStage('growing');
        setTreeGrowth(0);
        setTreeTilt(0);

        await animateTreeGrowth();
        if (isCancelled) break;

        setTreeStage('full');
        setTreeGrowth(1.0);
        isFleeingRef.current = false;

        // Cycle complete! Pause 2s before starting next cycle
        await delay(2000);
      }
    };

    runCarCycle();

    return () => {
      isCancelled = true;
      if (activeTimeout) clearTimeout(activeTimeout);
      if (activeInterval) clearInterval(activeInterval);
    };
  }, [soundEnabled]);

  // Mouse move handler
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    mousePosRef.current = { x: xPct, y: yPct };
  };

  const handleMouseEnter = () => setIsHovered(true);
  const handleMouseLeave = () => {
    setIsHovered(false);
    mousePosRef.current = null;
  };

  const handleCardClick = () => {
    if (bfIsLooping) return;
    setBfIsLooping(true);
    setTimeout(() => setBfIsLooping(false), 1000);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleCardClick}
      className={`relative w-full rounded-[24px] p-[1.5px] bg-gradient-to-r from-teal-500/40 via-indigo-500/40 to-rose-500/40 shadow-2xl transition-transform duration-100 overflow-hidden select-none cursor-pointer ${
        isShaking ? 'animate-[bounce_0.2s_infinite]' : ''
      }`}
    >
      {/* Inner Dark Glassmorphism Container */}
      <div className="relative w-full h-[320px] sm:h-[380px] md:h-[420px] rounded-[22.5px] bg-slate-950/85 backdrop-blur-2xl p-4 sm:p-6 flex flex-col justify-between overflow-hidden border border-slate-800/80">
        
        {/* Ambient Background Glows */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-teal-900/20 via-slate-950 to-indigo-950/40 pointer-events-none" />
        <div className="absolute -top-20 -right-20 w-80 h-80 bg-gradient-to-br from-teal-500/15 via-cyan-500/10 to-transparent rounded-full blur-3xl animate-float-slow pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-gradient-to-tr from-indigo-600/20 via-purple-500/10 to-transparent rounded-full blur-3xl animate-float-reverse pointer-events-none" />

        {/* Floating Ambient Particles */}
        <div className="absolute top-1/5 left-1/4 w-1.5 h-1.5 bg-cyan-300 rounded-full blur-[0.5px] opacity-70 animate-particle-1 pointer-events-none" />
        <div className="absolute top-3/5 left-2/3 w-2 h-2 bg-teal-300 rounded-full blur-[0.5px] opacity-60 animate-particle-2 pointer-events-none" />
        <div className="absolute top-2/3 left-1/5 w-1 h-1 bg-indigo-300 rounded-full blur-[0.5px] opacity-80 animate-particle-3 pointer-events-none" />
        <div className="absolute top-1/4 left-3/4 w-2 h-2 bg-rose-300 rounded-full blur-[0.5px] opacity-50 animate-particle-1 pointer-events-none" />

        {/* Top-Left Header Label */}
        <div className="relative z-20 flex items-center justify-between w-full">
          <div className="inline-flex items-center space-x-2.5 bg-slate-900/90 border border-teal-500/30 px-3.5 py-1.5 rounded-full backdrop-blur-xl shadow-lg">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-500" />
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-teal-200 tracking-wider uppercase">
              Dania ♡
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setSoundEnabled(!soundEnabled);
              }}
              className="p-1.5 rounded-full bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white hover:border-teal-400 transition-colors"
              title={soundEnabled ? 'Mute audio effects' : 'Enable audio effects'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-teal-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
            </button>
          </div>
        </div>

        {/* --- DYNAMIC PARTICLES (SPARKS, LEAVES, COCONUTS, GROWTH) --- */}
        {particles.map((p) => (
          <div
            key={p.id}
            className="absolute z-30 pointer-events-none transition-transform"
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              opacity: p.opacity,
              transform: `translate(-50%, -50%) rotate(${p.rotation}deg)`,
            }}
          >
            {p.type === 'coconut' ? (
              <div className="w-3.5 h-3.5 rounded-full bg-amber-900 border border-amber-950 shadow-md flex items-center justify-center">
                <div className="w-1 h-1 rounded-full bg-amber-700" />
              </div>
            ) : p.type === 'leaf' ? (
              <div className="w-3.5 h-1.5 rounded-full bg-emerald-400/90 shadow-[0_0_8px_#34d399]" />
            ) : p.type === 'growth' ? (
              <div className="w-2 h-2 rounded-full bg-teal-300 shadow-[0_0_10px_#2dd4bf] animate-ping" />
            ) : (
              <div className="w-2 h-2 rounded-full bg-amber-300 shadow-[0_0_10px_#fde047]" />
            )}
          </div>
        ))}

        {/* --- REALISTIC ROAD FOR CAR & TREE --- */}
        <div className="absolute left-0 w-full h-9 top-[73%] -translate-y-1/2 z-5 pointer-events-none flex flex-col justify-center overflow-hidden">
          {/* Main Asphalt Road Surface */}
          <div className="w-full h-full bg-slate-900/90 border-y border-slate-700/80 shadow-[inset_0_2px_8px_rgba(0,0,0,0.8)] relative flex items-center">
            {/* Top Cyan Edge Glow */}
            <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-teal-500/50" />
            {/* Bottom Subtle Edge Glow */}
            <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-slate-700/60" />

            {/* Dashed Center Road Markings */}
            <div className="w-full h-[2px] border-b-2 border-dashed border-amber-400/70 opacity-80" />
          </div>
        </div>

        {/* --- ENVIRONMENT: COCONUT TREE (ON FRONT SIDE OF ROAD FOR NATURAL COLLISION) --- */}
        <div
          className="absolute z-25 transition-all duration-300 origin-bottom pointer-events-none"
          style={{
            left: '72%',
            top: '75.5%',
            transform: `translate(-50%, -100%) rotate(${treeTilt}deg) scale(${treeGrowth})`,
            opacity: treeGrowth > 0.05 ? 1 : 0,
          }}
        >
          <div className="relative flex flex-col items-center group">
            {/* Soft Ambient Ground Mound / Shadow */}
            <div className="absolute -bottom-1 w-20 h-4 bg-emerald-950/80 rounded-full blur-md border-t border-emerald-500/30" />

            {/* Realistic Detailed SVG Coconut Tree */}
            <svg
              viewBox="0 0 160 200"
              className="w-28 h-36 sm:w-36 sm:h-44 md:w-40 md:h-52 drop-shadow-[0_10px_20px_rgba(16,185,129,0.3)]"
            >
              <defs>
                {/* Textured Trunk Gradient */}
                <linearGradient id="trunkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#78350F" />
                  <stop offset="50%" stopColor="#9A3412" />
                  <stop offset="100%" stopColor="#451A03" />
                </linearGradient>

                {/* Palm Frond Leaf Gradient */}
                <linearGradient id="leafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#4ADE80" />
                  <stop offset="50%" stopColor="#16A34A" />
                  <stop offset="100%" stopColor="#14532D" />
                </linearGradient>

                {/* Coconut Gradient */}
                <radialGradient id="coconutGrad" cx="30%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#B45309" />
                  <stop offset="70%" stopColor="#78350F" />
                  <stop offset="100%" stopColor="#451A03" />
                </radialGradient>
              </defs>

              {/* Grass Mound Base */}
              <ellipse cx="80" cy="192" rx="45" ry="7" fill="#064E3B" opacity="0.9" />
              <path d="M 60 190 Q 65 180 70 190 Q 75 178 80 190 Q 85 182 90 190 Q 95 180 100 190" stroke="#10B981" strokeWidth="2" fill="none" />

              {/* Curved Textured Palm Trunk */}
              <path
                d="M 72 190 Q 65 120 80 50 L 92 52 Q 78 120 86 190 Z"
                fill="url(#trunkGrad)"
                stroke="#451A03"
                strokeWidth="1.5"
              />

              {/* Trunk Ring Ridges */}
              {[175, 155, 135, 115, 95, 75, 60].map((y, i) => (
                <path
                  key={i}
                  d={`M ${70 - (190 - y) * 0.05} ${y} Q ${78} ${y + 3} ${88 + (190 - y) * 0.03} ${y + 1}`}
                  stroke="#B45309"
                  strokeWidth="1.8"
                  fill="none"
                  opacity="0.85"
                />
              ))}

              {/* Coconut Cluster */}
              {treeGrowth > 0.6 && (
                <g className="coconuts">
                  <circle cx="78" cy="52" r="7" fill="url(#coconutGrad)" stroke="#451A03" strokeWidth="1" />
                  <circle cx="89" cy="53" r="6.5" fill="url(#coconutGrad)" stroke="#451A03" strokeWidth="1" />
                  <circle cx="83" cy="59" r="6" fill="url(#coconutGrad)" stroke="#451A03" strokeWidth="1" />
                </g>
              )}

              {/* Spreading Lush Palm Fronds */}
              <g className="fronds">
                {/* Left Fronds */}
                <path d="M 82 50 Q 40 25 10 45 Q 45 42 82 50 Z" fill="url(#leafGrad)" stroke="#064E3B" strokeWidth="1" />
                <path d="M 82 50 Q 25 45 5 75 Q 38 62 82 50 Z" fill="url(#leafGrad)" stroke="#064E3B" strokeWidth="1" />
                <path d="M 82 50 Q 50 15 25 10 Q 58 28 82 50 Z" fill="url(#leafGrad)" stroke="#064E3B" strokeWidth="1" />

                {/* Right Fronds */}
                <path d="M 82 50 Q 120 25 150 45 Q 115 42 82 50 Z" fill="url(#leafGrad)" stroke="#064E3B" strokeWidth="1" />
                <path d="M 82 50 Q 135 45 155 75 Q 122 62 82 50 Z" fill="url(#leafGrad)" stroke="#064E3B" strokeWidth="1" />
                <path d="M 82 50 Q 110 15 135 10 Q 102 28 82 50 Z" fill="url(#leafGrad)" stroke="#064E3B" strokeWidth="1" />

                {/* Top Frond */}
                <path d="M 82 50 Q 82 5 80 -10 Q 88 10 82 50 Z" fill="url(#leafGrad)" stroke="#064E3B" strokeWidth="1" />
              </g>
            </svg>
          </div>
        </div>

        {/* --- COLORFUL SPORTS CAR SVG & ANIMATION --- */}
        {carState !== 'hidden' && (
          <div
            className="absolute z-20 pointer-events-none transition-all ease-linear"
            style={{
              left: `${carX}%`,
              top: '73%',
              transform: `translate(-50%, -50%) ${carState === 'reversing'? 'scaleX(-1)': 'scaleX(1)'}`,
            }}
          >
            <div className="relative flex items-center">
              {/* Headlight Beam Cone */}
              <div className="absolute left-full top-1/2 -translate-y-1/2 w-28 sm:w-36 h-12 bg-gradient-to-r from-amber-300/40 via-cyan-300/20 to-transparent blur-sm" />

              {/* Sports Car Body SVG */}
              <svg
                viewBox="0 0 120 45"
                className="w-20 sm:w-24 md:w-28 h-auto drop-shadow-[0_8px_16px_rgba(244,63,94,0.5)] animate-[bounce_0.6s_infinite]"
              >
                <defs>
                  <linearGradient id="carBodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#F43F5E" />
                    <stop offset="60%" stopColor="#E11D48" />
                    <stop offset="100%" stopColor="#BE123C" />
                  </linearGradient>
                  <linearGradient id="glassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#0284C7" stopOpacity="0.9" />
                  </linearGradient>
                </defs>

                {/* Main Sleek Aerodynamic Body */}
                <path
                  d="M 5 30 L 15 28 L 35 15 L 75 14 L 100 24 L 115 28 C 118 30, 118 35, 112 36 L 8 36 C 4 36, 2 33, 5 30 Z"
                  fill="url(#carBodyGrad)"
                  stroke="#9F1239"
                  strokeWidth="1"
                />

                {/* Cockpit / Tinted Glass */}
                <path d="M 38 16 L 70 15 L 85 24 L 30 24 Z" fill="url(#glassGrad)" />

                {/* Neon Accent Stripe */}
                <path d="M 12 30 L 110 30" stroke="#2DD4BF" strokeWidth="1.5" strokeLinecap="round" />

                {/* Headlight LED */}
                <ellipse cx="114" cy="29" rx="3" ry="2" fill="#FDE047" />

                {/* Taillight LED */}
                <ellipse cx="6" cy="30" rx="2" ry="3" fill="#FF1744" />

                {/* Wheels with Rotating Rims */}
                <g className="animate-spin" style={{ transformOrigin: '30px 35px', animationDuration: '0.3s' }}>
                  <circle cx="30" cy="35" r="9" fill="#0F172A" stroke="#2DD4BF" strokeWidth="2" />
                  <circle cx="30" cy="35" r="4" fill="#94A3B8" />
                </g>
                <g className="animate-spin" style={{ transformOrigin: '90px 35px', animationDuration: '0.3s' }}>
                  <circle cx="90" cy="35" r="9" fill="#0F172A" stroke="#2DD4BF" strokeWidth="2" />
                  <circle cx="90" cy="35" r="4" fill="#94A3B8" />
                </g>
              </svg>
            </div>
          </div>
        )}

        {/* --- THREE COLORFUL BUTTERFLIES (BLUE, RED, ORANGE) --- */}
        {butterflies.map((bf) => (
          <div
            key={bf.id}
            className={`absolute z-30 transition-transform duration-100 ease-out pointer-events-auto ${
              bfIsLooping ? 'animate-[spin_0.8s_ease-in-out]' : ''
            }`}
            style={{
              left: `${bf.x}%`,
              top: `${bf.y}%`,
              transform: `translate(-50%, -50%) rotate(${bf.angle}deg) scale(${bf.scale})`,
            }}
          >
            <div className="relative group">
              {/* Distinctive Colorful Glow Auras */}
              <div
                className={`absolute -inset-2 rounded-full blur-md opacity-75 group-hover:opacity-100 transition-opacity animate-pulse ${
                  bf.id === 'blue'
                    ? 'bg-cyan-400/30'
                    : bf.id === 'red'
                    ? 'bg-rose-500/30'
                    : 'bg-amber-400/30'
                }`}
              />

              {/* Detailed Butterfly Vector SVG */}
              <svg
                viewBox="0 0 200 180"
                className={`w-14 h-12 sm:w-18 sm:h-16 md:w-22 md:h-18 ${
                  bf.id === 'blue'
                    ? 'drop-shadow-[0_0_16px_rgba(56,189,248,0.8)]'
                    : bf.id === 'red'
                    ? 'drop-shadow-[0_0_16px_rgba(244,63,94,0.8)]'
                    : 'drop-shadow-[0_0_16px_rgba(251,146,60,0.8)]'
                }`}
              >
                <defs>
                  {/* Wing Gradients per color */}
                  <linearGradient id={`innerWing_${bf.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    {bf.id === 'blue' ? (
                      <>
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="40%" stopColor="#0284C7" />
                        <stop offset="100%" stopColor="#0369A1" />
                      </>
                    ) : bf.id === 'red' ? (
                      <>
                        <stop offset="0%" stopColor="#FB7185" />
                        <stop offset="50%" stopColor="#E11D48" />
                        <stop offset="100%" stopColor="#9F1239" />
                      </>
                    ) : (
                      <>
                        <stop offset="0%" stopColor="#FDBA74" />
                        <stop offset="50%" stopColor="#F97316" />
                        <stop offset="100%" stopColor="#C2410C" />
                      </>
                    )}
                  </linearGradient>

                  <linearGradient id={`outerMargin_${bf.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    {bf.id === 'blue' ? (
                      <>
                        <stop offset="0%" stopColor="#172554" />
                        <stop offset="100%" stopColor="#0B132B" />
                      </>
                    ) : bf.id === 'red' ? (
                      <>
                        <stop offset="0%" stopColor="#881337" />
                        <stop offset="100%" stopColor="#4C0519" />
                      </>
                    ) : (
                      <>
                        <stop offset="0%" stopColor="#7C2D12" />
                        <stop offset="100%" stopColor="#431407" />
                      </>
                    )}
                  </linearGradient>
                </defs>

                {/* LEFT WING GROUP WITH 3D FLAPPING ANIMATION */}
                <g
                  className="left-wing"
                  style={{
                    transformOrigin: '100px 90px',
                    animation: `wingFlapLeft ${bf.flapSpeed}s ease-in-out infinite alternate`,
                  }}
                >
                  <path d="M 100 85 C 60 10, 10 15, 8 48 C 6 80, 48 105, 100 98 Z" fill={`url(#outerMargin_${bf.id})`} />
                  <path d="M 98 84 C 62 22, 20 25, 18 50 C 16 75, 52 98, 98 94 Z" fill={`url(#innerWing_${bf.id})`} />
                  <path d="M 98 84 Q 55 45 22 52" stroke="#0F172A" strokeWidth="1.2" fill="none" opacity="0.6" />
                  <path d="M 98 84 Q 65 65 32 75" stroke="#0F172A" strokeWidth="1.2" fill="none" opacity="0.6" />
                  <circle cx="22" cy="30" r="2" fill="#FFFFFF" opacity="0.8" />
                  <circle cx="16" cy="42" r="1.8" fill="#FFFFFF" opacity="0.8" />

                  <path d="M 100 96 C 55 102, 25 125, 42 160 C 60 175, 92 140, 100 110 Z" fill={`url(#outerMargin_${bf.id})`} />
                  <path d="M 98 96 C 58 105, 32 125, 46 154 C 62 166, 90 136, 98 110 Z" fill={`url(#innerWing_${bf.id})`} />
                </g>

                {/* RIGHT WING GROUP WITH 3D FLAPPING ANIMATION */}
                <g
                  className="right-wing"
                  style={{
                    transformOrigin: '100px 90px',
                    animation: `wingFlapRight ${bf.flapSpeed}s ease-in-out infinite alternate`,
                  }}
                >
                  <path d="M 100 85 C 140 10, 190 15, 192 48 C 194 80, 152 105, 100 98 Z" fill={`url(#outerMargin_${bf.id})`} />
                  <path d="M 102 84 C 138 22, 180 25, 182 50 C 184 75, 148 98, 102 94 Z" fill={`url(#innerWing_${bf.id})`} />
                  <path d="M 102 84 Q 145 45 178 52" stroke="#0F172A" strokeWidth="1.2" fill="none" opacity="0.6" />
                  <path d="M 102 84 Q 135 65 168 75" stroke="#0F172A" strokeWidth="1.2" fill="none" opacity="0.6" />
                  <circle cx="178" cy="30" r="2" fill="#FFFFFF" opacity="0.8" />
                  <circle cx="184" cy="42" r="1.8" fill="#FFFFFF" opacity="0.8" />

                  <path d="M 100 96 C 145 102, 175 125, 158 160 C 140 175, 108 140, 100 110 Z" fill={`url(#outerMargin_${bf.id})`} />
                  <path d="M 102 96 C 142 105, 168 125, 154 154 C 138 166, 110 136, 102 110 Z" fill={`url(#innerWing_${bf.id})`} />
                </g>

                {/* CENTRAL BODY & ANTENNAE */}
                <g className="butterfly-body">
                  <path d="M 98 76 Q 82 45 74 38" stroke="#020617" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                  <circle cx="73" cy="37" r="2" fill="#020617" />
                  <path d="M 102 76 Q 118 45 126 38" stroke="#020617" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                  <circle cx="127" cy="37" r="2" fill="#020617" />
                  <ellipse cx="100" cy="76" rx="4.5" ry="4.5" fill="#020617" />
                  <ellipse cx="100" cy="88" rx="5.5" ry="8.5" fill="#0F172A" stroke="#1E293B" strokeWidth="1" />
                  <ellipse cx="100" cy="108" rx="4.5" ry="14" fill="#020617" />
                </g>
              </svg>
            </div>
          </div>
        ))}

        {/* --- LIVE TRANSCRIPT OVERLAY IF CALL IS ACTIVE & TRANSCRIPTS EXIST --- */}
        {isCallActive && transcripts.length > 0 && (
          <div className="relative z-30 w-full bg-slate-900/90 border border-slate-800 rounded-xl p-3 backdrop-blur-md max-h-24 overflow-y-auto">
            <div className="flex items-center space-x-2 text-[11px] text-teal-400 font-semibold mb-1">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Live Conversation Stream</span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              <span className="font-semibold text-teal-300">
                {transcripts[transcripts.length - 1].sender === 'user' ? 'You: ' : 'Dania: '}
              </span>
              {transcripts[transcripts.length - 1].text}
            </p>
          </div>
        )}

        {/* Keyframe Styles for 3D Butterfly Wing Flapping */}
        <style>{`
          @keyframes wingFlapLeft {
            0% { transform: scaleX(1) rotateY(0deg); }
            100% { transform: scaleX(0.15) rotateY(70deg); }
          }
          @keyframes wingFlapRight {
            0% { transform: scaleX(1) rotateY(0deg); }
            100% { transform: scaleX(0.15) rotateY(-70deg); }
          }
        `}</style>
      </div>
    </div>
  );
};

