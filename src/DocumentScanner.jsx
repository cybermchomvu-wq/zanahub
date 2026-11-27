import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowLeft, Download, FileText, Image as ImageIcon, LoaderCircle,
  RotateCcw, RotateCw, ScanLine, Upload,
} from 'lucide-react';
import './DocumentScanner.css';

const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];

function drawScan(image, settings) {
  const rotation = ((settings.rotation % 360) + 360) % 360;
  const sideways = rotation === 90 || rotation === 270;
  const canvas = document.createElement('canvas');
  canvas.width = sideways ? image.height : image.width;
  canvas.height = sideways ? image.width : image.height;

  const context = canvas.getContext('2d');
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.filter = `${settings.grayscale ? 'grayscale(1)' : 'none'} contrast(${settings.contrast}%) brightness(${settings.brightness}%)`;
  context.drawImage(image, -image.width / 2, -image.height / 2);
  context.restore();
  return canvas;
}

export default function DocumentScanner({ onBack }) {
  const [image, setImage] = useState(null);
  const [fileName, setFileName] = useState('');
  const [settings, setSettings] = useState({ rotation: 0, contrast: 125, brightness: 108, grayscale: true });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const sourceUrl = useRef(null);

  useEffect(() => () => {
    if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current);
  }, []);

  function uploadPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!acceptedTypes.includes(file.type)) {
      setMessage('Choose a JPG, PNG, or WebP photo.');
      return;
    }

    if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current);
    const url = URL.createObjectURL(file);
    const nextImage = new window.Image();
    nextImage.onload = () => {
      sourceUrl.current = url;
      setImage(nextImage);
      setFileName(file.name.replace(/\.[^.]+$/, '') || 'scanned-document');
      setSettings({ rotation: 0, contrast: 125, brightness: 108, grayscale: true });
      setMessage('Photo ready. Adjust it, then download your clean scan.');
    };
    nextImage.onerror = () => {
      URL.revokeObjectURL(url);
      setMessage('We could not read that photo. Try another image.');
    };
    nextImage.src = url;
  }

  function resetSettings() {
    setSettings({ rotation: 0, contrast: 125, brightness: 108, grayscale: true });
  }

  function downloadImage() {
    if (!image) return;
    const canvas = drawScan(image, settings);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${fileName}-scan.jpg`;
      link.click();
      URL.revokeObjectURL(url);
    }, 'image/jpeg', 0.94);
  }

  async function downloadPDF() {
    if (!image || loading) return;
    setLoading(true);
    setMessage('Creating your PDF…');
    try {
      const canvas = drawScan(image, settings);
      const bytes = await (await fetch(canvas.toDataURL('image/jpeg', 0.94))).arrayBuffer();
      const pdf = await PDFDocument.create();
      const embedded = await pdf.embedJpg(bytes);
      const portrait = embedded.height >= embedded.width;
      const pageWidth = portrait ? 595.28 : 841.89;
      const pageHeight = portrait ? 841.89 : 595.28;
      const margin = 28;
      const scale = Math.min((pageWidth - margin * 2) / embedded.width, (pageHeight - margin * 2) / embedded.height);
      const width = embedded.width * scale;
      const height = embedded.height * scale;
      const page = pdf.addPage([pageWidth, pageHeight]);
      page.drawImage(embedded, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
      const blob = new Blob([await pdf.save()], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${fileName}-scan.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage('Your scanned PDF is ready.');
    } catch (error) {
      console.error('Document scan PDF creation failed:', error);
      setMessage('Could not create the PDF. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const previewStyle = {
    filter: `${settings.grayscale ? 'grayscale(1)' : 'none'} contrast(${settings.contrast}%) brightness(${settings.brightness}%)`,
    transform: `rotate(${settings.rotation}deg)`,
  };

  return (
    <section className="scanner-page">
      <button className="scanner-back" onClick={onBack}><ArrowLeft size={18} /> Back to tools</button>
      <header className="scanner-header">
        <span className="scanner-icon"><ScanLine size={29} /></span>
        <div><h1>Document Scanner</h1><p>Turn a photo into a clearer, shareable document scan.</p></div>
      </header>

      {!image ? (
        <label className="scanner-upload">
          <Upload size={30} /><strong>Choose a document photo</strong><span>JPG, PNG, or WebP — your photo stays on this device.</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} />
        </label>
      ) : (
        <div className="scanner-workspace">
          <div className="scanner-preview"><img src={sourceUrl.current} alt="Document preview" style={previewStyle} /></div>
          <aside className="scanner-controls">
            <div><h2>Clean up your scan</h2><p>Use the controls to make text easier to read.</p></div>
            <label className="scanner-toggle"><input type="checkbox" checked={settings.grayscale} onChange={(e) => setSettings({ ...settings, grayscale: e.target.checked })} /><span>Black & white</span></label>
            <label>Contrast <output>{settings.contrast}%</output><input type="range" min="80" max="200" value={settings.contrast} onChange={(e) => setSettings({ ...settings, contrast: Number(e.target.value) })} /></label>
            <label>Brightness <output>{settings.brightness}%</output><input type="range" min="70" max="150" value={settings.brightness} onChange={(e) => setSettings({ ...settings, brightness: Number(e.target.value) })} /></label>
            <div className="scanner-rotate"><button onClick={() => setSettings({ ...settings, rotation: settings.rotation - 90 })}><RotateCcw size={16} /> Rotate left</button><button onClick={() => setSettings({ ...settings, rotation: settings.rotation + 90 })}><RotateCw size={16} /> Rotate right</button></div>
            <button className="scanner-reset" onClick={resetSettings}>Reset adjustments</button>
            <label className="scanner-replace"><Upload size={15} /> Replace photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} /></label>
          </aside>
        </div>
      )}

      {image && <div className="scanner-downloads"><button className="scanner-secondary" onClick={downloadImage}><ImageIcon size={17} /> Download image</button><button className="scanner-primary" onClick={downloadPDF} disabled={loading}>{loading ? <LoaderCircle className="scanner-spin" size={17} /> : <FileText size={17} />}{loading ? 'Creating PDF…' : 'Download PDF'}</button></div>}
      {message && <p className="scanner-message" role="status">{message}</p>}
    </section>
  );
}
