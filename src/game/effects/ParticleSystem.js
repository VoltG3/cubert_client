const DEFAULT_MAX_PARTICLES = 384;

function seedFrom(value) {
  let seed = 2166136261;
  const text = String(value || 'arena');
  for (let index = 0; index < text.length; index += 1) {
    seed ^= text.charCodeAt(index);
    seed = Math.imul(seed, 16777619);
  }
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x100000000;
  };
}

export default class ParticleSystem {
  constructor(maxParticles = DEFAULT_MAX_PARTICLES) {
    this.maxParticles = Math.max(1, Math.min(DEFAULT_MAX_PARTICLES, Math.floor(maxParticles)));
    this.particles = [];
  }

  emit(effect) {
    if (!effect || !Number.isFinite(effect.x) || !Number.isFinite(effect.y) || !Number.isFinite(effect.startedAt) || !Number.isFinite(effect.expiresAt)) return;
    const random = seedFrom(effect.eventId);
    const count = Math.max(6, Math.min(20, Number(effect.projectileCount) * 2 || 10));
    const expiry = Math.min(effect.expiresAt, effect.startedAt + 900);
    const palette = effect.projectileColor || '#aaf7ff';
    for (let index = 0; index < count; index += 1) {
      if (this.particles.length >= this.maxParticles) this.particles.shift();
      this.particles.push({
        eventId: effect.eventId,
        x: Number.isFinite(effect.targetX) ? effect.targetX : effect.x,
        y: Number.isFinite(effect.targetY) ? effect.targetY : effect.y,
        dx: (random() - 0.5) * 60,
        dy: (random() - 0.5) * 60,
        size: 2 + random() * 2,
        color: palette,
        startedAt: effect.startedAt,
        expiresAt: expiry
      });
    }
  }

  draw(ctx, { now, camera, groundY }) {
    this.particles = this.particles.filter(particle => particle.expiresAt > now);
    ctx.save();
    this.particles.forEach(particle => {
      const progress = Math.max(0, Math.min(1, (now - particle.startedAt) / Math.max(1, particle.expiresAt - particle.startedAt)));
      ctx.globalAlpha = 1 - progress;
      ctx.fillStyle = particle.color;
      ctx.fillRect(
        particle.x + particle.dx * progress - camera,
        groundY - (particle.y + particle.dy * progress),
        particle.size,
        particle.size
      );
    });
    ctx.restore();
  }

  clear() {
    this.particles.length = 0;
  }
}