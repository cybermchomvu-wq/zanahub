import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Download,
  Link,
  MessageSquare,
  Mail,
  Phone,
  Wifi,
  Palette,
  RefreshCw,
} from 'lucide-react';
import './QRCodeGenerator.css';

const TYPES = [
  { id: 'url', label: 'URL', icon: Link },
  { id: 'text', label: 'Text', icon: MessageSquare },
  { id: 'wifi', label: 'Wi-Fi', icon: Wifi },
  { id: 'phone', label: 'Phone', icon: Phone },
  { id: 'email', label: 'Email', icon: Mail },
];

function buildQrValue(type, data) {
  if (type === 'wifi') {
    const ssid = data.ssid || '';
    const password = data.password || '';
    const security = data.security || 'WPA';

    return `WIFI:T:${security};S:${ssid};P:${password};;`;
  }

  if (type === 'phone') {
    return `tel:${data.phone || ''}`;
  }

  if (type === 'email') {
    const email = data.email || '';
    const subject = encodeURIComponent(data.subject || '');
    const body = encodeURIComponent(data.body || '');

    return `mailto:${email}?subject=${subject}&body=${body}`;
  }

  return data.value || '';
}

export default function QRCodeGenerator({ onBack }) {
  const canvasRef = useRef(null);
  const [type, setType] = useState('url');
  const [data, setData] = useState({
    value: 'https://zanahub.vercel.app',
    ssid: '',
    password: '',
    security: 'WPA',
    phone: '',
    email: '',
    subject: '',
    body: '',
  });
  const [foreground, setForeground] = useState('#7c3aed');
  const [background, setBackground] = useState('#ffffff');
  const [size, setSize] = useState(400);
  const [generated, setGenerated] = useState(false);
  const [error, setError] = useState('');

  const qrValue = buildQrValue(type, data);

  useEffect(() => {
    if (!qrValue.trim()) {
      setGenerated(false);
      return;
    }

    let cancelled = false;

    QRCode.toCanvas(canvasRef.current, qrValue, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: foreground,
        light: background,
      },
    })
      .then(() => {
        if (!cancelled) {
          setGenerated(true);
          setError('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGenerated(false);
          setError('Could not generate this QR code. Check your information and try again.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [qrValue, size, foreground, background]);

  const updateData = (key, value) => {
    setData((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const downloadQr = () => {
    if (!canvasRef.current || !generated) return;

    const link = document.createElement('a');
    link.download = `zanahub-qr-code-${type}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const reset = () => {
    setType('url');
    setData({
      value: 'https://zanahub.vercel.app',
      ssid: '',
      password: '',
      security: 'WPA',
      phone: '',
      email: '',
      subject: '',
      body: '',
    });
    setForeground('#7c3aed');
    setBackground('#ffffff');
    setSize(400);
    setError('');
  };

  const renderFields = () => {
    if (type === 'wifi') {
      return (
        <>
          <label>
            Wi-Fi Network Name
            <input
              type="text"
              value={data.ssid}
              onChange={(event) => updateData('ssid', event.target.value)}
              placeholder="My Wi-Fi"
            />
          </label>

          <label>
            Wi-Fi Password
            <input
              type="text"
              value={data.password}
              onChange={(event) => updateData('password', event.target.value)}
              placeholder="Password"
            />
          </label>

          <label>
            Security
            <select
              value={data.security}
              onChange={(event) => updateData('security', event.target.value)}
            >
              <option value="WPA">WPA / WPA2 / WPA3</option>
              <option value="WEP">WEP</option>
              <option value="nopass">No password</option>
            </select>
          </label>
        </>
      );
    }

    if (type === 'phone') {
      return (
        <label>
          Phone Number
          <input
            type="tel"
            value={data.phone}
            onChange={(event) => updateData('phone', event.target.value)}
            placeholder="+255 700 000 000"
          />
        </label>
      );
    }

    if (type === 'email') {
      return (
        <>
          <label>
            Email Address
            <input
              type="email"
              value={data.email}
              onChange={(event) => updateData('email', event.target.value)}
              placeholder="hello@example.com"
            />
          </label>

          <label>
            Subject
            <input
              type="text"
              value={data.subject}
              onChange={(event) => updateData('subject', event.target.value)}
              placeholder="Email subject"
            />
          </label>

          <label>
            Message
            <textarea
              value={data.body}
              onChange={(event) => updateData('body', event.target.value)}
              placeholder="Email message"
              rows={4}
            />
          </label>
        </>
      );
    }

    return (
      <label>
        {type === 'url' ? 'Website URL' : 'Text'}
        {type === 'url' ? (
          <input
            type="url"
            value={data.value}
            onChange={(event) => updateData('value', event.target.value)}
            placeholder="https://example.com"
          />
        ) : (
          <textarea
            value={data.value}
            onChange={(event) => updateData('value', event.target.value)}
            placeholder="Enter your text..."
            rows={6}
          />
        )}
      </label>
    );
  };

  return (
    <div className="qr-generator">
      <div className="qr-generator-header">
        <div>
          <button className="qr-back-button" onClick={onBack}>
            ← Back
          </button>
          <div className="qr-title-row">
            <div className="qr-title-icon">
              <Palette size={22} />
            </div>
            <div>
              <h1>QR Code Generator</h1>
              <p>Create custom QR codes instantly in your browser.</p>
            </div>
          </div>
        </div>

        <button className="qr-reset-button" onClick={reset}>
          <RefreshCw size={16} />
          Reset
        </button>
      </div>

      <div className="qr-generator-layout">
        <section className="qr-panel qr-controls">
          <div className="qr-type-grid">
            {TYPES.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  className={`qr-type-button ${type === item.id ? 'active' : ''}`}
                  onClick={() => {
                    setType(item.id);
                    setError('');
                  }}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="qr-fields">
            {renderFields()}
          </div>

          <div className="qr-customization">
            <h2>Customize</h2>

            <div className="qr-color-grid">
              <label>
                QR Color
                <div className="qr-color-input">
                  <input
                    type="color"
                    value={foreground}
                    onChange={(event) => setForeground(event.target.value)}
                  />
                  <span>{foreground}</span>
                </div>
              </label>

              <label>
                Background
                <div className="qr-color-input">
                  <input
                    type="color"
                    value={background}
                    onChange={(event) => setBackground(event.target.value)}
                  />
                  <span>{background}</span>
                </div>
              </label>
            </div>

            <label className="qr-size-field">
              Size: {size}px
              <input
                type="range"
                min="200"
                max="1000"
                step="50"
                value={size}
                onChange={(event) => setSize(Number(event.target.value))}
              />
            </label>
          </div>
        </section>

        <section className="qr-panel qr-preview-panel">
          <div className={`qr-preview ${generated ? 'has-qr' : 'is-empty'}`}>
            <canvas
              ref={canvasRef}
              aria-label="Generated QR code"
            />

            {!generated && (
              <div className="qr-empty">
                <div className="qr-empty-icon">▦</div>
                <p>Enter your information to generate a QR code.</p>
              </div>
            )}
          </div>

          {error && <div className="qr-error">{error}</div>}

          <div className="qr-preview-info">
            <span>PNG • {size} × {size}px</span>
            <span>Generated locally</span>
          </div>

          <button
            className="qr-download-button"
            onClick={downloadQr}
            disabled={!generated}
          >
            <Download size={18} />
            Download QR Code
          </button>
        </section>
      </div>

      <div className="qr-privacy-note">
        🔒 Your information stays in your browser. No data is uploaded to ZanaHub.
      </div>
    </div>
  );
}
