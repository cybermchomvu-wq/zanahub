import { useEffect, useMemo, useState } from 'react';
import { BlobReader, BlobWriter, ZipReader, ZipWriter } from '@zip.js/zip.js';
import {
  Archive, AlertCircle, CheckCircle2, Download, File, Folder,
  FolderOpen, HardDrive, RefreshCw, ShieldCheck, Upload, X,
} from 'lucide-react';
import './FileCompressor.css';

const MAX_TOTAL_BYTES = 200 * 1024 ** 3;
const FALLBACK_MEMORY_LIMIT = 1024 ** 3;

function formatBytes(value = 0) {
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / 1024 ** index).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function safeArchivePath(rawPath) {
  const normalized = String(rawPath || '').replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) || normalized.includes('\0')) {
    throw new Error(`Unsafe archive path rejected: ${rawPath}`);
  }
  const parts = normalized.split('/').filter((part) => part && part !== '.');
  if (!parts.length || parts.some((part) => part === '..')) {
    throw new Error(`Unsafe archive path rejected: ${rawPath}`);
  }
  return parts;
}

async function getDirectoryForPath(root, parts) {
  let directory = root;
  for (const part of parts) {
    directory = await directory.getDirectoryHandle(part, { create: true });
  }
  return directory;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function FileCompressor({ onBack }) {
  const [mode, setMode] = useState('compress');
  const [files, setFiles] = useState([]);
  const [archiveFile, setArchiveFile] = useState(null);
  const [extractionFolderName, setExtractionFolderName] = useState('Extracted Files');
  const [entries, setEntries] = useState([]);
  const [compressionLevel, setCompressionLevel] = useState('6');
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [directDisk, setDirectDisk] = useState(
    typeof window !== 'undefined' &&
    'showSaveFilePicker' in window && 'showDirectoryPicker' in window,
  );

  const totalInputBytes = useMemo(
    () => files.reduce((sum, file) => sum + file.size, 0), [files],
  );
  const totalArchiveBytes = useMemo(
    () => entries.reduce((sum, entry) => sum + (entry.uncompressedSize || 0), 0), [entries],
  );

  useEffect(() => {
    let cancelled = false;
    async function inspectArchive() {
      if (!archiveFile) {
        setEntries([]);
        return;
      }
      setError('');
      setStatus('Reading archive contents…');
      let reader;
      try {
        reader = new ZipReader(new BlobReader(archiveFile), { useWebWorkers: true });
        const found = await reader.getEntries();
        if (!cancelled) {
          setEntries(found.map((entry) => ({
            filename: entry.filename,
            uncompressedSize: entry.uncompressedSize || 0,
            compressedSize: entry.compressedSize || 0,
            directory: Boolean(entry.directory),
          })));
          setStatus(`${found.length.toLocaleString()} archive entries found.`);
        }
      } catch (err) {
        if (!cancelled) {
          setEntries([]);
          setError(err?.message || 'Could not read this ZIP archive.');
          setStatus('');
        }
      } finally {
        if (reader) {
          try { await reader.close(); } catch { /* ignore close errors */ }
        }
      }
    }
    inspectArchive();
    return () => { cancelled = true; };
  }, [archiveFile]);

  function reset() {
    setFiles([]);
    setArchiveFile(null);
    setEntries([]);
    setProgress(0);
    setProgressLabel('');
    setStatus('');
    setError('');
  }

  function changeMode(nextMode) {
    if (working) return;
    reset();
    setMode(nextMode);
  }

  function handleFiles(event) {
    const selected = Array.from(event.target.files || []);
    setError('');
    setStatus('');
    if (!selected.length) return;
    const total = selected.reduce((sum, file) => sum + file.size, 0);
    if (total > MAX_TOTAL_BYTES) {
      setError('The selected files exceed the 200 GB target limit.');
      event.target.value = '';
      return;
    }
    setFiles(selected);
    setProgress(0);
    setProgressLabel('');
  }

  async function compressFiles() {
    if (!files.length || working) return;
    setError('');
    setStatus('');
    setWorking(true);
    setProgress(0);
    let zipWriter;
    let fallbackBlobWriter;
    let outputWritable;

    try {
      if (typeof window.showSaveFilePicker === 'function') {
        const handle = await window.showSaveFilePicker({
          suggestedName: 'zanahub-archive.zip',
          types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }],
        });
        outputWritable = await handle.createWritable();
        zipWriter = new ZipWriter(outputWritable, {
          zip64: true, level: Number(compressionLevel), useWebWorkers: true,
        });
        setDirectDisk(true);
      } else {
        if (totalInputBytes > FALLBACK_MEMORY_LIMIT) {
          throw new Error('This browser does not support direct-to-disk saving. For files above 1 GB, use a compatible Chromium browser with File System Access support.');
        }
        fallbackBlobWriter = new BlobWriter('application/zip');
        zipWriter = new ZipWriter(fallbackBlobWriter, {
          zip64: true, level: Number(compressionLevel), useWebWorkers: true,
        });
        setDirectDisk(false);
      }

      let completedBytes = 0;
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const archivePath = file.webkitRelativePath || file.name;
        setProgressLabel(`Compressing ${file.name}`);
        await zipWriter.add(archivePath, new BlobReader(file), {
          onprogress: (loaded) => {
            const overall = totalInputBytes
              ? ((completedBytes + loaded) / totalInputBytes) * 100
              : ((index + 1) / files.length) * 100;
            setProgress(Math.min(99, overall));
          },
        });
        completedBytes += file.size;
        setProgress(Math.min(99, (completedBytes / Math.max(totalInputBytes, 1)) * 100));
      }

      await zipWriter.close();
      if (fallbackBlobWriter) {
        triggerDownload(await fallbackBlobWriter.getData(), 'zanahub-archive.zip');
      }
      setProgress(100);
      setProgressLabel('Compression complete');
      setStatus('Your ZIP/ZIP64 archive is ready.');
    } catch (err) {
      setError(err?.message || 'Compression failed.');
      if (outputWritable && typeof outputWritable.abort === 'function') {
        try { await outputWritable.abort(err); } catch { /* already closed */ }
      }
    } finally {
      setWorking(false);
    }
  }

  async function extractArchive() {
    if (!archiveFile || working) return;

    setError('');
    setStatus('');
    setWorking(true);
    setProgress(0);

    let reader;

    try {
      let rootDirectory = null;
      const folderName = extractionFolderName.trim();

      if (typeof window.showDirectoryPicker === 'function') {
        if (
          !folderName ||
          folderName === '.' ||
          folderName === '..' ||
          /[<>:"/\\|?*\u0000-\u001F]/.test(folderName)
        ) {
          throw new Error('Enter a valid folder name without special characters or path separators.');
        }

        const destinationDirectory = await window.showDirectoryPicker({
          mode: 'readwrite',
        });

        try {
          await destinationDirectory.getDirectoryHandle(folderName);
          throw new Error(`The folder "${folderName}" already exists. Choose another name.`);
        } catch (folderError) {
          if (folderError?.name !== 'NotFoundError') throw folderError;
        }

        rootDirectory = await destinationDirectory.getDirectoryHandle(
          folderName,
          { create: true }
        );

        setDirectDisk(true);
      } else {
        setDirectDisk(false);
      }

      reader = new ZipReader(new BlobReader(archiveFile), {
        useWebWorkers: true,
      });

      const archiveEntries = await reader.getEntries();
      const totalBytes = archiveEntries.reduce(
        (sum, entry) => sum + (entry.uncompressedSize || 0),
        0
      );

      if (totalBytes > MAX_TOTAL_BYTES) {
        throw new Error('This archive expands beyond the 200 GB target limit.');
      }

      if (!rootDirectory) {
        const largestEntry = Math.max(
          0,
          ...archiveEntries.map((entry) => entry.uncompressedSize || 0)
        );

        if (largestEntry > FALLBACK_MEMORY_LIMIT) {
          throw new Error(
            'Use Chrome or Edge for direct folder extraction of large files.'
          );
        }
      }

      let completedBytes = 0;
      let completedEntries = 0;

      for (const entry of archiveEntries) {
        const parts = safeArchivePath(entry.filename);

        if (entry.directory) {
          if (rootDirectory) {
            await getDirectoryForPath(rootDirectory, parts);
          }
          completedEntries += 1;
          continue;
        }

        const filename = parts.pop();
        setProgressLabel(`Extracting ${entry.filename}`);

        const onprogress = (loaded) => {
          const overall = totalBytes
            ? ((completedBytes + loaded) / totalBytes) * 100
            : (completedEntries / Math.max(archiveEntries.length, 1)) * 100;

          setProgress(Math.min(99, overall));
        };

        if (rootDirectory) {
          const parent = await getDirectoryForPath(rootDirectory, parts);
          const fileHandle = await parent.getFileHandle(filename, {
            create: true,
          });
          const writable = await fileHandle.createWritable();

          try {
            await entry.getData(writable, { onprogress });
          } catch (err) {
            try {
              await writable.abort();
            } catch {
              // Ignore abort errors.
            }
            throw err;
          }
        } else {
          const blobWriter = new BlobWriter();
          await entry.getData(blobWriter, { onprogress });

          const downloadName = parts.length
            ? `${parts.join('_')}_${filename}`
            : filename;

          triggerDownload(await blobWriter.getData(), downloadName);
        }

        completedBytes += entry.uncompressedSize || 0;
        completedEntries += 1;

        setProgress(
          Math.min(
            99,
            totalBytes ? (completedBytes / totalBytes) * 100 : 0
          )
        );
      }

      setProgress(100);
      setProgressLabel('Extraction complete');
      setStatus(
        rootDirectory
          ? `All files extracted into "${folderName}".`
          : 'Files were downloaded individually. Use Chrome or Edge for named-folder extraction.'
      );
    } catch (err) {
      if (err?.name === 'AbortError') {
        setStatus('Extraction cancelled.');
      } else {
        setError(err?.message || 'Extraction failed.');
      }
    } finally {
      if (reader) {
        try {
          await reader.close();
        } catch {
          // Ignore close errors.
        }
      }
      setWorking(false);
    }
  }

  const selectedFiles = mode === 'compress' ? files : archiveFile ? [archiveFile] : [];

  return (
    <div className="file-compressor">
      <div className="fc-header">
        <button className="fc-back" type="button" onClick={onBack}>← Back to tools</button>
        <div className="fc-heading-icon"><Archive size={25} /></div>
        <div>
          <span className="fc-eyebrow">ZANAHUB FILE TOOLS</span>
          <h1>File Compressor &amp; Extractor</h1>
          <p>Compress and unpack ZIP/ZIP64 archives on your device.</p>
        </div>
      </div>

      <div className="fc-mode-switch">
        <button type="button" className={mode === 'compress' ? 'active' : ''} onClick={() => changeMode('compress')}>
          <Archive size={18} /> Compress
        </button>
        <button type="button" className={mode === 'extract' ? 'active' : ''} onClick={() => changeMode('extract')}>
          <FolderOpen size={18} /> Extract
        </button>
      </div>

      <section className="fc-panel">
        <div className="fc-panel-title">
          <div>
            <h2>{mode === 'compress' ? 'Choose files or a folder' : 'Choose a ZIP archive'}</h2>
            <p>{mode === 'compress'
              ? 'Select multiple files or an entire folder to create one ZIP archive.'
              : 'Inspect the archive contents before extracting them.'}</p>
          </div>
          <span className="fc-format-badge">ZIP · ZIP64</span>
        </div>

        <label className="fc-dropzone">
          <input
            type="file"
            multiple={mode === 'compress'}
            accept={mode === 'extract' ? '.zip,application/zip,application/x-zip-compressed' : undefined}
            {...(mode === 'compress' ? { webkitdirectory: '' } : {})}
            onChange={(event) => {
              if (mode === 'compress') handleFiles(event);
              else {
                setArchiveFile(event.target.files?.[0] || null);
                setError('');
                setStatus('');
              }
            }}
            disabled={working}
          />
          <div className="fc-upload-icon"><Upload size={27} /></div>
          <strong>{mode === 'compress' ? 'Select files or a folder' : 'Select a ZIP archive'}</strong>
          <span>{mode === 'compress' ? 'Choose a folder or multiple files from your device' : 'Choose a .zip file from your device'}</span>
          <span className="fc-browse-button">Browse device</span>
        </label>

        {mode === 'compress' && files.length > 0 && (
          <div className="fc-selected">
            <div className="fc-selected-heading">
              <strong>{files.length.toLocaleString()} selected files</strong>
              <span>{formatBytes(totalInputBytes)}</span>
            </div>
            <div className="fc-file-list">
              {files.slice(0, 6).map((file, index) => (
                <div className="fc-file-row" key={`${file.name}-${index}`}>
                  <File size={16} />
                  <span title={file.webkitRelativePath || file.name}>{file.webkitRelativePath || file.name}</span>
                  <small>{formatBytes(file.size)}</small>
                </div>
              ))}
              {files.length > 6 && <div className="fc-more">And {(files.length - 6).toLocaleString()} more files…</div>}
            </div>
            <label className="fc-level">
              Compression level
              <select value={compressionLevel} onChange={(event) => setCompressionLevel(event.target.value)} disabled={working}>
                <option value="0">0 — Store (fastest)</option>
                <option value="1">1 — Fast</option>
                <option value="6">6 — Balanced</option>
                <option value="9">9 — Maximum compression (slower)</option>
              </select>
            </label>
          </div>
        )}

        {mode === 'extract' && archiveFile && (
          <div className="fc-selected">
            <div className="fc-selected-heading">
              <strong>{archiveFile.name}</strong>
              <span>{formatBytes(archiveFile.size)}</span>
            </div>
            {entries.length > 0 && (
              <>
                <div className="fc-archive-summary">
                  <span>{entries.length.toLocaleString()} entries</span>
                  <span>Unpacked size: {formatBytes(totalArchiveBytes)}</span>
                </div>
                <div className="fc-file-list">
                  {entries.slice(0, 8).map((entry, index) => (
                    <div className="fc-file-row" key={`${entry.filename}-${index}`}>
                      {entry.directory ? <Folder size={16} /> : <File size={16} />}
                      <span title={entry.filename}>{entry.filename}</span>
                      <small>{entry.directory ? 'Folder' : formatBytes(entry.uncompressedSize)}</small>
                    </div>
                  ))}
                  {entries.length > 8 && <div className="fc-more">And {(entries.length - 8).toLocaleString()} more entries…</div>}
                </div>
              </>
            )}
          </div>
        )}

        {mode === 'extract' && archiveFile && (
          <label className="fc-level">
            Destination folder name
            <input
              className="fc-folder-name"
              type="text"
              value={extractionFolderName}
              onChange={(event) => setExtractionFolderName(event.target.value)}
              disabled={working}
              maxLength={80}
              placeholder="Extracted Files"
            />
            <small className="fc-folder-help">
              Choose where to save the folder when you click Extract.
              All extracted contents will be placed inside it.
            </small>
          </label>
        )}

        {selectedFiles.length > 0 && (
          <button className="fc-primary" type="button"
            onClick={mode === 'compress' ? compressFiles : extractArchive}
            disabled={working || (mode === 'extract' && entries.length === 0)}>
            {working ? <RefreshCw className="fc-spin" size={18} /> : mode === 'compress' ? <Archive size={18} /> : <Download size={18} />}
            {working ? 'Working…' : mode === 'compress' ? 'Create ZIP archive' : 'Extract archive'}
          </button>
        )}

        {(working || progress > 0) && (
          <div className="fc-progress">
            <div className="fc-progress-top"><span>{progressLabel || 'Preparing…'}</span><strong>{Math.round(progress)}%</strong></div>
            <div className="fc-progress-track"><span style={{ width: `${progress}%` }} /></div>
          </div>
        )}
        {status && <div className="fc-message success"><CheckCircle2 size={18} />{status}</div>}
        {error && <div className="fc-message error"><AlertCircle size={18} />{error}</div>}
        {(files.length > 0 || archiveFile) && !working && (
          <button className="fc-reset" type="button" onClick={reset}><X size={15} /> Clear selection</button>
        )}
      </section>

      <div className="fc-info-grid">
        <div className="fc-info-card">
          <HardDrive size={21} />
          <strong>Large archive target</strong>
          <span>Designed for ZIP64 archives up to 200 GB, subject to browser and device limits.</span>
        </div>
        <div className="fc-info-card">
          <ShieldCheck size={21} />
          <strong>Private processing</strong>
          <span>Your selected files are processed locally and are not uploaded to ZanaHub.</span>
        </div>
      </div>

      <div className="fc-browser-note">
        <strong>Large-file compatibility:</strong> Direct-to-disk saving and folder extraction require a browser that supports the File System Access API. Other browsers use a memory-based fallback with a 1 GB safety limit.
        {!directDisk && <span> This browser may be using the limited fallback mode.</span>}
      </div>
    </div>
  );
}
