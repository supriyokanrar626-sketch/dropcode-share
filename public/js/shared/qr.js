function drawQrFallback(canvas) {
  const context = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!context) return;
  const size = canvas.width;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.strokeStyle = '#1e1e27';
  context.lineWidth = Math.max(4, size / 40);
  context.strokeRect(8, 8, size - 16, size - 16);
  context.fillStyle = '#1e1e27';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `600 ${Math.round(size / 14)}px sans-serif`;
  context.fillText('QR needs', size / 2, size / 2 - size / 18);
  context.fillText('internet', size / 2, size / 2 + size / 16);
}

function drawQr(canvas, link) {
  if (!canvas) return;
  const context = canvas.getContext('2d');
  if (context) context.clearRect(0, 0, canvas.width, canvas.height);
  if (typeof window.QRCode === 'undefined' || typeof window.QRCode.toCanvas !== 'function') {
    drawQrFallback(canvas);
    return;
  }

  try {
    const result = window.QRCode.toCanvas(canvas, link, {
      width: 208,
      margin: 1,
      color: { dark: '#1e1e27', light: '#ffffff' }
    });
    if (result && typeof result.catch === 'function') {
      result.catch((err) => {
        console.warn('QR code could not be drawn:', err);
        drawQrFallback(canvas);
      });
    }
  } catch (err) {
    console.warn('QR code could not be drawn:', err);
    drawQrFallback(canvas);
  }
}

export { drawQr };
