"""Double-click START.bat on Windows. The scanner itself only requires Node 22+."""
from pathlib import Path
import webbrowser, subprocess, sys, os, shutil, time, urllib.request, json
root = Path(__file__).resolve().parent
os.chdir(root)

def node_binary():
    paths = [shutil.which("node")]
    if os.name == 'nt':
        ps = Path(os.environ["SystemRoot"]) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
        cmd = "Get-AppxPackage -Name OpenAI.CodexPrimaryRuntime* | Select-Object -ExpandProperty InstallLocation"
        try:
            output = subprocess.run([str(ps), "-NoProfile", "-NonInteractive", "-Command", cmd],
                                    capture_output=True, timeout=9).stdout.decode(errors='replace')
            paths.extend(Path(p)/'dependencies/node/bin/node.exe' for p in output.splitlines() if p.strip())
        except (OSError, subprocess.TimeoutExpired):
            pass
    if (root/'.local-runtime').is_file():
        paths.append((root/'.local-runtime').read_text(encoding="utf-8-sig").strip())
    for item in paths:
        if not item or not Path(item).is_absolute() or not Path(item).is_file():
            continue
        try:
            if int(subprocess.check_output([str(item),'--version'],timeout=5).strip().lstrip(b'v').split(b'.')[0])>=22:
                return item
        except (ValueError, OSError, subprocess.SubprocessError):
            continue
    sys.exit('Node.js 22+ required. https://nodejs.org/')

def ready(base):
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(base+'/logo.svg',timeout=0.5) as source:
            return source.read(4096)==(root/'public/logo.svg').read_bytes()
    except OSError:
        return False

def main():
    port=os.getenv('PORT','4391')
    if (root/'.env').exists() and 'PORT' not in os.environ:
        for line in (root/'.env').read_text(encoding='utf-8-sig').splitlines():
            if line.strip().startswith('PORT='):
                port=line.split('=',1)[1].strip()
    url='http://127.0.0.1:'+str(int(port))
    if ready(url):
        print('SolPocket is already running at '+url)
        if '--no-open' not in sys.argv:
            webbrowser.open(url)
        return
    proc=subprocess.Popen([str(node_binary()),'--dns-result-order=ipv4first','server.mjs'])
    try:
        for _ in range(25):
            if proc.poll() is not None:
                sys.exit('Server exited. Check PORT in .env.')
            if ready(url):
                print('Close this window to stop. '+url,flush=True)
                if '--no-open' not in sys.argv:
                    webbrowser.open(url)
                break
            time.sleep(.15)
        else:
            sys.exit('Server did not start.')
        proc.wait()
    except KeyboardInterrupt:
        pass
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait()

if __name__=='__main__':
    main()
