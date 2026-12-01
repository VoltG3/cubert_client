const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const dotenv = require('dotenv');

const root = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(root, '.env.production') });

function required(name, pattern) {
  const value = (process.env[name] || '').trim();
  if (!value || !pattern.test(value)) throw new Error(`${name} must be configured in .env.production.`);
  return value;
}


function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || root,
    encoding: 'utf8',
    input: options.input,
    stdio: options.input === undefined ? 'inherit' : ['pipe', 'inherit', 'inherit']
  });
  if (result.error) throw new Error(`${command} is unavailable: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} failed with status ${result.status}.`);
}

function deploymentConfig() {
  const port = required('DEPLOY_PORT', /^\d{1,5}$/);
  if (Number(port) < 1 || Number(port) > 65535) throw new Error('DEPLOY_PORT must be between 1 and 65535.');
  return {
    user: required('DEPLOY_USER', /^[A-Za-z0-9._-]{1,64}$/),
    host: required('DEPLOY_HOST', /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/),
    port: port,
    target: required('DEPLOY_PATH', /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/)
  };
}

function sshArgs(config, command) {
  return ['-p', config.port, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10', `${config.user}@${config.host}`, ...command];
}

function remote(config, script) {
  run('ssh', sshArgs(config, ['bash', '-s']), { input: script });
}

function verifyBuild() {
  const buildDir = path.join(root, 'build');
  if (!fs.existsSync(path.join(buildDir, 'index.html')) || !fs.existsSync(path.join(buildDir, '.htaccess'))) {
    throw new Error('Production build is missing index.html or the SPA rewrite configuration.');
  }
  function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(file);
      else {
        if (/^\.env(?:\.|$)|\.(?:sql|dump|pem|key|p12|pfx)$/i.test(entry.name)) throw new Error('A private configuration artifact was found in the client build.');
        const content = fs.readFileSync(file);
        if (/JWT_SECRET\s*=|DB_PASSWORD\s*=|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(content.toString('utf8'))) {
          throw new Error('A private server configuration value was found in the client build.');
        }
      }
    }
  }
  scan(buildDir);
}

function rollback(config, release) {
  if (!/^[A-Za-z0-9T-]{10,40}$/.test(release)) throw new Error('Rollback release ID is invalid.');
  const script = [
    'set -eu',
    `target="$HOME/${config.target}"`,
    `backup="$HOME/.cubert-deploy/client/backups/${release}"`,
    '[ "$(cat "$target/.cubert-client-root" 2>/dev/null || true)" = "cubert-client-production" ] || { printf "Client target marker mismatch.\\n" >&2; exit 1; }',
    '[ -d "$backup" ] || { printf "Client rollback backup not found.\\n" >&2; exit 1; }',
    'if [ -f "$backup/index.absent" ]; then rm -f "$target/index.html"; else cp "$backup/index.html" "$target/.index.rollback" && mv -f "$target/.index.rollback" "$target/index.html"; fi',
    'if [ -f "$backup/htaccess.absent" ]; then rm -f "$target/.htaccess"; else cp "$backup/htaccess" "$target/.htaccess.rollback" && mv -f "$target/.htaccess.rollback" "$target/.htaccess"; fi',
    'printf "Previous client entry point restored.\\n"'
  ].join('\n');
  remote(config, script);
}

function deploy(config) {
  const release = new Date().toISOString().replace(/[:.]/g, '-') + '-' + Math.random().toString(36).slice(2, 8);
  const stageRelative = `.cubert-deploy/client/releases/${release}`;
  remote(config, [
    'set -eu',
    `target="$HOME/${config.target}"`,
    '[ -f "$target/.cubert-client-root" ] && [ "$(cat "$target/.cubert-client-root")" = "cubert-client-production" ] || { printf "Refusing an unmarked or mismatched client target.\\n" >&2; exit 1; }',
    `mkdir -p "$HOME/.cubert-deploy/client/releases/${release}" "$HOME/.cubert-deploy/client/backups/${release}"`
  ].join('\n'));
  const activation = [
    'set -Eeuo pipefail',
    `target="$HOME/${config.target}"`,
    `stage="$HOME/${stageRelative}"`,
    `backup="$HOME/.cubert-deploy/client/backups/${release}"`,
    '[ "$(cat "$target/.cubert-client-root" 2>/dev/null || true)" = "cubert-client-production" ] || { printf "Client target marker mismatch.\\n" >&2; exit 1; }',
    'trap \'rm -rf -- "$stage"\' EXIT',
    '[ -s "$stage/index.html" ] && [ -s "$stage/.htaccess" ] || { printf "Staged client release is incomplete.\\n" >&2; exit 1; }',
    'if [ -f "$target/index.html" ]; then cp -p "$target/index.html" "$backup/index.html"; else : > "$backup/index.absent"; fi',
    'if [ -f "$target/.htaccess" ]; then cp -p "$target/.htaccess" "$backup/htaccess"; else : > "$backup/htaccess.absent"; fi',
    'find "$stage" -mindepth 1 -maxdepth 1 ! -name index.html ! -name .htaccess -exec cp -a -- {} "$target/" +',
    `cp "$stage/.htaccess" "$target/.htaccess.next.${release}" && mv -f "$target/.htaccess.next.${release}" "$target/.htaccess"`,
    `cp "$stage/index.html" "$target/.index.next.${release}" && mv -f "$target/.index.next.${release}" "$target/index.html"`,
    'printf "' + release + '\\n" > "$HOME/.cubert-deploy/client/current.next" && mv -f "$HOME/.cubert-deploy/client/current.next" "$HOME/.cubert-deploy/client/current"',
    `printf "Client release ${release} activated. Rollback with: node scripts/deploy-production.js --rollback ${release}\\n"`
  ].join('\n');
  try {
    run('scp', [
      '-r', '-P', config.port,
      '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10',
      `${path.join(root, 'build')}/.`, `${config.user}@${config.host}:${stageRelative}/`
    ]);
    remote(config, activation);
  } catch (error) {
    try { remote(config, ['set -eu', `stage="$HOME/${stageRelative}"`, 'rm -rf -- "$stage"'].join('\n')); } catch (_cleanupError) { /* Remote cleanup is best effort; never hide the deployment failure. */ }
    try { rollback(config, release); } catch (_rollbackError) { /* Keep both failures local and never print deployment secrets. */ }
    throw error;
  }
}

try {
  const args = process.argv.slice(2);
  const config = deploymentConfig();
  if (args[0] === '--rollback' && args[1]) rollback(config, args[1]);
  else if (args.length === 1 && args[0] === '--build-ready') {
    verifyBuild();
    deploy(config);
  }
  else if (args.length) throw new Error('Usage: node scripts/deploy-production.js [--build-ready | --rollback RELEASE_ID]');
  else {
    run('npm', ['run', 'build']);
    verifyBuild();
    deploy(config);
  }
} catch (error) {
  console.error(error.message || 'Client deployment failed.');
  process.exitCode = 1;
}