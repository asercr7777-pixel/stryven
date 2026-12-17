import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface LockPackageRecord {
  version?: string;
}

interface PackageLockShape {
  name: string;
  version: string;
  packages?: Record<string, LockPackageRecord>;
}

function parseSemver(version: string): [number, number, number] {
  const parts = version.split('-')[0].split('.').map((part) => Number(part));
  assert.equal(parts.length, 3, `Expected semver triple for ${version}`);
  assert.ok(parts.every((n) => Number.isInteger(n) && n >= 0), `Invalid numeric version ${version}`);
  return [parts[0], parts[1], parts[2]];
}

function isAtLeast(version: string, min: [number, number, number]): boolean {
  const [maj, minVer, patch] = parseSemver(version);
  if (maj !== min[0]) return maj > min[0];
  if (minVer !== min[1]) return minVer > min[1];
  return patch >= min[2];
}

describe('Dependency security and package-lock synchronization', () => {
  it('keeps package.json and package-lock.json root versions synchronized', () => {
    const rootDir = process.cwd();
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
      name: string;
      version: string;
      devDependencies?: Record<string, string>;
    };
    const lock = JSON.parse(fs.readFileSync(path.join(rootDir, 'package-lock.json'), 'utf8')) as PackageLockShape;

    assert.equal(lock.name, pkg.name);
    assert.equal(lock.version, pkg.version);
    assert.equal(lock.packages?.['']?.version, pkg.version);

    const declaredVite = (pkg.devDependencies?.vite ?? '').replace(/^[~^]/, '');
    assert.ok(declaredVite, 'Expected vite devDependency in package.json');
    assert.equal(parseSemver(declaredVite)[0], 7, `Expected Vite 7.x declaration, got ${declaredVite}`);
    assert.ok(
      isAtLeast(declaredVite, [7, 3, 8]),
      `package.json vite range must declare at least 7.3.8, got ${pkg.devDependencies?.vite}`,
    );
  });

  it('pins patched Vite (>= 7.3.8 in 7.x) and patched semver across all resolved entries', () => {
    const rootDir = process.cwd();
    const lock = JSON.parse(fs.readFileSync(path.join(rootDir, 'package-lock.json'), 'utf8')) as PackageLockShape;
    const packages = lock.packages ?? {};

    const viteEntries = Object.entries(packages).filter(
      ([pkgPath]) => pkgPath === 'node_modules/vite' || pkgPath.endsWith('/node_modules/vite'),
    );
    assert.ok(viteEntries.length > 0, 'Expected resolved vite package in package-lock.json');
    for (const [pkgPath, record] of viteEntries) {
      assert.ok(record.version, `Missing version for ${pkgPath}`);
      const [maj] = parseSemver(record.version);
      assert.equal(maj, 7, `Expected Vite 7.x compatibility for ${pkgPath}, got ${record.version}`);
      assert.ok(
        isAtLeast(record.version, [7, 3, 8]),
        `Vulnerable Vite version at ${pkgPath}: ${record.version} (requires >= 7.3.8)`,
      );
    }

    const semverEntries = Object.entries(packages).filter(
      ([pkgPath]) => pkgPath === 'node_modules/semver' || pkgPath.endsWith('/node_modules/semver'),
    );
    assert.ok(semverEntries.length > 0, 'Expected resolved semver package(s) in package-lock.json');
    for (const [pkgPath, record] of semverEntries) {
      assert.ok(record.version, `Missing version for ${pkgPath}`);
      const [maj] = parseSemver(record.version);
      if (maj === 5) {
        assert.ok(isAtLeast(record.version, [5, 7, 3]), `Vulnerable semver 5.x at ${pkgPath}: ${record.version}`);
      } else if (maj === 6) {
        assert.ok(isAtLeast(record.version, [6, 3, 2]), `Vulnerable semver 6.x at ${pkgPath}: ${record.version}`);
      } else if (maj === 7) {
        assert.ok(isAtLeast(record.version, [7, 8, 6]), `Vulnerable semver 7.x at ${pkgPath}: ${record.version}`);
      }
    }
  });
});
