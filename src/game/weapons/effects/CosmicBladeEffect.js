export default function renderCosmicBladeEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#ca86ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(point.endX, point.endY, 19 + progress * 7, Math.PI * 0.15, Math.PI * 1.45);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  for (let index = 0; index < 5; index += 1) {
    const angle = index * 2.4 + progress * 2;
    ctx.fillRect(point.endX + Math.cos(angle) * (12 + index * 3), point.endY + Math.sin(angle) * (12 + index * 3), 2, 2);
  }
}