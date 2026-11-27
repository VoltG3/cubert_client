export default function renderKatanaEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#f5ffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(point.endX, point.endY, 16 + progress * 12, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.strokeStyle = '#56efff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(point.endX, point.endY, 20 + progress * 12, Math.PI * 1.12, Math.PI * 1.82);
  ctx.stroke();
}