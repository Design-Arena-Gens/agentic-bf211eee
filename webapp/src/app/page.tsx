"use client";

import {
  ChangeEvent,
  CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const HD_WIDTH = 1920;
const HD_HEIGHT = 1080;
const FPS = 30;
const MAX_DURATION_SECONDS = 60 * 10;
const MAX_TOTAL_FRAMES = FPS * MAX_DURATION_SECONDS;

type TextElement = {
  id: string;
  content: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  color: string;
  opacity: number;
  letterSpacing: number;
  lineHeight: number;
  textAlign: CanvasTextAlign;
};

type Frame = {
  id: string;
  background: string;
  durationFrames: number;
  elements: TextElement[];
};

type PlaybackState = {
  frameIndex: number;
  frameTick: number;
};

const FONT_CHOICES = [
  "Inter",
  "Arial",
  "Helvetica",
  "Georgia",
  "Courier New",
  "Impact",
];

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const createFrame = (overrides?: Partial<Frame>): Frame => ({
  id: createId(),
  background: "#111827",
  durationFrames: FPS,
  elements: [],
  ...overrides,
});

const createTextElement = (overrides?: Partial<TextElement>): TextElement => ({
  id: createId(),
  content: "New Text",
  x: 50,
  y: 50,
  fontSize: 96,
  fontFamily: "Inter",
  fontWeight: 700,
  color: "#ffffff",
  opacity: 1,
  letterSpacing: 0,
  lineHeight: 1.1,
  textAlign: "center",
  ...overrides,
});

const formatDuration = (totalFrames: number) => {
  const totalSeconds = totalFrames / FPS;
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = Math.floor(totalSeconds % 60)
    .toString()
    .padStart(2, "0");
  const milli = Math.floor((totalSeconds % 1) * 1000)
    .toString()
    .padStart(3, "0");
  return `${minutes}:${seconds}.${milli}`;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export default function Home() {
  const initialFrame = useMemo(() => createFrame(), []);
  const [frames, setFrames] = useState<Frame[]>(() => [initialFrame]);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(
    initialFrame.id,
  );
  const [playback, setPlayback] = useState<PlaybackState>({
    frameIndex: 0,
    frameTick: 0,
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [previewWidth, setPreviewWidth] = useState(960);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!previewRef.current) {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setPreviewWidth(entry.contentRect.width);
      }
    });
    observer.observe(previewRef.current);
    return () => observer.disconnect();
  }, []);

  const totalFrames = useMemo(
    () => frames.reduce((sum, frame) => sum + frame.durationFrames, 0),
    [frames],
  );

  const selectedFrame = useMemo(() => {
    const fallback = frames[Math.min(playback.frameIndex, frames.length - 1)];
    return (
      frames.find((frame) => frame.id === selectedFrameId) ?? fallback ?? null
    );
  }, [frames, selectedFrameId, playback.frameIndex]);

  const playingFrame =
    frames[Math.min(playback.frameIndex, frames.length - 1)] ?? selectedFrame;

  useEffect(() => {
    if (!isPlaying || frames.length === 0) {
      return;
    }
    const tick = () => {
      setPlayback((prev) => {
        const current = frames[prev.frameIndex];
        if (!current) {
          setIsPlaying(false);
          return prev;
        }
        const nextTick = prev.frameTick + 1;
        if (nextTick < current.durationFrames) {
          return { frameIndex: prev.frameIndex, frameTick: nextTick };
        }
        if (prev.frameIndex + 1 < frames.length) {
          return { frameIndex: prev.frameIndex + 1, frameTick: 0 };
        }
        setIsPlaying(false);
        return {
          frameIndex: prev.frameIndex,
          frameTick: current.durationFrames - 1,
        };
      });
    };
    const interval = window.setInterval(tick, 1000 / FPS);
    return () => window.clearInterval(interval);
  }, [isPlaying, frames]);

  const previewScale = previewWidth / HD_WIDTH;

  const handleSelectFrame = (frameId: string) => {
    const index = frames.findIndex((frame) => frame.id === frameId);
    if (index === -1) return;
    setSelectedFrameId(frameId);
    setPlayback({ frameIndex: index, frameTick: 0 });
    setIsPlaying(false);
  };

  const updateFrame = (frameId: string, updater: (frame: Frame) => Frame) => {
    setFrames((prev) => {
      const index = prev.findIndex((frame) => frame.id === frameId);
      if (index === -1) return prev;
      const updated = updater(prev[index]);
      const next = [...prev];
      next[index] = updated;
      return next;
    });
  };

  const handleAddFrame = (duration?: number) => {
    const targetDuration = duration ?? FPS;
    const newTotal = totalFrames + targetDuration;
    if (newTotal > MAX_TOTAL_FRAMES) {
      window.alert("Adding this frame would exceed the 10 minute limit.");
      return;
    }
    setFrames((prev) => {
      const index = selectedFrame
        ? prev.findIndex((frame) => frame.id === selectedFrame.id)
        : prev.length - 1;
      const insertIndex = index >= 0 ? index + 1 : prev.length;
      const next = [...prev];
      next.splice(
        insertIndex,
        0,
        createFrame({ durationFrames: targetDuration }),
      );
      setSelectedFrameId(next[insertIndex].id);
      setPlayback({ frameIndex: insertIndex, frameTick: 0 });
      return next;
    });
  };

  const handleDuplicateFrame = (frameId: string) => {
    const frame = frames.find((f) => f.id === frameId);
    if (!frame) return;
    const clone: Frame = {
      ...createFrame({
        background: frame.background,
        durationFrames: frame.durationFrames,
      }),
      elements: frame.elements.map((element) => ({
        ...element,
        id: createId(),
      })),
    };
    const newTotal = totalFrames + clone.durationFrames;
    if (newTotal > MAX_TOTAL_FRAMES) {
      window.alert("Duplicating this frame would exceed the 10 minute limit.");
      return;
    }
    setFrames((prev) => {
      const index = prev.findIndex((f) => f.id === frameId);
      if (index === -1) return prev;
      const next = [...prev];
      next.splice(index + 1, 0, clone);
      setSelectedFrameId(clone.id);
      setPlayback({ frameIndex: index + 1, frameTick: 0 });
      return next;
    });
  };

  const handleDeleteFrame = (frameId: string) => {
    if (frames.length <= 1) {
      window.alert("A video needs at least one frame.");
      return;
    }
    setFrames((prev) => {
      const index = prev.findIndex((frame) => frame.id === frameId);
      if (index === -1) return prev;
      const next = prev.filter((frame) => frame.id !== frameId);
      const newIndex = clamp(index - 1, 0, next.length - 1);
      const nextFrame = next[newIndex];
      setSelectedFrameId(nextFrame?.id ?? null);
      setPlayback({ frameIndex: newIndex, frameTick: 0 });
      return next;
    });
  };

  const handleMoveFrame = (frameId: string, direction: -1 | 1) => {
    setFrames((prev) => {
      const index = prev.findIndex((frame) => frame.id === frameId);
      if (index === -1) return prev;
      const newIndex = index + direction;
      if (newIndex < 0 || newIndex >= prev.length) return prev;
      const next = [...prev];
      const [frame] = next.splice(index, 1);
      next.splice(newIndex, 0, frame);
      setPlayback({ frameIndex: newIndex, frameTick: 0 });
      return next;
    });
  };

  const handleAddText = () => {
    if (!selectedFrame) return;
    updateFrame(selectedFrame.id, (frame) => ({
      ...frame,
      elements: [...frame.elements, createTextElement()],
    }));
  };

  const handleUpdateText = (
    textId: string,
    updater: (text: TextElement) => TextElement,
  ) => {
    if (!selectedFrame) return;
    updateFrame(selectedFrame.id, (frame) => ({
      ...frame,
      elements: frame.elements.map((element) =>
        element.id === textId ? updater(element) : element,
      ),
    }));
  };

  const handleDeleteText = (textId: string) => {
    if (!selectedFrame) return;
    updateFrame(selectedFrame.id, (frame) => ({
      ...frame,
      elements: frame.elements.filter((element) => element.id !== textId),
    }));
  };

  const locateFrameByOffset = (offset: number) => {
    let running = 0;
    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      const frameEnd = running + frame.durationFrames;
      if (offset < frameEnd) {
        return {
          frameIndex: i,
          frameTick: offset - running,
        };
      }
      running = frameEnd;
    }
    const lastIndex = frames.length - 1;
    const lastFrame = frames[lastIndex];
    return {
      frameIndex: clamp(lastIndex, 0, frames.length - 1),
      frameTick: Math.max(0, lastFrame?.durationFrames ?? 1) - 1,
    };
  };

  const playbackOffset = useMemo(() => {
    if (frames.length === 0) return 0;
    let offset = 0;
    for (let i = 0; i < playback.frameIndex; i++) {
      offset += frames[i]?.durationFrames ?? 0;
    }
    return offset + playback.frameTick;
  }, [frames, playback.frameIndex, playback.frameTick]);

  const drawFrameToCanvas = (frame: Frame, context: CanvasRenderingContext2D) => {
    context.fillStyle = frame.background;
    context.fillRect(0, 0, HD_WIDTH, HD_HEIGHT);
    frame.elements.forEach((element) => {
      context.save();
      context.globalAlpha = element.opacity;
      context.fillStyle = element.color;
      context.font = `${element.fontWeight} ${element.fontSize}px "${element.fontFamily}"`;
      context.textBaseline = "middle";
      context.textAlign = element.textAlign;
      const x = (element.x / 100) * HD_WIDTH;
      const y = (element.y / 100) * HD_HEIGHT;
      const lines = element.content.split("\n");
      const lineHeight = element.fontSize * element.lineHeight;
      lines.forEach((line, index) => {
        const lineY = y + (index - (lines.length - 1) / 2) * lineHeight;
        context.fillText(line, x, lineY);
      });
      context.restore();
    });
  };

  const handleExport = async () => {
    if (frames.length === 0) return;
    if (!exportCanvasRef.current) return;
    if (isExporting) return;

    const canvas = exportCanvasRef.current;
    const context = canvas.getContext("2d");
    if (!context) return;

    if (typeof MediaRecorder === "undefined") {
      window.alert("MediaRecorder is not supported in this browser.");
      return;
    }

    const stream = canvas.captureStream(FPS);
    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder;

    try {
      recorder = new MediaRecorder(stream, {
        mimeType: "video/webm;codecs=vp9",
        videoBitsPerSecond: 8_000_000,
      });
    } catch (error) {
      console.error(error);
      window.alert(
        "Unable to start the exporter. Try a different browser (Chrome or Edge recommended).",
      );
      return;
    }

    setIsExporting(true);
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `render-${Date.now()}.webm`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setIsExporting(false);
    };

    recorder.start();

    let offset = 0;
    const renderNext = () => {
      if (offset >= totalFrames) {
        recorder.stop();
        return;
      }
      const { frameIndex } = locateFrameByOffset(offset);
      const frame = frames[frameIndex];
      drawFrameToCanvas(frame, context);
      offset += 1;
      window.setTimeout(renderNext, 1000 / FPS);
    };

    drawFrameToCanvas(frames[0], context);
    renderNext();
  };

  const handleScrub = (event: ChangeEvent<HTMLInputElement>) => {
    const value = Number(event.target.value);
    const { frameIndex, frameTick } = locateFrameByOffset(value);
    setPlayback({ frameIndex, frameTick });
    setSelectedFrameId(frames[frameIndex]?.id ?? null);
    setIsPlaying(false);
  };

  const handleDurationChange = (seconds: number) => {
    if (!selectedFrame) return;
    const durationFrames = clamp(
      Math.round(seconds * FPS),
      1,
      MAX_TOTAL_FRAMES,
    );
    setFrames((prev) => {
      const index = prev.findIndex((frame) => frame.id === selectedFrame.id);
      if (index === -1) return prev;
      const nextTotal =
        prev.reduce((sum, frame, frameIndex) => {
          if (frameIndex === index) {
            return sum + durationFrames;
          }
          return sum + frame.durationFrames;
        }, 0);
      if (nextTotal > MAX_TOTAL_FRAMES) {
        window.alert("That duration would exceed the 10 minute limit.");
        return prev;
      }
      const next = [...prev];
      next[index] = { ...prev[index], durationFrames };
      return next;
    });
  };

  const totalDurationLabel = formatDuration(totalFrames);

  const inspectorFrame = selectedFrame ?? frames[0] ?? null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-white/10 bg-slate-950/60 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              FrameForge Studio
            </h1>
            <p className="text-sm text-slate-400 sm:text-base">
              Build precise 1080p sequences frame by frame and export up to 10
              minutes of HD video.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-white/10 px-3 py-2 text-xs">
              <div className="font-semibold text-slate-200">Timeline</div>
              <div className="font-mono text-slate-300">
                {frames.length} framesets • {totalDurationLabel}
              </div>
            </div>
            <button
              onClick={() => handleAddFrame()}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-emerald-950 transition hover:bg-emerald-400"
            >
              Add Frame
            </button>
            <button
              onClick={handleExport}
              disabled={isExporting || frames.length === 0}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
            >
              {isExporting ? "Exporting…" : "Export HD .webm"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-8 pb-24">
        <section className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-4">
            <div
              ref={previewRef}
              className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-xl"
              style={{
                background: playingFrame?.background ?? "#000000",
              }}
            >
              {(playingFrame ?? inspectorFrame)?.elements.map((element) => (
                <div
                  key={element.id}
                  className="absolute whitespace-pre-wrap"
                    style={
                      {
                        left: `${element.x}%`,
                        top: `${element.y}%`,
                        transform: "translate(-50%, -50%)",
                        color: element.color,
                        opacity: element.opacity,
                    fontSize: `${element.fontSize * previewScale}px`,
                    fontFamily: element.fontFamily,
                    fontWeight: element.fontWeight,
                    letterSpacing: `${element.letterSpacing}px`,
                    lineHeight: element.lineHeight,
                    textAlign: element.textAlign,
                    width:
                      element.textAlign === "center" ? "auto" : "max-content",
                  } as CSSProperties}
                >
                  {element.content}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/50 p-4">
              <button
                onClick={() => {
                  if (isPlaying) {
                    setIsPlaying(false);
                    return;
                  }
                  setPlayback((prev) => ({
                    frameIndex: prev.frameIndex,
                    frameTick: prev.frameTick,
                  }));
                  setIsPlaying(true);
                }}
                className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-indigo-950 transition hover:bg-indigo-400"
              >
                {isPlaying ? "Pause" : "Play"}
              </button>
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setPlayback((prev) => ({
                    frameIndex: prev.frameIndex,
                    frameTick: 0,
                  }));
                }}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-white/40 hover:text-white"
              >
                Reset Frame
              </button>
              <div className="ml-auto flex items-center gap-4">
                <div className="text-xs uppercase tracking-wide text-slate-400">
                  FPS {FPS}
                </div>
                <div className="rounded-lg border border-white/10 px-3 py-2 font-mono text-sm text-slate-200">
                  {formatDuration(playbackOffset)}
                </div>
              </div>
              <div className="w-full">
                <input
                  type="range"
                  min={0}
                  max={Math.max(totalFrames - 1, 1)}
                  value={playbackOffset}
                  onChange={handleScrub}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-indigo-500"
                />
              </div>
            </div>
          </div>

          <aside className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-slate-900/50 p-6">
            <div>
              <h2 className="text-lg font-semibold text-white">Frame Settings</h2>
              <p className="text-sm text-slate-400">
                Adjust background, duration, and layers for the selected frame.
              </p>
            </div>

            {inspectorFrame ? (
              <div className="flex flex-col gap-6">
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-slate-200">
                    Background
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={inspectorFrame.background}
                      onChange={(event) =>
                        updateFrame(inspectorFrame.id, (frame) => ({
                          ...frame,
                          background: event.target.value,
                        }))
                      }
                      className="h-10 w-16 rounded border border-white/10 bg-transparent p-0"
                    />
                    <input
                      type="text"
                      value={inspectorFrame.background}
                      onChange={(event) =>
                        updateFrame(inspectorFrame.id, (frame) => ({
                          ...frame,
                          background: event.target.value,
                        }))
                      }
                      className="flex-1 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white outline-none ring-indigo-400 placeholder:text-slate-500 focus:ring-2"
                      placeholder="#111827"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-medium text-slate-200">
                    Duration (seconds)
                  </label>
                  <input
                    type="number"
                    min={1 / FPS}
                    step={0.1}
                    value={(inspectorFrame.durationFrames / FPS).toFixed(2)}
                    onChange={(event) =>
                      handleDurationChange(Number(event.target.value))
                    }
                    className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white outline-none ring-indigo-400 focus:ring-2"
                  />
                  <p className="text-xs text-slate-400">
                    This frame currently spans {inspectorFrame.durationFrames}{" "}
                    ticks (@{FPS}fps).
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleDuplicateFrame(inspectorFrame.id)}
                    className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/30 hover:text-white"
                  >
                    Duplicate
                  </button>
                  <button
                    onClick={() => handleMoveFrame(inspectorFrame.id, -1)}
                    className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/30 hover:text-white"
                  >
                    Move Up
                  </button>
                  <button
                    onClick={() => handleMoveFrame(inspectorFrame.id, 1)}
                    className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/30 hover:text-white"
                  >
                    Move Down
                  </button>
                  <button
                    onClick={() => handleDeleteFrame(inspectorFrame.id)}
                    className="rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:border-rose-400 hover:text-rose-200"
                  >
                    Delete
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
                    Text Layers
                  </h3>
                  <button
                    onClick={handleAddText}
                    className="rounded bg-white/10 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Add Text
                  </button>
                </div>

                <div className="flex flex-col gap-4">
                  {inspectorFrame.elements.length === 0 && (
                    <div className="rounded-lg border border-dashed border-white/20 p-4 text-sm text-slate-400">
                      No text layers yet. Add one to start designing this frame.
                    </div>
                  )}
                  {inspectorFrame.elements.map((element, index) => (
                    <div
                      key={element.id}
                      className="rounded-lg border border-white/10 bg-slate-900/70 p-4"
                  >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Text {index + 1}
                        </span>
                        <button
                          onClick={() => handleDeleteText(element.id)}
                          className="text-xs font-semibold text-rose-300 transition hover:text-rose-200"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center gap-3">
                          <label className="text-xs uppercase tracking-wide text-slate-400">
                            Content
                          </label>
                          <textarea
                            value={element.content}
                            onChange={(event) =>
                              handleUpdateText(element.id, (text) => ({
                                ...text,
                                content: event.target.value,
                              }))
                            }
                            rows={3}
                            className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none ring-indigo-400 focus:ring-2"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">X position (%)</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={element.x}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  x: Number(event.target.value),
                                }))
                              }
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Y position (%)</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={element.y}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  y: Number(event.target.value),
                                }))
                              }
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Font size (px)</span>
                            <input
                              type="number"
                              min={12}
                              max={300}
                              value={element.fontSize}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  fontSize: Number(event.target.value),
                                }))
                              }
                              className="rounded border border-white/10 bg-slate-950 px-3 py-1 text-sm text-white outline-none focus:border-indigo-400"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Font weight</span>
                            <input
                              type="number"
                              min={100}
                              max={900}
                              step={100}
                              value={element.fontWeight}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  fontWeight: Number(event.target.value),
                                }))
                              }
                              className="rounded border border-white/10 bg-slate-950 px-3 py-1 text-sm text-white outline-none focus:border-indigo-400"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Opacity</span>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={element.opacity}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  opacity: Number(event.target.value),
                                }))
                              }
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">
                              Letter spacing (px)
                            </span>
                            <input
                              type="number"
                              min={-10}
                              max={40}
                              step={0.1}
                              value={element.letterSpacing}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  letterSpacing: Number(event.target.value),
                                }))
                              }
                              className="rounded border border-white/10 bg-slate-950 px-3 py-1 text-sm text-white outline-none focus:border-indigo-400"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Line height</span>
                            <input
                              type="number"
                              min={0.8}
                              max={2}
                              step={0.05}
                              value={element.lineHeight}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  lineHeight: Number(event.target.value),
                                }))
                              }
                              className="rounded border border-white/10 bg-slate-950 px-3 py-1 text-sm text-white outline-none focus:border-indigo-400"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Alignment</span>
                            <select
                              value={element.textAlign}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  textAlign: event.target.value as CanvasTextAlign,
                                }))
                              }
                              className="rounded border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
                            >
                              <option value="left">Left</option>
                              <option value="center">Center</option>
                              <option value="right">Right</option>
                            </select>
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Font family</span>
                            <select
                              value={element.fontFamily}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  fontFamily: event.target.value,
                                }))
                              }
                              className="rounded border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
                            >
                              {FONT_CHOICES.map((font) => (
                                <option key={font} value={font}>
                                  {font}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Color</span>
                            <input
                              type="color"
                              value={element.color}
                              onChange={(event) =>
                                handleUpdateText(element.id, (text) => ({
                                  ...text,
                                  color: event.target.value,
                                }))
                              }
                              className="h-10 w-full rounded border border-white/10 bg-transparent p-0"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-400">
                Select or create a frame to begin editing.
              </div>
            )}
          </aside>
        </section>

        <section className="rounded-2xl border border-white/10 bg-slate-900/40 p-6">
          <h2 className="mb-4 text-lg font-semibold text-white">Timeline</h2>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
              <span>Frame</span>
              <span>Duration</span>
            </div>
            <div className="flex flex-col gap-2">
              {frames.map((frame, index) => {
                const startOffset = frames
                  .slice(0, index)
                  .reduce((sum, current) => sum + current.durationFrames, 0);
                const isActive = frame.id === inspectorFrame?.id;
                return (
                  <button
                    key={frame.id}
                    onClick={() => handleSelectFrame(frame.id)}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                      isActive
                        ? "border-indigo-400/60 bg-indigo-500/10"
                        : "border-white/5 bg-white/5 hover:border-white/20 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="h-10 w-16 rounded border border-white/10"
                        style={{ background: frame.background }}
                      />
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Frame {index + 1}
                        </div>
                        <div className="text-xs text-slate-400">
                          Starts at {formatDuration(startOffset)}
                        </div>
                      </div>
                    </div>
                    <div className="text-xs font-mono text-slate-300">
                      {(frame.durationFrames / FPS).toFixed(2)}s
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <canvas
        ref={exportCanvasRef}
        width={HD_WIDTH}
        height={HD_HEIGHT}
        className="hidden"
      />
    </div>
  );
}
