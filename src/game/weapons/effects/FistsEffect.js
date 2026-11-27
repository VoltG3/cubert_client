export default function renderFistsEffect(ctx, effect, progress, point) {
  const radius = 4 + progress * 12;
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(point.endX, point.endY, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillRect(point.endX - 2, point.endY - 2, 4, 4);
  ctx.fillRect(point.endX + 5, point.endY - 7, 2, 2);
  ctx.fillRect(point.endX - 7, point.endY + 4, 2, 2);
}