import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Papa from 'papaparse';
import { Download, FileUp, Play, RefreshCcw, Settings2 } from 'lucide-react';
import './styles.css';

type Row = Record<string, string>;
type ChartItem = { label: string; value: number };
type Frame = { time: string; items: ChartItem[] };

type Config = {
  timeColumn: string;
  labelColumn: string;
  valueColumn: string;
  topN: number;
  secondsPerFrame: number;
  title: string;
};

const demoCsv = `year,company,revenue\n2019,Apple,260\n2019,Microsoft,126\n2019,Amazon,281\n2019,Google,162\n2019,Meta,71\n2020,Apple,274\n2020,Microsoft,143\n2020,Amazon,386\n2020,Google,183\n2020,Meta,86\n2021,Apple,365\n2021,Microsoft,168\n2021,Amazon,469\n2021,Google,257\n2021,Meta,117\n2022,Apple,394\n2022,Microsoft,198\n2022,Amazon,514\n2022,Google,282\n2022,Meta,116\n2023,Apple,383\n2023,Microsoft,211\n2023,Amazon,574\n2023,Google,307\n2023,Meta,134\n2024,Apple,391\n2024,Microsoft,245\n2024,Amazon,638\n2024,Google,350\n2024,Meta,164`;

function parseCsv(text: string): Row[] {
  const result = Papa.parse<Row>(text, { header: true, skipEmptyLines: true });
  return (result.data || []).filter((row) => Object.values(row).some(Boolean));
}

