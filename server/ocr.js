const Tesseract = require("tesseract.js");

async function preprocessImageForOcr(buffer) {
  try {
    const { createCanvas, loadImage } = await import("@napi-rs/canvas");
    const img = await loadImage(buffer);
    const minTargetWidth = 1600;
    const maxTargetWidth = 2600;
    let scale = 1;
    if (img.width < minTargetWidth) {
      scale = Math.min(2.5, minTargetWidth / Math.max(1, img.width));
    } else if (img.width > maxTargetWidth) {
      scale = maxTargetWidth / img.width;
    }

    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const contrast = 1.35;
    const intercept = 128 * (1 - contrast);

    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const adjusted = Math.max(0, Math.min(255, lum * contrast + intercept));
      data[i] = adjusted;
      data[i + 1] = adjusted;
      data[i + 2] = adjusted;
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toBuffer("image/png");
  } catch {
    return buffer;
  }
}

// Read text out of an image buffer (PNG/JPG/WEBP). Language data downloads on first use.
async function readImageText(buffer) {
  const prepared = await preprocessImageForOcr(buffer);
  const { data } = await Tesseract.recognize(prepared, "eng");
  return data.text;
}

module.exports = { readImageText, preprocessImageForOcr };
