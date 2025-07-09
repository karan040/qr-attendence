import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCamera, FiCheck, FiX, FiAlertCircle } from 'react-icons/fi';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './QRScanner.css';
import QrScanner from 'react-qr-scanner';

const QRScanner = () => {
  const navigate = useNavigate();
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cameraPermission, setCameraPermission] = useState(null);

  useEffect(() => {
    checkCameraPermission();
  }, []);

  const checkCameraPermission = async () => {
    try {
      const permission = await navigator.permissions.query({ name: 'camera' });
      setCameraPermission(permission.state);
      
      permission.onchange = () => {
        setCameraPermission(permission.state);
      };
    } catch (error) {
      console.log('Camera permission check not supported');
    }
  };

  const startScanning = () => {
    setScanning(true);
    setResult(null);
  };

  const stopScanning = () => {
    setScanning(false);
  };

  const handleScan = async (data) => {
    if (data && data.text) {
      setScanning(false);
      setResult(data.text);
      await processQRCode(data.text);
    }
  };

  const handleError = (err) => {
    console.error('QR Scanner error:', err);
    toast.error('Error accessing camera');
  };

  const processQRCode = async (qrData) => {
    setLoading(true);
    
    try {
      // Parse QR data
      const qrInfo = JSON.parse(qrData);
      
      if (!qrInfo.eventId || !qrInfo.token) {
        toast.error('Invalid QR code');
        return;
      }

      // Get user location if available
      let location = null;
      if (navigator.geolocation) {
        try {
          const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              timeout: 10000,
              enableHighAccuracy: true
            });
          });
          
          location = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy
          };
        } catch (error) {
          console.log('Location not available:', error);
        }
      }

      // Send check-in request
      const response = await fetch('/api/attendance/check-in', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          eventId: qrInfo.eventId,
          qrToken: qrInfo.token,
          location
        })
      });

      const data = await response.json();

      if (response.ok) {
        toast.success('Check-in successful!');
        setResult({ ...qrInfo, success: true, eventName: data.eventName });
      } else {
        toast.error(data.message || 'Check-in failed');
        setResult({ ...qrInfo, success: false, error: data.message });
      }
    } catch (error) {
      toast.error('Invalid QR code format');
      setResult({ success: false, error: 'Invalid QR code format' });
    } finally {
      setLoading(false);
    }
  };

  const resetScanner = () => {
    setResult(null);
    setScanning(false);
  };

  if (loading) return <Loading />;

  return (
    <div className="qr-scanner">
      <div className="qr-scanner-header">
        <h1>QR Code Scanner</h1>
        <p>Scan a QR code to check in to an event</p>
      </div>

      {cameraPermission === 'denied' && (
        <div className="camera-permission-error">
          <FiAlertCircle size={48} />
          <h3>Camera Access Required</h3>
          <p>Please enable camera access in your browser settings to use the QR scanner.</p>
          <button onClick={() => navigate('/dashboard')} className="btn btn-primary">
            Go Back
          </button>
        </div>
      )}

      {cameraPermission !== 'denied' && !result && (
        <div className="scanner-container">
          {!scanning ? (
            <div className="scanner-placeholder">
              <FiCamera size={64} />
              <h3>Ready to Scan</h3>
              <p>Click the button below to start scanning QR codes</p>
              <button onClick={startScanning} className="btn btn-primary btn-large">
                <FiCamera /> Start Scanning
              </button>
            </div>
          ) : (
            <div className="scanner-active">
              <div className="scanner-viewfinder">
                <div className="viewfinder-corner top-left"></div>
                <div className="viewfinder-corner top-right"></div>
                <div className="viewfinder-corner bottom-left"></div>
                <div className="viewfinder-corner bottom-right"></div>
              </div>
              <div className="scanner-overlay">
                <p>Position the QR code within the frame</p>
                <button onClick={stopScanning} className="btn btn-outline">
                  <FiX /> Stop Scanning
                </button>
              </div>
              <QrScanner
                delay={300}
                onError={handleError}
                onScan={handleScan}
                style={{ width: '100%' }}
              />
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="scan-result">
          <div className={`result-card ${result.success ? 'success' : 'error'}`}>
            {result.success ? (
              <>
                <FiCheck size={48} className="result-icon success" />
                <h3>Check-in Successful!</h3>
                <p>You have successfully checked in to:</p>
                <h4>{result.eventName || 'Event'}</h4>
                <div className="result-details">
                  <p><strong>Time:</strong> {new Date().toLocaleTimeString()}</p>
                  <p><strong>Date:</strong> {new Date().toLocaleDateString()}</p>
                </div>
              </>
            ) : (
              <>
                <FiX size={48} className="result-icon error" />
                <h3>Check-in Failed</h3>
                <p>{result.error || 'Unable to process QR code'}</p>
              </>
            )}
            
            <div className="result-actions">
              <button onClick={resetScanner} className="btn btn-primary">
                Scan Another Code
              </button>
              <button onClick={() => navigate('/dashboard')} className="btn btn-outline">
                Go to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QRScanner; 