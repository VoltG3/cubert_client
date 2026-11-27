export default function renderLongbowEffect(ctx, effect, progress, point) {
  const x = point.startX + (point.endX - point.startX) * progress;
  const y = point.startY + (point.endY - point.startY) * progress;
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#e2c47a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.lineTo(x + 10, y);
  ctx.lineTo(x + 3, y - 5);
  ctx.moveTo(x + 10, y);
  ctx.lineTo(x + 3, y + 5);
  ctx.stroke();
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = '#ffd';
  ctx.beginPath();
  ctx.arc(point.endX, point.endY, 12 + progress * 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}