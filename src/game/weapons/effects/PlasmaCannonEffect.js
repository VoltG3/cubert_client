export default function renderPlasmaCannonEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = progress < 0.25 ? 0.45 + progress : 1 - progress;
  if (progress < 0.25) {
    ctx.strokeStyle = '#dc8aff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(point.startX, point.startY, 7 + progress * 48, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = '#d77aff';
  ctx.shadowColor = '#a832ff';
  ctx.shadowBlur = 16;
  ctx.lineWidth = 10 - progress * 4;
  ctx.beginPath();
  ctx.moveTo(point.startX, point.startY);
  ctx.lineTo(point.startX + (point.endX - point.startX) * progress, point.startY + (point.endY - point.startY) * progress);
  ctx.stroke();
}