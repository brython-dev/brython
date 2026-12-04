"""Copy CPython test suite in Brython folder tests/unittests"""

import os
import sys
import shutil
import json

from directories import root_dir

def ignore_cache(dir_name, files):
    return ['__pycache__']

dest = os.path.join(root_dir, 'www', 'tests', 'unittests', 'test')
print(dest)
if os.path.exists(dest):
    print('exists, remove')
    shutil.rmtree(dest)
orig = os.path.join(os.path.dirname(sys.executable), 'Lib', 'test')
print(orig)
shutil.copytree(orig, dest, ignore=lambda *args: ['__pycache__'])

for dirpath, dirnames, filenames in os.walk(dest):
    info_file = os.path.join(dirpath, '__directory__.json')
    files = []
    for file in filenames:
        stat = os.stat(os.path.join(dirpath, file))
        files.append([file, stat.st_size, stat.st_mtime])
    with open(info_file, 'w', encoding='utf-8') as out:
        json.dump({'dirs': dirnames, 'files': files}, out)
