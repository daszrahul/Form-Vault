import React, { useEffect, useState } from 'react';
import {
  Wand2,
  Download,
  Save,
  RotateCw,
  Upload,
  BookmarkPlus,
} from 'lucide-react';
import type {
  DimensionUnit,
  ExamPreset,
  OutputFormat,
  Profile,
} from '../types/vault';
import { BUILTIN_PRESETS } from '../data/presets';

interface DocumentStudioProps {
  profile: Profile;
  initialFileId?: string;
  customPresets: ExamPreset[];
  onSaveCustomPreset: (preset: ExamPreset) => void;
  onSavedToProfile: () => void;
}

export const DocumentStudio: React.FC<DocumentStudioProps> = ({
  profile,
  initialFileId,
  customPresets,
  onSaveCustomPreset,
  onSavedToProfile,
}) => {
  const [sourceDataUrl, setSourceDataUrl] = useState<string>('');
  const [sourceName, setSourceName] = useState<string>('document.jpg');
  const [outputDataUrl, setOutputDataUrl] = useState<string>('');
  const [outputMeta, setOutputMeta] = useState<{
    sizeBytes: number;
    width?: number;
    height?: number;
  } | null>(null);

  const [format, setFormat] = useState<OutputFormat>('jpg');
  const [minKB, setMinKB] = useState<number>(20);
  const [maxKB, setMaxKB] = useState<number>(50);
  const [width, setWidth] = useState<number>(3.5);
  const [height, setHeight] = useState<number>(4.5);
  const [unit, setUnit] = useState<DimensionUnit>('cm');
  const [dpi, setDpi] = useState<number>(200);
  const [rotate, setRotate] = useState<number>(0);
  const [cleanup, setCleanup] = useState<'none' | 'signature' | 'enhance'>('none');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const syncFormatFromName = (name: string) => {
    const ext = name.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') setFormat('pdf');
    else if (ext === 'png') setFormat('png');
    else if (ext === 'jpg' || ext === 'jpeg') setFormat('jpg');
  };

  useEffect(() => {
    if (!initialFileId) return;
    window.examVault.readFileDataUrl(profile.id, initialFileId).then((res) => {
      if (res) {
        setSourceDataUrl(res.dataUrl);
        setSourceName(res.meta.originalName);
        syncFormatFromName(res.meta.originalName);
        setOutputDataUrl('');
        setOutputMeta(null);
      }
    });
  }, [initialFileId, profile.id]);

  const applyPreset = (p: ExamPreset) => {
    setFormat(p.format);
    setMinKB(p.minKB);
    setMaxKB(p.maxKB);
    setWidth(p.width);
    setHeight(p.height);
    setUnit(p.unit);
    setDpi(p.dpi);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceName(file.name);
    syncFormatFromName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setSourceDataUrl(reader.result as string);
      setOutputDataUrl('');
      setOutputMeta(null);
    };
    reader.readAsDataURL(file);
  };

  const handleProcess = async () => {
    if (!sourceDataUrl) return;
    setBusy(true);
    setStatus('');
    try {
      if (format === 'pdf') {
        const res = await window.examVault.imagesToPdf(
          [sourceDataUrl],
          minKB || undefined,
          maxKB || undefined
        );
        setOutputDataUrl(res.dataUrl);
        setOutputMeta({ sizeBytes: res.sizeBytes });
      } else {
        const res = await window.examVault.processImage(sourceDataUrl, {
          format,
          width,
          height,
          unit,
          dpi,
          minKB,
          maxKB,
          rotate,
          cleanup,
          fit: 'fill',
        });
        setOutputDataUrl(res.dataUrl);
        setOutputMeta({
          sizeBytes: res.sizeBytes,
          width: res.width,
          height: res.height,
        });
      }
    } catch (err) {
      setStatus(`Error: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToProfile = async () => {
    if (!outputDataUrl) return;
    const base = sourceName.replace(/\.[^.]+$/, '');
    const stamp = new Date().toISOString().slice(0, 10);
    const outName = `${base}-${stamp}.${format}`;
    await window.examVault.saveProcessed(
      profile.id,
      outName,
      outputDataUrl,
      outputMeta?.width,
      outputMeta?.height
    );
    setStatus(`Saved "${outName}" to ${profile.name}'s vault.`);
    onSavedToProfile();
  };

  const handleExport = async () => {
    const targetUrl = outputDataUrl || sourceDataUrl;
    if (!targetUrl) return;
    const base = sourceName.replace(/\.[^.]+$/, '');
    const ext = outputDataUrl ? format : (sourceName.split('.').pop() || format);
    const stamp = new Date().toISOString().slice(0, 10);
    await window.examVault.exportFile(`${base}-${stamp}.${ext}`, targetUrl);
  };

  const handleSavePreset = () => {
    const name = `Custom (${format.toUpperCase()} ${minKB}-${maxKB}KB)`;
    onSaveCustomPreset({
      id: crypto.randomUUID(),
      name,
      exam: 'Custom',
      category: 'Document',
      format,
      minKB,
      maxKB,
      width,
      height,
      unit,
      dpi,
      isCustom: true,
    });
    setStatus(`Saved custom preset "${name}".`);
  };

  const allPresets = [...BUILTIN_PRESETS, ...customPresets];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:h-full">
      {/* Controls */}
      <div className="lg:col-span-5 space-y-4 lg:overflow-y-auto lg:pr-1">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              1. Source File
            </span>
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Choose File
              <input type="file" accept="image/*,.pdf" onChange={handleFileInput} className="hidden" />
            </label>
          </div>
          <p className="text-xs text-slate-300 truncate">
            {sourceDataUrl ? sourceName : 'No file selected yet (or open from Profile).'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              2. Exam Presets
            </span>
            <button
              type="button"
              onClick={handleSavePreset}
              className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
            >
              <BookmarkPlus className="w-3.5 h-3.5" /> Save Custom
            </button>
          </div>
          <select
            onChange={(e) => {
              const found = allPresets.find((p) => p.id === e.target.value);
              if (found) applyPreset(found);
            }}
            defaultValue=""
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200"
          >
            <option value="" disabled>
              Select an exam preset (SSC, UPSC, IBPS, GATE)...
            </option>
            {allPresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            3. Size, Dimensions & Format
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[11px] text-slate-400">Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as OutputFormat)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="jpg">JPG</option>
                <option value="png">PNG</option>
                <option value="webp">WEBP</option>
                <option value="pdf">PDF</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Min KB</label>
              <input
                type="number"
                value={minKB}
                onChange={(e) => setMinKB(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Max KB</label>
              <input
                type="number"
                value={maxKB}
                onChange={(e) => setMaxKB(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              />
            </div>
          </div>

          {format !== 'pdf' && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="w-full flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800/60"
              >
                <span>
                  {showAdvanced ? 'Hide' : 'Show'} Dimensions &amp; Cleanup ({width}×{height} {unit} @ {dpi} DPI)
                </span>
                <span className="text-slate-500">{showAdvanced ? '▲' : '▼'}</span>
              </button>

              {showAdvanced && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400">Width</label>
                      <input
                        type="number"
                        step="0.1"
                        value={width}
                        onChange={(e) => setWidth(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Height</label>
                      <input
                        type="number"
                        step="0.1"
                        value={height}
                        onChange={(e) => setHeight(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Unit</label>
                      <select
                        value={unit}
                        onChange={(e) => setUnit(e.target.value as DimensionUnit)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                      >
                        <option value="px">px</option>
                        <option value="cm">cm</option>
                        <option value="mm">mm</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">DPI</label>
                      <input
                        type="number"
                        value={dpi}
                        onChange={(e) => setDpi(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400">Cleanup</label>
                      <select
                        value={cleanup}
                        onChange={(e) => setCleanup(e.target.value as typeof cleanup)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                      >
                        <option value="none">None</option>
                        <option value="signature">Signature (Crisp B&W)</option>
                        <option value="enhance">Enhance & Sharpen</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => setRotate((r) => (r + 90) % 360)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        <RotateCw className="w-3.5 h-3.5" /> Rotate ({rotate}°)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={!sourceDataUrl || busy}
            onClick={handleProcess}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Wand2 className="w-4 h-4" />{' '}
            {busy
              ? 'Processing...'
              : (sourceName.split('.').pop()?.toLowerCase().replace('jpeg', 'jpg') ?? '') === format
                ? 'Process Document'
                : 'Process & Convert'}
          </button>
        </div>

        {status && (
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs text-emerald-300">
            {status}
          </div>
        )}
      </div>

      {/* Preview */}
      <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-800 bg-slate-900/40 p-3 sm:p-4 min-h-[320px] lg:min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Output Preview</h3>
            {outputMeta && (
              <p className="text-xs text-emerald-400">
                Size: {(outputMeta.sizeBytes / 1024).toFixed(1)} KB
                {outputMeta.width && outputMeta.height
                  ? ` • ${outputMeta.width} × ${outputMeta.height} px`
                  : ''}
              </p>
            )}
          </div>
          {(outputDataUrl || sourceDataUrl) && (
            <div className="flex gap-2">
              {outputDataUrl && (
                <button
                  type="button"
                  onClick={handleSaveToProfile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <Save className="w-3.5 h-3.5" /> Save to Profile
                </button>
              )}
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <Download className="w-3.5 h-3.5" /> Export
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-[240px] flex items-center justify-center overflow-hidden rounded-lg bg-slate-950/60 border border-slate-800/60 p-3 sm:p-4">
          {outputDataUrl ? (
            format === 'pdf' ? (
              <iframe src={outputDataUrl} className="w-full h-full rounded" title="PDF Preview" />
            ) : (
              <img
                src={outputDataUrl}
                alt="Processed output"
                className="max-h-full max-w-full object-contain rounded"
              />
            )
          ) : sourceDataUrl ? (
            sourceDataUrl.startsWith('data:application/pdf') ? (
              <iframe src={sourceDataUrl} className="w-full h-full rounded" title="Source PDF Preview" />
            ) : (
              <img
                src={sourceDataUrl}
                alt="Source preview"
                className="max-h-full max-w-full object-contain opacity-80 rounded"
              />
            )
          ) : (
            <p className="text-xs text-slate-500">Select a file and click {(sourceName.split('.').pop()?.toLowerCase().replace('jpeg', 'jpg') ?? '') === format
              ? 'Process Document'
              : 'Process & Convert'}</p>
          )}
        </div>
      </div>
    </div>
  );
};
