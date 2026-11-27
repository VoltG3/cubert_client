export default function renderOrbitalStormEffect(ctx, effect, progress, point) {
  const orbitX = point.startX + (point.endX - point.startX) * progress;
  const orbitY = point.startY - 34 + Math.sin(progress * Math.PI * 4) * 8;
  ctx.globalAlpha = 1 - progress;
  ctx.font = '18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🛰️', orbitX, orbitY);
  ctx.strokeStyle = '#8ff';
  ctx.lineWidth = 2;
  for (let index = 0; index < 3; index += 1) {
    ctx.beginPath();
    ctx.moveTo(orbitX, orbitY + 4);
    ctx.lineTo(point.endX + Math.sin(progress * 8 + index) * 16, point.endY + index * 8 - 8);
    ctx.stroke();
  }
}