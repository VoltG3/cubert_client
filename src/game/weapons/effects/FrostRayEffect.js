export default function renderFrostRayEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = 1 - progress;
  const height = 28 + progress * 36;
  ctx.fillStyle = 'rgba(147,224,255,.24)';
  ctx.fillRect(point.endX - 7, point.endY - height, 14, height * 2);
  ctx.strokeStyle = '#bcefff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(point.endX, point.endY - height);
  ctx.lineTo(point.endX, point.endY + height);
  ctx.stroke();
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('❄', point.endX - 12, point.endY - 12 - progress * 12);
  ctx.fillText('❄', point.endX + 13, point.endY + 16 + progress * 10);
}