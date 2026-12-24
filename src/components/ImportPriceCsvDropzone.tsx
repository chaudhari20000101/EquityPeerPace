import { useRef, type ChangeEvent, type DragEvent } from 'react';
import { FileSpreadsheet, Trash2, Upload } from 'lucide-react';

export interface StagedCsvFile {
  fileName: string;
  sizeBytes: number;
  lineCount: number;
  csvText: string;
}

export const MAX_CSV_BYTES = 2 * 1024 * 1024;

export function formatCsvFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function readAndValidatePriceCsvFile(
  file: File,
): Promise<{ staged: StagedCsvFile } | { error: string }> {
  if (
    !/\.(csv|txt)$/i.test(file.name) &&
    file.type !== 'text/csv' &&
    file.type !== 'text/plain' &&
    file.type !== 'application/vnd.ms-excel'
  ) {
    return { error: `"${file.name}" is not a .csv file.` };
  }
  if (file.size === 0) {
    return { error: `"${file.name}" is empty.` };
  }
  if (file.size > MAX_CSV_BYTES) {
    return {
      error: `"${file.name}" (${formatCsvFileSize(file.size)}) exceeds the 2 MB CSV upload limit.`,
    };
  }

  try {
    const csvText = await file.text();
    const nonEmptyLines = csvText
      .split(/\r\n|\n|\r/)
      .filter((line) => line.trim().length > 0).length;
    if (nonEmptyLines < 2) {
      return { error: `"${file.name}" must contain at least 2 price rows.` };
    }
    return {
      staged: {
        fileName: file.name,
        sizeBytes: file.size,
        lineCount: nonEmptyLines,
        csvText,
      },
    };
  } catch {
    return { error: `Could not read "${file.name}".` };
  }
}

interface ImportPriceCsvDropzoneProps {
  stagedFile: StagedCsvFile | null;
  isDragging: boolean;
  isImporting: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onFileSelected: (file: File) => void;
  onClearStagedFile: () => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

export function ImportPriceCsvDropzone({
  stagedFile,
  isDragging,
  isImporting,
  onDraggingChange,
  onFileSelected,
  onClearStagedFile,
}: ImportPriceCsvDropzoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    onDraggingChange(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          onDraggingChange(true);
        }}
        onDragLeave={() => onDraggingChange(false)}
        onDrop={handleDrop}
        className={`border border-dashed rounded-md p-6 text-center transition-colors ${
          isDragging
            ? 'border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/40'
            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv,.txt,text/plain"
          onChange={handleFileChange}
          className="hidden"
          data-testid="import-csv-file-input"
        />
        <div className="w-9 h-9 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 mx-auto mb-2.5 flex items-center justify-center">
          <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Drop a historical price <span className="font-mono">.csv</span> file here
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Prefers <span className="font-mono">Adj Close</span> or <span className="font-mono">Close</span> · Max 2 MB
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isImporting}
          className={`mt-3 inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
        >
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose CSV File</span>
        </button>
      </div>

      {stagedFile && (
        <div className="border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-slate-800/60">
          <div className="min-w-0">
            <div
              className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate"
              title={stagedFile.fileName}
            >
              {stagedFile.fileName}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {formatCsvFileSize(stagedFile.sizeBytes)} · {stagedFile.lineCount.toLocaleString()} lines
            </div>
          </div>
          <button
            type="button"
            onClick={onClearStagedFile}
            disabled={isImporting}
            aria-label={`Remove ${stagedFile.fileName}`}
            className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${FOCUS_RING}`}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
