#!/usr/bin/python3
"""Forced SSH command for this repository. Run as the restricted release account."""
import fcntl
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path
from urllib import request, error
from build_release import build

ROOT=Path('/srv/breter-site')
WORK=ROOT/'work'
CURRENT=ROOT/'active'/'current'
REPO='Kozyrevkozyrev/breter-site'

def load_json(url):
    with request.urlopen(request.Request(url,headers={'User-Agent':'breter-site-release'}),timeout=15) as r:
        return json.load(r)

def switch(target):
    tmp=CURRENT.with_name('next')
    tmp.unlink(missing_ok=True)
    tmp.symlink_to(target,target_is_directory=True)
    os.replace(tmp,CURRENT)
    subprocess.run(['/usr/bin/sudo','-n','/usr/bin/systemctl','restart','breter-meeting.service'],check=True)

def healthy(sha):
    probe=request.Request('http://127.0.0.1:4175/api/meeting-request',data=b'{}',headers={
        'Origin':'https://bretershop.ru','Content-Type':'application/json'})
    for attempt in range(12):
        try:
            request.urlopen(probe, timeout=2)
        except error.HTTPError as ex:
            if ex.code==422:break
        except OSError:
            pass
        time.sleep(.5)
    else:raise RuntimeError('Meeting service is not ready')
    if load_json('https://bretershop.ru/deployment.json?verify='+sha).get('commit')!=sha:
        raise RuntimeError('Public release mismatch')

def release(sha):
    latest=load_json('https://api.github.com/repos/'+REPO+'/git/ref/heads/main')['object']['sha']
    if latest!=sha:raise RuntimeError('Only the current main revision can be published')
    target=ROOT/'releases'/sha
    if CURRENT.resolve()==target:
        healthy(sha)
        print('Verified existing production release',sha)
        return
    if not target.exists():
        with tempfile.TemporaryDirectory(dir=WORK) as td:
            tmp=Path(td)
            archive=tmp/'source.tar.gz'
            with request.urlopen('https://codeload.github.com/'+REPO+'/tar.gz/'+sha,timeout=60) as src,archive.open('wb') as dst:
                shutil.copyfileobj(src,dst)
            with tarfile.open(archive,'r:gz') as tf:
                members=tf.getmembers()
                prefix='breter-site-'+sha
                if len(members)>8000 or sum(m.size for m in members)>600_000_000:
                    raise RuntimeError('Unexpected release size')
                for m in members:
                    parts=Path(m.name).parts
                    if not parts or parts[0]!=prefix or '..' in parts or not(m.isdir() or m.isfile()):
                        raise RuntimeError('Unsupported archive entry')
                tf.extractall(tmp,filter='data')
            candidate=tmp/'candidate'
            build(tmp/prefix, ROOT/'legacy', candidate, sha)
            os.rename(candidate,target)
    if json.loads((target/'public/deployment.json').read_text())['commit']!=sha:
        raise RuntimeError('Incomplete release')
    previous=CURRENT.resolve(strict=True)
    try:
        switch(target)
        healthy(sha)
    except Exception:
        switch(previous)
        raise
    print('Verified production release',sha)

if __name__=='__main__':
    command=re.fullmatch(r'publish ([0-9a-f]{40})',os.environ.get('SSH_ORIGINAL_COMMAND',''))
    if not command:sys.exit('Expected publish and a revision')
    with (WORK/'release.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        release(command[1])
