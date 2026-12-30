import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

interface CopyFieldProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  multiline?: boolean;
  readOnly?: boolean;
  options?: string[];
}

export const CopyField: React.FC<CopyFieldProps> = ({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  multiline = false,
  readOnly = false,
  options,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const copyButton = (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!value}
      title="Copy to clipboard"
      className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-30 transition ${
        readOnly ? 'px-2.5 py-2' : 'px-2 py-0.5 text-[11px]'
      }`}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-emerald-400">Copied</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" />
          <span>Copy</span>
        </>
      )}
    </button>
  );

  const inputEl = options ? (
    <select
      disabled={readOnly}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`flex-1 min-w-0 w-full h-[38px] rounded-lg border border-slate-800 px-3 py-2 text-sm text-slate-100 focus:outline-none ${
        readOnly ? 'bg-slate-900/40 text-slate-300 cursor-default' : 'bg-slate-900/90 focus:border-indigo-500'
      }`}
    >
      <option value="">{placeholder ?? `Select ${label}`}</option>
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  ) : multiline ? (
    <textarea
      rows={2}
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`flex-1 min-w-0 w-full rounded-lg border border-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none ${
        readOnly ? 'bg-slate-900/40 text-slate-300 cursor-default' : 'bg-slate-900/90 focus:border-indigo-500'
      }`}
    />
  ) : (
    <input
      type={type}
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`flex-1 min-w-0 w-full rounded-lg border border-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none ${
        readOnly ? 'bg-slate-900/40 text-slate-300 cursor-default' : 'bg-slate-900/90 focus:border-indigo-500'
      }`}
    />
  );

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between min-h-[20px]">
        <label className="text-xs font-medium text-slate-400">{label}</label>
        {!readOnly && copyButton}
      </div>
      {readOnly ? (
        <div className="flex items-center gap-2">
          {inputEl}
          {copyButton}
        </div>
      ) : (
        inputEl
      )}
    </div>
  );
};
