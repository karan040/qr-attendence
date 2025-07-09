import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { FiDownload, FiRefreshCw, FiCopy } from 'react-icons/fi';
import { AiOutlineQrcode } from 'react-icons/ai';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './QRGenerator.css';

const QRGenerator = () => {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [qrCodes, setQrCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    fetchEventAndQRCodes();
  }, [id]);

  const fetchEventAndQRCodes = async () => {
    try {
      const [eventResponse, qrResponse] = await Promise.all([
        fetch(`/api/events/${id}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }),
        fetch(`/api/qr/event/${id}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        })
      ]);

      if (eventResponse.ok) {
        const eventData = await eventResponse.json();
        setEvent(eventData.event);
      }

      if (qrResponse.ok) {
        const qrData = await qrResponse.json();
        setQrCodes(qrData.qrCodes || []);
      }
    } catch (error) {
      toast.error('Error fetching event data');
    } finally {
      setLoading(false);
    }
  };

  const generateNewQR = async () => {
    setGenerating(true);
    try {
      const response = await fetch(`/api/qr/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          eventId: id,
          type: 'check-in'
        })
      });

      if (response.ok) {
        const data = await response.json();
        toast.success('New QR code generated successfully!');
        fetchEventAndQRCodes(); // Refresh the list
      } else {
        const error = await response.json();
        toast.error(error.message || 'Failed to generate QR code');
      }
    } catch (error) {
      toast.error('Error generating QR code');
    } finally {
      setGenerating(false);
    }
  };

  const rotateQRCode = async (qrId) => {
    try {
      const response = await fetch(`/api/qr/${qrId}/rotate`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (response.ok) {
        toast.success('QR code rotated successfully!');
        fetchEventAndQRCodes(); // Refresh the list
      } else {
        toast.error('Failed to rotate QR code');
      }
    } catch (error) {
      toast.error('Error rotating QR code');
    }
  };

  const downloadQR = (qrCode) => {
    const link = document.createElement('a');
    link.href = qrCode.qrImageUrl;
    link.download = `qr-code-${event.title}-${qrCode.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyQRData = (qrCode) => {
    const qrData = JSON.stringify({
      eventId: qrCode.eventId,
      token: qrCode.token
    });
    
    navigator.clipboard.writeText(qrData).then(() => {
      toast.success('QR data copied to clipboard');
    }).catch(() => {
      toast.error('Failed to copy QR data');
    });
  };

  if (loading) return <Loading />;
  if (!event) return <div>Event not found</div>;

  return (
    <div className="qr-generator">
      <div className="qr-generator-header">
        <div>
          <h1>QR Code Management</h1>
          <p>Generate and manage QR codes for: {event.title}</p>
        </div>
        <button 
          onClick={generateNewQR} 
          className="btn btn-primary"
          disabled={generating}
        >
          <AiOutlineQrcode className="qr-icon" /> {generating ? 'Generating...' : 'Generate New QR'}
        </button>
      </div>

      <div className="qr-codes-grid">
        {qrCodes.length === 0 ? (
          <div className="no-qr-codes">
            <AiOutlineQrcode size={48} className="qr-icon" />
            <h3>No QR Codes Generated</h3>
            <p>Generate your first QR code to start accepting check-ins</p>
            <button onClick={generateNewQR} className="btn btn-primary">
              Generate QR Code
            </button>
          </div>
        ) : (
          qrCodes.map(qrCode => (
            <div key={qrCode.id} className="qr-code-card">
              <div className="qr-code-header">
                <h3>QR Code #{qrCode.id}</h3>
                <span className={`qr-status ${qrCode.status}`}>
                  {qrCode.status}
                </span>
              </div>

              <div className="qr-code-image">
                <img src={qrCode.qrImageUrl} alt="QR Code" />
              </div>

              <div className="qr-code-info">
                <div className="info-item">
                  <label>Created:</label>
                  <span>{new Date(qrCode.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="info-item">
                  <label>Expires:</label>
                  <span>{new Date(qrCode.expiresAt).toLocaleDateString()}</span>
                </div>
                <div className="info-item">
                  <label>Usage Count:</label>
                  <span>{qrCode.usageCount || 0}</span>
                </div>
                <div className="info-item">
                  <label>Max Usage:</label>
                  <span>{qrCode.maxUsage || 'Unlimited'}</span>
                </div>
              </div>

              <div className="qr-code-actions">
                <button 
                  onClick={() => downloadQR(qrCode)} 
                  className="btn btn-secondary"
                  title="Download QR Code"
                >
                  <FiDownload />
                </button>
                <button 
                  onClick={() => copyQRData(qrCode)} 
                  className="btn btn-outline"
                  title="Copy QR Data"
                >
                  <FiCopy />
                </button>
                <button 
                  onClick={() => rotateQRCode(qrCode.id)} 
                  className="btn btn-outline"
                  title="Rotate QR Code"
                >
                  <FiRefreshCw />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="qr-generator-info">
        <h3>QR Code Information</h3>
        <div className="info-grid">
          <div className="info-item">
            <h4>Security Features</h4>
            <ul>
              <li>Time-limited tokens</li>
              <li>Usage tracking</li>
              <li>Automatic rotation</li>
              <li>Geolocation validation</li>
            </ul>
          </div>
          <div className="info-item">
            <h4>Best Practices</h4>
            <ul>
              <li>Display QR codes prominently</li>
              <li>Rotate codes regularly</li>
              <li>Monitor usage patterns</li>
              <li>Keep backup codes ready</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QRGenerator; 