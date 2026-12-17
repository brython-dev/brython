"""Minimal implementation of resource module"""

limits = {
    'RLIMIT_STACK': [ 2 << 22, 2 << 28]
}

def getrlimit(resource):
    return limits[resource]