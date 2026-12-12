"""Package release artifacts without including any user or development files."""
from pathlib import Path
import subprocess
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
target = root / 'src-tauri' / 'target'
dist = root / 'dist'
dist.mkdir(exist_ok=True)

def mac():
    app = dist / 'SlopJack.app'
    source = target / 'universal-apple-darwin/release/bundle/macos/SlopJack.app'
    binary = source / 'Contents' / 'MacOS' / 'slopjack'
    archs = subprocess.check_output(['lipo', '-archs', binary], text=True).split()
    if not {'arm64', 'x86_64'}.issubset(archs):
        raise RuntimeError(f'Expected a universal Mac app, found {archs}')
    subprocess.run(['ditto', source, app], check=True)
    subprocess.run(['codesign', '--force', '--sign', '-', app], check=True)
    subprocess.run(['codesign', '--verify', '--deep', '--strict', app], check=True)
    subprocess.run(['ditto', '-c', '-k', '--keepParent', app, dist / 'SlopJack-macOS.zip'], check=True)

def windows(triple):
    release = target / triple / 'release'
    files = {'SlopJack.exe': release / 'slopjack.exe', 'THREE-LICENSE.txt': root / 'THREE-LICENSE.txt'}
    if triple.endswith('gnu') or triple.endswith('gnullvm'):
        files['WebView2Loader.dll'] = release / 'WebView2Loader.dll'
    with zipfile.ZipFile(dist / 'SlopJack-Windows-x64.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, path in files.items():
            archive.write(path, name)

if __name__ == '__main__':
    if sys.argv[1:] == ['mac']:
        mac()
    elif sys.argv[1:] and sys.argv[1] == 'windows':
        windows(sys.argv[2] if len(sys.argv) > 2 else 'x86_64-pc-windows-gnullvm')
    else:
        sys.exit('Expected mac or windows [target triple]')
