export default function renderTridentEffect(ctx, effect, progress, point) {
  const x = point.startX + (point.endX - point.startX) * progress;
  const y = point.startY + (point.endY - point.startY) * progress;
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#56cfff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(point.startX, point.startY);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.font = '22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔱', x, y + 7);
  ctx.fillStyle = '#c9f8ff';
  ctx.fillRect(x - 9, y - 10, 2, 2);
  ctx.fillRect(x + 8, y + 8, 2, 2);
}