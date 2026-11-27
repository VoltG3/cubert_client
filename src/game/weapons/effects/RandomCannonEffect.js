export default function renderRandomCannonEffect(ctx, effect, progress, point) {
  const bounce = Math.abs(Math.sin(progress * Math.PI * 6));
  const x = point.startX + (point.endX - point.startX) * progress;
  const y = point.startY + (point.endY - point.startY) * progress - bounce * 26;
  const radius = 7 + bounce * 5;
  ctx.globalAlpha = 0.45 + bounce * 0.5;
  ctx.fillStyle = '#ffd45c';
  ctx.shadowColor = '#ff8b38';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff5a8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
  ctx.stroke();
}