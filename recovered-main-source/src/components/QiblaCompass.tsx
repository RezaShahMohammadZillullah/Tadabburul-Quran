import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  LocateFixed,
  Navigation,
  RotateCcw,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageCode, LocationInfo } from '../types/app';
import { calculateQibla, toLocalizedDigits } from '../utils/astronomy';

interface QiblaCompassProps {
  lang: LanguageCode;
  location: LocationInfo;
  onChangeLocation: (loc: LocationInfo) => void;
}

interface IOSOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface AbsoluteOrientationSensorInstance {
  quaternion?: [number, number, number, number] | null;
  start: () => void;
  stop: () => void;
  addEventListener: (type: string, listener: (ev: Event) => void) => void;
  removeEventListener: (type: string, listener: (ev: Event) => void) => void;
}

type SensorStatus =
  | 'checking'
  | 'ios-permission'
  | 'active'
  | 'relative-only'
  | 'unavailable';

const ALIGNMENT_TOLERANCE_DEG = 5;

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

function getScreenOrientationAngle(): number {
  const angle =
    typeof window !== 'undefined'
      ? (window.screen?.orientation?.angle ??
        (window as unknown as { orientation?: number }).orientation ??
        0)
      : 0;
  return normalizeDeg(Math.round(angle / 90) * 90);
}

/**
 * Computes clockwise North heading [0, 360) and device tilt (pitch, roll in deg)
 * from a W3C AbsoluteOrientationSensor quaternion (device -> Earth East-North-Up).
 */
function headingFromQuaternion(
  q: [number, number, number, number],
  screenAngle: number
): { heading: number; pitchDeg: number; rollDeg: number } | null {
  const [x, y, z, w] = q;
  if (![x, y, z, w].every(Number.isFinite)) return null;
  // Discard uninitialized identity placeholder before magnetometer locks
  if (Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6 && Math.abs(z) < 1e-6 && Math.abs(w - 1) < 1e-6) {
    return null;
  }

  let east = 0;
  let north = 0;
  if (screenAngle === 0) {
    east = 2 * (x * y - w * z);
    north = 1 - 2 * (x * x + z * z);
  } else if (screenAngle === 90) {
    east = 1 - 2 * (y * y + z * z);
    north = 2 * (x * y + w * z);
  } else if (screenAngle === 180) {
    east = -2 * (x * y - w * z);
    north = -(1 - 2 * (x * x + z * z));
  } else {
    east = -(1 - 2 * (y * y + z * z));
    north = -2 * (x * y + w * z);
  }

  if (Math.hypot(east, north) < 0.35) {
    east = -2 * (x * z + w * y);
    north = 2 * (w * x - y * z);
  }

  if (Math.hypot(east, north) < 1e-4) return null;

  const heading = normalizeDeg((Math.atan2(east, north) * 180) / Math.PI);

  const sinPitch = Math.max(-1, Math.min(1, 2 * (y * z + w * x)));
  const sinRoll = Math.max(-1, Math.min(1, -2 * (x * z - w * y)));
  const pitchDeg = (Math.asin(sinPitch) * 180) / Math.PI;
  const rollDeg = (Math.asin(sinRoll) * 180) / Math.PI;

  return { heading, pitchDeg, rollDeg };
}

/**
 * Computes tilt-compensated clockwise North heading [0, 360) from W3C
 * DeviceOrientation Euler angles (Z-X'-Y'': alpha, beta, gamma) in Earth ENU frame.
 */
function headingFromEuler(
  alpha: number,
  beta: number,
  gamma: number,
  screenAngle: number
): number | null {
  if (![alpha, beta, gamma].every(Number.isFinite)) return null;

  const d2r = Math.PI / 180;
  const a = alpha * d2r;
  const b = beta * d2r;
  const g = gamma * d2r;

  const sinA = Math.sin(a);
  const cosA = Math.cos(a);
  const sinB = Math.sin(b);
  const cosB = Math.cos(b);
  const sinG = Math.sin(g);
  const cosG = Math.cos(g);

  let east = 0;
  let north = 0;

  if (screenAngle === 0) {
    east = -sinA * cosB;
    north = cosA * cosB;
  } else if (screenAngle === 180) {
    east = sinA * cosB;
    north = -cosA * cosB;
  } else if (screenAngle === 90) {
    east = cosA * cosG - sinA * sinB * sinG;
    north = sinA * cosG + cosA * sinB * sinG;
  } else {
    east = -(cosA * cosG - sinA * sinB * sinG);
    north = -(sinA * cosG + cosA * sinB * sinG);
  }

  if (Math.hypot(east, north) < 0.35) {
    east = -cosA * sinG - sinA * sinB * cosG;
    north = -sinA * sinG + cosA * sinB * cosG;
  }

  if (Math.hypot(east, north) < 1e-4) return null;

  return normalizeDeg((Math.atan2(east, north) * 180) / Math.PI);
}

