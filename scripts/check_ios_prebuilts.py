"""Checks that every prebuilt Expo iOS framework only uses symbols the installed ExpoModulesCore provides.
A mismatch makes the iPhone app close at launch ("Symbol not found"). Run after adding or updating an expo package."""
import glob, json, os, struct, tarfile, tempfile
NM = '/app/frontend/node_modules/'
def symbols(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[16:20])[0]; p = 32; exp = set(); und = set()
    for _ in range(n):
        cmd, size = struct.unpack('<II', d[p:p + 8])
        if cmd == 2:
            symoff, nsyms, stroff, _x = struct.unpack('<IIII', d[p + 8:p + 24])
            for i in range(nsyms):
                e = symoff + i * 16; strx, typ = struct.unpack('<IB', d[e:e + 5])
                if typ & 0xe0 or not typ & 1: continue
                s = stroff + strx; (und if typ & 0x0e == 0 else exp).add(d[s:d.index(b'\0', s)].decode('latin1'))
        p += size
    return exp, und
def binary(tgz, name):
    d = tempfile.mkdtemp(); tarfile.open(tgz).extractall(d)
    c = [p for p in glob.glob(d + '/**/' + name, recursive=True) if os.path.isfile(p) and 'dSYM' not in p and '/ios-arm64/' in p]
    return c[0] if c else None
core, _ = symbols(binary(NM + 'expo-modules-core/prebuilds/output/release/xcframeworks/ExpoModulesCore.tar.gz', 'ExpoModulesCore')); bad = 0
for t in sorted(glob.glob(NM + '*/prebuilds/output/release/xcframeworks/*.tar.gz')):
    name = os.path.basename(t)[:-7]; pkg = t.split('node_modules/')[1].split('/')[0]
    if name == 'ExpoModulesCore': continue
    b = binary(t, name)
    if not b: continue
    miss = [s for s in symbols(b)[1] if 'ExpoModulesCore' in s and s not in core]; bad += len(miss)
    print(pkg, json.load(open(NM + pkg + '/package.json'))['version'], 'missing', len(miss))
print('TOTAL MISSING', bad)
