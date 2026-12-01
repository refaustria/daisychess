// @vitest-environment node
// The nginx configs carry exactly the policies of csp.config.mjs (scripts/check-csp.mjs, ADR-021).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkConf, EXPECTED, REPO_FILES } from '../../../scripts/check-csp.mjs';
import { APP_HOST, C_REFEREE_CSP, HUB_CSP, PRODUCTION_CSP } from '../csp.config.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (f: string) => readFileSync(join(repo, f), 'utf8');

describe('nginx CSP check', () => {
  it('covers the production vhosts, the shared conf.d file and the docker image', () => {
    expect(REPO_FILES.map((f) => f.file).sort()).toEqual([
      'deploy/nginx/c.referee.at.conf',
      'deploy/nginx/daisychess-common.conf',
      'deploy/nginx/hub.daisychess.org.conf',
      'deploy/nginx/play.daisychess.org.conf',
      'docker/nginx.web.conf',
    ]);
  });

  for (const spec of REPO_FILES) {
    it(`${spec.file} passes`, () => {
      expect(checkConf(spec.file, read(spec.file), spec).errors).toEqual([]);
    });
  }

  it('the app policy allows the engine WebSocket of the new host only', () => {
    expect(APP_HOST).toBe('play.daisychess.org');
    expect(PRODUCTION_CSP).toContain('wss://play.daisychess.org');
    expect(PRODUCTION_CSP).not.toContain('referee');
    expect(HUB_CSP).toContain("default-src 'none'");
  });

  const common = read('deploy/nginx/daisychess-common.conf');

  it('the c.referee.at instance (ADR-026) has its own policy, differing only in the WebSocket host', () => {
    expect(EXPECTED.daisychess_c_referee_csp).toBe(C_REFEREE_CSP);
    expect(C_REFEREE_CSP).toContain('wss://c.referee.at;');
    expect(C_REFEREE_CSP).not.toContain('daisychess.org');
    expect(C_REFEREE_CSP.replace('wss://c.referee.at', 'wss://play.daisychess.org')).toBe(
      PRODUCTION_CSP,
    );
  });

  describe('deploy/nginx/c.referee.at.conf', () => {
    const refSpec = REPO_FILES.find((f) => f.file.endsWith('c.referee.at.conf'))!;
    const ref = read(refSpec.file);
    const code = ref.replace(/#[^\n]*/g, '');

    it('only sends the c.referee.at policy (not play\'s)', () => {
      const withPlay = ref.replace(
        /(location \/assets\/ \{[\s\S]*?)\$daisychess_c_referee_csp/,
        '$1$daisychess_csp',
      );
      expect(withPlay).not.toBe(ref);
      expect(checkConf('x', withPlay, refSpec).errors.join('\n')).toMatch(
        /\$daisychess_csp is not one of \$daisychess_c_referee_csp/,
      );
    });

    it('has no hub features and proxies only to its own server on 8590', () => {
      expect(code).not.toMatch(/location\s+\/link\b/);
      expect(code).not.toMatch(/\/portal\//);
      expect(code).not.toMatch(/\/api\/portal\//);
      const upstreams = [...code.matchAll(/proxy_pass\s+(\S+);/g)].map((m) => m[1]);
      expect(upstreams.length).toBeGreaterThan(0);
      expect(new Set(upstreams)).toEqual(new Set(['http://127.0.0.1:8590']));
    });

    it('uses its own certificate, web root and /ws zones', () => {
      expect(code).toContain('/etc/letsencrypt/live/c.referee.at/fullchain.pem');
      expect(code).not.toContain('/etc/letsencrypt/live/daisychess.org/');
      expect(code).toMatch(/^\s*root \/var\/www\/c\.referee\.at;/m);
      expect(code).toContain('limit_conn daisychess_c_referee_ws 10;');
      expect(code).toContain('zone=daisychess_c_referee_ws_req');
      expect(common).toContain('zone=daisychess_c_referee_ws:10m');
      expect(common).toContain('zone=daisychess_c_referee_ws_req:10m');
      expect(code).toMatch(/return 301 https:\/\/\$host\$request_uri;/);
    });

    it('reads puzzle and endgame data from play\'s web root, nothing else from there', () => {
      // Locations are not nested in this file: each chunk runs up to the next `location`.
      const playRoots = code
        .split(/\n\s*location\s+/)
        .slice(1)
        .filter((chunk) => /^\s*root \/var\/www\/play\.daisychess\.org;/m.test(chunk))
        .map((chunk) => chunk.slice(0, chunk.indexOf('{')).trim().replace(/^=\s+/, ''));
      expect(playRoots.sort()).toEqual(
        [
          '/endgames/',
          '/endgames/v1/',
          '/puzzles/',
          '/puzzles/v1/index.json',
          '/puzzles/v1/shards/',
        ].sort(),
      );
    });
  });

  const commonSpec = REPO_FILES.find((f) => f.file.endsWith('daisychess-common.conf'))!;
  const playSpec = REPO_FILES.find((f) => f.file.endsWith('play.daisychess.org.conf'))!;

  it('fails on a drifted policy and prints the expected line', () => {
    const drifted = common.replace('wss://play.daisychess.org', 'wss://example.org');
    const { errors } = checkConf('x', drifted, commonSpec);
    expect(errors.join('\n')).toMatch(/\$daisychess_csp differs/);
    expect(errors.join('\n')).toContain(`expected: default "${EXPECTED.daisychess_csp}";`);
  });

  it('fails on a missing map', () => {
    const missing = common.replace(/map \$host \$daisychess_hub_csp \{[^}]*\}/, '');
    expect(checkConf('x', missing, commonSpec).errors.join('\n')).toMatch(
      /no `map \$host \$daisychess_hub_csp/,
    );
  });

  it('fails when a vhost location with its own add_header forgets the CSP', () => {
    const play = read(playSpec.file);
    const broken = play.replace(
      /(location \/assets\/ \{[\s\S]*?)\n\s*add_header Content-Security-Policy \$daisychess_csp always;/,
      '$1',
    );
    expect(broken).not.toBe(play);
    expect(checkConf('x', broken, playSpec).errors.join('\n')).toMatch(
      /without Content-Security-Policy/,
    );
  });

  it('requires the endgame table location with CORS, CORP and octet-stream (ADR-025 §2)', () => {
    const play = read(playSpec.file);
    const noCors = play.replace(
      /(location \/endgames\/v1\/ \{[\s\S]*?)\n\s*add_header Access-Control-Allow-Origin \$daisychess_app_cors always;/,
      '$1',
    );
    expect(noCors).not.toBe(play);
    expect(checkConf('x', noCors, playSpec).errors.join('\n')).toMatch(
      /location \/endgames\/v1\/: needs `add_header Access-Control-Allow-Origin/,
    );
    const noType = play.replace(/\n\s*default_type application\/octet-stream;/, '');
    expect(checkConf('x', noType, playSpec).errors.join('\n')).toMatch(/octet-stream/);
    const gone = play.replace('location /endgames/v1/ {', 'location /endgames/v2/ {');
    expect(checkConf('x', gone, playSpec).errors.join('\n')).toMatch(
      /no `location \/endgames\/v1\/`/,
    );
  });

  it('fails when a vhost uses a foreign policy or declares a map (duplicate in nginx)', () => {
    const play = read(playSpec.file);
    expect(
      checkConf(
        'x',
        play.split('$daisychess_portal_csp').join('$daisychess_hub_csp'),
        playSpec,
      ).errors.join('\n'),
    ).toMatch(/is not one of/);
    expect(
      checkConf(
        'x',
        `map $host $daisychess_csp {\n default "${PRODUCTION_CSP}";\n}\n${play}`,
        playSpec,
      ).errors.join('\n'),
    ).toMatch(/belong in daisychess-common.conf/);
  });

  it('checks extra (live) files for known variables and correct values', () => {
    expect(checkConf('live', read('deploy/nginx/play.daisychess.org.conf'), {}).errors).toEqual([]);
    expect(
      checkConf('live', 'add_header Content-Security-Policy "default-src *" always;', {}).errors,
    ).toHaveLength(1);
  });
});