function buildFrames(rows: Row[], config: Config): Frame[] {
  const grouped = new Map<string, ChartItem[]>();

  rows.forEach((row) => {
    const time = row[config.timeColumn];
    const label = row[config.labelColumn];
    const value = Number(row[config.valueColumn]);
    if (!time || !label || Number.isNaN(value)) return;
    if (!grouped.has(time)) grouped.set(time, []);
    grouped.get(time)!.push({ label, value });
  });

  return Array.from(grouped.entries())
    .sort(([a], [b]) => String(a).localeCompare(String(b), undefined, { numeric: true }))
    .map(([time, items]) => ({
      time,
      items: items.sort((a, b) => b.value - a.value).slice(0, config.topN),
    }));
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  config: Config,
  progress: number,
  width = 1280,
  height = 720
) {
  ctx.clearRect(0, 0, width, height);
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#101828');
  bg.addColorStop(1, '#1d2939');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px Inter, Arial';
  ctx.fillText(config.title || 'Animated Data Story', 70, 82);

  ctx.fillStyle = 'rgba(255,255,255,0.70)';
  ctx.font = '28px Inter, Arial';
  ctx.fillText(`Period: ${frame.time}`, 70, 125);

  const max = Math.max(...frame.items.map((i) => i.value), 1);
  const chartX = 330;
  const chartTop = 170;
  const barHeight = 54;
  const gap = 18;
  const maxWidth = width - chartX - 120;

  frame.items.forEach((item, index) => {
    const y = chartTop + index * (barHeight + gap);
    const barWidth = (item.value / max) * maxWidth * Math.min(progress, 1);
    const hue = (index * 47 + 205) % 360;

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = 'bold 26px Inter, Arial';
    ctx.fillText(item.label, 70, y + 37);

    ctx.fillStyle = `hsl(${hue} 75% 58%)`;
    roundRect(ctx, chartX, y, barWidth, barHeight, 14);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 25px Inter, Arial';
    ctx.fillText(formatNumber(item.value), chartX + barWidth + 18, y + 36);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '20px Inter, Arial';
  ctx.fillText('Generated with ChartFlow Studio', 70, height - 50);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, h / 2, Math.abs(w) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
}

function App() {
  const [rows, setRows] = useState<Row[]>(() => parseCsv(demoCsv));
  const columns = useMemo(() => Object.keys(rows[0] || {}), [rows]);
  const [config, setConfig] = useState<Config>({
    timeColumn: 'year',
    labelColumn: 'company',
    valueColumn: 'revenue',
    topN: 5,
    secondsPerFrame: 1.2,
    title: 'Revenue Race Demo',
  });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [status, setStatus] = useState('Upload a CSV or use the built-in sample dataset.');

  const frames = useMemo(() => buildFrames(rows, config), [rows, config]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || frames.length === 0) return;
    drawFrame(ctx, frames[0], config, 1);
  }, [frames, config]);

  async function handleUpload(file?: File) {
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsv(text);
    if (!parsed.length) {
      setStatus('No valid rows found. Please check your CSV headers and values.');
      return;
    }
    setRows(parsed);
    const detectedColumns = Object.keys(parsed[0] || {});
    setConfig((old) => ({
      ...old,
      timeColumn: detectedColumns[0] || old.timeColumn,
      labelColumn: detectedColumns[1] || old.labelColumn,
      valueColumn: detectedColumns[2] || old.valueColumn,
      title: file.name.replace(/\.csv$/i, ''),
    }));
    setStatus(`${parsed.length} rows imported from ${file.name}.`);
  }

  function playPreview() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || frames.length === 0) return;

    setIsPlaying(true);
    let frameIndex = 0;
    let start = performance.now();
    const frameDuration = config.secondsPerFrame * 1000;

    const animate = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / frameDuration, 1);
      drawFrame(ctx, frames[frameIndex], config, progress);
      if (progress >= 1) {
        frameIndex += 1;
        start = now;
      }
      if (frameIndex < frames.length) requestAnimationFrame(animate);
      else setIsPlaying(false);
    };
    requestAnimationFrame(animate);
  }

  async function exportVideo() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || frames.length === 0) return;

    setStatus('Recording video...');
    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'chartflow-animation.webm';
      a.click();
      URL.revokeObjectURL(url);
      setStatus('Video exported as WebM.');
    };

    recorder.start();
    for (const frame of frames) {
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const render = (now: number) => {
          const progress = Math.min((now - start) / (config.secondsPerFrame * 1000), 1);
          drawFrame(ctx, frame, config, progress);
          if (progress < 1) requestAnimationFrame(render);
          else resolve();
        };
        requestAnimationFrame(render);
      });
    }
    recorder.stop();
  }

  function resetDemo() {
    setRows(parseCsv(demoCsv));
    setConfig({ timeColumn: 'year', labelColumn: 'company', valueColumn: 'revenue', topN: 5, secondsPerFrame: 1.2, title: 'Revenue Race Demo' });
    setStatus('Demo dataset restored.');
  }

  return (
    <main className="page">
      <section className="hero">
        <div>
          <p className="eyebrow">CSV to animated chart video</p>
          <h1>ChartFlow Studio</h1>
          <p className="subtitle">Upload a CSV file, map your columns, preview a bar chart race, and export it as a short video.</p>
        </div>
        <label className="uploadButton">
          <FileUp size={20} /> Upload CSV
          <input type="file" accept=".csv" onChange={(e) => handleUpload(e.target.files?.[0])} />
        </label>
      </section>

      <section className="grid">
        <aside className="panel">
          <div className="panelTitle"><Settings2 size={18} /> Chart settings</div>
          <label>Title<input value={config.title} onChange={(e) => setConfig({ ...config, title: e.target.value })} /></label>
          <label>Time column<select value={config.timeColumn} onChange={(e) => setConfig({ ...config, timeColumn: e.target.value })}>{columns.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Label column<select value={config.labelColumn} onChange={(e) => setConfig({ ...config, labelColumn: e.target.value })}>{columns.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Value column<select value={config.valueColumn} onChange={(e) => setConfig({ ...config, valueColumn: e.target.value })}>{columns.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Top N<input type="number" min="2" max="12" value={config.topN} onChange={(e) => setConfig({ ...config, topN: Number(e.target.value) })} /></label>
          <label>Seconds per frame<input type="number" min="0.4" step="0.1" value={config.secondsPerFrame} onChange={(e) => setConfig({ ...config, secondsPerFrame: Number(e.target.value) })} /></label>
          <div className="actions">
            <button onClick={playPreview} disabled={isPlaying}><Play size={17} /> Preview</button>
            <button onClick={exportVideo}><Download size={17} /> Export</button>
            <button className="secondary" onClick={resetDemo}><RefreshCcw size={17} /> Reset</button>
          </div>
          <p className="status">{status}</p>
        </aside>

        <section className="canvasWrap">
          <canvas ref={canvasRef} width="1280" height="720" />
          <div className="dataNote">Expected CSV format: one time column, one category/label column, and one numeric value column.</div>
        </section>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