export const QiblaCompass: React.FC<QiblaCompassProps> = ({
  lang,
  location,
  onChangeLocation,
}) => {
  const t = TRANSLATIONS[lang].qibla;
  const tp = TRANSLATIONS[lang].prayers;

  const [displayHeading, setDisplayHeading] = useState<number>(0);
  const [mode, setMode] = useState<'live' | 'manual'>('live');
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>('checking');
  const [iosGranted, setIosGranted] = useState<boolean>(false);
  const [needsCalibration, setNeedsCalibration] = useState<boolean>(false);
  const [tilt, setTilt] = useState<{ pitch: number; roll: number } | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [calOffset, setCalOffset] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('noor_vartex_qibla_offset'));
      return Number.isFinite(v) ? Math.max(-45, Math.min(45, Math.round(v))) : 0;
    } catch {
      return 0;
    }
  });

  const calOffsetRef = useRef<number>(calOffset);
  calOffsetRef.current = calOffset;
  const lastRawHeadingRef = useRef<number | null>(null);
  const filteredSinRef = useRef<number>(0);
  const filteredCosRef = useRef<number>(1);
  const targetHeadingRef = useRef<number>(0);
  const visualHeadingRef = useRef<number>(0);
  const lastRenderedRef = useRef<number>(0);
  const hasReadingRef = useRef<boolean>(false);
  const modeRef = useRef<'live' | 'manual'>('live');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const qibla = useMemo(
    () => calculateQibla(location.latitude, location.longitude, lang),
    [location.latitude, location.longitude, lang]
  );

  // Smooth noise-damped angular interpolation without 0°/360° spin or jitter blur
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      if (modeRef.current === 'live' && hasReadingRef.current) {
        const delta = shortestAngleDelta(
          visualHeadingRef.current,
          targetHeadingRef.current
        );
        if (Math.abs(delta) > 0.25) {
          visualHeadingRef.current += delta * 0.18;
          if (Math.abs(visualHeadingRef.current - lastRenderedRef.current) >= 0.4) {
            lastRenderedRef.current = visualHeadingRef.current;
            setDisplayHeading(visualHeadingRef.current);
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Absolute compass sensor lifecycle:
  // Primary: iOS webkitCompassHeading or Android W3C deviceorientationabsolute (calibrated fused sensor)
  // Fallback (after 800ms if primary unavailable): Generic Sensor AbsoluteOrientationSensor
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (DevOrient && typeof DevOrient.requestPermission === 'function' && !iosGranted) {
      setSensorStatus('ios-permission');
      return;
    }

    let cancelled = false;
    let absSensor: AbsoluteOrientationSensorInstance | null = null;
    let hasPrimaryEventReading = false;
    let sawRelativeOnly = false;

    const pushHeading = (rawHeading: number) => {
      if (cancelled) return;
      lastRawHeadingRef.current = rawHeading;
      const adjustedHeading = normalizeDeg(rawHeading + calOffsetRef.current);
      const rad = (adjustedHeading * Math.PI) / 180;
      const s = Math.sin(rad);
      const c = Math.cos(rad);

      if (!hasReadingRef.current) {
        filteredSinRef.current = s;
        filteredCosRef.current = c;
        targetHeadingRef.current = adjustedHeading;
        visualHeadingRef.current = adjustedHeading;
        lastRenderedRef.current = adjustedHeading;
        hasReadingRef.current = true;
        if (modeRef.current === 'live') {
          setDisplayHeading(adjustedHeading);
        }
      } else {
        // Circular EMA filter absorbs ±1-3° raw magnetometer noise smoothly
        const alphaFilter = 0.24;
        filteredSinRef.current =
          filteredSinRef.current * (1 - alphaFilter) + s * alphaFilter;
        filteredCosRef.current =
          filteredCosRef.current * (1 - alphaFilter) + c * alphaFilter;
        targetHeadingRef.current = normalizeDeg(
          (Math.atan2(filteredSinRef.current, filteredCosRef.current) * 180) / Math.PI
        );
      }

      setSensorStatus('active');
    };

    // 1. W3C deviceorientationabsolute (standard Android Chrome / Edge / PWA compass)
    const onAbsoluteOrientation = (event: Event) => {
      if (cancelled) return;
      const e = event as IOSOrientationEvent;
      if (typeof e.beta === 'number' && typeof e.gamma === 'number') {
        setTilt({ pitch: e.beta, roll: e.gamma });
      }
      if (typeof e.alpha !== 'number' || e.absolute === false) return;

      const computed = headingFromEuler(
        e.alpha,
        e.beta ?? 0,
        e.gamma ?? 0,
        getScreenOrientationAngle()
      );
      if (computed !== null) {
        hasPrimaryEventReading = true;
        pushHeading(computed);
      }
    };

    // 2. Standard deviceorientation (iOS webkitCompassHeading or verified absolute=true)
    const onDeviceOrientation = (event: Event) => {
      if (cancelled) return;
      const e = event as IOSOrientationEvent;

      if (typeof e.beta === 'number' && typeof e.gamma === 'number') {
        setTilt({ pitch: e.beta, roll: e.gamma });
      }

      if (hasPrimaryEventReading) return;

      if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
        const acc = e.webkitCompassAccuracy;
        setNeedsCalibration(typeof acc === 'number' && (acc < 0 || acc > 25));
        hasPrimaryEventReading = true;
        pushHeading(normalizeDeg(e.webkitCompassHeading));
        return;
      }

      if (e.absolute === true && typeof e.alpha === 'number') {
        const computed = headingFromEuler(
          e.alpha,
          e.beta ?? 0,
          e.gamma ?? 0,
          getScreenOrientationAngle()
        );
        if (computed !== null) {
          hasPrimaryEventReading = true;
          pushHeading(computed);
        }
        return;
      }

      if (typeof e.alpha === 'number' && e.absolute === false) {
        sawRelativeOnly = true;
      }
    };

    window.addEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
    window.addEventListener('deviceorientation', onDeviceOrientation, true);

    // 3. Fallback to AbsoluteOrientationSensor only if deviceorientationabsolute didn't fire
    const fallbackTimer = window.setTimeout(() => {
      if (cancelled || hasPrimaryEventReading) return;

      const AbsSensorCtor = (
        window as unknown as {
          AbsoluteOrientationSensor?: new (opts?: {
            frequency?: number;
            referenceFrame?: string;
          }) => AbsoluteOrientationSensorInstance;
        }
      ).AbsoluteOrientationSensor;

      if (typeof AbsSensorCtor !== 'function') return;

      try {
        absSensor = new AbsSensorCtor({ frequency: 30, referenceFrame: 'device' });
        absSensor.addEventListener('reading', () => {
          if (cancelled || hasPrimaryEventReading || !absSensor?.quaternion) return;
          const result = headingFromQuaternion(
            absSensor.quaternion,
            getScreenOrientationAngle()
          );
          if (result) {
            setTilt({ pitch: result.pitchDeg, roll: result.rollDeg });
            pushHeading(result.heading);
          }
        });
        absSensor.addEventListener('error', () => {
          absSensor = null;
        });
        absSensor.start();
      } catch {
        absSensor = null;
      }
    }, 800);

    const statusTimer = window.setTimeout(() => {
      if (cancelled || hasReadingRef.current) return;
      setSensorStatus(sawRelativeOnly ? 'relative-only' : 'unavailable');
    }, 2200);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      window.clearTimeout(statusTimer);
      window.removeEventListener('deviceorientationabsolute', onAbsoluteOrientation, true);
      window.removeEventListener('deviceorientation', onDeviceOrientation, true);
      if (absSensor) {
        try {
          absSensor.stop();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [iosGranted]);

  const requestCompassPermission = async () => {
    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DevOrient && typeof DevOrient.requestPermission === 'function') {
      try {
        const res = await DevOrient.requestPermission();
        if (res === 'granted') {
          setIosGranted(true);
          setMode('live');
        }
      } catch {
        // user declined
      }
    }
  };

  const handleRefreshGPS = () => {
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || location.timezone;
        onChangeLocation({
          id: 'gps',
          nameEn: 'Current GPS Location',
          nameBn: 'বর্তমান GPS অবস্থান',
          countryEn: tz,
          countryBn: tz,
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          timezone: tz,
          source: 'gps',
        });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleResumeLive = () => {
    setMode('live');
    if (hasReadingRef.current) {
      visualHeadingRef.current = targetHeadingRef.current;
      lastRenderedRef.current = targetHeadingRef.current;
      setDisplayHeading(targetHeadingRef.current);
    }
  };

  const updateCalOffset = (next: number) => {
    const clamped = Math.max(-45, Math.min(45, Math.round(next)));
    setCalOffset(clamped);
    calOffsetRef.current = clamped;
    try {
      localStorage.setItem('noor_vartex_qibla_offset', String(clamped));
    } catch {
      // ignore
    }
    if (lastRawHeadingRef.current !== null && modeRef.current === 'live') {
      const adjusted = normalizeDeg(lastRawHeadingRef.current + clamped);
      const rad = (adjusted * Math.PI) / 180;
      filteredSinRef.current = Math.sin(rad);
      filteredCosRef.current = Math.cos(rad);
      targetHeadingRef.current = adjusted;
      visualHeadingRef.current = adjusted;
      lastRenderedRef.current = adjusted;
      setDisplayHeading(adjusted);
    }
  };

  const normalizedHeading = normalizeDeg(displayHeading);
  const turnDelta = shortestAngleDelta(normalizedHeading, qibla.bearingDegrees);
  const absDiff = Math.abs(turnDelta);
  const canGuideLive = mode === 'manual' || sensorStatus === 'active';
  const isAligned = canGuideLive && absDiff <= ALIGNMENT_TOLERANCE_DEG;

  const isPhoneLevel =
    tilt === null || (Math.abs(tilt.pitch) <= 28 && Math.abs(tilt.roll) <= 28);

  const bubbleX = tilt ? Math.max(-14, Math.min(14, (tilt.roll / 45) * 14)) : 0;
  const bubbleY = tilt ? Math.max(-14, Math.min(14, (tilt.pitch / 45) * 14)) : 0;

  let guidanceText: string = t.turnSlightly;
  if (isAligned) {
    guidanceText = t.facingQibla;
  } else if (canGuideLive) {
    const degRounded = toLocalizedDigits(Math.round(absDiff), lang);
    guidanceText =
      turnDelta > 0
        ? `${t.turnRight} (+${degRounded}° →)`
        : `← ${t.turnLeft} (${degRounded}°)`;
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-center">
        {/* Compass Dial Area */}
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-8 flex flex-col items-center">
          <div className="text-center max-w-md mb-4 sm:mb-5">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
              {t.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {t.subtitle}
            </p>
          </div>

          {/* Crisp Native Vector SVG Qibla Compass (NO CSS transform GPU raster blur) */}
          <div className="relative w-64 h-64 sm:w-80 sm:h-80 flex items-center justify-center">
            {/* Fixed Top Pointer (12 o'clock / Phone Front) */}
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none">
              <div
                className={`w-0 h-0 border-l-[8px] border-r-[8px] border-t-[13px] border-l-transparent border-r-transparent transition-colors ${
                  isAligned
                    ? 'border-t-emerald-600 dark:border-t-amber-400'
                    : 'border-t-slate-500 dark:border-t-slate-400'
                }`}
              />
            </div>

            {/* Subtle Center-to-Top Sight Line */}
            <div
              className={`absolute top-2 left-1/2 -translate-x-1/2 w-[1.5px] h-[calc(50%-8px)] z-10 pointer-events-none transition-opacity ${
                isAligned
                  ? 'bg-emerald-500/75 dark:bg-amber-400/80 opacity-100'
                  : 'bg-slate-400/25 dark:bg-slate-500/25 opacity-60'
              }`}
            />

            <svg
              viewBox="0 0 320 320"
              className="w-full h-full"
              shapeRendering="geometricPrecision"
              aria-label="Qibla Compass Rose"
            >
              {/* Static outer alignment bezel */}
              <circle
                cx="160"
                cy="160"
                r="146"
                className={`fill-none stroke-2 transition-colors ${
                  isAligned
                    ? 'stroke-emerald-600 dark:stroke-amber-400'
                    : 'stroke-emerald-950/15 dark:stroke-emerald-200/20'
                }`}
              />
              <circle
                cx="160"
                cy="160"
                r="126"
                className="fill-emerald-50/40 dark:fill-[#07110E]/70 stroke-emerald-950/10 dark:stroke-emerald-200/10"
                strokeWidth="1"
              />

              {/* Rotating Vector Compass Rose + Kaaba Needle */}
              <g transform={`rotate(${-displayHeading} 160 160)`}>
                {/* Degree Ticks */}
                {Array.from({ length: 72 }, (_, idx) => {
                  const angle = idx * 5;
                  const major = angle % 30 === 0;
                  const r1 = major ? 131 : 138;
                  const r2 = 144;
                  const rad = (angle * Math.PI) / 180;
                  return (
                    <line
                      key={angle}
                      x1={160 + r1 * Math.sin(rad)}
                      y1={160 - r1 * Math.cos(rad)}
                      x2={160 + r2 * Math.sin(rad)}
                      y2={160 - r2 * Math.cos(rad)}
                      className={
                        major
                          ? 'stroke-emerald-800/55 dark:stroke-emerald-300/65'
                          : 'stroke-slate-400/40 dark:stroke-slate-600/50'
                      }
                      strokeWidth={major ? 2 : 1}
                    />
                  );
                })}

                {/* Cardinal Labels */}
                <text
                  x="160"
                  y="34"
                  textAnchor="middle"
                  className="fill-red-600 dark:fill-amber-400 text-xs font-bold"
                >
                  {t.compassNorth}
                </text>
                <text
                  x="288"
                  y="164"
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-xs font-semibold"
                >
                  {t.compassEast}
                </text>
                <text
                  x="160"
                  y="294"
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-xs font-semibold"
                >
                  {t.compassSouth}
                </text>
                <text
                  x="32"
                  y="164"
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-xs font-semibold"
                >
                  {t.compassWest}
                </text>

                {/* Qibla Bearing Needle */}
                <g transform={`rotate(${qibla.bearingDegrees} 160 160)`}>
                  <line
                    x1="160"
                    y1="160"
                    x2="160"
                    y2="52"
                    className={
                      isAligned
                        ? 'stroke-emerald-600 dark:stroke-amber-400'
                        : 'stroke-emerald-700 dark:stroke-emerald-400'
                    }
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  {/* Kaaba Icon at tip */}
                  <rect
                    x="147"
                    y="36"
                    width="26"
                    height="26"
                    rx="4"
                    className="fill-slate-900 stroke-amber-400"
                    strokeWidth="2.5"
                  />
                  <line
                    x1="147"
                    y1="44"
                    x2="173"
                    y2="44"
                    stroke="#F5D076"
                    strokeWidth="2.5"
                  />
                </g>
              </g>

              {/* Center Pivot */}
              <circle
                cx="160"
                cy="160"
                r="10"
                className="fill-emerald-800 dark:fill-amber-400"
              />
              <circle cx="160" cy="160" r="4" className="fill-white dark:fill-[#07110E]" />
            </svg>
          </div>

          {/* Spirit-Level Flatness Indicator */}
          {tilt && mode === 'live' && (
            <div className="mt-3 flex items-center gap-2.5 text-xs">
              <div
                className={`relative w-8 h-8 rounded-full border flex items-center justify-center ${
                  isPhoneLevel
                    ? 'border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/50'
                    : 'border-amber-500/60 bg-amber-50/70 dark:bg-amber-950/40'
                }`}
                aria-hidden="true"
              >
                <div className="w-3 h-3 rounded-full border border-slate-400/40" />
                <div
                  className={`absolute w-2.5 h-2.5 rounded-full transition-transform duration-75 ${
                    isPhoneLevel ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-amber-600'
                  }`}
                  style={{ transform: `translate(${bubbleX}px, ${bubbleY}px)` }}
                />
              </div>
              <span
                className={
                  isPhoneLevel
                    ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                    : 'text-amber-700 dark:text-amber-300 font-medium'
                }
              >
                {isPhoneLevel ? t.levelFlat : t.levelTilt}
              </span>
            </div>
          )}

          {/* Alignment Feedback */}
          <div
            className={`mt-4 px-4 py-3 rounded-2xl text-center text-sm font-medium transition-colors w-full max-w-md ${
              isAligned
                ? 'bg-emerald-700 text-white dark:bg-emerald-600 shadow-sm'
                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100'
            }`}
          >
            {guidanceText}
          </div>

          {sensorStatus === 'ios-permission' && (
            <button
              type="button"
              onClick={requestCompassPermission}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>{t.enableCompass}</span>
            </button>
          )}
        </section>

        {/* Right Info & Manual Calibration Panel */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.kaabaAngle}</p>
                <p className="text-2xl font-bold tabular-nums text-emerald-900 dark:text-amber-300 mt-1">
                  {toLocalizedDigits(qibla.bearingDegrees.toFixed(1), lang)}°
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {qibla.cardinalDirection} · {t.degreesFromNorth}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.distanceKaaba}</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {toLocalizedDigits(qibla.distanceKm.toLocaleString(), lang)} {t.kmUnit}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {lang === 'bn' ? location.nameBn : location.nameEn}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-emerald-950/10 dark:border-emerald-100/10 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5 flex-1 min-w-[180px]">
                {sensorStatus === 'relative-only' && (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <span>
                  {sensorStatus === 'active'
                    ? needsCalibration
                      ? t.calibrationAlert
                      : t.sensorActive
                    : sensorStatus === 'checking'
                      ? t.sensorChecking
                      : sensorStatus === 'relative-only'
                        ? t.sensorRelativeOnly
                        : t.sensorFallback}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRefreshGPS}
                disabled={locating}
                className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{locating ? tp.detecting : tp.detectGPS}</span>
              </button>
            </div>
          </section>

          {/* Manual Heading Tester */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="manual-heading-slider"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5 text-emerald-700 dark:text-amber-300" />
                <span>{t.manualHeading}</span>
              </label>
              <div className="flex items-center gap-2">
                {mode === 'manual' && sensorStatus === 'active' && (
                  <button
                    type="button"
                    onClick={handleResumeLive}
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/60 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t.resumeLive}</span>
                  </button>
                )}
                <span className="text-sm font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                  {toLocalizedDigits(Math.round(normalizedHeading), lang)}°
                </span>
              </div>
            </div>
            <input
              id="manual-heading-slider"
              type="range"
              min={0}
              max={359}
              value={Math.round(normalizedHeading) % 360}
              onChange={(e) => {
                const next = Number(e.target.value);
                setMode('manual');
                visualHeadingRef.current = next;
                lastRenderedRef.current = next;
                setDisplayHeading(next);
              }}
              className="w-full h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
            />
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 pt-1">
              {t.calibrationTip}
            </p>

            {/* Fine Magnetic Calibration (±30°) preserved from v19 */}
            <div className="pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {lang === 'bn' ? 'চৌম্বকীয় সূক্ষ্ম সমন্বয়' : 'Magnetic Calibration Offset'}
                </span>
                <span className="text-xs font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                  {calOffset > 0 ? '+' : ''}
                  {toLocalizedDigits(calOffset, lang)}°
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateCalOffset(calOffset - 1)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-800 text-xs font-medium cursor-pointer"
                >
                  {lang === 'bn' ? '-১°' : '-1°'}
                </button>
                <input
                  type="range"
                  min={-30}
                  max={30}
                  value={calOffset}
                  aria-label={lang === 'bn' ? 'চৌম্বকীয় সূক্ষ্ম সমন্বয়' : 'Magnetic Calibration Offset'}
                  onChange={(ev) => updateCalOffset(Number(ev.target.value))}
                  className="flex-1 h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => updateCalOffset(calOffset + 1)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-800 text-xs font-medium cursor-pointer"
                >
                  {lang === 'bn' ? '+১°' : '+1°'}
                </button>
                <button
                  type="button"
                  onClick={() => updateCalOffset(0)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-800 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {lang === 'bn' ? 'রিসেট' : 'Reset'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
