export default function renderSwordEffect(ctx, effect, progress, point) {
  const reach = 14 + progress * 18;
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#53f7ff';
  ctx.lineWidth = 4 - progress * 2;
  ctx.beginPath();
  ctx.moveTo(point.endX - reach, point.endY + 10);
  ctx.lineTo(point.endX + 5, point.endY - 14);
  ctx.lineTo(point.endX + reach, point.endY + 4);
  ctx.stroke();
  ctx.fillStyle = '#d7ffff';
  for (let index = 0; index < 4; index += 1) ctx.fillRect(point.endX + index * 5 - 8, point.endY - 17 + index * 4, 3, 3);
}